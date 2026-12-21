import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export interface MalangGeometryBuild {
  geometry: THREE.BufferGeometry;
  /** 빌드 시점의 정점 위치(로컬 좌표). 물리 시뮬레이션의 "원래 위치" 기준점 — 절대 바뀌지 않는다. */
  restPositions: Float32Array;
  /** 빌드 시점의 정점 노멀. 눌림 힘의 방향(표면 안쪽) 계산에 쓰인다. */
  restNormals: Float32Array;
  /** 삼각형 메쉬의 고유 엣지 정점 쌍. 정점 간 거리 안정화에 쓰인다. */
  edgeIndices: Uint32Array;
  /** 각 엣지의 원래 길이. */
  edgeRestLengths: Float32Array;
  originalCenter: THREE.Vector3;
  originalAvgRadius: number;
  vertexCount: number;
}

const HIGHLIGHT_DIR = new THREE.Vector3(-0.35, 0.32, 0.9).normalize();
const DEFAULT_COLOR_INNER = "#f3d2a0";
const DEFAULT_COLOR_MID = "#c98d56";
const DEFAULT_COLOR_OUTER = "#a3663d";
const SPHERE_WIDTH_SEGMENTS = 64;
const SPHERE_HEIGHT_SEGMENTS = 44;

/**
 * 3D 일러스트 시안(design-board-v1) 기준 동물 3종의 반폭 프로필.
 * t = 정규화 높이(-1 바닥 ~ +1 정수리). 반환값은 xScale 적용 전
 * 반폭 배율(최대 약 0.97)이다.
 *
 * 시안의 핵심은 한 덩어리 달걀이 아니라 "큰 머리 + 목 잘록 +
 * 작은 몸통"의 두 단 실루엣이다(곰돌이는 약하게). 머리 최대폭이
 * 몸통보다 약 13% 넓고, 목(t≈0)에서 한 번 좁아졌다가 배에서
 * 다시 넓어진다. 달토끼는 목도리가 이 잘록한 목에 앉는다.
 */
export function plushHalfWidth(silhouette: "bear" | "cat" | "bunny", t: number): number {
  const head = silhouette === "bear" ? 1.0 : silhouette === "cat" ? 1.0 : 1.02;
  const body = silhouette === "bear" ? 0.92 : silhouette === "cat" ? 0.89 : 0.9;
  const pinch = silhouette === "bear" ? 0.05 : silhouette === "cat" ? 0.055 : 0.08;
  let k = body + (head - body) * THREE.MathUtils.smoothstep(t, -0.05, 0.45);
  k -= pinch * Math.exp(-Math.pow((t - 0.02) / 0.16, 2));
  k *= 1 - (silhouette === "bear" ? 0.16 : 0.1) * THREE.MathUtils.smoothstep(t, 0.55, 1);
  const fullnessCoef = silhouette === "bear" ? 0.72 : 0.56;
  const fullness = Math.min(1.15, Math.sqrt(Math.max(0.14, 1 - fullnessCoef * t * t)) / Math.sqrt(Math.max(0.14, 1 - t * t)));
  return k * fullness * Math.sqrt(Math.max(0, 1 - t * t));
}

/**
 * 로켓콩떡이 몸통 반폭 프로필.
 *
 * 일러스트에서 파란 코끝은 몸통 위에 얹힌 별도 부품이 아니라,
 * 아래쪽이 통통한 몸통 자체가 위로 갈수록 한 곡선으로 좁아져
 * 뾰족해지는 실루엣의 색 영역이다. 그래서 코캡 메쉬를 따로
 * 붙이지 않고 몸통 지오메트리 자체를 이 프로필로 만든다.
 * t = 정규화 높이(-1 바닥 ~ +1 코끝), 반환값은 xScale 적용 전 반폭이다.
 */
const ROCKET_PROFILE: readonly (readonly [number, number])[] = [
  [-1, 0], [-0.94, 0.42], [-0.86, 0.66], [-0.72, 0.82],
  [-0.52, 0.9], [-0.28, 0.94], [0, 0.95], [0.24, 0.9],
  [0.44, 0.8], [0.6, 0.68], [0.73, 0.54], [0.84, 0.38],
  [0.92, 0.22], [0.97, 0.11], [1, 0]
];

// Fritsch–Carlson 단조 3차 보간 기울기. 구간마다 smoothstep을 쓰면
// 프로필 점마다 기울기가 0이 돼 실루엣이 물결치듯 오돌토돌해진다.
// 단조 3차는 점들을 지나면서도 기울기가 연속이라 한 곡선으로 매끈하다.
const ROCKET_PROFILE_SLOPES: number[] = (() => {
  const points = ROCKET_PROFILE;
  const secants: number[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    secants.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  }
  const slopes = points.map((_, i) => {
    if (i === 0) return secants[0];
    if (i === points.length - 1) return secants[secants.length - 1];
    const before = secants[i - 1];
    const after = secants[i];
    if (before * after <= 0) return 0;
    const hBefore = points[i][0] - points[i - 1][0];
    const hAfter = points[i + 1][0] - points[i][0];
    const weightBefore = 2 * hAfter + hBefore;
    const weightAfter = hAfter + 2 * hBefore;
    return (weightBefore + weightAfter) / (weightBefore / before + weightAfter / after);
  });
  for (let i = 0; i < secants.length; i += 1) {
    if (secants[i] === 0) {
      slopes[i] = 0;
      slopes[i + 1] = 0;
      continue;
    }
    const alpha = slopes[i] / secants[i];
    const beta = slopes[i + 1] / secants[i];
    const magnitude = alpha * alpha + beta * beta;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      slopes[i] = scale * alpha * secants[i];
      slopes[i + 1] = scale * beta * secants[i];
    }
  }
  return slopes;
})();

export function rocketHalfWidth(t: number): number {
  const clamped = THREE.MathUtils.clamp(t, -1, 1);
  for (let index = 0; index < ROCKET_PROFILE.length - 1; index += 1) {
    const [t0, w0] = ROCKET_PROFILE[index];
    const [t1, w1] = ROCKET_PROFILE[index + 1];
    if (clamped > t1) continue;
    const h = t1 - t0;
    const amount = (clamped - t0) / h;
    const amount2 = amount * amount;
    const amount3 = amount2 * amount;
    return (
      (2 * amount3 - 3 * amount2 + 1) * w0 +
      (amount3 - 2 * amount2 + amount) * h * ROCKET_PROFILE_SLOPES[index] +
      (-2 * amount3 + 3 * amount2) * w1 +
      (amount3 - amount2) * h * ROCKET_PROFILE_SLOPES[index + 1]
    );
  }
  return 0;
}

export interface MalangGeometryColors {
  inner: string;
  mid: string;
  outer: string;
  /** Optional filling color used by layered pastry silhouettes. */
  filling?: string;
}

export interface MalangGeometryShape {
  /** X축 배율. 1보다 크면 옆으로 길쭉해진다(예: 소금빵/롤빵 실루엣). */
  xScale: number;
  /** Y축 눌림 비율. 낮을수록 납작해진다. */
  ySquash: number;
  /** 표면 wobble(감자 특유의 울퉁불퉁함) 강도 배율. 0에 가까울수록 매끈한 반죽 표면이 된다. */
  wobbleScale: number;
  /** 종 전용 실루엣. */
  silhouette?: "round" | "croissant" | "peach" | "choux" | "creamPuff" | "soap" | "raindropCake" | "cloud" | "apple" | "cottonCandy" | "donut" | "dog" | "cat" | "bear" | "gyoza" | "friedEgg" | "hotteok" | "bunny" | "star" | "rocket";
  /** surface pattern baked into the deforming mesh. */
  surfacePattern?: "melonBread" | "chouxCracks";
}

const DEFAULT_SHAPE: MalangGeometryShape = { xScale: 1, ySquash: 0.85, wobbleScale: 1 };

function bakeBaseColor(nx: number, ny: number, nz: number, colors: { inner: THREE.Color; mid: THREE.Color; outer: THREE.Color }): THREE.Color {
  const proximity = THREE.MathUtils.clamp(nx * HIGHLIGHT_DIR.x + ny * HIGHLIGHT_DIR.y + nz * HIGHLIGHT_DIR.z, -1, 1);
  const t = THREE.MathUtils.smoothstep((1 - proximity) / 2, 0.08, 0.92); // 0 = 하이라이트 극점, 1 = 반대편 극점
  const color = new THREE.Color();
  if (t < 0.42) {
    color.lerpColors(colors.inner, colors.mid, t / 0.42);
  } else {
    color.lerpColors(colors.mid, colors.outer, (t - 0.42) / 0.58);
  }
  return color;
}

function buildEdgeData(geometry: THREE.BufferGeometry, restPositions: Float32Array) {
  const index = geometry.index?.array;
  const position = geometry.attributes.position;
  const edgePairs: number[] = [];
  const seen = new Set<string>();

  const addEdge = (a: number, b: number) => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = lo + ":" + hi;
    if (seen.has(key)) return;
    seen.add(key);
    edgePairs.push(lo, hi);
  };

  if (index) {
    for (let i = 0; i < index.length; i += 3) {
      const a = Number(index[i]);
      const b = Number(index[i + 1]);
      const c = Number(index[i + 2]);
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }
  } else {
    for (let i = 0; i < position.count; i += 3) {
      addEdge(i, i + 1);
      addEdge(i + 1, i + 2);
      addEdge(i + 2, i);
    }
  // Tie UV-seam duplicates together so the donut cannot split open.
  const coincident = new Map<string, number>();
  for (let i = 0; i < position.count; i += 1) {
    const o = i * 3;
    const key = Math.round(restPositions[o] * 10000) + ":" + Math.round(restPositions[o + 1] * 10000) + ":" + Math.round(restPositions[o + 2] * 10000);
    const previous = coincident.get(key);
    if (previous === undefined) coincident.set(key, i);
    else addEdge(previous, i);
  }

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

  return { edgeIndices, edgeRestLengths };
}

type OutlinePoint = readonly [number, number];

const CLOUD_CIRCLES: readonly (readonly [number, number, number])[] = [
  [0, 0, 0.7],
  [-0.58, -0.2, 0.43], [-0.48, 0.2, 0.5], [-0.24, 0.5, 0.46],
  [0.1, 0.57, 0.49], [0.44, 0.4, 0.45], [0.65, 0.08, 0.4],
  [0.55, -0.28, 0.43], [0.2, -0.48, 0.47], [-0.24, -0.46, 0.45]
];

function cloudUnionRadius(angle: number) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let radius = 0;
  for (const [cx, cy, circleRadius] of CLOUD_CIRCLES) {
    const projection = cx * dx + cy * dy;
    const perpendicularSq = cx * cx + cy * cy - projection * projection;
    const discriminant = circleRadius * circleRadius - perpendicularSq;
    if (discriminant < 0) continue;
    radius = Math.max(radius, projection + Math.sqrt(discriminant));
  }
  return radius / 1.075;
}

function cubicPoint(a: OutlinePoint, b: OutlinePoint, c: OutlinePoint, d: OutlinePoint, t: number): OutlinePoint {
  const u = 1 - t;
  const aa = u * u * u;
  const bb = 3 * u * u * t;
  const cc = 3 * u * t * t;
  const dd = t * t * t;
  return [a[0] * aa + b[0] * bb + c[0] * cc + d[0] * dd, a[1] * aa + b[1] * bb + c[1] * cc + d[1] * dd];
}

// 일러스트 정본 복숭아 실루엣 측정값(정본 이미지 기준):
// 몸통 가로:세로 ≈ 1.26:1로 가로가 넓고 납작하다. 최대폭은
// 세로 중앙보다 살짝 아래(볼)에서 나오고, 위쪽 두 볼록 사이
// 홈은 얕으며(정수리 대비 약 0.14 깊이), 아래는 평평하게
// 둥글게 닫힌다. 스케일 늘리기가 아니라 윤곽 곡선 자체가
// 이 비율이다(반폭 0.98, 반높이 0.88).
const PEACH_CURVES: readonly (readonly [OutlinePoint, OutlinePoint, OutlinePoint, OutlinePoint])[] = [
  [[0, -0.88], [-0.6, -0.88], [-0.94, -0.52], [-0.94, -0.04]],
  [[-0.94, -0.04], [-0.94, 0.48], [-0.6, 0.88], [0, 0.72]],
  [[0, 0.72], [0.6, 0.88], [0.94, 0.48], [0.94, -0.04]],
  [[0.94, -0.04], [0.94, -0.52], [0.6, -0.88], [0, -0.88]]
];
// 일러스트 정본(canon-hotteok.jpg) 실측 재모델링: 몸통은
// 가로:세로 ≈ 1.02:1의 낮고 통통한 빵이다. 정수리는 평평한
// 낮은 돔, 최대폭은 세로 중앙보다 아래(볼·배 높이)에서 나오고,
// 아래쪽은 좁아지며 바닥이 평평하게 닫힌다. 달걀형으로
// 세우거나 옆으로 늘리는 게 아니라 윤곽 곡선 자체가 이 비율이다
// (반폭 0.9, 반높이 0.88).
const HOTTEOK_CURVES: readonly (readonly [OutlinePoint, OutlinePoint, OutlinePoint, OutlinePoint])[] = [
  [[0, -0.88], [-0.48, -0.88], [-0.86, -0.58], [-0.9, -0.14]],
  [[-0.9, -0.14], [-0.9, 0.36], [-0.6, 0.88], [0, 0.88]],
  [[0, 0.88], [0.6, 0.88], [0.9, 0.36], [0.9, -0.14]],
  [[0.9, -0.14], [0.86, -0.58], [0.48, -0.88], [0, -0.88]]
];
const HOTTEOK_OUTLINE: OutlinePoint[] = HOTTEOK_CURVES.flatMap((curve) =>
  Array.from({ length: 32 }, (_, index) => cubicPoint(curve[0], curve[1], curve[2], curve[3], index / 32))
);
const PEACH_OUTLINE: OutlinePoint[] = PEACH_CURVES.flatMap((curve) =>
  Array.from({ length: 32 }, (_, index) => cubicPoint(curve[0], curve[1], curve[2], curve[3], index / 32))
);

// 별말랑이 실루엣(승인된 일러스트 시안 star-illustration-v1 비율 그대로):
// 가로:세로 약 1.05:1의 정통 5각 별. 꼭짓점 5개는 모두 같은 반지름,
// 골 5개도 모두 같은 반지름이라 안으로 파이는 정도가 다섯 군데
// 동일하다(사용자 지적 — 아래 골만 얕게 두면 다리처럼 갈라져 보인다).
// 골은 깊게 파인 V자 홈이라야 별로 읽힌다 — 골이 얕고 가로로 넓으면
// 뭉뚱한 쿠션으로 보인다.
const STAR_TIP_RADIUS = 1.08;
const STAR_VALLEY_RADIUS = 0.58;
const STAR_POLYGON: readonly OutlinePoint[] = Array.from({ length: 10 }, (_, index) => {
  const angle = Math.PI / 2 - (index * Math.PI) / 5;
  const radius = index % 2 === 0 ? STAR_TIP_RADIUS : STAR_VALLEY_RADIUS;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius] as OutlinePoint;
});
// Chaikin은 2회만 깎는다. 더 깎으면 꼭짓점과 골이 뭉개져 윤곽이
// 녹아내려 보인다 — 끝은 둥글게, 변은 직선, 골은 V자로 또렷하게.
function chaikinRound(points: readonly OutlinePoint[], iterations: number, cut: number): OutlinePoint[] {
  let current: OutlinePoint[] = points.map((point) => [point[0], point[1]]);
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const next: OutlinePoint[] = [];
    for (let index = 0; index < current.length; index += 1) {
      const a = current[index];
      const b = current[(index + 1) % current.length];
      next.push([a[0] + (b[0] - a[0]) * cut, a[1] + (b[1] - a[1]) * cut]);
      next.push([a[0] + (b[0] - a[0]) * (1 - cut), a[1] + (b[1] - a[1]) * (1 - cut)]);
    }
    current = next;
  }
  return current;
}
// 모서리를 깎으면 꼭짓점이 안쪽으로 들어오므로 살짝 키워 원래
// 크기를 되돌린다.
// 깎는 양을 줄여(cut 0.11) 끝이 뭉뚱해지지 않고 살짝만 둥글게 한다.
const STAR_OUTLINE: OutlinePoint[] = chaikinRound(STAR_POLYGON, 2, 0.11).map(
  (point) => [point[0] * 1.03, point[1] * 1.03] as OutlinePoint
);

function starOutlineRadius(angle: number) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let radius = 0;
  for (let index = 0; index < STAR_OUTLINE.length; index += 1) {
    const a = STAR_OUTLINE[index];
    const b = STAR_OUTLINE[(index + 1) % STAR_OUTLINE.length];
    const sx = b[0] - a[0];
    const sy = b[1] - a[1];
    const denominator = dx * sy - dy * sx;
    if (Math.abs(denominator) < 1e-6) continue;
    const rayDistance = (a[0] * sy - a[1] * sx) / denominator;
    const segmentAmount = (a[0] * dy - a[1] * dx) / denominator;
    if (rayDistance >= 0 && segmentAmount >= 0 && segmentAmount <= 1) radius = Math.max(radius, rayDistance);
  }
  return radius;
}

function outlineRadiusOf(outline: OutlinePoint[], angle: number) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let radius = 0;
  for (let index = 0; index < outline.length; index += 1) {
    const a = outline[index];
    const b = outline[(index + 1) % outline.length];
    const sx = b[0] - a[0];
    const sy = b[1] - a[1];
    const denominator = dx * sy - dy * sx;
    if (Math.abs(denominator) < 1e-6) continue;
    const rayDistance = (a[0] * sy - a[1] * sx) / denominator;
    const segmentAmount = (a[0] * dy - a[1] * dx) / denominator;
    if (rayDistance >= 0 && segmentAmount >= 0 && segmentAmount <= 1) radius = Math.max(radius, rayDistance);
  }
  return radius;
}

/**
 * 매끈한 감자말랑이 블롭 지오메트리를 만든다.
 *
 * 고분할 구를 베이스로 부드러운 노멀을 계산해 삼각형 면의 결은 없애되, 반지름에 낮은 주파수의
 * 작은 wobble을 섞어 완전한 공처럼 보이지 않는 살짝 비대칭 감자 실루엣을 만든다.
 * Y축을 살짝 눌러 기존의 납작한 비율
 * (ry = rx*0.8)도 맞춘다.
 *
 * 이 함수는 빌드 시 한 번만 호출된다 — 정점별 할당(new THREE.Color 등)이 있어도 매 프레임 실행되는
 * 물리 루프와는 무관하므로 성능에 영향이 없다.
 */
export function buildMalangGeometry(radius: number, detail = 3, colors?: MalangGeometryColors, shape?: MalangGeometryShape): MalangGeometryBuild {
  const silhouette = shape?.silhouette ?? "round";
  // A real torus keeps the donut hole open under deformation.
  let geometry: THREE.BufferGeometry;
  if (silhouette === "donut") {
    const torus = new THREE.TorusGeometry(radius * 0.76, radius * 0.43, 28, 64);
    torus.deleteAttribute("uv");
    geometry = mergeVertices(torus, 1e-4);
  } else {
    geometry = new THREE.SphereGeometry(radius, SPHERE_WIDTH_SEGMENTS, SPHERE_HEIGHT_SEGMENTS);
  }
  const position = geometry.attributes.position;
  const vertexCount = position.count;
  const resolvedColors = {
    inner: new THREE.Color(colors?.inner ?? DEFAULT_COLOR_INNER),
    mid: new THREE.Color(colors?.mid ?? DEFAULT_COLOR_MID),
    outer: new THREE.Color(colors?.outer ?? DEFAULT_COLOR_OUTER)
  };
  const fillingColor = new THREE.Color(colors?.filling ?? "#fff1a8");
  const { xScale, ySquash, wobbleScale } = shape ?? DEFAULT_SHAPE;

  const uv = new Float32Array(vertexCount * 2);
  const color = new Float32Array(vertexCount * 3);

  for (let i = 0; i < vertexCount; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);

    const theta = Math.atan2(z, x);
    const phi = Math.acos(THREE.MathUtils.clamp(y / radius, -1, 1));
    const wobble =
      1 +
      (Math.sin(theta * 2.1 + 0.45) * 0.026 +
        Math.cos(phi * 3.2 - theta * 0.55) * 0.018 +
        Math.sin(theta * 1.15 + phi * 2.35) * 0.014) *
        wobbleScale;

    const normalizedX = x / radius;
    const normalizedY = y / radius;
    const croissantTaper = silhouette === "croissant" ? 0.5 + 0.5 * Math.pow(1 - Math.min(1, Math.abs(normalizedX)), 0.48) : 1;
    const croissantPuff = silhouette === "croissant" ? 1 + 0.12 * Math.cos(normalizedX * Math.PI * 2.6) : 1;
    const croissantLift = silhouette === "croissant"
      ? (1 - normalizedX * normalizedX) * 0.3 - Math.abs(normalizedX) * 0.19 + Math.abs(normalizedX) ** 3 * 0.2
      : 0;
    // Shapes follow real choux buns, rounded soap bars, low raindrop-cake domes, and connected cumulus lobes.
    const chouxCrown = silhouette === "choux"
      ? 1 + (0.065 + Math.max(0, normalizedY) * 0.055) * Math.sin(theta * 7 + 0.6) + Math.max(0, normalizedY) * 0.035 * Math.sin(theta * 11 - 0.4)
      : silhouette === "creamPuff"
        ? 1 + 0.006 * Math.sin(theta * 7 + 0.6) + 0.004 * Math.sin(theta * 11 - 0.4)
        : 1;
    const creamPuffBand = silhouette === "creamPuff"
      ? 1 - 0.004 * Math.exp(-Math.pow(Math.abs(normalizedY) / 0.23, 2))
      : 1;
    const soapX = silhouette === "soap" ? Math.sign(normalizedX) * Math.pow(Math.abs(normalizedX), 0.56) : normalizedX;
    const soapY = silhouette === "soap" ? Math.sign(normalizedY) * Math.pow(Math.abs(normalizedY), 0.56) : normalizedY;
    const domeY = silhouette === "raindropCake"
      ? (normalizedY < -0.72 ? -0.72 + (normalizedY + 0.72) * 0.18 : normalizedY)
      : normalizedY;
    const domeFlare = silhouette === "raindropCake" ? 1 + Math.max(0, -normalizedY) * 0.075 : 1;
    const diagonalA = Math.abs(Math.sin((normalizedX + normalizedY) * 4.1));
    const diagonalB = Math.abs(Math.sin((normalizedX - normalizedY) * 4.1));
    const grooveDistance = Math.min(diagonalA, diagonalB);
    // 칸 중심은 볼록하게 부풀고 홈은 깊게 파이는 실제 3D 크러스트 요철.
    const cookieCell = Math.pow(THREE.MathUtils.smoothstep(grooveDistance, 0.02, 0.42), 0.72);
    // 메론빵 격자 껍질은 머리 위 모자 영역에만 있다(일러스트 정본).
    // 몸 전체에 격자를 깔면 메론 과일/수박처럼 보인다. 모자 경계는
    // 이마에서 높고 옆으로 갈수록 내려오는 아치형이다.
    const melonCapBoundary = 0.38 - Math.abs(normalizedX) * 0.34 + Math.sin(normalizedX * 11) * 0.015;
    const melonCapMask = shape?.surfacePattern === "melonBread"
      ? THREE.MathUtils.smoothstep(normalizedY, melonCapBoundary - 0.07, melonCapBoundary + 0.07)
      : 0;
    const melonCapEdge = shape?.surfacePattern === "melonBread"
      ? Math.exp(-Math.pow((normalizedY - melonCapBoundary) / 0.045, 2)) * 0.032
      : 0;
    // 옆 실루엣 끝(|x|→1)까지 요철을 그대로 적용하면 크러스트 경계
    // 양옆이 울퉁불퉁하게 튀어나온다(실기기 지적). 옆으로 갈수록
    // 요철을 줄여 실루엣은 깔끔하게, 앞·위쪽 크러스트는 그대로 둔다.
    const melonSideFade = 1 - THREE.MathUtils.smoothstep(Math.abs(normalizedX), 0.66, 0.97) * 0.92;
    const cookieRelief = shape?.surfacePattern === "melonBread"
      ? 1 + (melonCapMask * (0.028 + cookieCell * 0.085) + melonCapEdge) * melonSideFade
      : 1;
    const chouxCrackField = Math.min(
      Math.abs(Math.sin(theta * 13 + phi * 10)),
      Math.abs(Math.sin(theta * 8 - phi * 13 + 1.3)),
      Math.abs(Math.sin(theta * 19 - phi * 7 + 2.1))
    );
    // 슈크림 크리스피는 눈 위쪽에만 있다(사용자 지적). 눈 높이
    // (normalizedY≈0) 아래 얼굴·몸통은 맨들맨들하게 두고, 크리스피
    // 요철은 실제 3D로 깊게 판다.
    const chouxCrispyMask = THREE.MathUtils.smoothstep(normalizedY, 0.3, 0.66);
    const chouxCell = Math.pow(THREE.MathUtils.smoothstep(chouxCrackField, 0.03, 0.3), 0.8);
    const chouxCrack = shape?.surfacePattern === "chouxCracks"
      ? 1 + chouxCrispyMask * (-0.038 + chouxCell * 0.062 + 0.01 * Math.sin(theta * 23 + phi * 17))
      : 1;
    // 슈크림 정본: 아래가 넓고 위로 갈수록 좁아지는 달걀형 슈.
    const creamPuffTopScale = silhouette === "creamPuff"
      ? 1 - THREE.MathUtils.smoothstep(normalizedY, 0.1, 0.95) * 0.05
        + Math.max(0, -normalizedY) * 0.02
      : 1;
    // 꿀호떡 꿀은 앞면 패치가 아니라 머리 위 돔 전체를 덮는 모자다(정본).
    // 몸통 윤곽 좌표(bx,by,bz)에서 경계를 잡아 앞·옆·뒤로 이어지게 하고,
    // 방울 드립은 둘레 각도(phi)를 따라 길이가 달라진다.
    let honeyMask = 0;
    let honeyBoundary = 0.5;
    let honeyBy = 0;
    let honeyBx = 0;
    let honeyBz = 0;
    if (silhouette === "hotteok") {
      const planar = Math.hypot(normalizedX, normalizedY);
      const ang = Math.atan2(normalizedY, normalizedX);
      const oR = outlineRadiusOf(HOTTEOK_OUTLINE, ang);
      honeyBx = Math.cos(ang) * planar * oR;
      honeyBy = Math.sin(ang) * planar * oR;
      honeyBz = (z / radius) * 0.8;
      const phi = Math.atan2(honeyBx, honeyBz);
      const drip = Math.pow(0.5 + 0.5 * Math.cos(phi * 5 - 0.5), 1.4);
      // 정본 꿀은 머리 위 얇은 모자다: 경계는 몸통 위쪽 19~25%
      // 구간(by 0.48~0.58)에만 있고 얼굴까지 내려오지 않는다.
      honeyBoundary = 0.6 - drip * 0.08;
      // 윤곽 좌표 by만 쓰면 정수리 근처 정점(planar≈0)이 모자 밖으로
      // 판정돼 돔에 띠 모양 단차가 생긴다. 구 높이와 큰 쪽을 쓴다.
      honeyBy = Math.max(honeyBy, normalizedY * 0.88);
      honeyMask = THREE.MathUtils.smoothstep(honeyBy, honeyBoundary - 0.025, honeyBoundary + 0.025);
    }
    const nx = soapX * domeFlare * chouxCrown * creamPuffBand * creamPuffTopScale * wobble * xScale * (silhouette === "croissant" ? 1 + Math.abs(normalizedX) * 0.1 : 1) * cookieRelief * chouxCrack;
    const ny = (normalizedY * croissantTaper * croissantPuff + croissantLift) * chouxCrown * wobble * ySquash * cookieRelief * chouxCrack;
    const chouxBaseY = silhouette === "choux" && ny < -0.5 ? -0.5 + (ny + 0.5) * 0.16 : ny;
    const resolvedY = silhouette === "raindropCake" ? domeY * wobble * ySquash : chouxBaseY;
    const depthScale = silhouette === "soap" ? 0.68 : silhouette === "raindropCake" ? 0.92 : 1;
    const nz = (z / radius) * domeFlare * chouxCrown * creamPuffBand * creamPuffTopScale * wobble * croissantTaper * croissantPuff * cookieRelief * chouxCrack * depthScale;
    let newX = nx * radius;
    let newY = resolvedY * radius;
    let newZ = nz * radius;

    if (silhouette === "apple") {
      const appleShoulder = 1.08 - Math.max(0, normalizedY) * 0.04 - Math.max(0, -normalizedY) * 0.08;
      const topNotch = Math.max(0, normalizedY) * Math.exp(-normalizedX * normalizedX * 34) * 0.18;
      newX = normalizedX * radius * xScale * appleShoulder;
      newY = (normalizedY - topNotch) * radius * ySquash;
      newZ = (z / radius) * radius * (0.96 + (1 - Math.abs(normalizedY)) * 0.04);
    } else if (silhouette === "cottonCandy") {
      const height = normalizedY;
      const taper = 0.82 + (1 - Math.abs(height)) * 0.2 - Math.max(0, height) * 0.08;
      const spunRidge = 1 + Math.sin(theta * 7 + phi * 5.5) * 0.035 + Math.sin(theta * 13 - phi * 3) * 0.018;
      newX = normalizedX * radius * xScale * taper * spunRidge;
      newY = normalizedY * radius * ySquash * 1.08;
      newZ = (z / radius) * radius * 0.8 * spunRidge;
    } else if (silhouette === "gyoza") {
      // 군만두 정본 재모델링: 연한 크림빛 반달 만두. 가로가 세로보다
      // 넓고(≈1.2:1), 주름은 위쪽 아치에만 물결로 있고 양옆·아래는
      // 매끈하며, 바닥은 평평하게 앉는다. 주름 띠가 옆까지 이어지면
      // 파이 테두리처럼 보인다(실기기 지적).
      const planarRadius = Math.hypot(normalizedX, normalizedY);
      const angle = Math.atan2(normalizedY, normalizedX);
      // 정본 주름은 위 아치에서 양옆 위쪽까지 봉긋봉긋 이어진다.
      // 텍스처 선이 아니라 실루엣 물결 + 봉합 띠 요철로 만든다.
      const topWeight = THREE.MathUtils.smoothstep(Math.sin(angle), -0.3, 0.4);
      const pleatPhase = Math.sin(angle * 22);
      const edgeWeight = THREE.MathUtils.smoothstep(planarRadius, 0.55, 1);
      const scallop = 1 + Math.sign(pleatPhase) * Math.pow(Math.abs(pleatPhase), 0.6) * 0.024 * topWeight * edgeWeight;
      const outline = 0.99 * scallop;
      newX = Math.cos(angle) * planarRadius * outline * radius * xScale;
      newY = Math.sin(angle) * planarRadius * outline * radius * ySquash;
      const flatY = -0.66 * radius;
      if (newY < flatY) newY = flatY + (newY - flatY) * 0.42;
      // 봉합 띠: 주름 봉긋한 곳은 솟고 접힌 골은 파인다. 띠 자체는
      // 배보다 얇게 눌려 만두 테두리처럼 읽힌다.
      const seamBand = THREE.MathUtils.smoothstep(planarRadius, 0.72, 0.86)
        * (1 - THREE.MathUtils.smoothstep(planarRadius, 0.97, 1.04))
        * topWeight;
      const pleatBump = pleatPhase * 0.5 + 0.5;
      const pleatRelief = seamBand * (0.03 + Math.pow(pleatBump, 1.4) * 0.055);
      const bellyBulge = Math.exp(-Math.pow(planarRadius / 0.72, 4)) * 0.12;
      const rimPinch = 1 - seamBand * 0.38;
      newZ = (z / radius) * radius * 0.82 * rimPinch
        + Math.sign(z) * radius * (pleatRelief + bellyBulge * Math.abs(z / radius));
    } else if (silhouette === "dog") {
      const earSide = Math.sign(normalizedX || 1);
      const earCenterX = 0.62;
      const earCenterY = 0.58;
      const earWidth = 0.3;
      const earHeight = 0.3;
      const earInfluence = Math.exp(
        -Math.pow((Math.abs(normalizedX) - earCenterX) / earWidth, 2)
        -Math.pow((normalizedY - earCenterY) / earHeight, 2)
      ) * THREE.MathUtils.smoothstep(normalizedY, 0.12, 0.48);
      // Keep the compact X axis, but avoid a narrow side bulge that reads as
      // protruding cheekbones. A tiny, broad lower-face easing preserves a
      // round silhouette without creating visible lobes on either side.
      const cheekAmount = 0.018;
      const cheek = 1 + cheekAmount * Math.exp(-Math.pow((normalizedY + 0.12) / 0.58, 2));
      newX = normalizedX * radius * xScale * cheek + earSide * radius * earInfluence * 0.12;
      newY = normalizedY * radius * ySquash + earInfluence * radius * 0.34;
      newZ = (z / radius) * radius * (0.84 - earInfluence * 0.06);
    } else if (silhouette === "friedEgg") {
      const planarRadius = Math.hypot(normalizedX, normalizedY);
      const yolkDome = Math.exp(-Math.pow(planarRadius / 0.46, 4));
      // 일러스트처럼 세워진 흰자 덩어리: 윤곽이 물결치고 아래가 넓다.
      const eggAngle = Math.atan2(normalizedY, normalizedX);
      const wavyEdge = 1 + (Math.sin(eggAngle * 5 + 0.7) * 0.035 + Math.sin(eggAngle * 3 - 0.4) * 0.025) * THREE.MathUtils.smoothstep(planarRadius, 0.55, 1);
      const bottomWide = 1 + Math.max(0, -normalizedY) * 0.07;
      newX = normalizedX * radius * xScale * wavyEdge * bottomWide;
      newY = normalizedY * radius * ySquash * wavyEdge;
      newZ = (z / radius) * radius * 0.62 + Math.max(0, z / radius) * radius * 0.42 * yolkDome;
    } else if (silhouette === "bear" || silhouette === "cat" || silhouette === "bunny") {
      // 3D 일러스트 시안의 두 단 실루엣: 큰 머리 + 잘록한 목 + 작은
      // 몸통. 반폭은 plushHalfWidth가 정하고, 여기서는 구의 가로
      // 분포(normalizedX, z/radius)를 그 반폭에 맞게 스케일한다.
      const t = normalizedY;
      const halfWidth = plushHalfWidth(silhouette, t);
      const ringRadius = Math.sqrt(Math.max(0.0001, 1 - t * t));
      const widthScale = (halfWidth / ringRadius) * wobble;
      let bodyY = t;
      if (bodyY < -0.82) bodyY = -0.82 + (bodyY + 0.82) * 0.55;
      if (bodyY > 0.9) bodyY = 0.9 + (bodyY - 0.9) * 0.85;
      newX = normalizedX * radius * xScale * widthScale;
      newY = bodyY * radius * ySquash;
      // 깊이는 폭보다 살짝 얕게(시안의 피규어 깊이감).
      newZ = (z / radius) * radius * widthScale * 0.9;
    } else if (silhouette === "rocket") {
      // 몸통 자체가 코끝까지 이어지는 하나의 실루엣이다. 위쪽을
      // 길게 늘리고 반폭을 프로필대로 좁혀, 별도 코캡을 얹었을 때
      // 생기는 어깨 단차(모자처럼 보이는 경계)를 없앤다.
      const t = normalizedY;
      const ringRadius = Math.sqrt(Math.max(0.0001, 1 - t * t));
      const widthScale = rocketHalfWidth(t) / ringRadius;
      newX = normalizedX * radius * xScale * widthScale;
      newY = t * (1.16 + 0.16 * t) * radius * ySquash;
      newZ = (z / radius) * radius * widthScale * 0.86;
    } else if (silhouette === "cloud" || silhouette === "peach" || silhouette === "hotteok" || silhouette === "star") {
      const planarRadius = Math.hypot(normalizedX, normalizedY);
      const outlineAngle = Math.atan2(normalizedY, normalizedX);
      const outlineRadius = silhouette === "cloud" ? cloudUnionRadius(outlineAngle) : silhouette === "star" ? starOutlineRadius(outlineAngle) : outlineRadiusOf(silhouette === "hotteok" ? HOTTEOK_OUTLINE : PEACH_OUTLINE, outlineAngle);
      // 복숭아·꿀호떡은 윤곽 곡선 자체가 정본 비율(반폭/반높이)을
      // 담고 있어 xScale·ySquash를 다시 곱하지 않는다. 두 값은
      // UV 정규화(텍스처가 윤곽 전체에 맞게)와 충돌 반경에만 쓰인다.
      const canonOutline = silhouette === "peach" || silhouette === "hotteok";
      newX = Math.cos(outlineAngle) * planarRadius * outlineRadius * radius * (canonOutline ? 1 : xScale);
      newY = Math.sin(outlineAngle) * planarRadius * outlineRadius * radius * (canonOutline ? 1 : ySquash);
      newZ = (z / radius) * radius * (silhouette === "cloud"
        ? 0.84 + outlineRadius * 0.06 + planarRadius * 0.05
        : silhouette === "star"
          ? 0.58
          : silhouette === "hotteok"
            ? 0.8
            : 0.82);
      if (silhouette === "hotteok") {
        // 꿀 모자: 정본처럼 머리 위에 얇게 얹힌 층이다. 두껍게
        // 부풀리면 헬멧이 되므로, 표면 바깥쪽으로 살짝만 밀어
        // 경계 두께와 드립 방울 끝만 실루엣으로 읽히게 한다.
        // 같은 메시의 정점 변위라 분리될 수 없고 하나로 움직인다.
        const lip = Math.exp(-Math.pow((honeyBy - honeyBoundary) / 0.04, 2));
        const domeLift = THREE.MathUtils.smoothstep(honeyBy, 0.6, 0.88);
        const thickness = honeyMask * (0.022 + domeLift * 0.02) + lip * 0.018;
        const dirLen = Math.hypot(honeyBx, honeyBy * 0.9, honeyBz) || 1;
        newX += (honeyBx / dirLen) * radius * thickness;
        newY += ((honeyBy * 0.9) / dirLen) * radius * thickness;
        newZ += (honeyBz / dirLen) * radius * thickness;
      }
      if (silhouette === "star") {
        // 시안처럼 앞면이 평평한 별 쿠션 단면: 중심부터 가장자리
        // 근처(planarRadius 0.8)까지 깊이가 완전히 일정한 평면이고,
        // 테두리 구간에서만 둥글게 말려 들어간다. 중심에서부터
        // 서서히 얇아지는 돔/렌즈 단면이면 가운데가 튀어나와
        // 풍선처럼 보인다(사용자 지적).
        const edgeT = THREE.MathUtils.smoothstep(planarRadius, 0.8, 1);
        const flatDepth = 0.36 * Math.pow(Math.cos(edgeT * Math.PI * 0.5), 0.8);
        newZ = Math.sign(z) * radius * flatDepth;
      }
      if (silhouette === "peach" && newZ > 0) {
        // 복숭아 골은 위쪽 홈에서만 짧게 파이고 얼굴 위에서 멈춘다(사용자 지적).
        const seam = Math.exp(-Math.pow(newX / (radius * 0.1), 2))
          * THREE.MathUtils.smoothstep(newY / radius, 0.42, 0.68)
          * (newZ / radius);
        newZ -= seam * radius * 0.045;
      }
    }
    position.setXYZ(i, newX, newY, newZ);

    // 정면 직교 투영 UV(구 기본 UV의 극점 이음선을 피하기 위해 별도로 굽는다).
    uv[i * 2] = THREE.MathUtils.clamp(newX / (radius * xScale), -1, 1) * 0.5 + 0.5;
    uv[i * 2 + 1] = THREE.MathUtils.clamp(newY / (radius * ySquash), -1, 1) * 0.5 + 0.5;

    const dirLen = Math.hypot(newX, newY, newZ) || 1;
    const baseColor = bakeBaseColor(newX / dirLen, newY / dirLen, newZ / dirLen, resolvedColors);
    if (silhouette === "creamPuff") {
      // 정본 슈크림에는 중간 크림띠가 없다. 아래쪽만 살짝 노릇하게.
      const toastMix = THREE.MathUtils.smoothstep(-normalizedY, 0.25, 0.95) * 0.12;
      baseColor.lerp(new THREE.Color("#c98a45"), toastMix);
    }
    if (silhouette === "star") baseColor.lerp(resolvedColors.mid, 0.78);
    if (silhouette === "rocket") {
      // 파란 코끝은 별도 부품이 아니라 몸통 표면의 색 영역이다.
      // 정점 색이라 몸이 눌리고 늘어나도 경계가 몸과 함께 움직인다.
      // 일러스트처럼 앞면 가운데 경계가 옆면보다 살짝 높게 올라간다.
      const sideAmount = Math.abs(Math.cos(theta));
      const tipBoundary = 0.76 - sideAmount * 0.08;
      const tipMix = THREE.MathUtils.smoothstep(normalizedY, tipBoundary - 0.07, tipBoundary + 0.07);
      const tipColor = new THREE.Color("#7fb8e8").multiplyScalar(0.92 + Math.max(0, newZ / radius) * 0.1);
      baseColor.lerp(tipColor, tipMix);
    }
    if (shape?.surfacePattern === "melonBread") {
      // 모자: 연초록 격자 껍질, 홈은 진하게. 몸은 연한 크림-연초록 유지.
      // 정점 색이라 눌리고 늘어나도 모자가 몸과 하나로 움직인다.
      const capColor = new THREE.Color("#d8f0a8").lerp(new THREE.Color("#8fbf5e"), Math.pow(1 - cookieCell, 1.4));
      capColor.multiplyScalar(0.94 + Math.max(0, newZ / radius) * 0.1);
      baseColor.lerp(capColor, melonCapMask);
    }
    if (shape?.surfacePattern === "chouxCracks") {
      baseColor.multiplyScalar(0.94 + chouxCrack * 0.06);
      const mottle = 0.5 + 0.5 * Math.sin(theta * 11 + phi * 15) * Math.sin(theta * 6 - phi * 9);
      baseColor.lerp(new THREE.Color("#c47f36"), mottle * 0.2 * chouxCrispyMask);
      // 맨들한 아래쪽은 연한 크림빛으로 밝힌다.
      baseColor.lerp(new THREE.Color("#ffe3ae"), (1 - chouxCrispyMask) * 0.35);
    }
    if (silhouette === "hotteok") {
      // 얼굴 텍스처가 이미 정본 색을 갖고 있어 정점 색까지 곱하면
      // 몸이 갈색으로 어두워진다. 정점 색은 거의 흰색으로 두고
      // 꿀 영역에만 옅은 황금빛을 얹는다.
      baseColor.lerp(new THREE.Color("#fffaf0"), 0.92);
      const honeyTint = new THREE.Color("#ffe9b0").lerp(new THREE.Color("#ffd06a"), THREE.MathUtils.smoothstep(honeyBy, 0.52, 0.88));
      baseColor.lerp(honeyTint, honeyMask * 0.85);
    }
    if (silhouette === "gyoza") {
      // 아래쪽 팬에 닿은 면은 노릇하고, 봉합 띠는 옅은 크림색이다.
      // 얼굴 텍스처가 정본 색을 갖고 있어 정점 색까지 곱하면 갈색으로
      // 어두워진다. 정점 색은 거의 흰색으로 밝힌다.
      baseColor.lerp(new THREE.Color("#fffaf0"), 0.7);
      const panToast = THREE.MathUtils.smoothstep(-normalizedY, 0.55, 0.98);
      baseColor.lerp(new THREE.Color("#dda050"), panToast * 0.3);
    }
    if (silhouette === "peach") {
      const cheekPink = Math.exp(-Math.pow((Math.abs(normalizedX) - 0.45) / 0.42, 2))
        * Math.exp(-Math.pow((normalizedY + 0.05) / 0.55, 2));
      baseColor.lerp(new THREE.Color("#ff8f9d"), cheekPink * 0.34);
    }
    color[i * 3] = baseColor.r;
    color[i * 3 + 1] = baseColor.g;
    color[i * 3 + 2] = baseColor.b;
  }

  position.needsUpdate = true;
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  // 구의 이음새·극점 중복 정점을 용접한다. 중복 정점은 노멀 계산이
  // 갈라져 이음새를 따라 면이 오돌토돌하게 보이는 원인이 된다.
  // 정면 투영 UV와 정점 색은 같은 좌표에서 같으므로 용접이 안전하다.
  geometry = mergeVertices(geometry, 1e-4);
  geometry.computeVertexNormals();
  const weldedPosition = geometry.attributes.position;
  const weldedCount = weldedPosition.count;

  const restPositions = Float32Array.from(weldedPosition.array as Float32Array);
  const restNormals = Float32Array.from(geometry.attributes.normal.array as Float32Array);
  const { edgeIndices, edgeRestLengths } = buildEdgeData(geometry, restPositions);

  const originalCenter = new THREE.Vector3();
  for (let i = 0; i < weldedCount; i += 1) {
    originalCenter.x += restPositions[i * 3];
    originalCenter.y += restPositions[i * 3 + 1];
    originalCenter.z += restPositions[i * 3 + 2];
  }
  originalCenter.divideScalar(weldedCount);

  let radiusSum = 0;
  for (let i = 0; i < weldedCount; i += 1) {
    radiusSum += Math.hypot(
      restPositions[i * 3] - originalCenter.x,
      restPositions[i * 3 + 1] - originalCenter.y,
      restPositions[i * 3 + 2] - originalCenter.z
    );
  }
  const originalAvgRadius = radiusSum / weldedCount;

  return { geometry, restPositions, restNormals, edgeIndices, edgeRestLengths, originalCenter, originalAvgRadius, vertexCount: weldedCount };
}
