import * as THREE from "three";
import type { MalangGeometryBuild } from "./buildMalangGeometry";
import type { MalangSoftBody3DProfile } from "./MalangSoftBody3DProfile";

/**
 * 범용 3D 말랑이 Soft Body 엔진. Unity 프로토타입
 * (unity/MalangSoftBody/Assets/MalangSoftBody/Scripts/MalangSoftBodyController.cs)의
 * Shape Matching / Position Based Dynamics 스타일 알고리즘을 Three.js BufferGeometry 위에서
 * 동작하도록 그대로 이식했다.
 *
 * 2D 앱(App.tsx)과 달리 정점 간 엣지-거리 제약 릴랙세이션이 전혀 없다 — 각 정점은 오직 자기
 * 자신의 원래 위치/노멀과 전역 스칼라(volumeError)만으로 힘을 계산하므로 O(V)이고, substep 없이
 * 프레임당 1번의 step()으로도 안정적이다. maxDeformation은 원래 위치 기준 절대 거리 클램프라서,
 * 2D 앱이 "collapse-to-a-point"를 막기 위해 뒤늦게 추가해야 했던 maxDent 같은 임시방편 없이도
 * 처음부터 눌림 정도를 안전하게, 그리고 원하는 만큼 튜닝할 수 있다.
 *
 * 성능 주의: 이 클래스의 step() 내부 정점 루프에서는 절대 `new THREE.Vector3()`를 호출하지
 * 않는다. Float32Array에 대한 원시 스칼라 연산만 사용해 매 프레임 GC 압박을 피한다.
 */

const SLEEP_EPSILON_RATIO_SQ = 0.0001; // blobRadius^2 대비 비율. 이 미만 변위/속도는 "잠든" 정점으로 간주.
const VOLUME_FORCE_SCALE = 30; // blobRadius가 대략 1 Three.js 단위 안팎일 때를 기준으로 튜닝된 상수.
const RELEASE_STABILIZE_FRAMES = 14;
const EDGE_STABILIZE_STRENGTH = 0.5;
const EDGE_VELOCITY_BLEND = 0.2;
const MULTI_STRETCH_TARGET_LIMIT = 3;

export interface PressPoint {
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
}

export interface SurfaceGrabPoint {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  signedDistance: number;
  radius: number;
  strength: number;
}

function smoothStep01(t: number): number {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function softDentFalloff(t: number): number {
  const base = 1 - smoothStep01(t);
  return base * base * (3 - 2 * base);
}

export class MalangSoftBody3D {
  readonly geometry: THREE.BufferGeometry;
  readonly vertexCount: number;
  readonly blobRadius: number;
  /** 각 정점이 원래 위치 대비 얼마나 안쪽으로 눌려있는지(0 이상). 눌림 음영에 쓰인다. */
  readonly pressDepth: Float32Array;

  private profile: MalangSoftBody3DProfile;
  private readonly restPositions: Float32Array;
  private readonly restNormals: Float32Array;
  private readonly edgeIndices: Uint32Array;
  private readonly edgeRestLengths: Float32Array;
  private readonly positions: Float32Array;
  private readonly velocities: Float32Array;
  private readonly originalCenter: THREE.Vector3;
  private readonly originalAvgRadius: number;
  private readonly sleepEpsilonSq: number;

  private activePresses: PressPoint[] = [];
  private activeSurfaceGrabs: SurfaceGrabPoint[] = [];

  // 두 손가락 스트레치 상태. setStretchTargets()로 매 프레임 갱신된다.
  private stretchBlend = 0;
  private stretchAxis: THREE.Vector3 | null = null;
  private stretchPerp: THREE.Vector3 | null = null;
  private stretchDepthDir: THREE.Vector3 | null = null;
  private stretchMid = new THREE.Vector3();
  private readonly scratchStretchTarget = new THREE.Vector3();
  private stretchAmount = 1;
  private stretchPullDistance = 0;
  private multiStretchBlend = 0;
  private multiStretchCount = 0;
  private multiStretchCenterX = 0;
  private multiStretchCenterY = 0;
  private multiStretchCenterZ = 0;
  private readonly multiStretchTargets = new Float32Array(MULTI_STRETCH_TARGET_LIMIT * 4);
  private releaseStabilizeFrames = 0;

  constructor(build: MalangGeometryBuild, profile: MalangSoftBody3DProfile, blobRadius: number) {
    this.geometry = build.geometry;
    this.vertexCount = build.vertexCount;
    this.blobRadius = blobRadius;
    this.restPositions = build.restPositions;
    this.restNormals = build.restNormals;
    this.edgeIndices = build.edgeIndices;
    this.edgeRestLengths = build.edgeRestLengths;
    this.positions = build.geometry.attributes.position.array as Float32Array;
    this.velocities = new Float32Array(build.vertexCount * 3);
    this.originalCenter = build.originalCenter.clone();
    this.originalAvgRadius = build.originalAvgRadius;
    this.profile = profile;
    this.sleepEpsilonSq = SLEEP_EPSILON_RATIO_SQ * blobRadius * blobRadius;
    this.pressDepth = new Float32Array(build.vertexCount);
  }

  setProfile(profile: MalangSoftBody3DProfile) {
    this.profile = profile;
  }

  /** 현재 프로필 기준 원래 위치 대비 최대 변형 절대 거리. 눌림 음영 등 외부 정규화에 사용. */
  getMaxDeformation(): number {
    return this.profile.maxDeformationRatio * this.blobRadius;
  }

  /**
   * localPoint 주변의 rest shape을 영구히 안쪽으로 눌러 넣는다(반경 radius, 깊이
   * depthRatio * blobRadius). step()의 스프링 복원력은 매 프레임 restPositions를
   * 타깃으로 삼으므로, 이후 그 지점을 놓아도 원래 둥근 모양으로 되돌아가지 않고
   * 눌린 채로 자리잡는다 — 왁뿌가 깨질 때 몸통이 실제로 찌그러져 들어가는 느낌을
   * 만드는 데 쓰인다.
   */
  deformRestAt(localPoint: THREE.Vector3, radius: number, depthRatio: number) {
    const { restPositions, restNormals, vertexCount, blobRadius } = this;
    const depth = depthRatio * blobRadius;
    for (let i = 0; i < vertexCount; i += 1) {
      const i3 = i * 3;
      const ox = restPositions[i3];
      const oy = restPositions[i3 + 1];
      const oz = restPositions[i3 + 2];
      const dist = Math.hypot(ox - localPoint.x, oy - localPoint.y, oz - localPoint.z);
      if (dist >= radius) continue;
      const falloff = softDentFalloff(dist / radius);
      restPositions[i3] -= restNormals[i3] * depth * falloff;
      restPositions[i3 + 1] -= restNormals[i3 + 1] * depth * falloff;
      restPositions[i3 + 2] -= restNormals[i3 + 2] * depth * falloff;
    }
  }

  /**
   * 월드 좌표의 한 지점을 이번 프레임 동안 누른다. 지속적으로 누르려면(드래그 중)
   * 매 프레임 다시 호출해야 한다 — step() 끝에서 activePresses가 비워진다.
   */
  applyPress(worldPosition: THREE.Vector3, radiusOverride?: number, strengthOverride?: number) {
    const profile = this.profile;
    this.activePresses.push({
      x: worldPosition.x,
      y: worldPosition.y,
      z: worldPosition.z,
      radius: radiusOverride ?? profile.pressRadiusRatio * this.blobRadius,
      strength: strengthOverride ?? profile.pressStrength
    });
  }

  /**
   * 한 손가락으로 표면을 잡아 안쪽으로 밀거나 바깥쪽으로 끌어낸다. signedDistance가 음수면
   * 안쪽으로 들어가고, 양수면 해당 표면 조각이 손가락을 따라 늘어난다.
   */
  applySurfaceGrab(anchor: THREE.Vector3, normal: THREE.Vector3, signedDistance: number, radiusOverride?: number, strengthOverride?: number) {
    const profile = this.profile;
    this.activeSurfaceGrabs.push({
      x: anchor.x,
      y: anchor.y,
      z: anchor.z,
      nx: normal.x,
      ny: normal.y,
      nz: normal.z,
      signedDistance: THREE.MathUtils.clamp(signedDistance, -this.blobRadius * 0.77, this.blobRadius * 1.45),
      radius: radiusOverride ?? profile.pressRadiusRatio * this.blobRadius * 1.18,
      strength: strengthOverride ?? profile.pressStrength
    });
  }

  /**
   * 두 손가락 스트레치 목표를 갱신한다. grabs가 null이거나 2개 미만이면 스트레치 블렌드를
   * 서서히 0으로 되돌린다. 매 프레임 정확히 한 번 호출해야 한다(블렌드 램프 속도가 프레임 기준).
   */
  setStretchTargets(grabs: THREE.Vector3[] | null, maxStretchAmount = 6.2) {
    if (!grabs || grabs.length < 2) {
      if (this.stretchBlend > 0 && this.releaseStabilizeFrames <= 0) {
        this.releaseStabilizeFrames = RELEASE_STABILIZE_FRAMES;
      }
      this.stretchBlend = Math.max(0, this.stretchBlend - 0.2);
      if (this.stretchBlend <= 0) {
        this.stretchAxis = null;
        this.stretchPerp = null;
        this.stretchDepthDir = null;
      }
      return;
    }

    const [a, b] = grabs;
    const axis = new THREE.Vector3().subVectors(b, a);
    const pullDistance = axis.length();
    if (pullDistance < 1e-4) return;
    axis.normalize();

    // 화면 정면(로컬 +Z)을 기준으로 축에 수직인 "허리" 평면을 구성한다. 두 방향 모두 캡슐의
    // 원형 단면을 이루도록 써서(2D 앱은 평면 하나뿐이었지만 3D는 실제 원형 단면을 만들 수 있다).
    const viewAxis = new THREE.Vector3(0, 0, 1);
    let perp = new THREE.Vector3().crossVectors(axis, viewAxis);
    if (perp.lengthSq() < 1e-6) perp = new THREE.Vector3().crossVectors(axis, new THREE.Vector3(1, 0, 0));
    perp.normalize();
    const depthDir = new THREE.Vector3().crossVectors(axis, perp).normalize();

    this.stretchAxis = axis;
    this.stretchPerp = perp;
    this.stretchDepthDir = depthDir;
    this.stretchMid.addVectors(a, b).multiplyScalar(0.5);
    this.stretchPullDistance = pullDistance;
    this.stretchAmount = THREE.MathUtils.clamp(pullDistance / (this.blobRadius * 1.18), 1, maxStretchAmount);
    this.stretchBlend = Math.min(1, this.stretchBlend + 0.18);
    this.multiStretchBlend = 0;
    this.multiStretchCount = 0;
    this.releaseStabilizeFrames = 0;
  }

  /** 세 손가락 이상은 각 손가락 방향으로 표면을 당기는 별모양 스트레치로 처리한다. */
  setMultiStretchTargets(grabs: THREE.Vector3[] | null) {
    if (!grabs || grabs.length < 3) {
      if (this.multiStretchBlend > 0 && this.releaseStabilizeFrames <= 0) {
        this.releaseStabilizeFrames = RELEASE_STABILIZE_FRAMES;
      }
      this.multiStretchBlend = Math.max(0, this.multiStretchBlend - 0.16);
      if (this.multiStretchBlend <= 0) this.multiStretchCount = 0;
      return;
    }

    const count = Math.min(MULTI_STRETCH_TARGET_LIMIT, grabs.length);
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < count; i += 1) {
      cx += grabs[i].x;
      cy += grabs[i].y;
      cz += grabs[i].z;
    }
    cx /= count;
    cy /= count;
    cz /= count;

    this.multiStretchCenterX = cx;
    this.multiStretchCenterY = cy;
    this.multiStretchCenterZ = cz;
    this.multiStretchCount = count;
    for (let i = 0; i < count; i += 1) {
      const target = grabs[i];
      let dx = target.x - cx;
      let dy = target.y - cy;
      let dz = target.z - cz;
      const dist = Math.hypot(dx, dy, dz);
      const safeDist = Math.max(0.0001, dist);
      dx /= safeDist;
      dy /= safeDist;
      dz /= safeDist;
      const baseDistance = this.blobRadius * 0.72;
      const pull = THREE.MathUtils.clamp(dist - baseDistance, 0, this.blobRadius * 2.6);
      const o = i * 4;
      this.multiStretchTargets[o] = dx;
      this.multiStretchTargets[o + 1] = dy;
      this.multiStretchTargets[o + 2] = dz;
      this.multiStretchTargets[o + 3] = pull;
    }

    this.stretchBlend = Math.max(0, this.stretchBlend - 0.2);
    if (this.stretchBlend <= 0) {
      this.stretchAxis = null;
      this.stretchPerp = null;
      this.stretchDepthDir = null;
    }
    this.multiStretchBlend = Math.min(1, this.multiStretchBlend + 0.22);
    this.releaseStabilizeFrames = 0;
  }

  private computeStretchTarget(ox: number, oy: number, oz: number, out: THREE.Vector3): THREE.Vector3 {
    const axis = this.stretchAxis!;
    const perp = this.stretchPerp!;
    const depthDir = this.stretchDepthDir!;
    const center = this.originalCenter;
    const r = this.blobRadius;

    const relX = ox - center.x;
    const relY = oy - center.y;
    const relZ = oz - center.z;

    const axisCos = THREE.MathUtils.clamp((relX * axis.x + relY * axis.y + relZ * axis.z) / r, -1, 1);
    const perpProj = THREE.MathUtils.clamp((relX * perp.x + relY * perp.y + relZ * perp.z) / r, -1, 1);
    const depthProj = THREE.MathUtils.clamp((relX * depthDir.x + relY * depthDir.y + relZ * depthDir.z) / r, -1, 1);

    const endBias = Math.sign(axisCos) * Math.abs(axisCos) ** 0.68;
    const waist = 0.64 + 0.36 * Math.abs(endBias);
    const targetLength = Math.max(r * 1.55, this.stretchPullDistance * 1.08);
    const targetThickness = THREE.MathUtils.clamp(
      r * (1.08 - (this.stretchAmount - 1) * 0.12),
      r * 0.44,
      r * 0.98
    );

    out.set(
      this.stretchMid.x + axis.x * endBias * targetLength * 0.5 + (perp.x * perpProj + depthDir.x * depthProj) * targetThickness * waist,
      this.stretchMid.y + axis.y * endBias * targetLength * 0.5 + (perp.y * perpProj + depthDir.y * depthProj) * targetThickness * waist,
      this.stretchMid.z + axis.z * endBias * targetLength * 0.5 + (perp.z * perpProj + depthDir.z * depthProj) * targetThickness * waist
    );
    return out;
  }

  private stabilizeEdges(dt: number, activeDeformation: boolean) {
    const { edgeIndices, edgeRestLengths, positions, velocities } = this;
    const strength = EDGE_STABILIZE_STRENGTH * (activeDeformation ? 1.08 : 0.85);
    const maxCorrection = this.blobRadius * (activeDeformation ? 0.03 : 0.02);
    const invDt = 1 / Math.max(0.001, dt);

    for (let e = 0; e < edgeRestLengths.length; e += 1) {
      const ia = edgeIndices[e * 2] * 3;
      const ib = edgeIndices[e * 2 + 1] * 3;
      const dx = positions[ib] - positions[ia];
      const dy = positions[ib + 1] - positions[ia + 1];
      const dz = positions[ib + 2] - positions[ia + 2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.0001) continue;

      const restLen = edgeRestLengths[e];
      const correction = THREE.MathUtils.clamp((dist - restLen) * strength, -maxCorrection, maxCorrection);
      if (Math.abs(correction) < 0.000001) continue;
      const cx = (dx / dist) * correction * 0.5;
      const cy = (dy / dist) * correction * 0.5;
      const cz = (dz / dist) * correction * 0.5;

      positions[ia] += cx;
      positions[ia + 1] += cy;
      positions[ia + 2] += cz;
      positions[ib] -= cx;
      positions[ib + 1] -= cy;
      positions[ib + 2] -= cz;

      const vx = cx * invDt * EDGE_VELOCITY_BLEND;
      const vy = cy * invDt * EDGE_VELOCITY_BLEND;
      const vz = cz * invDt * EDGE_VELOCITY_BLEND;
      velocities[ia] += vx;
      velocities[ia + 1] += vy;
      velocities[ia + 2] += vz;
      velocities[ib] -= vx;
      velocities[ib + 1] -= vy;
      velocities[ib + 2] -= vz;
    }
  }

  /** 한 프레임어치 물리를 적분한다. 정점 위치가 하나라도 바뀌었으면 true를 반환한다. */
  step(dt: number): boolean {
    const { profile, vertexCount, restPositions, restNormals, positions, velocities, pressDepth } = this;
    const presses = this.activePresses;
    const surfaceGrabs = this.activeSurfaceGrabs;
    const pressCount = presses.length;
    const surfaceGrabCount = surfaceGrabs.length;
    const hasStretch = this.stretchBlend > 0.0001 && this.stretchAxis !== null;
    const hasMultiStretch = this.multiStretchBlend > 0.0001 && this.multiStretchCount >= 3;
    const stretchBlend = this.stretchBlend;
    const multiStretchBlend = this.multiStretchBlend;
    const activeStretchBlend = Math.max(stretchBlend, multiStretchBlend);
    const stretchFactor = 1 - 0.35 * activeStretchBlend;
    const releaseStabilize = this.releaseStabilizeFrames / RELEASE_STABILIZE_FRAMES;
    const releaseForceScale = 1 - 0.08 * releaseStabilize;
    const releaseDampingScale = 1 + 0.75 * releaseStabilize;

    // 현재 중심/평균 반지름 (전역 부피 보존 힘의 기준값).
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let i = 0; i < vertexCount; i += 1) {
      cx += positions[i * 3];
      cy += positions[i * 3 + 1];
      cz += positions[i * 3 + 2];
    }
    cx /= vertexCount;
    cy /= vertexCount;
    cz /= vertexCount;

    let radiusSum = 0;
    for (let i = 0; i < vertexCount; i += 1) {
      radiusSum += Math.hypot(positions[i * 3] - cx, positions[i * 3 + 1] - cy, positions[i * 3 + 2] - cz);
    }
    const currentAvgRadius = radiusSum / vertexCount;
    const volumeError = this.originalAvgRadius - currentAvgRadius;

    const invWeight = 1 / Math.max(0.05, profile.weight);
    const effectiveDamping = (profile.damping / (1 + profile.jiggleStrength)) * releaseDampingScale;
    const pressRadiusMul = 1 + 0.6 * profile.surfaceSoftness; // lerp(1, 1.6, surfaceSoftness)

    let meshChanged = false;
    const scratchTarget = this.scratchStretchTarget;

    for (let i = 0; i < vertexCount; i += 1) {
      const i3 = i * 3;
      const ox = restPositions[i3];
      const oy = restPositions[i3 + 1];
      const oz = restPositions[i3 + 2];
      const nx = restNormals[i3];
      const ny = restNormals[i3 + 1];
      const nz = restNormals[i3 + 2];
      const curX = positions[i3];
      const curY = positions[i3 + 1];
      const curZ = positions[i3 + 2];

      // 이 정점 근처에 눌리는 힘이 있는지, 있다면 얼마나 센지(falloff) 미리 계산.
      let nearestFalloff = 0;
      for (let p = 0; p < pressCount; p += 1) {
        const press = presses[p];
        const radius = press.radius * pressRadiusMul;
        const dist = Math.hypot(ox - press.x, oy - press.y, oz - press.z);
        if (dist < radius) {
          const t = dist / Math.max(0.0001, radius);
          const falloff = 1 - smoothStep01(t);
          if (falloff > nearestFalloff) nearestFalloff = falloff;
        }
      }
      for (let g = 0; g < surfaceGrabCount; g += 1) {
        const grab = surfaceGrabs[g];
        const radius = grab.radius * pressRadiusMul * (grab.signedDistance < 0 ? 1.2 : 1);
        const dx = ox - grab.x;
        const dy = oy - grab.y;
        const dz = oz - grab.z;
        let dist = Math.hypot(dx, dy, dz);
        let normalGate = 1;
        if (grab.signedDistance < 0) {
          const normalProjection = dx * grab.nx + dy * grab.ny + dz * grab.nz;
          const tangentX = dx - grab.nx * normalProjection;
          const tangentY = dy - grab.ny * normalProjection;
          const tangentZ = dz - grab.nz * normalProjection;
          dist = Math.hypot(tangentX, tangentY, tangentZ);
          normalGate = 1 - smoothStep01(Math.abs(normalProjection) / Math.max(0.0001, this.blobRadius * 0.86));
        }
        if (dist < radius && normalGate > 0) {
          const t = dist / Math.max(0.0001, radius);
          const falloff = (grab.signedDistance < 0 ? softDentFalloff(t) : 1 - smoothStep01(t)) * normalGate;
          if (falloff > nearestFalloff) nearestFalloff = falloff;
        }
      }

      // 원래 위치 기준 순수 안쪽 변위(눌림 음영용) — 스트레치 목표와 무관하게 항상 갱신한다.
      const trueDispX = curX - ox;
      const trueDispY = curY - oy;
      const trueDispZ = curZ - oz;
      const inward = -(trueDispX * nx + trueDispY * ny + trueDispZ * nz);
      pressDepth[i] = inward > 0 ? inward : 0;

      // 복원 목표점: 평소엔 원래 위치, 스트레치 중엔 캡슐 목표 위치로 블렌드.
      let targetX = ox;
      let targetY = oy;
      let targetZ = oz;
      if (hasStretch) {
        const st = this.computeStretchTarget(ox, oy, oz, scratchTarget);
        targetX = ox + (st.x - ox) * stretchBlend;
        targetY = oy + (st.y - oy) * stretchBlend;
        targetZ = oz + (st.z - oz) * stretchBlend;
      } else if (hasMultiStretch) {
        const relX = ox - this.multiStretchCenterX;
        const relY = oy - this.multiStretchCenterY;
        const relZ = oz - this.multiStretchCenterZ;
        const relLen = Math.max(0.0001, Math.hypot(relX, relY, relZ));
        const ux = relX / relLen;
        const uy = relY / relLen;
        const uz = relZ / relLen;
        for (let m = 0; m < this.multiStretchCount; m += 1) {
          const o = m * 4;
          const dx = this.multiStretchTargets[o];
          const dy = this.multiStretchTargets[o + 1];
          const dz = this.multiStretchTargets[o + 2];
          const pull = this.multiStretchTargets[o + 3];
          const align = ux * dx + uy * dy + uz * dz;
          if (align <= 0.08 || pull <= 0) continue;
          const falloff = smoothStep01((align - 0.08) / 0.92);
          const amount = pull * falloff * multiStretchBlend * 0.52;
          targetX += dx * amount;
          targetY += dy * amount;
          targetZ += dz * amount;
        }
      }

      const dispX = curX - targetX;
      const dispY = curY - targetY;
      const dispZ = curZ - targetZ;
      const vx = velocities[i3];
      const vy = velocities[i3 + 1];
      const vz = velocities[i3 + 2];

      const dispLenSq = dispX * dispX + dispY * dispY + dispZ * dispZ;
      const velLenSq = vx * vx + vy * vy + vz * vz;
      const isSettled = dispLenSq < this.sleepEpsilonSq && velLenSq < this.sleepEpsilonSq;
      if (isSettled && nearestFalloff <= 0 && Math.abs(volumeError) < 0.0005 && !hasStretch && !hasMultiStretch) {
        continue;
      }

      // 1) 복원 스프링 — surfaceSoftness가 높을수록 눌린 지점의 저항을 낮춰 더 깊이 들어가게 한다.
      const localStiffness = profile.stiffness * (1 - 0.6 * profile.surfaceSoftness * nearestFalloff) * stretchFactor * releaseForceScale;
      let fx = -dispX * localStiffness * profile.restoreSpeed;
      let fy = -dispY * localStiffness * profile.restoreSpeed;
      let fz = -dispZ * localStiffness * profile.restoreSpeed;

      // 2) 감쇠
      fx += -vx * effectiveDamping;
      fy += -vy * effectiveDamping;
      fz += -vz * effectiveDamping;

      // 3) 누르는 힘(정점 고유 노멀 방향) + 반대편 bulge
      for (let p = 0; p < pressCount; p += 1) {
        const press = presses[p];
        const radius = press.radius * pressRadiusMul;
        const dist = Math.hypot(ox - press.x, oy - press.y, oz - press.z);
        const strength = press.strength * stretchFactor;

        if (dist < radius) {
          const t = dist / Math.max(0.0001, radius);
          const falloff = 1 - smoothStep01(t);
          fx += -nx * strength * falloff;
          fy += -ny * strength * falloff;
          fz += -nz * strength * falloff;
        }

        const pDirX = press.x - cx;
        const pDirY = press.y - cy;
        const pDirZ = press.z - cz;
        const vDirX = ox - cx;
        const vDirY = oy - cy;
        const vDirZ = oz - cz;
        const pLen = Math.hypot(pDirX, pDirY, pDirZ);
        const vLen = Math.hypot(vDirX, vDirY, vDirZ);
        if (pLen > 0.0001 && vLen > 0.0001 && dist < radius * 3) {
          const oppositeness = -(pDirX / pLen) * (vDirX / vLen) - (pDirY / pLen) * (vDirY / vLen) - (pDirZ / pLen) * (vDirZ / vLen);
          if (oppositeness > 0.2) {
            const bulgeFalloff = THREE.MathUtils.clamp((oppositeness - 0.2) / 0.8, 0, 1);
            const bulge = strength * bulgeFalloff * 0.35 * profile.volumePreservation;
            fx += nx * bulge;
            fy += ny * bulge;
            fz += nz * bulge;
          }
        }
      }

      for (let g = 0; g < surfaceGrabCount; g += 1) {
        const grab = surfaceGrabs[g];
        const radius = grab.radius * pressRadiusMul * (grab.signedDistance < 0 ? 1.2 : 1);
        const dx = ox - grab.x;
        const dy = oy - grab.y;
        const dz = oz - grab.z;
        let dist = Math.hypot(dx, dy, dz);
        let normalGate = 1;
        if (grab.signedDistance < 0) {
          const normalProjection = dx * grab.nx + dy * grab.ny + dz * grab.nz;
          const tangentX = dx - grab.nx * normalProjection;
          const tangentY = dy - grab.ny * normalProjection;
          const tangentZ = dz - grab.nz * normalProjection;
          dist = Math.hypot(tangentX, tangentY, tangentZ);
          normalGate = 1 - smoothStep01(Math.abs(normalProjection) / Math.max(0.0001, this.blobRadius * 0.86));
        }
        if (dist >= radius || normalGate <= 0) continue;

        const t = dist / Math.max(0.0001, radius);
        const falloff = (grab.signedDistance < 0 ? softDentFalloff(t) : 1 - smoothStep01(t)) * normalGate;
        const dentDistance = grab.signedDistance < 0 ? grab.signedDistance * 0.92 : grab.signedDistance;
        const desiredX = ox + grab.nx * dentDistance * falloff;
        const desiredY = oy + grab.ny * dentDistance * falloff;
        const desiredZ = oz + grab.nz * dentDistance * falloff;
        const grabStrength = grab.strength * (grab.signedDistance >= 0 ? 1.06 : 0.72);
        fx += (desiredX - curX) * grabStrength;
        fy += (desiredY - curY) * grabStrength;
        fz += (desiredZ - curZ) * grabStrength;
      }

      // 4) 전역 부피 보존 힘
      const radialX = ox - cx;
      const radialY = oy - cy;
      const radialZ = oz - cz;
      const radialLen = Math.hypot(radialX, radialY, radialZ);
      if (radialLen > 0.0001) {
        const volumeForce = (volumeError * profile.volumePreservation * VOLUME_FORCE_SCALE) / radialLen;
        fx += radialX * volumeForce;
        fy += radialY * volumeForce;
        fz += radialZ * volumeForce;
      }

      // 힘 합산 -> 가속도 -> 속도 -> 위치 (semi-implicit Euler 적분)
      let newVx = vx + fx * invWeight * dt;
      let newVy = vy + fy * invWeight * dt;
      let newVz = vz + fz * invWeight * dt;
      const normalMaxVertexSpeed = this.blobRadius * (hasStretch || hasMultiStretch || surfaceGrabCount > 0 ? 18 : 10);
      const releaseMaxVertexSpeed = this.blobRadius * (6.2 + (1 - releaseStabilize) * 3.8);
      const maxVertexSpeed = releaseStabilize > 0 && surfaceGrabCount <= 0 ? Math.min(normalMaxVertexSpeed, releaseMaxVertexSpeed) : normalMaxVertexSpeed;
      const speedSq = newVx * newVx + newVy * newVy + newVz * newVz;
      if (speedSq > maxVertexSpeed * maxVertexSpeed) {
        const speedClamp = maxVertexSpeed / Math.sqrt(speedSq);
        newVx *= speedClamp;
        newVy *= speedClamp;
        newVz *= speedClamp;
      }
      let newX = curX + newVx * dt;
      let newY = curY + newVy * dt;
      let newZ = curZ + newVz * dt;

      // 스트레치 중엔 무거운 프로필의 스프링 힘만으로는 캡슐 목표점까지 도달하는 데 너무 오래
      // 걸린다(2D 앱도 순수 스프링이 아니라 매 substep마다 목표점 쪽으로 직접 위치를 당기는 항을
      // 추가로 더했다 — App.tsx의 `point.x += (targetX - point.x) * 0.018`). 그 항의 3D 버전.
      if (hasStretch || hasMultiStretch) {
        const directPull = hasStretch ? 0.34 * stretchBlend : 0.24 * multiStretchBlend;
        newX += (targetX - newX) * directPull;
        newY += (targetY - newY) * directPull;
        newZ += (targetZ - newZ) * directPull;
      }

      for (let g = 0; g < surfaceGrabCount; g += 1) {
        const grab = surfaceGrabs[g];
        const radius = grab.radius * pressRadiusMul * (grab.signedDistance < 0 ? 1.2 : 1);
        const dx = ox - grab.x;
        const dy = oy - grab.y;
        const dz = oz - grab.z;
        let dist = Math.hypot(dx, dy, dz);
        let normalGate = 1;
        if (grab.signedDistance < 0) {
          const normalProjection = dx * grab.nx + dy * grab.ny + dz * grab.nz;
          const tangentX = dx - grab.nx * normalProjection;
          const tangentY = dy - grab.ny * normalProjection;
          const tangentZ = dz - grab.nz * normalProjection;
          dist = Math.hypot(tangentX, tangentY, tangentZ);
          normalGate = 1 - smoothStep01(Math.abs(normalProjection) / Math.max(0.0001, this.blobRadius * 0.86));
        }
        if (dist >= radius || normalGate <= 0) continue;
        const t = dist / Math.max(0.0001, radius);
        const falloff = (grab.signedDistance < 0 ? softDentFalloff(t) : 1 - smoothStep01(t)) * normalGate;
        const directGrab = (grab.signedDistance >= 0 ? 0.3 : 0.08) * falloff;
        const dentDistance = grab.signedDistance < 0 ? grab.signedDistance * 0.9 : grab.signedDistance;
        const desiredX = ox + grab.nx * dentDistance * falloff;
        const desiredY = oy + grab.ny * dentDistance * falloff;
        const desiredZ = oz + grab.nz * dentDistance * falloff;
        newX += (desiredX - newX) * directGrab;
        newY += (desiredY - newY) * directGrab;
        newZ += (desiredZ - newZ) * directGrab;
      }

      // 5) 최대 변형 제한 — 원래 위치(rest) 기준 절대 클램프라서 눌림 깊이를 직접, 안전하게 튜닝 가능.
      // 2D 앱(App.tsx)도 이 클램프를 `if (!activeStretch)`일 때만 적용했다 — 프레스 붕괴를 막기
      // 위한 값이라 스트레치가 만들어내야 하는 훨씬 큰 변위까지 깎아버리면 캡슐 모양 자체가
      // 형성되지 못한다.
      {
        const maxDef = profile.maxDeformationRatio * this.blobRadius * (hasStretch ? 3.25 : hasMultiStretch ? 2.9 : surfaceGrabCount > 0 ? 1.72 : 1);
        const ddx = newX - ox;
        const ddy = newY - oy;
        const ddz = newZ - oz;
        const dlen = Math.hypot(ddx, ddy, ddz);
        if (dlen > maxDef) {
          const k = maxDef / dlen;
          newX = ox + ddx * k;
          newY = oy + ddy * k;
          newZ = oz + ddz * k;
          const dirX = ddx / dlen;
          const dirY = ddy / dlen;
          const dirZ = ddz / dlen;
          const vAlong = newVx * dirX + newVy * dirY + newVz * dirZ;
          if (vAlong > 0) {
            newVx -= vAlong * dirX;
            newVy -= vAlong * dirY;
            newVz -= vAlong * dirZ;
          }
          if (releaseStabilize > 0 && surfaceGrabCount <= 0) {
            const clampDamping = 0.48 + (1 - releaseStabilize) * 0.18;
            newVx *= clampDamping;
            newVy *= clampDamping;
            newVz *= clampDamping;
          }
        }
      }

      positions[i3] = newX;
      positions[i3 + 1] = newY;
      positions[i3 + 2] = newZ;
      velocities[i3] = newVx;
      velocities[i3 + 1] = newVy;
      velocities[i3 + 2] = newVz;
      meshChanged = true;
    }

    if (meshChanged) {
      this.stabilizeEdges(dt, hasStretch || hasMultiStretch || surfaceGrabCount > 0);
    }

    if (this.releaseStabilizeFrames > 0) {
      this.releaseStabilizeFrames -= 1;
    }
    this.activePresses = [];
    this.activeSurfaceGrabs = [];
    return meshChanged;
  }
}
