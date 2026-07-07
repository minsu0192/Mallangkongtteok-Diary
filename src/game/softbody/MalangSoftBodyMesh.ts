import Phaser from "phaser";
import type { MalangSoftBodyProfile } from "./MalangSoftBodyProfile";

interface Neighbor {
  index: number;
  restLen: number;
}

interface GridPoint {
  // 원래(휴지) 위치. 그리드 로컬 픽셀 공간, 절대 바뀌지 않는 기준점.
  ox: number;
  oy: number;
  // 현재 위치/속도. 매 프레임 스프링 물리로 갱신된다.
  x: number;
  y: number;
  vx: number;
  vy: number;
  // 인접 격자점들(상하좌우 + 대각선). 한 점만 유별나게 눌려 들어가 이웃과 떨어져
  // "찢어지듯 접혀 사라지는" 것을 막기 위한 구조 스프링 연결.
  neighbors: Neighbor[];
}

interface ActivePress {
  localX: number;
  localY: number;
  radius: number;
  strength: number;
}

// 변위/속도(px, px/s)가 이 값보다 작고 근처에 눌리는 힘도 없으면 "잠든" 격자점으로 보고 계산을 건너뛴다.
const SLEEP_EPS_SQ = 0.05;
// 부피 보존 힘의 세기를 조절하는 튜닝 상수.
const VOLUME_FORCE_SCALE = 0.9;
// 이웃 격자점과의 구조 스프링 세기를 profile.stiffness 대비 얼마나 쓸지(0~1+). 높을수록 이웃과
// 멀어지기 어려워져서(=쉽게 안 찢어져서) 눌린 지점 하나만 뚝 떨어져 사라지는 대신, 주변까지
// 같이 끌려오며 부드럽게 접히는 느낌이 난다.
const NEIGHBOR_COUPLING_SCALE = 0.7;

function smoothStep01(t: number) {
  const c = Phaser.Math.Clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Phaser Mesh(정점 그리드) 기반 2D soft body.
 *
 * 말랑이 몸통 텍스처를 cols x rows 격자로 잘게 쪼갠 뒤, 격자점마다 "원래 위치로 돌아가려는
 * 스프링 + 감쇠 + 누르는 힘 + 부피 보존"을 적용해서 손가락으로 누르면 그 지점이 눌리고,
 * 손을 떼면 출렁이며 복원되는 느낌을 만든다. Unity 프로토타입(MalangSoftBodyController)과
 * 같은 설계를 2D 텍스처 워핑에 맞게 이식한 것.
 *
 * 구현 메모: Phaser의 Mesh GameObject는 addVertices()에 인덱스 배열을 넘겨도 내부적으로는
 * 인덱스가 참조되는 횟수만큼 새로운 Vertex 인스턴스를 만든다(그리드 모서리를 공유하는
 * 삼각형끼리 같은 Vertex 객체를 재사용하지 않는다). 그래서 이 클래스는 "논리적 격자점" 하나당
 * 실제로 몇 개의 중복 Vertex 인스턴스가 생성됐는지 직접 추적해뒀다가(duplicatesByPoint),
 * 매 프레임 그 중복 인스턴스 전부에 같은 위치를 써 넣어서 이음매가 갈라지지 않게 한다.
 *
 * WebGL 렌더러가 없으면(Phaser Mesh는 Canvas 렌더러를 지원하지 않는다) 일반 Image로 자동
 * 폴백한다 — 이 경우 정점 변형은 적용되지 않고 기존과 동일한 정적 이미지로만 보인다.
 */
export class MalangSoftBodyMesh {
  readonly gameObject: Phaser.GameObjects.Mesh | Phaser.GameObjects.Image;
  readonly supportsDeformation: boolean;

  profile: MalangSoftBodyProfile;

  private readonly cols: number;
  private readonly rows: number;
  private readonly originY: number;

  private points: GridPoint[] = [];
  private duplicatesByPoint: Phaser.Geom.Mesh.Vertex[][] = [];
  private activePresses: ActivePress[] = [];

  private centroidOX = 0;
  private centroidOY = 0;
  private originalAvgRadius = 0;
  private minOY = 0;
  private maxOY = 0;

  // 전체 격자점 변위의 평균. "몸 전체가 어느 쪽으로 밀리고 있는지"를 얼굴 등 다른 파츠가 따라가는 데 쓴다.
  private netDispX = 0;
  private netDispY = 0;

  private readonly tempMatrix = new Phaser.GameObjects.Components.TransformMatrix();

  constructor(
    scene: Phaser.Scene,
    textureKey: string,
    profile: MalangSoftBodyProfile,
    options?: { cols?: number; rows?: number; originY?: number }
  ) {
    this.profile = profile;
    // 그리드가 거칠수록(=삼각형이 클수록) 살짝만 눌러도 테두리/음영처럼 색이 진한 텍스처 부분이
    // 넓은 삼각형에 걸쳐 크게 늘어나(smear) 보기 흉하게 뭉개진다. 촘촘한 그리드로 늘어남을 잘게 나눈다.
    this.cols = options?.cols ?? 12;
    this.rows = options?.rows ?? 15;
    this.originY = options?.originY ?? 0.64;

    const supportsMesh = scene.sys.game.renderer?.type === Phaser.WEBGL;
    this.supportsDeformation = supportsMesh;

    if (!supportsMesh) {
      // Canvas 폴백: Mesh 대신 일반 Image를 써서 최소한 기존과 동일하게 보이게 한다.
      this.gameObject = scene.add.image(0, 0, textureKey).setOrigin(0.5, this.originY);
      return;
    }

    const frame = scene.textures.get(textureKey).get();
    const width = frame.width;
    const height = frame.height;

    const { positions, uvs, indices } = this.buildGrid(width, height);
    this.linkNeighbors();

    const mesh = scene.add.mesh(0, 0, textureKey, undefined, positions, uvs, indices);
    mesh.hideCCW = false;
    mesh.setOrtho(mesh.width, mesh.height);
    // Mesh는 기본적으로 자신의 modelPosition/modelRotation/modelScale이 바뀔 때만 정점을 다시
    // 투영한다(preUpdate의 dirty-cache 검사). 우리는 매 프레임 vertex.x/y를 직접 바꾸는데
    // 그건 이 dirty 체크 대상이 아니므로, ignoreDirtyCache를 켜서 항상 다시 투영하게 한다.
    mesh.ignoreDirtyCache = true;
    this.gameObject = mesh;

    // 방금 만든 mesh는 새 것이므로 mesh.vertices 전체가 곧 이번에 addVertices()가 생성한 결과다.
    this.duplicatesByPoint = Array.from({ length: this.points.length }, () => [] as Phaser.Geom.Mesh.Vertex[]);
    indices.forEach((logicalIndex, k) => {
      this.duplicatesByPoint[logicalIndex].push(mesh.vertices[k]);
    });

    let sx = 0;
    let sy = 0;
    let minOY = Infinity;
    let maxOY = -Infinity;
    for (const p of this.points) {
      sx += p.ox;
      sy += p.oy;
      if (p.oy < minOY) minOY = p.oy;
      if (p.oy > maxOY) maxOY = p.oy;
    }
    this.centroidOX = sx / this.points.length;
    this.centroidOY = sy / this.points.length;
    this.minOY = minOY;
    this.maxOY = maxOY;

    let radiusSum = 0;
    for (const p of this.points) {
      radiusSum += Math.hypot(p.ox - this.centroidOX, p.oy - this.centroidOY);
    }
    this.originalAvgRadius = radiusSum / this.points.length;
  }

  /** cols x rows 격자의 논리 정점(positions/uvs)과 공유-인덱스 삼각형 목록을 만든다. */
  private buildGrid(width: number, height: number) {
    const cols = this.cols;
    const rows = this.rows;
    const positions: number[] = [];
    const uvs: number[] = [];

    for (let iy = 0; iy <= rows; iy++) {
      const v = iy / rows;
      // 원본 Image가 쓰던 origin(0.5, originY)과 동일한 기준점을 갖도록,
      // v=0(텍스처 맨 위)이 +originY*height, v=1(맨 아래)이 -(1-originY)*height에 오도록 배치.
      const meshY = (this.originY - v) * height;
      for (let ix = 0; ix <= cols; ix++) {
        const u = ix / cols;
        const meshX = (u - 0.5) * width;
        positions.push(meshX, meshY);
        uvs.push(u, v);
        this.points.push({ ox: meshX, oy: meshY, x: meshX, y: meshY, vx: 0, vy: 0, neighbors: [] });
      }
    }

    const indices: number[] = [];
    const stride = cols + 1;
    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const i00 = iy * stride + ix;
        const i10 = iy * stride + ix + 1;
        const i01 = (iy + 1) * stride + ix;
        const i11 = (iy + 1) * stride + ix + 1;
        // 두 개의 삼각형으로 한 칸을 채운다.
        indices.push(i00, i01, i10, i10, i01, i11);
      }
    }

    return { positions, uvs, indices };
  }

  /** 각 격자점에 상하좌우 + 대각선 이웃(최대 8개)과 그 휴지 거리(restLen)를 연결해둔다. */
  private linkNeighbors() {
    const cols = this.cols;
    const rows = this.rows;
    const stride = cols + 1;

    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const idx = iy * stride + ix;
        const p = this.points[idx];
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = ix + dx;
            const ny = iy + dy;
            if (nx < 0 || nx > cols || ny < 0 || ny > rows) continue;
            const nIdx = ny * stride + nx;
            const other = this.points[nIdx];
            const restLen = Math.hypot(other.ox - p.ox, other.oy - p.oy);
            p.neighbors.push({ index: nIdx, restLen });
          }
        }
      }
    }
  }

  /**
   * 월드 좌표의 한 지점을 이번 프레임 동안 누른다. 지속적으로 누르려면(드래그, 충돌 지속 등)
   * 매 프레임 다시 호출해야 한다 — 한 번만 호출하면 다음 update()에서 소모되고 사라진다.
   */
  applyPressFromWorld(worldX: number, worldY: number, radiusOverride?: number, strengthOverride?: number) {
    if (!this.supportsDeformation) return;

    const mesh = this.gameObject as Phaser.GameObjects.Mesh;
    mesh.getWorldTransformMatrix(this.tempMatrix);
    const local = this.tempMatrix.applyInverse(worldX, worldY);

    this.activePresses.push({
      localX: local.x,
      localY: local.y,
      radius: radiusOverride ?? this.profile.pressRadius,
      strength: strengthOverride ?? this.profile.pressStrength
    });
  }

  /** 격자점 변위의 평균 벡터(그리드 로컬 픽셀 단위). 몸이 눌려서 전체적으로 쏠리는 방향/양을 나타낸다. */
  getNetDisplacement(): { x: number; y: number } {
    return { x: this.netDispX, y: this.netDispY };
  }

  /**
   * 바닥에 착지하는 순간(호핑 착지, 드래그 후 드롭 등) 한 번 호출해서 몸통 아랫부분을
   * 눌러 앉히고 옆으로 퍼지게 만드는 충격 펄스. strengthMultiplier로 충격 세기를 조절한다.
   */
  applyFloorPulse(strengthMultiplier = 1) {
    if (!this.supportsDeformation) return;

    const profile = this.profile;
    const threshold = this.minOY + (this.maxOY - this.minOY) * 0.25;
    const pushDown = profile.pressStrength * 0.6 * strengthMultiplier;

    for (const p of this.points) {
      if (p.oy > threshold) continue;
      const outward = p.ox - this.centroidOX;
      const outwardDir = outward === 0 ? 0 : Math.sign(outward);
      p.vy -= pushDown;
      p.vx += outwardDir * pushDown * profile.squashAmount * 0.4;
      if (profile.bounce > 0.01) {
        p.vy += pushDown * profile.bounce;
      }
    }
  }

  /** 매 프레임 물리를 적분하고, 결과를 실제 Mesh 정점에 반영한다. dt는 초 단위. */
  update(dt: number) {
    if (!this.supportsDeformation) {
      this.activePresses.length = 0;
      return;
    }

    const profile = this.profile;
    const invWeight = 1 / Math.max(0.05, profile.weight);
    // jiggleStrength가 높을수록 실질 감쇠를 낮춰서 복원 시 더 크게/오래 출렁이게 만든다.
    const effectiveDamping = profile.damping / (1 + profile.jiggleStrength);
    const neighborStiffness = profile.stiffness * NEIGHBOR_COUPLING_SCALE;

    // 전체 부피 보존 기준값: 고정된 중심점 대비 평균 반지름이 원래보다 줄었는지(눌렸는지) 계산.
    let radiusSum = 0;
    for (const p of this.points) {
      radiusSum += Math.hypot(p.x - this.centroidOX, p.y - this.centroidOY);
    }
    const currentAvgRadius = radiusSum / this.points.length;
    const volumeError = this.originalAvgRadius - currentAvgRadius;

    const presses = this.activePresses;
    let sumDispX = 0;
    let sumDispY = 0;

    for (const p of this.points) {
      // ---- 이 격자점 근처에 눌리는 힘이 있는지, 얼마나 센지(falloff) 계산 ----
      let maxFalloff = 0;
      let pressForceX = 0;
      let pressForceY = 0;
      for (const press of presses) {
        const radius = press.radius * Phaser.Math.Linear(1, 1.6, profile.surfaceSoftness);
        const dx = p.ox - press.localX;
        const dy = p.oy - press.localY;
        const dist = Math.hypot(dx, dy);
        if (dist < radius) {
          const t = dist / Math.max(0.0001, radius);
          const falloff = 1 - smoothStep01(t);
          if (falloff > maxFalloff) maxFalloff = falloff;
          // 표면을 누른 지점 쪽으로 끌어당겨서 손가락을 따라 들어가는 느낌을 낸다.
          const dirX = dist > 0.001 ? -dx / dist : 0;
          const dirY = dist > 0.001 ? -dy / dist : 0;
          pressForceX += dirX * press.strength * falloff;
          pressForceY += dirY * press.strength * falloff;
        }
      }

      const dispX = p.x - p.ox;
      const dispY = p.y - p.oy;
      sumDispX += dispX;
      sumDispY += dispY;

      // ---- 정지 상태 최적화: 눌리는 힘도 없고 이미 거의 정지했으면 건너뛴다 ----
      const settled = dispX * dispX + dispY * dispY < SLEEP_EPS_SQ && p.vx * p.vx + p.vy * p.vy < SLEEP_EPS_SQ;
      if (settled && maxFalloff <= 0 && Math.abs(volumeError) < 0.05) {
        continue;
      }

      // ---- 복원 스프링: surfaceSoftness가 높을수록 눌린 지점의 저항이 약해져 더 깊이 들어감 ----
      const localStiffness = profile.stiffness * Phaser.Math.Linear(1, 1 - 0.6 * profile.surfaceSoftness, maxFalloff);
      const restoreForceX = -dispX * localStiffness * profile.restoreSpeed;
      const restoreForceY = -dispY * localStiffness * profile.restoreSpeed;

      // ---- 감쇠 ----
      const dampingForceX = -p.vx * effectiveDamping;
      const dampingForceY = -p.vy * effectiveDamping;

      // ---- 부피 보존: 눌린 지점 바로 아래에서는 거의 작동하지 않고(1-maxFalloff), 나머지 부위가 바깥으로 부풀어 오름 ----
      const radialX = p.ox - this.centroidOX;
      const radialY = p.oy - this.centroidOY;
      const radialLen = Math.hypot(radialX, radialY);
      let volumeForceX = 0;
      let volumeForceY = 0;
      if (radialLen > 0.001) {
        const scale = (volumeError * profile.volumePreservation * VOLUME_FORCE_SCALE * (1 - maxFalloff)) / radialLen;
        volumeForceX = radialX * scale;
        volumeForceY = radialY * scale;
      }

      // ---- 이웃 구조 스프링: 이웃과의 현재 거리가 원래 거리(restLen)에서 벗어난 만큼 서로 당기거나
      // 밀어내서, 한 점만 확 눌려 이웃과 떨어진 채 찢어지듯 사라지지 않고 여러 점이 같이 접히게 한다 ----
      let neighborForceX = 0;
      let neighborForceY = 0;
      for (const nb of p.neighbors) {
        const other = this.points[nb.index];
        const ndx = other.x - p.x;
        const ndy = other.y - p.y;
        const ndist = Math.hypot(ndx, ndy);
        if (ndist < 0.0001) continue;
        const stretch = ndist - nb.restLen;
        neighborForceX += (ndx / ndist) * stretch * neighborStiffness;
        neighborForceY += (ndy / ndist) * stretch * neighborStiffness;
      }

      // ---- 힘 합산 -> 가속도 -> 속도 -> 위치 (semi-implicit Euler) ----
      const totalForceX = restoreForceX + dampingForceX + pressForceX + volumeForceX + neighborForceX;
      const totalForceY = restoreForceY + dampingForceY + pressForceY + volumeForceY + neighborForceY;

      p.vx += totalForceX * invWeight * dt;
      p.vy += totalForceY * invWeight * dt;

      let newX = p.x + p.vx * dt;
      let newY = p.y + p.vy * dt;

      // ---- 최대 변형 제한 (실루엣 붕괴 방지) ----
      let ndx = newX - p.ox;
      let ndy = newY - p.oy;
      const ndist = Math.hypot(ndx, ndy);
      if (ndist > profile.maxDeformation) {
        const k = profile.maxDeformation / ndist;
        ndx *= k;
        ndy *= k;
        newX = p.ox + ndx;
        newY = p.oy + ndy;
        // 한계에 부딪힌 방향으로 더 밀어붙이지 않도록 그 방향의 속도 성분을 흡수한다.
        const dirX = ndx / profile.maxDeformation;
        const dirY = ndy / profile.maxDeformation;
        const vAlong = p.vx * dirX + p.vy * dirY;
        if (vAlong > 0) {
          p.vx -= vAlong * dirX;
          p.vy -= vAlong * dirY;
        }
      }

      p.x = newX;
      p.y = newY;
    }

    this.netDispX = sumDispX / this.points.length;
    this.netDispY = sumDispY / this.points.length;

    this.syncVertices();
    this.activePresses = [];
  }

  private syncVertices() {
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      const dups = this.duplicatesByPoint[i];
      for (const v of dups) {
        v.x = p.x;
        v.y = p.y;
      }
    }
  }

  /** breed 진화 등으로 몸통 텍스처가 바뀔 때 호출. 같은 격자/UV를 재사용하므로 재생성이 필요 없다. */
  setTexture(textureKey: string) {
    (this.gameObject as Phaser.GameObjects.Mesh | Phaser.GameObjects.Image).setTexture(textureKey);
  }
}
