import * as THREE from "three";
import type { MalangGeometryBuild } from "./buildMalangGeometry";
import type { PlushParts } from "./plushParts";

/**
 * 캐릭터별 전용 3D 모델 — 달토끼 / 곰돌이 / 야옹이 (v6 재설계).
 *
 * 기준 시안: workspace/mallangkong-3d-illustration-design/design-board-v1.png
 * (매끈한 3D 일러스트, 사용자가 이 시안대로 게임에 옮기라고 승인)
 *
 * v5의 실패: 머리 공 + 몸통 공을 쌓은 눈사람 구조라 목이 잘록하게 끊기고
 * 파츠가 전부 작았다. v6는 종마다 전용 라테(lathe) 프로필 하나로
 * 머리-몸이 이어진 배 모양 실루엣을 빚는다. 목 경계가 없고, 볼이 넓으며,
 * 아래로 갈수록 통통해진다. 종별 프로필은 서로 재활용하지 않는다.
 *
 *  - 달토끼: 넓은 볼 + 목도리 아래 통통한 배, 머리 높이급으로 길고 넓은 귀
 *    (안쪽 분홍이 큼), 또렷한 금색 초승달(뿔 위로), 몸을 감는 두껍고 납작한
 *    니트 목도리 + 자연스럽게 떨어지는 꼬리.
 *  - 곰돌이: 한 덩어리 배 모양 몸, 큰 둥근 귀, 크고 둥근 크림 주둥이 +
 *    벌린 D자 입 + 혀, 옆으로 나온 팔. 머리 위 아무것도 없음.
 *  - 야옹이: 넓은 볼 + 살찌지 않은 배, 크고 뾰족한 귀(캐릭터 왼쪽 검은
 *    반점이 정수리까지), 크고 둥글고 또렷한 눈(게슴츠레 금지), 한쪽 앞발을
 *    배 앞에 든 포즈, 가늘게 몸 뒤에서 살짝 나오는 꼬리(검은 끝).
 *
 * 재질은 소프트 비닐/찰흙 광택: 낮은 거칠기 + 클리어코트 + 따뜻한 음영을
 * 정점 컬러에 구워 평평한 무광 플라스틱처럼 보이지 않게 한다.
 * 파츠는 표면 앵커 + 몸 변형 비율 공유(applyPlushDeformation)로 따라가며,
 * 베이스를 몸 안에 묻어 눌림/당김 때 따로 놀거나 몸을 뚫지 않는다.
 */

export type DedicatedKind = "bunny" | "bear" | "cat";

export interface DedicatedModel {
  body: MalangGeometryBuild;
  parts: PlushParts;
  setExpression: (press: number, pull: number) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (v: number, lo: number, hi: number) => THREE.MathUtils.smoothstep(v, lo, hi);

/** 소프트 비닐/찰흙: 부드러운 하이라이트가 도는 광택. */
function vinyl(color: string, sheenColor: string, roughness = 0.4): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.38,
    sheen: 0.35,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(sheenColor)
  });
}

/* ------------------------------------------------------------------ */
/* 몸통: 종별 전용 라테 프로필 (머리-몸 한 덩어리)                      */
/* ------------------------------------------------------------------ */

/**
 * 프로필 제어점 [y, 반지름] — 위(정수리)에서 아래(바닥) 순서.
 * 볼이 가장 넓고, 목 자리에서 끊기지 않으며, 배가 다시 통통해지고,
 * 바닥은 앉은 듯 납작하게 마무리된다.
 */
const BODY_PROFILES: Record<DedicatedKind, Array<[number, number]>> = {
  bunny: [
    [1.52, 0.0], [1.46, 0.34], [1.34, 0.58], [1.16, 0.79], [0.94, 0.95],
    [0.66, 1.06], [0.36, 1.12], [0.08, 1.07], [-0.18, 0.99], [-0.45, 0.97],
    [-0.75, 1.0], [-1.02, 0.99], [-1.24, 0.9], [-1.4, 0.72], [-1.49, 0.44],
    [-1.52, 0.0]
  ],
  bear: [
    [1.53, 0.00], [1.47, 0.42], [1.35, 0.70], [1.16, 0.93], [0.89, 1.09],
    [0.57, 1.20], [0.17, 1.26], [-0.22, 1.28], [-0.60, 1.26], [-0.94, 1.20],
    [-1.20, 1.07], [-1.40, 0.88], [-1.53, 0.62], [-1.59, 0.31], [-1.61, 0.00]
  ],
  cat: [
    [1.49, 0.00], [1.44, 0.39], [1.32, 0.66], [1.13, 0.89], [0.90, 1.07],
    [0.61, 1.18], [0.29, 1.24], [0.00, 1.19], [-0.29, 1.11], [-0.58, 1.10],
    [-0.86, 1.12], [-1.09, 1.06], [-1.28, 0.92], [-1.43, 0.70], [-1.50, 0.41],
    [-1.52, 0.00]
  ]
};

/** 앞뒤 깊이 비율 (타원 단면). */
const DEPTH_SCALE = 0.88;

/** 프로필 반지름 r(y) — Catmull-Rom 보간, 구간 밖으로 튀지 않게 클램프. */
function radiusAt(kind: DedicatedKind, y: number): number {
  const pts = BODY_PROFILES[kind];
  if (y >= pts[0][0]) return pts[0][1];
  if (y <= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  let i = 0;
  while (i < pts.length - 2 && pts[i + 1][0] > y) i += 1;
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p0 = pts[Math.max(0, i - 1)];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];
  const t = (p1[0] - y) / Math.max(1e-6, p1[0] - p2[0]);
  // y 간격이 일정하지 않으므로 기울기를 dy로 나눠 정규화한다.
  const m1 = ((p0[1] - p2[1]) / Math.max(1e-6, p0[0] - p2[0])) * (p1[0] - p2[0]);
  const m2 = ((p1[1] - p3[1]) / Math.max(1e-6, p1[0] - p3[0])) * (p1[0] - p2[0]);
  const t2 = t * t;
  const t3 = t2 * t;
  const r =
    (2 * t3 - 3 * t2 + 1) * p1[1] +
    (t3 - 2 * t2 + t) * -m1 +
    (-2 * t3 + 3 * t2) * p2[1] +
    (t3 - t2) * -m2;
  return clamp(r, Math.min(p1[1], p2[1]) - 0.02, Math.max(p1[1], p2[1]) + 0.02);
}

/** 몸 표면의 앞쪽 z (주어진 x, y에서). 앵커를 표면에 정확히 얹는 데 쓴다. */
function surfaceZ(kind: DedicatedKind, x: number, y: number): number {
  const r = radiusAt(kind, y);
  return DEPTH_SCALE * Math.sqrt(Math.max(0, r * r - x * x));
}

const BODY_COLORS: Record<DedicatedKind, { hi: string; mid: string; shade: string; belly: string }> = {
  bunny: { hi: "#fffefb", mid: "#fef7ea", shade: "#f4e3c8", belly: "#fffdf6" },
  bear: { hi: "#f6cd97", mid: "#e8ab66", shade: "#c98a4e", belly: "#f4cb96" },
  cat: { hi: "#fffefb", mid: "#fef6e8", shade: "#f2e0c2", belly: "#fffdf6" }
};

function buildBody(kind: DedicatedKind): MalangGeometryBuild {
  const pts = BODY_PROFILES[kind];
  const yTop = pts[0][0];
  const yBottom = pts[pts.length - 1][0];
  const rows = 92;
  const radial = 92;

  // 행 샘플: 제어점 구간마다 균일하게 나눠 곡률이 큰 곳에 정점을 모은다.
  const rowY: number[] = [];
  const rowR: number[] = [];
  const perSegment = Math.max(3, Math.round(rows / (pts.length - 1)));
  for (let s = 0; s < pts.length - 1; s += 1) {
    for (let k = s === 0 ? 0 : 1; k <= perSegment; k += 1) {
      const y = pts[s][0] + (pts[s + 1][0] - pts[s][0]) * (k / perSegment);
      rowY.push(y);
      rowR.push(Math.max(0, radiusAt(kind, y)));
    }
  }
  const rowCount = rowY.length;
  // 첫/마지막 행은 극점(단일 정점), 나머지는 링.
  const vertexCount = 2 + (rowCount - 2) * radial;
  const position = new Float32Array(vertexCount * 3);
  const uv = new Float32Array(vertexCount * 2);
  const setVertex = (index: number, x: number, y: number, z: number, u: number, v: number) => {
    position[index * 3] = x;
    position[index * 3 + 1] = y;
    position[index * 3 + 2] = z;
    uv[index * 2] = u;
    uv[index * 2 + 1] = v;
  };
  setVertex(0, 0, yTop, 0, 0.5, 1);
  for (let row = 1; row < rowCount - 1; row += 1) {
    const y = rowY[row];
    const r = rowR[row];
    const v = (y - yBottom) / (yTop - yBottom);
    for (let j = 0; j < radial; j += 1) {
      const theta = (j / radial) * Math.PI * 2;
      // theta=0이 정면(+z). 이음매는 뒤쪽에 둔다.
      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r * DEPTH_SCALE;
      setVertex(1 + (row - 1) * radial + j, x, y, z, j / radial, v);
    }
  }
  setVertex(vertexCount - 1, 0, yBottom, 0, 0.5, 0);

  const index: number[] = [];
  const ringStart = (row: number) => 1 + (row - 1) * radial;
  for (let j = 0; j < radial; j += 1) {
    index.push(0, ringStart(1) + ((j + 1) % radial), ringStart(1) + j);
  }
  for (let row = 1; row < rowCount - 2; row += 1) {
    const a = ringStart(row);
    const b = ringStart(row + 1);
    for (let j = 0; j < radial; j += 1) {
      const j1 = (j + 1) % radial;
      index.push(a + j, b + j1, b + j, a + j, a + j1, b + j1);
    }
  }
  const lastRing = ringStart(rowCount - 2);
  for (let j = 0; j < radial; j += 1) {
    index.push(vertexCount - 1, lastRing + j, lastRing + ((j + 1) % radial));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  // 따뜻한 음영을 정점 컬러에 굽는다: 왼쪽 위 하이라이트, 옆/아래 따뜻한
  // 그림자, 배의 밝은 패치, 바닥 쪽 접지 음영.
  const colors = BODY_COLORS[kind];
  const hi = new THREE.Color(colors.hi);
  const mid = new THREE.Color(colors.mid);
  const shade = new THREE.Color(colors.shade);
  const belly = new THREE.Color(colors.belly);
  const capBlack = new THREE.Color("#3a3431");
  const lightDir = new THREE.Vector3(-0.38, 0.42, 0.82).normalize();
  const normalAttr = geometry.attributes.normal;
  const color = new Float32Array(vertexCount * 3);
  const c = new THREE.Color();
  for (let i = 0; i < vertexCount; i += 1) {
    const x = position[i * 3];
    const y = position[i * 3 + 1];
    const z = position[i * 3 + 2];
    const nx = normalAttr.getX(i);
    const ny = normalAttr.getY(i);
    const nz = normalAttr.getZ(i);
    const ndl = clamp(nx * lightDir.x + ny * lightDir.y + nz * lightDir.z, -1, 1);
    const t = smooth((1 - ndl) / 2, 0.08, 1.0);
    if (t < 0.5) c.lerpColors(hi, mid, t / 0.5);
    else c.lerpColors(mid, shade, (t - 0.5) / 0.5);

    // 배 패치 (곰돌이는 옅게).
    const bellyDist = Math.hypot(x / (kind === "bunny" ? 0.6 : 0.72), (y + 0.84) / 0.56);
    const bellyMix = (1 - smooth(bellyDist, 0.65, 1.05)) * smooth(z, 0.15, 0.65);
    c.lerp(belly, bellyMix * (kind === "bear" ? 0.22 : 0.6));

    // 바닥 접지 음영: 아래쪽이 살짝 어두워져 떠 보이지 않는다.
    const ground = smooth(-y, 1.05, 1.52) * 0.1;
    c.multiplyScalar((kind === "bear" ? 1.06 : 1.36) * (1 - ground));

    if (kind === "cat") {
      // 캐릭터 왼쪽(정면 기준 오른쪽) 귀에서 정수리까지 번지는 검은 반점.
      // 경계를 또렷하게(시안의 쐐기 모양).
      const capDist = Math.hypot((x - 0.95) / 0.55, (y - 1.58) / 0.38, (z - 0.02) / 0.9);
      c.lerp(capBlack, 1 - smooth(capDist, 0.9, 1.0));
    }
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));

  const restPositions = Float32Array.from(position);
  const restNormals = Float32Array.from(geometry.attributes.normal.array as Float32Array);
  const edgePairs: number[] = [];
  const seen = new Set<string>();
  const addEdge = (a: number, b: number) => {
    const lo = Math.min(a, b);
    const hiE = Math.max(a, b);
    const key = lo + ":" + hiE;
    if (seen.has(key)) return;
    seen.add(key);
    edgePairs.push(lo, hiE);
  };
  for (let i = 0; i < index.length; i += 3) {
    addEdge(index[i], index[i + 1]);
    addEdge(index[i + 1], index[i + 2]);
    addEdge(index[i + 2], index[i]);
  }
  const edgeIndices = new Uint32Array(edgePairs);
  const edgeRestLengths = new Float32Array(edgePairs.length / 2);
  for (let e = 0; e < edgeRestLengths.length; e += 1) {
    const a = edgeIndices[e * 2] * 3;
    const b = edgeIndices[e * 2 + 1] * 3;
    edgeRestLengths[e] = Math.hypot(
      restPositions[b] - restPositions[a],
      restPositions[b + 1] - restPositions[a + 1],
      restPositions[b + 2] - restPositions[a + 2]
    );
  }
  const originalCenter = new THREE.Vector3();
  for (let i = 0; i < vertexCount; i += 1) {
    originalCenter.x += restPositions[i * 3];
    originalCenter.y += restPositions[i * 3 + 1];
    originalCenter.z += restPositions[i * 3 + 2];
  }
  originalCenter.divideScalar(vertexCount);
  let radiusSum = 0;
  for (let i = 0; i < vertexCount; i += 1) {
    radiusSum += Math.hypot(
      restPositions[i * 3] - originalCenter.x,
      restPositions[i * 3 + 1] - originalCenter.y,
      restPositions[i * 3 + 2] - originalCenter.z
    );
  }
  return {
    geometry,
    restPositions,
    restNormals,
    edgeIndices,
    edgeRestLengths,
    originalCenter,
    originalAvgRadius: radiusSum / vertexCount,
    vertexCount
  };
}

/* ------------------------------------------------------------------ */
/* 얼굴                                                                */
/* ------------------------------------------------------------------ */

function arcTube(points: THREE.Vector3[], radius: number, material: THREE.Material, geometries: THREE.BufferGeometry[]): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 28, radius, 10, false);
  geometries.push(geometry);
  return new THREE.Mesh(geometry, material);
}

/** 얼굴 로컬 좌표에서 몸 표면이 뒤로 물러나는 깊이 (볼 곡률). */
function faceDrop(kind: DedicatedKind, faceY: number, x: number): number {
  return surfaceZ(kind, 0, faceY) - surfaceZ(kind, x, faceY);
}

/** 시안의 ∩ 감은 눈. 바깥 끝이 살짝 처지고, 볼 곡률을 따라 휜다. */
function closedEye(
  kind: DedicatedKind, faceY: number, side: number,
  material: THREE.Material, geometries: THREE.BufferGeometry[]
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i += 1) {
    const a = Math.PI * (i / 12);
    const localX = Math.cos(a) * 0.175;
    const x = side * (kind === "bunny" ? 0.45 : 0.53) + localX;
    pts.push(new THREE.Vector3(
      x,
      Math.sin(a) * 0.115 - Math.max(0, side * localX) * 0.16,
      -faceDrop(kind, faceY, x) + 0.018
    ));
  }
  return arcTube(pts, 0.027, material, geometries);
}

let blushTexture: THREE.CanvasTexture | null = null;
function getBlushTexture(): THREE.CanvasTexture {
  if (blushTexture) return blushTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, "rgba(247,138,150,0.95)");
    grad.addColorStop(0.45, "rgba(247,150,160,0.55)");
    grad.addColorStop(1, "rgba(247,150,160,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  blushTexture = new THREE.CanvasTexture(canvas);
  blushTexture.colorSpace = THREE.SRGBColorSpace;
  return blushTexture;
}

interface FaceRig {
  group: THREE.Group;
  openEyes: THREE.Group | null;
  closedEyes: THREE.Group;
  squeezeEyes: THREE.Group;
  mouth: THREE.Group;
}

/** 얼굴 중심 높이 (몸 로컬). */
const FACE_Y: Record<DedicatedKind, number> = { bunny: 0.52, bear: 0.48, cat: 0.57 };

function buildFace(kind: DedicatedKind, geometries: THREE.BufferGeometry[], materials: THREE.Material[]): FaceRig {
  const faceY = FACE_Y[kind];
  const darkM = vinyl("#4a3226", "#6b4a38", 0.38);
  const blushM = new THREE.MeshBasicMaterial({
    map: getBlushTexture(), transparent: true, depthWrite: false,
    opacity: kind === "bear" ? 0.8 : 0.75
  });
  materials.push(darkM, blushM);
  const group = new THREE.Group();
  const closedEyes = new THREE.Group();
  const squeezeEyes = new THREE.Group();
  const mouth = new THREE.Group();
  let openEyes: THREE.Group | null = null;

  // 크고 부드럽게 번지는 볼터치.
  const blushG = new THREE.PlaneGeometry(kind === "bear" ? 0.66 : 0.6, kind === "bear" ? 0.56 : 0.46);
  geometries.push(blushG);
  const blushX = kind === "bear" ? 0.82 : kind === "cat" ? 0.82 : 0.7;
  const blushY = kind === "bear" ? -0.2 : -0.24;
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(blushG, blushM);
    blush.position.set(side * blushX, blushY, -faceDrop(kind, faceY + blushY, side * blushX) + (kind === "bear" ? 0.1 : 0.05));
    blush.rotation.y = side * 0.62;
    blush.renderOrder = 2;
    group.add(blush);
  }

  if (kind === "cat") {
    // 크고 동그랗고 반짝이는 눈 (게슴츠레하지 않게).
    openEyes = new THREE.Group();
    const irisM = vinyl("#7a4a26", "#9a6538", 0.24);
    const pupilM = vinyl("#20140e", "#38261c", 0.2);
    const hiM = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    materials.push(irisM, pupilM, hiM);
    const irisG = new THREE.SphereGeometry(0.18, 40, 32);
    const pupilG = new THREE.SphereGeometry(0.098, 32, 24);
    const hiG = new THREE.SphereGeometry(0.049, 18, 14);
    const hi2G = new THREE.SphereGeometry(0.025, 14, 10);
    geometries.push(irisG, pupilG, hiG, hi2G);
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      const iris = new THREE.Mesh(irisG, irisM);
      iris.scale.set(0.95, 1.08, 0.5);
      const pupil = new THREE.Mesh(pupilG, pupilM);
      pupil.position.z = 0.054;
      pupil.scale.set(0.92, 1.05, 0.5);
      const hi = new THREE.Mesh(hiG, hiM);
      hi.position.set(-0.054, 0.066, 0.105);
      const hi2 = new THREE.Mesh(hi2G, hiM);
      hi2.position.set(0.06, -0.054, 0.105);
      const lidPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i += 1) {
        const a = Math.PI * (0.06 + 0.88 * (i / 12));
        lidPts.push(new THREE.Vector3(Math.cos(a) * 0.167, Math.sin(a) * 0.18, 0.045));
      }
      const lid = arcTube(lidPts, 0.016, darkM, geometries);
      eye.add(iris, pupil, hi, hi2, lid);
      eye.position.set(side * 0.5, 0.02, -faceDrop(kind, faceY, side * 0.5) + 0.01);
      eye.rotation.y = side * 0.34;
      openEyes.add(eye);
    }
    group.add(openEyes);
  }
  for (const side of [-1, 1]) {
    closedEyes.add(closedEye(kind, faceY, side, darkM, geometries));
    // >< 눈: 안쪽으로 꺾이는 두 획
    const cxEye = side * (kind === "bunny" ? 0.45 : 0.53);
    const outerX = cxEye + side * 0.17;
    const innerX = cxEye - side * 0.1;
    const zAt = (x: number) => -faceDrop(kind, faceY, x) + 0.018;
    squeezeEyes.add(arcTube([
      new THREE.Vector3(outerX, 0.1, zAt(outerX)),
      new THREE.Vector3(innerX, 0.0, zAt(innerX)),
      new THREE.Vector3(outerX, -0.1, zAt(outerX))
    ], 0.027, darkM, geometries));
  }
  // 야옹이 기본 눈은 ^^ (게슴츠레한 반쯤 감은 눈 금지 — 사용자 지정)
  closedEyes.visible = true;
  squeezeEyes.visible = false;
  if (openEyes) openEyes.visible = false;
  group.add(closedEyes);
  group.add(squeezeEyes);

  if (kind === "bear") {
    // 크고 둥근 크림 주둥이 + 벌린 D자 입 + 혀.
    const muzzleM = vinyl("#f8e5c4", "#fdeed6", 0.46);
    const noseM = vinyl("#5a3a2a", "#7a5240", 0.36);
    const mouthM = vinyl("#7a3b32", "#96504a", 0.46);
    const tongueM = vinyl("#f28c96", "#f7b3bc", 0.46);
    materials.push(muzzleM, noseM, mouthM, tongueM);
    const muzzleG = new THREE.SphereGeometry(0.43, 44, 34);
    const noseG = new THREE.SphereGeometry(0.09, 24, 18);
    const mouthShape = new THREE.Shape();
    mouthShape.moveTo(-0.23, 0);
    mouthShape.absarc(0, 0, 0.23, Math.PI, Math.PI * 2, false);
    mouthShape.lineTo(-0.23, 0);
    const mouthG = new THREE.ExtrudeGeometry(mouthShape, {
      depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3, curveSegments: 40
    });
    const tongueShape = new THREE.Shape();
    tongueShape.moveTo(-0.155, 0);
    tongueShape.absarc(0, 0, 0.155, Math.PI, Math.PI * 2, false);
    tongueShape.lineTo(-0.155, 0);
    const tongueG = new THREE.ExtrudeGeometry(tongueShape, {
      depth: 0.025, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.013, bevelSegments: 3, curveSegments: 36
    });
    geometries.push(muzzleG, noseG, mouthG, tongueG);
    const muzzle = new THREE.Mesh(muzzleG, muzzleM);
    muzzle.position.set(0, -0.4, -0.14);
    muzzle.scale.set(1.24, 1.04, 0.62);
    const nose = new THREE.Mesh(noseG, noseM);
    nose.position.set(0, -0.2, 0.1);
    nose.scale.set(1.35, 0.85, 0.72);
    const openMouth = new THREE.Mesh(mouthG, mouthM);
    openMouth.position.set(0, -0.4, 0.08);
    const tongue = new THREE.Mesh(tongueG, tongueM);
    tongue.position.set(0, -0.48, 0.12);
    mouth.add(muzzle, nose, openMouth, tongue);
  } else {
    const noseM = vinyl("#e88ba0", "#f4b3c2", 0.4);
    materials.push(noseM);
    const noseG = new THREE.SphereGeometry(0.048, 22, 18);
    geometries.push(noseG);
    const nose = new THREE.Mesh(noseG, noseM);
    nose.position.set(0, -0.2, 0.02);
    nose.scale.set(1.4, 0.8, 0.72);
    mouth.add(nose);
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i += 1) {
        const a = Math.PI + Math.PI * (i / 10);
        pts.push(new THREE.Vector3(side * 0.072 + Math.cos(a) * 0.072, -0.26 + Math.sin(a) * 0.056, 0.015));
      }
      mouth.add(arcTube(pts, 0.016, darkM, geometries));
    }
    if (kind === "cat") {
      const whiskerM = new THREE.MeshPhysicalMaterial({ color: "#d8c2a8", roughness: 0.7, transparent: true, opacity: 0.6 });
      materials.push(whiskerM);
      for (const side of [-1, 1]) {
        for (let r = 0; r < 3; r += 1) {
          const y = -0.16 - r * 0.07;
          const pts = [
            new THREE.Vector3(side * 0.74, y, -faceDrop(kind, faceY + y, side * 0.74) + 0.02),
            new THREE.Vector3(side * 1.04, y + 0.015 - r * 0.02, -faceDrop(kind, faceY + y, side * 1.04) - 0.02),
            new THREE.Vector3(side * 1.44, y + 0.01 - r * 0.045, -faceDrop(kind, faceY + y, side * 1.24) - 0.12)
          ];
          mouth.add(arcTube(pts, 0.008, whiskerM, geometries));
        }
      }
    }
  }
  group.add(mouth);
  return { group, openEyes, closedEyes, squeezeEyes, mouth };
}

/* ------------------------------------------------------------------ */
/* 귀·팔·발·꼬리·목도리                                                */
/* ------------------------------------------------------------------ */

/** 끝이 좁아지는 타원체 (토끼 귀·팔). */
function taperedEllipsoid(
  rx: number, ry: number, rz: number,
  taperTop: number, taperBottom: number
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 48, 36);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const ny = pos.getY(i);
    const topT = smooth(ny, 0.1, 1);
    const bottomT = smooth(-ny, 0.3, 1);
    const widthScale = (1 - taperTop * topT) * (1 - taperBottom * bottomT);
    pos.setXYZ(i, pos.getX(i) * rx * widthScale, ny * ry, pos.getZ(i) * rz * widthScale);
  }
  g.computeVertexNormals();
  return g;
}

/** 반지름이 변하는 튜브 (야옹이 꼬리). 곡선 구간 [tStart, tEnd]만 만든다. */
function taperedTube(
  curve: THREE.CatmullRomCurve3,
  tStart: number,
  tEnd: number,
  radiusAt: (t: number) => number,
  segments = 44,
  radialSegments = 20
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= segments; i += 1) {
    const t = tStart + (tEnd - tStart) * (i / segments);
    curve.getPointAt(t, point);
    curve.getTangentAt(t, tangent);
    normal.crossVectors(up, tangent);
    if (normal.lengthSq() < 1e-6) normal.set(1, 0, 0);
    normal.normalize();
    binormal.crossVectors(tangent, normal).normalize();
    const radius = radiusAt(t);
    for (let j = 0; j <= radialSegments; j += 1) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const ox = Math.cos(phi) * radius;
      const oy = Math.sin(phi) * radius;
      positions.push(
        point.x + normal.x * ox + binormal.x * oy,
        point.y + normal.y * ox + binormal.y * oy,
        point.z + normal.z * ox + binormal.z * oy
      );
      uvs.push(t, j / radialSegments);
    }
  }
  const stride = radialSegments + 1;
  for (let i = 0; i < segments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function rememberBase(object: THREE.Group) {
  object.userData.baseScale = object.scale.clone();
  object.userData.baseQuaternion = object.quaternion.clone();
}

/**
 * 달토끼 목도리: 몸 프로필을 따라 감는 두껍고 납작한 니트 띠.
 * 토러스 링이 아니라 몸 반지름 + 여유분으로 띠 단면을 빚어 몸에 붙이고,
 * 세로 골지(rib)를 정점 컬러로 넣어 니트 질감을 낸다. 앞쪽이 살짝 처진다.
 */
function buildScarf(geometries: THREE.BufferGeometry[], materials: THREE.Material[]): THREE.Group {
  const scarf = new THREE.Group();
  const base = new THREE.Color("#f4a89e");
  const ribDark = new THREE.Color("#e58f86");
  const ribLight = new THREE.Color("#fbc4b8");

  // 띠 단면: [y, 몸 반지름 대비 여유] — 위아래 끝은 몸에 묻히고 가운데가 도톰하다.
  const section: Array<[number, number]> = [
    [0.06, -0.04], [0.0, 0.04], [-0.1, 0.11], [-0.22, 0.135],
    [-0.34, 0.12], [-0.44, 0.06], [-0.5, -0.03]
  ];
  const radial = 128;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const c = new THREE.Color();
  for (let s = 0; s < section.length; s += 1) {
    const [y, pad] = section[s];
    const r = radiusAt("bunny", y) + pad;
    for (let j = 0; j <= radial; j += 1) {
      const theta = (j / radial) * Math.PI * 2;
      const x = Math.sin(theta) * r;
      const z = Math.cos(theta) * r * DEPTH_SCALE;
      // 앞쪽(+z)이 살짝 처지는 자연스러운 감김.
      const droop = -0.09 * Math.max(0, Math.cos(theta)) ** 1.5;
      positions.push(x, y + droop, z);
      const rib = 0.5 + 0.5 * Math.sin(theta * 44);
      c.lerpColors(ribDark, ribLight, rib * 0.35);
      c.lerp(base, 0.55);
      // 단면 위쪽은 밝게, 아래쪽은 그늘지게.
      c.multiplyScalar(1.04 - (s / (section.length - 1)) * 0.14);
      colors.push(c.r, c.g, c.b);
      uvs.push(j / radial, s / (section.length - 1));
    }
  }
  const stride = radial + 1;
  for (let s = 0; s < section.length - 1; s += 1) {
    for (let j = 0; j < radial; j += 1) {
      const a = s * stride + j;
      const b = (s + 1) * stride + j;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const bandG = new THREE.BufferGeometry();
  bandG.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bandG.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  bandG.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  bandG.setIndex(indices);
  bandG.computeVertexNormals();
  const bandM = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.72, metalness: 0,
    clearcoat: 0.12, clearcoatRoughness: 0.7,
    sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color("#ffd9d0"),
    side: THREE.DoubleSide
  });
  geometries.push(bandG);
  materials.push(bandM);
  scarf.add(new THREE.Mesh(bandG, bandM));

  // 꼬리 플랩: 배 곡률을 따라 휘어 떨어지는 도톰한 니트 조각.
  const fw = 0.19, fh = 0.34, fr = 0.13;
  const flapShape = new THREE.Shape();
  flapShape.moveTo(-fw + fr, fh);
  flapShape.lineTo(fw - fr, fh);
  flapShape.quadraticCurveTo(fw, fh, fw, fh - fr);
  flapShape.lineTo(fw, -fh + fr);
  flapShape.quadraticCurveTo(fw, -fh, fw - fr, -fh);
  flapShape.lineTo(-fw + fr, -fh);
  flapShape.quadraticCurveTo(-fw, -fh, -fw, -fh + fr);
  flapShape.lineTo(-fw, fh - fr);
  flapShape.quadraticCurveTo(-fw, fh, -fw + fr, fh);
  const tailG = new THREE.ExtrudeGeometry(flapShape, {
    depth: 0.05, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.055, bevelSegments: 6, curveSegments: 24
  });
  tailG.center();
  // 배를 감싸듯 좌우로 휘고, 아래로 갈수록 몸에서 살짝 떨어진다.
  const tailPos = tailG.attributes.position;
  const tailColors = new Float32Array(tailPos.count * 3);
  for (let i = 0; i < tailPos.count; i += 1) {
    const x = tailPos.getX(i);
    const y = tailPos.getY(i);
    tailPos.setZ(i, tailPos.getZ(i) - x * x * 1.15 + (fh - y) * 0.07);
    const rib = 0.5 + 0.5 * Math.sin(x * 52);
    c.lerpColors(ribDark, ribLight, rib * 0.5);
    c.lerp(base, 0.5);
    c.multiplyScalar(1.02 - ((fh - y) / (fh * 2)) * 0.1);
    tailColors[i * 3] = c.r;
    tailColors[i * 3 + 1] = c.g;
    tailColors[i * 3 + 2] = c.b;
  }
  tailG.setAttribute("color", new THREE.BufferAttribute(tailColors, 3));
  tailG.computeVertexNormals();
  geometries.push(tailG);
  const tail = new THREE.Mesh(tailG, bandM);
  tail.position.set(0.38, -0.74, surfaceZ("bunny", 0.38, -0.74) + 0.02);
  tail.rotation.set(0.12, 0.16, 0.1);
  scarf.add(tail);

  return scarf;
}

export function buildDedicatedModel(kind: DedicatedKind): DedicatedModel {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const anchors: PlushParts["anchors"] = [];
  const bodyLocal: THREE.Group[] = [];
  const ears: PlushParts["ears"] = [];
  const arms: THREE.Group[] = [];
  const feet: THREE.Group[] = [];

  const furColor = kind === "bear" ? "#e2a35f" : "#fffaf2";
  const furSheen = kind === "bear" ? "#f2cb9c" : "#ffe9dc";
  const furM = vinyl(furColor, furSheen, 0.42);
  if (kind !== "bear") furM.color.multiplyScalar(1.16);
  // 팔·발은 몸보다 한 톤 깊게 해 실루엣에서 읽히게 한다 (시안의 음영).
  const limbM = vinyl(kind === "bear" ? "#dc9a55" : "#fff6e8", furSheen, 0.44);
  if (kind !== "bear") limbM.color.multiplyScalar(1.14);
  const innerEarM = vinyl(kind === "bear" ? "#f6e2c0" : "#f7b7c6", "#ffd9e2", 0.46);
  materials.push(furM, limbM, innerEarM);

  const addAnchor = (object: THREE.Group, x: number, y: number, z: number, lift: number) => {
    rememberBase(object);
    anchors.push({ object, anchor: new THREE.Vector3(x, y, z), lift });
  };

  const face = buildFace(kind, geometries, materials);
  const faceY = FACE_Y[kind];
  addAnchor(face.group, 0, faceY, surfaceZ(kind, 0, faceY), 0.015);
  arms.push(face.group);

  if (kind === "bunny") {
    // 머리 높이급으로 길고 넓은 귀, 안쪽 분홍이 크다.
    const earG = taperedEllipsoid(0.34, 0.87, 0.16, 0.14, 0.4);
    earG.translate(0, 0.74, 0);
    const innerG = taperedEllipsoid(0.205, 0.68, 0.06, 0.14, 0.42);
    innerG.translate(0, 0.7, 0);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, 0.09, 0.115);
      ear.add(outer, inner);
      ear.rotation.z = -side * 0.1;
      ear.rotation.x = -0.04;
      addAnchor(ear, side * 0.4, 1.3, surfaceZ(kind, side * 0.4, 1.3) * 0.35, -0.24);
      ears.push({ object: ear, side });
    }
    // 초승달 — 이마의 또렷한 금색 마크, 뿔이 위를 향한다.
    const goldM = new THREE.MeshPhysicalMaterial({
      color: "#f2cf72", roughness: 0.3, metalness: 0.25,
      clearcoat: 0.5, clearcoatRoughness: 0.3,
      emissive: "#a97c22", emissiveIntensity: 0.38
    });
    materials.push(goldM);
    const crescentShape = new THREE.Shape();
    crescentShape.absarc(0, 0, 0.185, Math.PI * 0.34, Math.PI * 1.66, false);
    crescentShape.bezierCurveTo(-0.093, -0.102, -0.093, 0.102, Math.cos(Math.PI * 0.34) * 0.185, Math.sin(Math.PI * 0.34) * 0.185);
    const crescentG = new THREE.ExtrudeGeometry(crescentShape, {
      depth: 0.03, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.011, bevelSegments: 3, curveSegments: 44
    });
    crescentG.center();
    geometries.push(crescentG);
    const crescentGroup = new THREE.Group();
    const crescent = new THREE.Mesh(crescentG, goldM);
    crescent.rotation.z = 1.32;
    crescentGroup.add(crescent);
    crescentGroup.rotation.x = -0.34;
    addAnchor(crescentGroup, -0.07, 1.1, surfaceZ(kind, -0.07, 1.1), 0.02);
    arms.push(crescentGroup);

    // 목도리는 몸 로컬로 지어 몸 변형 비율을 그대로 공유한다 (붙은 채 따라감).
    bodyLocal.push(buildScarf(geometries, materials));
  }

  if (kind === "bear") {
    // 크고 둥근 귀, 안쪽 크림. 머리 위 아무것도 없음.
    const earG = new THREE.SphereGeometry(0.39, 40, 32);
    const innerG = new THREE.SphereGeometry(0.205, 32, 24);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      outer.scale.set(1, 1, 0.6);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, -0.015, 0.2);
      inner.scale.set(1.05, 1.05, 0.45);
      ear.add(outer, inner);
      ear.rotation.z = -side * 0.08;
      addAnchor(ear, side * 0.93, 1.29, surfaceZ(kind, side * 0.93, 1.29) * 0.3, -0.1);
      ears.push({ object: ear, side });
    }
  }

  if (kind === "cat") {
    const blackM = vinyl("#3a3431", "#5a4f4c", 0.42);
    materials.push(blackM);
    // 크고 뾰족한 삼각 귀: 베벨을 두껍게 준 압출 솔리드라 매끈하다.
    const earShape = new THREE.Shape();
    earShape.moveTo(-0.27, 0);
    earShape.bezierCurveTo(-0.29, 0.22, -0.17, 0.42, -0.05, 0.54);
    earShape.bezierCurveTo(0.0, 0.58, 0.06, 0.57, 0.12, 0.48);
    earShape.bezierCurveTo(0.22, 0.32, 0.28, 0.15, 0.27, 0);
    earShape.bezierCurveTo(0.13, -0.06, -0.13, -0.06, -0.27, 0);
    const earG = new THREE.ExtrudeGeometry(earShape, {
      depth: 0.07, steps: 1, bevelEnabled: true,
      bevelThickness: 0.09, bevelSize: 0.075, bevelSegments: 6, curveSegments: 24
    });
    earG.center();
    earG.translate(0, 0.24, 0);
    const innerShape = new THREE.Shape();
    innerShape.moveTo(-0.12, 0);
    innerShape.bezierCurveTo(-0.13, 0.14, -0.07, 0.28, 0, 0.35);
    innerShape.bezierCurveTo(0.07, 0.28, 0.13, 0.14, 0.12, 0);
    innerShape.bezierCurveTo(0.05, -0.04, -0.05, -0.04, -0.12, 0);
    const innerG = new THREE.ExtrudeGeometry(innerShape, {
      depth: 0.02, steps: 1, bevelEnabled: true,
      bevelThickness: 0.035, bevelSize: 0.032, bevelSegments: 5, curveSegments: 20
    });
    innerG.center();
    innerG.translate(0, 0.16, 0);
    geometries.push(earG, innerG);
    // 검은 반점은 귀 끝에만 (일러스트 정본 — 귀 전체가 검으면 안 된다)
    const tipShape = new THREE.Shape();
    tipShape.moveTo(-0.16, 0.3);
    tipShape.bezierCurveTo(-0.12, 0.46, -0.04, 0.56, 0.02, 0.57);
    tipShape.bezierCurveTo(0.1, 0.55, 0.17, 0.42, 0.2, 0.3);
    tipShape.bezierCurveTo(0.08, 0.24, -0.06, 0.24, -0.16, 0.3);
    const earTipG = new THREE.ExtrudeGeometry(tipShape, {
      depth: 0.07, steps: 1, bevelEnabled: true,
      bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 6, curveSegments: 20
    });
    earTipG.center();
    earTipG.translate(0, 0.42, 0);
    geometries.push(earTipG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, 0.02, 0.11);
      ear.add(outer, inner);
      if (side > 0) ear.add(new THREE.Mesh(earTipG, blackM));
      ear.rotation.z = -side * 0.18;
      addAnchor(ear, side * 0.72, 1.16, surfaceZ(kind, side * 0.72, 1.16) * 0.3, -0.3);
      ears.push({ object: ear, side });
    }
    // 가늘고 몸 뒤에서 살짝 나오는 꼬리, 끝만 검다. 파이프처럼 꺾이지 않게
    // 완만한 S 곡선으로 낮게 깔린다.
    const tailFurM = vinyl("#f8ecdc", "#ffe9dc", 0.44);
    materials.push(tailFurM);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.7, -1.3, -0.5),
      new THREE.Vector3(-1.17, -1.39, -0.35),
      new THREE.Vector3(-1.42, -1.22, -0.17),
      new THREE.Vector3(-1.52, -0.89, -0.06),
      new THREE.Vector3(-1.48, -0.5, -0.02)
    ]);
    const tailRadius = (t: number) => 0.128 - 0.026 * t + 0.008 * Math.sin(t * Math.PI);
    const tailWhiteG = taperedTube(curve, 0, 0.72, tailRadius);
    const tailBlackG = taperedTube(curve, 0.7, 1, tailRadius);
    const tipG = new THREE.SphereGeometry(0.104, 24, 20);
    geometries.push(tailWhiteG, tailBlackG, tipG);
    const tail = new THREE.Group();
    tail.add(new THREE.Mesh(tailWhiteG, tailFurM), new THREE.Mesh(tailBlackG, blackM));
    const tip = new THREE.Mesh(tipG, blackM);
    tip.position.copy(curve.getPointAt(1));
    tip.scale.set(1, 1.15, 1);
    tail.add(tip);
    bodyLocal.push(tail);
  }

  // 팔·발.
  const armG = taperedEllipsoid(
    kind === "bear" ? 0.3 : kind === "cat" ? 0.22 : 0.19,
    kind === "bear" ? 0.42 : kind === "cat" ? 0.35 : 0.33,
    kind === "bear" ? 0.24 : kind === "cat" ? 0.18 : 0.16,
    0.28, 0.42
  );
  const footG = new THREE.SphereGeometry(1, 40, 30);
  geometries.push(armG, footG);
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    const limb = new THREE.Mesh(armG, limbM);
    limb.position.y = -0.17;
    arm.add(limb);
    if (kind === "cat") {
      // 양쪽 팔을 몸 옆구리에 깊이 박아 붙인다 (배 앞에 떠 보이지 않게).
      arm.rotation.z = side * 0.48;
      arm.rotation.x = -0.18;
      addAnchor(arm, side * (radiusAt(kind, -0.5) - 0.14), -0.5, 0.3, -0.06);
    } else if (kind === "bear") {
      arm.rotation.z = side * 0.4;
      arm.rotation.x = -0.14;
      addAnchor(arm, side * (radiusAt(kind, -0.35) - 0.03), -0.35, 0.2, -0.05);
    } else {
      arm.rotation.z = side * 0.44;
      arm.rotation.x = -0.14;
      addAnchor(arm, side * (radiusAt(kind, -0.66) - 0.01), -0.66, 0.16, -0.05);
    }
    arms.push(arm);

    const foot = new THREE.Group();
    const sole = new THREE.Mesh(footG, limbM);
    sole.scale.set(kind === "bear" ? 0.35 : 0.31, 0.2, 0.39);
    foot.add(sole);
    const footX = side * (kind === "bear" ? 0.64 : kind === "cat" ? 0.56 : 0.47);
    const footY = kind === "bunny" ? -1.34 : kind === "bear" ? -1.4 : -1.35;
    addAnchor(foot, footX, footY, surfaceZ(kind, footX, footY) * 0.82, -0.04);
    feet.push(foot);
  }

  const setExpression = (press: number, pull: number) => {
    if (kind === "cat") {
      // 기본 ^^, 꾹 누르거나 세게 당기면 ><
      const squeezed = press > 0.4 || pull > 0.55;
      if (face.openEyes) face.openEyes.visible = false;
      face.closedEyes.visible = !squeezed;
      face.squeezeEyes.visible = squeezed;
    } else {
      const s = 1 + clamp(press, 0, 1) * 0.12;
      face.closedEyes.scale.set(s, 1 + clamp(press, 0, 1) * 0.25, 1);
    }
    const mouthScale = 1 + clamp(pull, 0, 1) * 0.16;
    face.mouth.scale.set(mouthScale, mouthScale, 1);
  };

  return {
    body: buildBody(kind),
    parts: { anchors, bodyLocal, ears, arms, feet, geometries, materials },
    setExpression
  };
}
