import * as THREE from "three";
import type { MalangGeometryBuild } from "./buildMalangGeometry";
import type { PlushParts } from "./plushParts";

/**
 * 캐릭터별 전용 3D 모델 — 달토끼 / 곰돌이 / 야옹이.
 *
 * 공용 블롭 실루엣에 파츠를 얹는 방식이 아니라, 종마다
 *  1) 전용 라테(lathe) 프로필로 몸통을 새로 빚고 (큰 머리 + 잘록한 목
 *     + 작은 몸통, 곰돌이는 한 덩어리 통통),
 *  2) 얼굴을 텍스처가 아닌 실제 3D 파츠(눈·코·입·볼터치·주둥이)로 만들고,
 *  3) 귀·팔·발·꼬리·목도리를 시안 비율로 따로 조형한다.
 * 기준 시안: workspace/mallangkong-3d-illustration-design/design-board-v1.png
 *
 * 몸통은 소프트바디 물리가 그대로 변형시키는 메인 메쉬이고, 파츠는
 * 표면 앵커 + 몸 변형 비율 공유(plushParts)로 따라간다.
 */

export type DedicatedKind = "bunny" | "bear" | "cat";

export interface DedicatedModel {
  body: MalangGeometryBuild;
  parts: PlushParts;
  /** press 0~1, pull 0~1 — 표정 전환(감은 눈/뜬 눈, 입 크기). */
  setExpression: (press: number, pull: number) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (v: number, lo: number, hi: number) => THREE.MathUtils.smoothstep(v, lo, hi);

function vinyl(color: string, sheenColor: string, roughness = 0.5): THREE.MeshPhysicalMaterial {
  // 시안의 매끈한 소프트 비닐: 각진 폴리곤 없이 은은한 광택.
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0,
    clearcoat: 0.38,
    clearcoatRoughness: 0.5,
    sheen: 0.55,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(sheenColor)
  });
}

/* ------------------------------------------------------------------ */
/* 몸통: 종별 라테 프로필                                              */
/* ------------------------------------------------------------------ */

// [반경, 높이] — 아래(바닥)부터 정수리까지. BLOB_RADIUS=1.4 좌표계.
const PROFILES: Record<DedicatedKind, ReadonlyArray<readonly [number, number]>> = {
  bunny: [
    [0.001, -1.28], [0.56, -1.28], [0.94, -1.2], [1.1, -0.94], [1.14, -0.58],
    [1.06, -0.26], [0.98, -0.04], [1.16, 0.16], [1.29, 0.44], [1.27, 0.78],
    [1.1, 1.1], [0.8, 1.33], [0.4, 1.46], [0.001, 1.49]
  ],
  bear: [
    [0.001, -1.3], [0.72, -1.3], [1.08, -1.18], [1.28, -0.88], [1.34, -0.42],
    [1.32, 0.08], [1.22, 0.5], [1.04, 0.9], [0.8, 1.2], [0.48, 1.38], [0.001, 1.44]
  ],
  cat: [
    [0.001, -1.28], [0.62, -1.28], [0.98, -1.14], [1.13, -0.8], [1.13, -0.4],
    [1.08, -0.08], [1.2, 0.14], [1.35, 0.42], [1.36, 0.76], [1.22, 1.08],
    [0.92, 1.3], [0.48, 1.44], [0.001, 1.47]
  ]
};

const BODY_COLORS: Record<DedicatedKind, { inner: string; mid: string; outer: string; belly: string }> = {
  bunny: { inner: "#fffdf8", mid: "#fdf3e6", outer: "#eed9c4", belly: "#fff8ee" },
  bear: { inner: "#f0c48d", mid: "#e2a968", outer: "#c98a52", belly: "#eec088" },
  cat: { inner: "#fffdf8", mid: "#fbf1e2", outer: "#ead9c2", belly: "#fff8ee" }
};

function buildBody(kind: DedicatedKind): MalangGeometryBuild {
  const control = PROFILES[kind].map(([r, y]) => new THREE.Vector2(r, y));
  const curve = new THREE.SplineCurve(control);
  const profile = curve.getPoints(72).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
  // 라테는 y 오름차순 프로필을 기대한다.
  profile.sort((a, b) => a.y - b.y);
  const geometry = new THREE.LatheGeometry(profile, 96);
  const position = geometry.attributes.position;
  const colors = BODY_COLORS[kind];
  const inner = new THREE.Color(colors.inner);
  const mid = new THREE.Color(colors.mid);
  const outer = new THREE.Color(colors.outer);
  const belly = new THREE.Color(colors.belly);
  const capBlack = new THREE.Color("#35302f");
  const lightDir = new THREE.Vector3(-0.35, 0.35, 0.9).normalize();
  const uv = new Float32Array(position.count * 2);
  const color = new Float32Array(position.count * 3);
  const xScale = kind === "bear" ? 0.97 : 0.95;
  const zScale = 0.92;

  for (let i = 0; i < position.count; i += 1) {
    let x = position.getX(i) * xScale;
    const y = position.getY(i);
    let z = position.getZ(i) * zScale;
    position.setXYZ(i, x, y, z);
    uv[i * 2] = clamp(x / 1.3, -1, 1) * 0.5 + 0.5;
    uv[i * 2 + 1] = clamp(y / 1.5, -1, 1) * 0.5 + 0.5;

    const len = Math.hypot(x, y, z) || 1;
    const prox = clamp((x * lightDir.x + y * lightDir.y + z * lightDir.z) / len, -1, 1);
    const t = smooth((1 - prox) / 2, 0.08, 0.92);
    const c = new THREE.Color();
    if (t < 0.42) c.lerpColors(inner, mid, t / 0.42);
    else c.lerpColors(mid, outer, (t - 0.42) / 0.58);

    // 배 패치: 정면 아래쪽 타원 영역을 부드럽게 밝힌다.
    const bellyDist = Math.hypot(x / 0.72, (y + 0.72) / 0.62);
    const bellyMix = (1 - smooth(bellyDist, 0.72, 1.05)) * smooth(z, 0.25, 0.75);
    c.lerp(belly, bellyMix * (kind === "bear" ? 0.45 : 0.7));

    // 야옹이 검은 반점: 오른쪽 귀 쪽 정수리에서 번지는 캡을 몸통에
    // 직접 칠해 귀 베이스와 끊기지 않게 한다.
    if (kind === "cat") {
      const capDist = Math.hypot((x - 0.78) / 0.78, (y - 1.42) / 0.52, (z - 0.02) / 1.05);
      const capMix = 1 - smooth(capDist, 0.8, 1.0);
      c.lerp(capBlack, capMix);
    }
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
  }
  position.needsUpdate = true;
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.computeVertexNormals();

  const restPositions = Float32Array.from(position.array as Float32Array);
  const restNormals = Float32Array.from(geometry.attributes.normal.array as Float32Array);

  // 물리용 엣지 데이터 (buildMalangGeometry와 같은 방식).
  const index = geometry.index?.array;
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
      addEdge(Number(index[i]), Number(index[i + 1]));
      addEdge(Number(index[i + 1]), Number(index[i + 2]));
      addEdge(Number(index[i + 2]), Number(index[i]));
    }
  }
  const coincident = new Map<string, number>();
  for (let i = 0; i < position.count; i += 1) {
    const o = i * 3;
    const key = Math.round(restPositions[o] * 10000) + ":" + Math.round(restPositions[o + 1] * 10000) + ":" + Math.round(restPositions[o + 2] * 10000);
    const prev = coincident.get(key);
    if (prev === undefined) coincident.set(key, i);
    else addEdge(prev, i);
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
  for (let i = 0; i < position.count; i += 1) {
    originalCenter.x += restPositions[i * 3];
    originalCenter.y += restPositions[i * 3 + 1];
    originalCenter.z += restPositions[i * 3 + 2];
  }
  originalCenter.divideScalar(position.count);
  let radiusSum = 0;
  for (let i = 0; i < position.count; i += 1) {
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
    originalAvgRadius: radiusSum / position.count,
    vertexCount: position.count
  };
}

/* ------------------------------------------------------------------ */
/* 얼굴 3D 파츠                                                        */
/* ------------------------------------------------------------------ */

function arcTube(points: THREE.Vector3[], radius: number, material: THREE.Material, geometries: THREE.BufferGeometry[]): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 24, radius, 10, false);
  geometries.push(geometry);
  return new THREE.Mesh(geometry, material);
}

function closedEye(side: number, material: THREE.Material, geometries: THREE.BufferGeometry[]): THREE.Mesh {
  // ∩ 모양 감은 눈.
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i += 1) {
    const a = Math.PI * (i / 8);
    pts.push(new THREE.Vector3(side * 0.5 + Math.cos(a) * 0.17 * -side, Math.sin(a) * 0.105, 0));
  }
  return arcTube(pts, 0.024, material, geometries);
}

interface FaceRig {
  group: THREE.Group;
  openEyes: THREE.Group | null;
  closedEyes: THREE.Group;
  mouth: THREE.Group;
}

function buildFace(kind: DedicatedKind, geometries: THREE.BufferGeometry[], materials: THREE.Material[]): FaceRig {
  const darkM = vinyl("#4a3226", "#6b4a38", 0.42);
  const blushM = new THREE.MeshPhysicalMaterial({
    color: "#f6a3ad", roughness: 0.85, transparent: true, opacity: 0.34,
    clearcoat: 0.1, depthWrite: false
  });
  materials.push(darkM, blushM);
  const group = new THREE.Group();
  const closedEyes = new THREE.Group();
  const mouth = new THREE.Group();
  let openEyes: THREE.Group | null = null;

  const blushG = new THREE.SphereGeometry(0.21, 24, 18);
  geometries.push(blushG);
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(blushG, blushM);
    blush.position.set(side * (kind === "bear" ? 0.82 : 0.8), kind === "bear" ? -0.1 : -0.18, -0.1);
    blush.scale.set(1.15, 0.82, 0.24);
    blush.rotation.y = side * 0.5;
    group.add(blush);
  }

  if (kind === "cat") {
    // 크고 동그랗고 반짝이는 눈 — 게슴츠레하지 않게.
    openEyes = new THREE.Group();
    const irisM = vinyl("#6b4226", "#8a5a38", 0.3);
    const pupilM = vinyl("#241812", "#3a2a20", 0.25);
    const hiM = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    materials.push(irisM, pupilM, hiM);
    const irisG = new THREE.SphereGeometry(0.19, 32, 24);
    const pupilG = new THREE.SphereGeometry(0.108, 24, 18);
    const hiG = new THREE.SphereGeometry(0.05, 16, 12);
    const hi2G = new THREE.SphereGeometry(0.026, 12, 10);
    geometries.push(irisG, pupilG, hiG, hi2G);
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      const iris = new THREE.Mesh(irisG, irisM);
      iris.scale.set(0.92, 1.08, 0.5);
      const pupil = new THREE.Mesh(pupilG, pupilM);
      pupil.position.z = 0.06;
      pupil.scale.set(0.9, 1.05, 0.5);
      const hi = new THREE.Mesh(hiG, hiM);
      hi.position.set(-0.06, 0.07, 0.11);
      const hi2 = new THREE.Mesh(hi2G, hiM);
      hi2.position.set(0.065, -0.06, 0.11);
      eye.add(iris, pupil, hi, hi2);
      eye.position.set(side * 0.5, 0.04, 0.02);
      eye.rotation.y = side * 0.32;
      openEyes.add(eye);
    }
    group.add(openEyes);
  }
  for (const side of [-1, 1]) {
    const eye = closedEye(side, darkM, geometries);
    eye.position.y = kind === "cat" ? 0.0 : 0.06;
    eye.rotation.y = side * 0.3;
    closedEyes.add(eye);
  }
  closedEyes.visible = kind !== "cat";
  group.add(closedEyes);

  if (kind === "bear") {
    // 크림 주둥이 + 코 + 벌린 입(혀).
    const muzzleM = vinyl("#f7e3c2", "#fbeed3", 0.55);
    const noseM = vinyl("#5a3a2a", "#7a5240", 0.4);
    const mouthM = vinyl("#7a3b32", "#96504a", 0.5);
    const tongueM = vinyl("#f28c96", "#f7b3bc", 0.5);
    materials.push(muzzleM, noseM, mouthM, tongueM);
    const muzzleG = new THREE.SphereGeometry(0.38, 36, 26);
    const noseG = new THREE.SphereGeometry(0.09, 20, 16);
    // 시안의 활짝 벌린 입: 윗변이 평평한 반달(D자) 모양.
    const mouthShape = new THREE.Shape();
    mouthShape.moveTo(-0.21, 0);
    mouthShape.absarc(0, 0, 0.21, Math.PI, Math.PI * 2, false);
    mouthShape.lineTo(-0.21, 0);
    const mouthG = new THREE.ExtrudeGeometry(mouthShape, {
      depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelSegments: 3, curveSegments: 36
    });
    const tongueShape = new THREE.Shape();
    tongueShape.moveTo(-0.14, 0);
    tongueShape.absarc(0, 0, 0.14, Math.PI, Math.PI * 2, false);
    tongueShape.lineTo(-0.14, 0);
    const tongueG = new THREE.ExtrudeGeometry(tongueShape, {
      depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 32
    });
    geometries.push(muzzleG, noseG, mouthG, tongueG);
    const muzzle = new THREE.Mesh(muzzleG, muzzleM);
    muzzle.position.set(0, -0.3, -0.04);
    muzzle.scale.set(1.42, 1.12, 0.62);
    const nose = new THREE.Mesh(noseG, noseM);
    nose.position.set(0, -0.13, 0.2);
    nose.scale.set(1.3, 0.82, 0.7);
    const openMouth = new THREE.Mesh(mouthG, mouthM);
    openMouth.position.set(0, -0.3, 0.16);
    openMouth.scale.set(1.08, 1.05, 1);
    const tongue = new THREE.Mesh(tongueG, tongueM);
    tongue.position.set(0, -0.4, 0.21);
    tongue.scale.set(1.05, 0.9, 1);
    mouth.add(muzzle, nose, openMouth, tongue);
  } else {
    // 작은 분홍 코 + w 입.
    const noseM = vinyl("#e88ba0", "#f4b3c2", 0.45);
    materials.push(noseM);
    const noseG = new THREE.SphereGeometry(0.05, 18, 14);
    geometries.push(noseG);
    const nose = new THREE.Mesh(noseG, noseM);
    nose.position.set(0, -0.14, 0.05);
    nose.scale.set(1.3, 0.75, 0.7);
    mouth.add(nose);
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i += 1) {
        const a = Math.PI + Math.PI * (i / 8);
        pts.push(new THREE.Vector3(side * 0.07 + Math.cos(a) * 0.07, -0.2 + Math.sin(a) * 0.055, 0.04));
      }
      mouth.add(arcTube(pts, 0.016, darkM, geometries));
    }
    if (kind === "cat") {
      const whiskerM = new THREE.MeshPhysicalMaterial({ color: "#d3bda6", roughness: 0.7, transparent: true, opacity: 0.6 });
      materials.push(whiskerM);
      for (const side of [-1, 1]) {
        for (let r = 0; r < 3; r += 1) {
          const y = -0.12 - r * 0.07;
          const pts = [
            new THREE.Vector3(side * 0.64, y, -0.04),
            new THREE.Vector3(side * 0.9, y + 0.015 - r * 0.02, -0.16),
            new THREE.Vector3(side * 1.12, y + 0.01 - r * 0.045, -0.32)
          ];
          mouth.add(arcTube(pts, 0.01, whiskerM, geometries));
        }
      }
    }
  }
  group.add(mouth);
  return { group, openEyes, closedEyes, mouth };
}

/* ------------------------------------------------------------------ */
/* 귀·팔·발·꼬리·목도리                                                */
/* ------------------------------------------------------------------ */

function teardropGeometry(width: number, height: number, depth: number, bevel: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(width * 0.85, height * 0.05, width, height * 0.42, width * 0.82, height * 0.74);
  s.bezierCurveTo(width * 0.62, height * 0.95, width * 0.3, height, 0, height);
  s.bezierCurveTo(-width * 0.3, height, -width * 0.62, height * 0.95, -width * 0.82, height * 0.74);
  s.bezierCurveTo(-width, height * 0.42, -width * 0.85, height * 0.05, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth, steps: 1, bevelEnabled: true,
    bevelThickness: bevel, bevelSize: bevel * 0.85, bevelSegments: 6, curveSegments: 28
  });
  g.center();
  g.translate(0, height / 2, 0);
  return g;
}


function catEarGeometry(width: number, height: number, depth: number, bevel: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-width, 0);
  s.bezierCurveTo(-width * 0.92, height * 0.38, -width * 0.45, height * 0.78, 0, height);
  s.bezierCurveTo(width * 0.45, height * 0.78, width * 0.92, height * 0.38, width, 0);
  s.bezierCurveTo(width * 0.45, -height * 0.07, -width * 0.45, -height * 0.07, -width, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth, steps: 1, bevelEnabled: true,
    bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 5, curveSegments: 24
  });
  g.center();
  g.translate(0, height / 2, 0);
  return g;
}

function rememberBase(object: THREE.Group) {
  object.userData.baseScale = object.scale.clone();
  object.userData.baseQuaternion = object.quaternion.clone();
}

export function buildDedicatedModel(kind: DedicatedKind): DedicatedModel {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const anchors: PlushParts["anchors"] = [];
  const bodyLocal: THREE.Group[] = [];
  const ears: PlushParts["ears"] = [];
  const arms: THREE.Group[] = [];
  const feet: THREE.Group[] = [];

  const furColor = kind === "bear" ? "#e2a968" : "#fffaf2";
  const furSheen = kind === "bear" ? "#f2cb9c" : "#ffe9dc";
  const furM = vinyl(furColor, furSheen);
  const innerEarM = vinyl(kind === "bear" ? "#f3ddba" : "#f6bcc9", "#ffd9e2");
  materials.push(furM, innerEarM);

  const addAnchor = (object: THREE.Group, x: number, y: number, z: number, lift: number) => {
    rememberBase(object);
    anchors.push({ object, anchor: new THREE.Vector3(x, y, z), lift });
  };

  // 얼굴 — 머리 앞면에 한 그룹으로 붙는다.
  const face = buildFace(kind, geometries, materials);
  const faceY = kind === "bear" ? 0.52 : 0.6;
  const faceZ = kind === "bear" ? 1.1 : 1.12;
  addAnchor(face.group, 0, faceY, faceZ, 0.02);
  arms.push(face.group); // 변형 비율 공유용 (applyPlushDeformation의 arms 경로)

  if (kind === "bunny") {
    const earG = teardropGeometry(0.3, 1.38, 0.11, 0.09);
    const innerG = teardropGeometry(0.17, 1.08, 0.03, 0.035);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, 0.08, 0.1);
      ear.add(outer, inner);
      ear.rotation.z = side * -0.1;
      ear.rotation.x = -0.04;
      addAnchor(ear, side * 0.46, 1.32, 0.02, -0.24);
      ears.push({ object: ear, side });
    }
    // 초승달 — 이마의 작은 금색 마크.
    const goldM = new THREE.MeshPhysicalMaterial({ color: "#f0d48a", roughness: 0.35, metalness: 0.35, clearcoat: 0.3 });
    materials.push(goldM);
    const crescentShape = new THREE.Shape();
    crescentShape.absarc(0, 0, 0.15, Math.PI * 0.34, Math.PI * 1.66, false);
    crescentShape.bezierCurveTo(-0.1, -0.09, -0.1, 0.09, Math.cos(Math.PI * 0.34) * 0.15, Math.sin(Math.PI * 0.34) * 0.15);
    const crescentG = new THREE.ExtrudeGeometry(crescentShape, {
      depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 3, curveSegments: 32
    });
    crescentG.center();
    geometries.push(crescentG);
    const crescentGroup = new THREE.Group();
    const crescent = new THREE.Mesh(crescentG, goldM);
    crescent.rotation.z = 1.15;
    crescent.scale.setScalar(0.88);
    crescentGroup.add(crescent);
    addAnchor(crescentGroup, 0, 1.08, 0.92, 0.03);
    arms.push(crescentGroup);

    // 목도리 — 잘록한 목을 감는 납작한 니트 링 + 앞 꼬리.
    const scarfM = vinyl("#f4a79b", "#ffd3c8", 0.78);
    const scarfDarkM = vinyl("#e58f86", "#f4b8ae", 0.78);
    materials.push(scarfM, scarfDarkM);
    const ringG = new THREE.TorusGeometry(0.87, 0.28, 28, 96);
    geometries.push(ringG);
    const scarf = new THREE.Group();
    const ring = new THREE.Mesh(ringG, scarfM);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(1.05, 0.94, 0.82);
    ring.rotation.z = 0.03;
    scarf.add(ring);
    scarf.position.set(0, 0.0, 0);
    bodyLocal.push(scarf);
    const flapShape = new THREE.Shape();
    const fw = 0.27, fh = 0.3, fr = 0.07;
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
      depth: 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16
    });
    tailG.center();
    const bandG = new THREE.CapsuleGeometry(0.19, 0.04, 8, 20);
    const fringeG = new THREE.CapsuleGeometry(0.024, 0.09, 4, 8);
    geometries.push(tailG, bandG, fringeG);
    const scarfTail = new THREE.Group();
    const tail = new THREE.Mesh(tailG, scarfM);
    tail.scale.set(1, 1, 1);
    tail.rotation.z = 0.08;
    const band = new THREE.Mesh(bandG, scarfDarkM);
    band.position.set(0.02, -0.26, 0.05);
    band.scale.set(1, 1, 0.44);
    band.rotation.z = 0.08;
    scarfTail.add(tail); void band;
    for (let i = -1.5; i <= 1.5; i += 1) {
      const fringe = new THREE.Mesh(fringeG, scarfDarkM);
      fringe.position.set(0.03 + i * 0.08, -0.38, 0.02);
      scarfTail.add(fringe);
    }
    scarfTail.position.set(0.38, -0.42, 0.98);
    scarfTail.rotation.x = 0.12;
    bodyLocal.push(scarfTail);
  }

  if (kind === "bear") {
    const earG = new THREE.SphereGeometry(0.34, 32, 24);
    const innerG = new THREE.SphereGeometry(0.19, 24, 18);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      outer.scale.set(1, 1, 0.6);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, -0.02, 0.17);
      inner.scale.set(1.1, 1.1, 0.45);
      ear.add(outer, inner);
      ear.rotation.z = side * -0.08;
      addAnchor(ear, side * 0.82, 1.27, 0, 0.02);
      ears.push({ object: ear, side });
    }
  }

  if (kind === "cat") {
    const blackM = vinyl("#35302f", "#5a4f4c");
    materials.push(blackM);
    const earG = catEarGeometry(0.34, 0.6, 0.09, 0.06);
    const innerG = catEarGeometry(0.18, 0.4, 0.03, 0.025);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, side > 0 ? blackM : furM);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, 0.04, 0.09);
      ear.add(outer, inner);
      ear.rotation.z = side * -0.12;
      addAnchor(ear, side * 0.78, 1.28, 0, -0.18);
      ears.push({ object: ear, side });
    }
    // 꼬리 — 몸 왼쪽 아래에서 나와 낮게 서고 끝만 검다.
    const tailFurM = vinyl("#f8ecdc", "#ffe9dc");
    materials.push(tailFurM);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, -1.14, -0.4),
      new THREE.Vector3(-1.2, -1.16, -0.22),
      new THREE.Vector3(-1.42, -0.98, -0.06),
      new THREE.Vector3(-1.46, -0.62, 0),
      new THREE.Vector3(-1.42, -0.36, 0.02)
    ]);
    const tailWhiteG = new THREE.TubeGeometry(curve, 40, 0.19, 20, false);
    const tipCurve = new THREE.CatmullRomCurve3([
      curve.getPointAt(0.66), curve.getPointAt(0.84), curve.getPointAt(1)
    ]);
    const tailBlackG = new THREE.TubeGeometry(tipCurve, 16, 0.196, 20, false);
    const tipG = new THREE.SphereGeometry(0.19, 22, 18);
    geometries.push(tailWhiteG, tailBlackG, tipG);
    const tail = new THREE.Group();
    tail.add(new THREE.Mesh(tailWhiteG, tailFurM), new THREE.Mesh(tailBlackG, blackM));
    const tip = new THREE.Mesh(tipG, blackM);
    tip.position.copy(curve.getPointAt(1));
    tail.add(tip);
    bodyLocal.push(tail);
  }

  // 팔·발 (종별 위치/크기).
  const armG = new THREE.CapsuleGeometry(kind === "bear" ? 0.26 : 0.17, kind === "bear" ? 0.24 : 0.18, 12, 24);
  const footG = new THREE.SphereGeometry(kind === "bear" ? 0.32 : 0.29, 28, 22);
  geometries.push(armG, footG);
  const armAnchor = kind === "bear" ? { x: 1.18, y: -0.38, z: 0.24 } : { x: 1.08, y: -0.48, z: 0.2 };
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    const limb = new THREE.Mesh(armG, furM);
    limb.position.y = -0.16;
    limb.scale.set(1.12, 1, 0.85);
    arm.add(limb);
    if (kind === "cat" && side < 0) {
      // 시안처럼 앞발 하나를 배 앞에 살짝 들어 올린다.
      arm.rotation.z = -0.8;
      arm.rotation.x = -0.5;
      addAnchor(arm, -0.36, -0.56, 0.82, -0.04);
    } else if (kind === "cat") {
      arm.rotation.z = 0.42;
      arm.rotation.x = -0.2;
      addAnchor(arm, 1.06, -0.52, 0.3, -0.05);
    } else {
      arm.rotation.z = side * 0.42;
      arm.rotation.x = -0.18;
      addAnchor(arm, side * armAnchor.x, armAnchor.y, armAnchor.z, -0.05);
    }
    arms.push(arm);

    const foot = new THREE.Group();
    const sole = new THREE.Mesh(footG, furM);
    sole.scale.set(1.08, 0.7, 1.18);
    foot.add(sole);
    addAnchor(foot, side * (kind === "bear" ? 0.58 : 0.52), -1.21, 0.5, -0.12);
    feet.push(foot);
  }

  const setExpression = (press: number, pull: number) => {
    if (kind === "cat" && face.openEyes) {
      const closed = press > 0.55;
      face.openEyes.visible = !closed;
      face.closedEyes.visible = closed;
      const s = 1 + clamp(pull, 0, 1) * 0.12;
      face.openEyes.scale.set(s, s, 1);
    } else {
      const s = 1 + clamp(press, 0, 1) * 0.15;
      face.closedEyes.scale.set(s, 1 + clamp(press, 0, 1) * 0.3, 1);
    }
    const mouthScale = 1 + clamp(pull, 0, 1) * 0.18;
    face.mouth.scale.set(mouthScale, mouthScale, 1);
  };

  return {
    body: buildBody(kind),
    parts: { anchors, bodyLocal, ears, arms, feet, geometries, materials },
    setExpression
  };
}
