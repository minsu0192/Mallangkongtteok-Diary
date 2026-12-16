import * as THREE from "three";
import type { MalangGeometryBuild } from "./buildMalangGeometry";
import type { PlushParts } from "./plushParts";

/**
 * 캐릭터별 전용 3D 모델 — 달토끼 / 곰돌이 / 야옹이 (새 설계).
 *
 * 기준 시안: workspace/mallangkong-3d-illustration-design/design-board-v1.png
 * 시안 비율을 그대로 옮긴다:
 *  - 달토끼: 큰 둥근 머리 + 작은 배 몸통, 길고 좁은 귀(안쪽 분홍),
 *    작고 얇은 ∩ 감은 눈, 작은 코·w입, 옅게 번지는 볼터치,
 *    이마의 작은 금색 초승달, 분홍 니트 목도리.
 *  - 곰돌이: 한 덩어리 배 모양 몸, 작은 둥근 귀, 얇은 ∩ 눈,
 *    크림 주둥이 + 벌린 D자 입, 둥글게 번지는 볼터치.
 *  - 야옹이: 큰 머리 + 작은 몸통, 삼각 귀(오른쪽 검은 반점),
 *    크고 동그랗고 반짝이는 눈(게슴츠레하지 않게), 작은 코·w입,
 *    수염, 꼬리 끝 검정, 앞발 하나를 배 앞에 든 포즈.
 *
 * 몸통은 머리/몸통 타원체를 합친 전용 조형이고 소프트바디 물리가
 * 그대로 변형시킨다. 파츠는 표면 앵커 + 몸 변형 비율 공유로 따라간다.
 */

export type DedicatedKind = "bunny" | "bear" | "cat";

export interface DedicatedModel {
  body: MalangGeometryBuild;
  parts: PlushParts;
  setExpression: (press: number, pull: number) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (v: number, lo: number, hi: number) => THREE.MathUtils.smoothstep(v, lo, hi);

function vinyl(color: string, sheenColor: string, roughness = 0.52): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 0,
    clearcoat: 0.34,
    clearcoatRoughness: 0.52,
    sheen: 0.5,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(sheenColor)
  });
}

/* ------------------------------------------------------------------ */
/* 몸통: 머리 + 몸통 타원체 합성                                       */
/* ------------------------------------------------------------------ */

interface EllipsoidSpec {
  center: [number, number, number];
  radii: [number, number, number];
}

const BODY_SPECS: Record<DedicatedKind, EllipsoidSpec[]> = {
  bunny: [
    { center: [0, 0.56, 0], radii: [1.07, 0.9, 0.88] },
    { center: [0, -0.66, 0], radii: [0.99, 0.84, 0.82] }
  ],
  bear: [
    { center: [0, 0.28, 0], radii: [1.1, 1.14, 0.92] },
    { center: [0, -0.64, 0], radii: [1.12, 0.86, 0.9] }
  ],
  cat: [
    { center: [0, 0.58, 0], radii: [1.09, 0.92, 0.89] },
    { center: [0, -0.7, 0], radii: [0.97, 0.84, 0.8] }
  ]
};

const BODY_COLORS: Record<DedicatedKind, { inner: string; mid: string; outer: string; belly: string }> = {
  bunny: { inner: "#fffdf7", mid: "#fbf0df", outer: "#eed8c0", belly: "#fff9ef" },
  bear: { inner: "#eebd85", mid: "#e0a763", outer: "#c98a52", belly: "#eec088" },
  cat: { inner: "#fffdf7", mid: "#fbf1e0", outer: "#ecd9c0", belly: "#fff9ef" }
};

function ellipsoidGeometry(spec: EllipsoidSpec): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 72, 52);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    pos.setXYZ(
      i,
      pos.getX(i) * spec.radii[0] + spec.center[0],
      pos.getY(i) * spec.radii[1] + spec.center[1],
      pos.getZ(i) * spec.radii[2] + spec.center[2]
    );
  }
  g.computeVertexNormals();
  return g;
}

function mergeGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertexTotal = 0;
  let indexTotal = 0;
  for (const g of parts) {
    vertexTotal += g.attributes.position.count;
    indexTotal += g.index ? g.index.count : 0;
  }
  const position = new Float32Array(vertexTotal * 3);
  const normal = new Float32Array(vertexTotal * 3);
  const uv = new Float32Array(vertexTotal * 2);
  const index = new Uint32Array(indexTotal);
  let vOff = 0;
  let iOff = 0;
  for (const g of parts) {
    position.set(g.attributes.position.array as Float32Array, vOff * 3);
    normal.set(g.attributes.normal.array as Float32Array, vOff * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as Float32Array, vOff * 2);
    if (g.index) {
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i += 1) index[iOff + i] = Number(idx[i]) + vOff;
      iOff += idx.length;
    }
    vOff += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  return merged;
}

function buildBody(kind: DedicatedKind): MalangGeometryBuild {
  const geometry = mergeGeometries(BODY_SPECS[kind].map(ellipsoidGeometry));
  const position = geometry.attributes.position;
  const colors = BODY_COLORS[kind];
  const inner = new THREE.Color(colors.inner);
  const mid = new THREE.Color(colors.mid);
  const outer = new THREE.Color(colors.outer);
  const belly = new THREE.Color(colors.belly);
  const capBlack = new THREE.Color("#38322f");
  const lightDir = new THREE.Vector3(-0.35, 0.4, 0.88).normalize();
  const color = new Float32Array(position.count * 3);

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const prox = clamp((x * lightDir.x + y * lightDir.y + z * lightDir.z) / len, -1, 1);
    const t = smooth((1 - prox) / 2, 0.05, 0.95);
    const c = new THREE.Color();
    if (t < 0.45) c.lerpColors(inner, mid, t / 0.45);
    else c.lerpColors(mid, outer, (t - 0.45) / 0.55);

    const bellyDist = Math.hypot(x / 0.62, (y + 0.85) / 0.6);
    const bellyMix = (1 - smooth(bellyDist, 0.7, 1.05)) * smooth(z, 0.2, 0.7);
    c.lerp(belly, bellyMix * (kind === "bear" ? 0.18 : 0.55));

    if (kind === "cat") {
      // 오른쪽 귀에서 정수리로 번지는 검은 반점 (시안 그대로).
      const capDist = Math.hypot((x - 0.82) / 0.72, (y - 1.5) / 0.5, (z - 0.05) / 1.0);
      c.lerp(capBlack, 1 - smooth(capDist, 0.78, 0.98));
    }
    color[i * 3] = c.r;
    color[i * 3 + 1] = c.g;
    color[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));

  const restPositions = Float32Array.from(position.array as Float32Array);
  const restNormals = Float32Array.from(geometry.attributes.normal.array as Float32Array);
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
/* 얼굴                                                                */
/* ------------------------------------------------------------------ */

function arcTube(points: THREE.Vector3[], radius: number, material: THREE.Material, geometries: THREE.BufferGeometry[]): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 28, radius, 10, false);
  geometries.push(geometry);
  return new THREE.Mesh(geometry, material);
}

/** 시안의 작고 얇은 ∩ 감은 눈. 바깥 끝이 살짝 처진다. */
function closedEye(side: number, material: THREE.Material, geometries: THREE.BufferGeometry[]): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * (i / 10);
    const localX = Math.cos(a) * 0.15;
    pts.push(new THREE.Vector3(
      side * 0.44 + localX,
      Math.sin(a) * 0.1 - Math.max(0, side * localX) * 0.18,
      -((side * 0.44 + localX) ** 2) * 0.32 + 0.062
    ));
  }
  return arcTube(pts, 0.022, material, geometries);
}

let blushTexture: THREE.CanvasTexture | null = null;
function getBlushTexture(): THREE.CanvasTexture {
  if (blushTexture) return blushTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(246,150,158,0.85)");
    grad.addColorStop(0.55, "rgba(246,150,158,0.42)");
    grad.addColorStop(1, "rgba(246,150,158,0)");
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
  mouth: THREE.Group;
}

function buildFace(kind: DedicatedKind, geometries: THREE.BufferGeometry[], materials: THREE.Material[]): FaceRig {
  const darkM = vinyl("#4a3226", "#6b4a38", 0.42);
  const blushM = new THREE.MeshBasicMaterial({
    map: getBlushTexture(), transparent: true, depthWrite: false,
    opacity: kind === "bear" ? 0.95 : 0.8
  });
  materials.push(darkM, blushM);
  const group = new THREE.Group();
  const closedEyes = new THREE.Group();
  const mouth = new THREE.Group();
  let openEyes: THREE.Group | null = null;

  // 옅게 번지는 볼터치 (경계 없는 그라데이션).
  const blushG = new THREE.PlaneGeometry(kind === "bear" ? 0.56 : 0.48, kind === "bear" ? 0.48 : 0.36);
  geometries.push(blushG);
  for (const side of [-1, 1]) {
    const blush = new THREE.Mesh(blushG, blushM);
    blush.position.set(side * (kind === "bear" ? 0.74 : 0.66), kind === "bear" ? -0.26 : -0.2, -0.16);
    blush.rotation.y = side * 0.55;
    blush.renderOrder = 2;
    group.add(blush);
  }

  if (kind === "cat") {
    // 크고 동그랗고 반짝이는 눈.
    openEyes = new THREE.Group();
    const irisM = vinyl("#7a4a26", "#9a6538", 0.28);
    const pupilM = vinyl("#20140e", "#38261c", 0.22);
    const hiM = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    materials.push(irisM, pupilM, hiM);
    const irisG = new THREE.SphereGeometry(0.165, 36, 28);
    const pupilG = new THREE.SphereGeometry(0.098, 28, 22);
    const hiG = new THREE.SphereGeometry(0.048, 16, 12);
    const hi2G = new THREE.SphereGeometry(0.024, 12, 10);
    geometries.push(irisG, pupilG, hiG, hi2G);
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      const iris = new THREE.Mesh(irisG, irisM);
      iris.scale.set(0.94, 1.06, 0.48);
      const pupil = new THREE.Mesh(pupilG, pupilM);
      pupil.position.z = 0.055;
      pupil.scale.set(0.92, 1.04, 0.48);
      const hi = new THREE.Mesh(hiG, hiM);
      hi.position.set(-0.055, 0.065, 0.105);
      const hi2 = new THREE.Mesh(hi2G, hiM);
      hi2.position.set(0.06, -0.055, 0.105);
      // 얇은 윗눈꺼풀선.
      const lidPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i += 1) {
        const a = Math.PI * (0.08 + 0.84 * (i / 10));
        lidPts.push(new THREE.Vector3(Math.cos(a) * 0.165, Math.sin(a) * 0.175, 0.045));
      }
      const lid = arcTube(lidPts, 0.014, darkM, geometries);
      eye.add(iris, pupil, hi, hi2, lid);
      eye.position.set(side * 0.44, 0, -0.02);
      eye.rotation.y = side * 0.3;
      openEyes.add(eye);
    }
    group.add(openEyes);
  }
  for (const side of [-1, 1]) {
    closedEyes.add(closedEye(side, darkM, geometries));
  }
  closedEyes.visible = kind !== "cat";
  group.add(closedEyes);

  if (kind === "bear") {
    const muzzleM = vinyl("#f7e3c2", "#fbeed3", 0.55);
    const noseM = vinyl("#5a3a2a", "#7a5240", 0.4);
    const mouthM = vinyl("#7a3b32", "#96504a", 0.5);
    const tongueM = vinyl("#f28c96", "#f7b3bc", 0.5);
    materials.push(muzzleM, noseM, mouthM, tongueM);
    const muzzleG = new THREE.SphereGeometry(0.34, 40, 30);
    const noseG = new THREE.SphereGeometry(0.075, 22, 18);
    const mouthShape = new THREE.Shape();
    mouthShape.moveTo(-0.19, 0);
    mouthShape.absarc(0, 0, 0.19, Math.PI, Math.PI * 2, false);
    mouthShape.lineTo(-0.19, 0);
    const mouthG = new THREE.ExtrudeGeometry(mouthShape, {
      depth: 0.04, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 3, curveSegments: 36
    });
    const tongueShape = new THREE.Shape();
    tongueShape.moveTo(-0.125, 0);
    tongueShape.absarc(0, 0, 0.125, Math.PI, Math.PI * 2, false);
    tongueShape.lineTo(-0.125, 0);
    const tongueG = new THREE.ExtrudeGeometry(tongueShape, {
      depth: 0.025, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.011, bevelSegments: 3, curveSegments: 32
    });
    geometries.push(muzzleG, noseG, mouthG, tongueG);
    const muzzle = new THREE.Mesh(muzzleG, muzzleM);
    muzzle.position.set(0, -0.36, -0.1);
    muzzle.scale.set(1.08, 0.98, 0.58);
    const nose = new THREE.Mesh(noseG, noseM);
    nose.position.set(0, -0.2, 0.12);
    nose.scale.set(1.3, 0.82, 0.7);
    const openMouth = new THREE.Mesh(mouthG, mouthM);
    openMouth.scale.setScalar(0.82);
    openMouth.position.set(0, -0.36, 0.1);
    const tongue = new THREE.Mesh(tongueG, tongueM);
    tongue.scale.setScalar(0.82);
    tongue.position.set(0, -0.43, 0.14);
    mouth.add(muzzle, nose, openMouth, tongue);
  } else {
    const noseM = vinyl("#e88ba0", "#f4b3c2", 0.45);
    materials.push(noseM);
    const noseG = new THREE.SphereGeometry(0.04, 20, 16);
    geometries.push(noseG);
    const nose = new THREE.Mesh(noseG, noseM);
    nose.position.set(0, -0.17, 0.03);
    nose.scale.set(1.35, 0.78, 0.7);
    mouth.add(nose);
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 8; i += 1) {
        const a = Math.PI + Math.PI * (i / 8);
        pts.push(new THREE.Vector3(side * 0.06 + Math.cos(a) * 0.06, -0.22 + Math.sin(a) * 0.048, 0.02));
      }
      mouth.add(arcTube(pts, 0.0135, darkM, geometries));
    }
    if (kind === "cat") {
      const whiskerM = new THREE.MeshPhysicalMaterial({ color: "#cbb49c", roughness: 0.7, transparent: true, opacity: 0.55 });
      materials.push(whiskerM);
      for (const side of [-1, 1]) {
        for (let r = 0; r < 3; r += 1) {
          const y = -0.14 - r * 0.065;
          const pts = [
            new THREE.Vector3(side * 0.6, y, -0.08),
            new THREE.Vector3(side * 0.88, y + 0.02 - r * 0.018, -0.2),
            new THREE.Vector3(side * 1.1, y + 0.015 - r * 0.04, -0.36)
          ];
          mouth.add(arcTube(pts, 0.0085, whiskerM, geometries));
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

/** 끝이 좁아지는 타원체 (토끼 귀·고양이 귀·팔). */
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

  const furColor = kind === "bear" ? "#e0a763" : "#fffaf2";
  const furSheen = kind === "bear" ? "#f2cb9c" : "#ffe9dc";
  const furM = vinyl(furColor, furSheen);
  const innerEarM = vinyl(kind === "bear" ? "#f3ddba" : "#f6bcc9", "#ffd9e2");
  materials.push(furM, innerEarM);

  const addAnchor = (object: THREE.Group, x: number, y: number, z: number, lift: number) => {
    rememberBase(object);
    anchors.push({ object, anchor: new THREE.Vector3(x, y, z), lift });
  };

  const face = buildFace(kind, geometries, materials);
  const faceAnchor = kind === "bear" ? { y: 0.6, z: 0.88 } : { y: 0.5, z: 0.85 };
  addAnchor(face.group, 0, faceAnchor.y, faceAnchor.z, 0.03);
  arms.push(face.group);

  if (kind === "bunny") {
    const earG = taperedEllipsoid(0.25, 0.68, 0.13, 0.3, 0.42);
    earG.translate(0, 0.57, 0);
    const innerG = taperedEllipsoid(0.135, 0.5, 0.05, 0.3, 0.45);
    innerG.translate(0, 0.53, 0);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, 0.02, 0.085);
      ear.add(outer, inner);
      ear.rotation.z = -side * 0.09;
      ear.rotation.x = -0.03;
      addAnchor(ear, side * 0.44, 1.4, 0, -0.3);
      ears.push({ object: ear, side });
    }
    // 초승달 — 이마의 작은 금색 마크, 뿔이 위를 향한다.
    const goldM = new THREE.MeshPhysicalMaterial({ color: "#eed28a", roughness: 0.38, metalness: 0.3, clearcoat: 0.3 });
    materials.push(goldM);
    const crescentShape = new THREE.Shape();
    crescentShape.absarc(0, 0, 0.15, Math.PI * 0.36, Math.PI * 1.64, false);
    crescentShape.bezierCurveTo(-0.09, -0.085, -0.09, 0.085, Math.cos(Math.PI * 0.36) * 0.15, Math.sin(Math.PI * 0.36) * 0.15);
    const crescentG = new THREE.ExtrudeGeometry(crescentShape, {
      depth: 0.028, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.009, bevelSegments: 3, curveSegments: 36
    });
    crescentG.center();
    geometries.push(crescentG);
    const crescentGroup = new THREE.Group();
    const crescent = new THREE.Mesh(crescentG, goldM);
    crescent.rotation.z = 1.25;
    crescent.scale.setScalar(1.18);
    crescentGroup.add(crescent);
    addAnchor(crescentGroup, -0.05, 1.16, 0.72, 0.03);
    arms.push(crescentGroup);

    // 목도리 — 목을 감는 부드러운 니트 링 + 앞 꼬리 플랩.
    const scarfM = vinyl("#f2a49c", "#ffd3c8", 0.8);
    const scarfDarkM = vinyl("#e58f86", "#f4b8ae", 0.8);
    materials.push(scarfM, scarfDarkM);
    const ringG = new THREE.TorusGeometry(0.78, 0.3, 32, 100);
    geometries.push(ringG);
    const scarf = new THREE.Group();
    const ring = new THREE.Mesh(ringG, scarfM);
    ring.rotation.x = Math.PI / 2 + 0.05;
    ring.scale.set(1.05, 0.94, 0.52);
    scarf.add(ring);
    scarf.position.set(0, -0.12, 0);
    bodyLocal.push(scarf);

    const flapShape = new THREE.Shape();
    const fw = 0.23, fh = 0.34, fr = 0.06;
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
      depth: 0.06, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.028, bevelSegments: 4, curveSegments: 16
    });
    tailG.center();
    const fringeG = new THREE.CapsuleGeometry(0.02, 0.08, 4, 8);
    geometries.push(tailG, fringeG);
    const scarfTail = new THREE.Group();
    const tail = new THREE.Mesh(tailG, scarfM);
    tail.rotation.z = 0.05;
    scarfTail.add(tail);
    for (let i = -1.5; i <= 1.5; i += 1) {
      const fringe = new THREE.Mesh(fringeG, scarfDarkM);
      fringe.position.set(i * 0.09, -0.4, 0.01);
      scarfTail.add(fringe);
    }
    scarfTail.position.set(0.42, -0.62, 0.82);
    scarfTail.rotation.x = 0.1;
    bodyLocal.push(scarfTail);
  }

  if (kind === "bear") {
    const earG = new THREE.SphereGeometry(0.34, 36, 28);
    const innerG = new THREE.SphereGeometry(0.165, 28, 22);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, furM);
      outer.scale.set(1, 1, 0.58);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, -0.01, 0.14);
      inner.scale.set(1.05, 1.05, 0.45);
      ear.add(outer, inner);
      ear.rotation.z = -side * 0.06;
      addAnchor(ear, side * 0.84, 1.26, 0, -0.06);
      ears.push({ object: ear, side });
    }
  }

  if (kind === "cat") {
    const blackM = vinyl("#38322f", "#5a4f4c");
    materials.push(blackM);
    const earG = taperedEllipsoid(0.3, 0.38, 0.13, 0.78, 0.25);
    earG.translate(0, 0.3, 0);
    const innerG = taperedEllipsoid(0.16, 0.26, 0.05, 0.75, 0.3);
    innerG.translate(0, 0.26, 0);
    geometries.push(earG, innerG);
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      const outer = new THREE.Mesh(earG, side > 0 ? blackM : furM);
      const inner = new THREE.Mesh(innerG, innerEarM);
      inner.position.set(0, 0.01, 0.09);
      ear.add(outer, inner);
      ear.rotation.z = -side * 0.1;
      addAnchor(ear, side * 0.74, 1.42, 0, -0.24);
      ears.push({ object: ear, side });
    }
    const tailFurM = vinyl("#f8ecdc", "#ffe9dc");
    materials.push(tailFurM);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.7, -1.22, -0.42),
      new THREE.Vector3(-1.12, -1.3, -0.24),
      new THREE.Vector3(-1.34, -1.12, -0.08),
      new THREE.Vector3(-1.4, -0.76, 0),
      new THREE.Vector3(-1.37, -0.48, 0.02)
    ]);
    const tailWhiteG = new THREE.TubeGeometry(curve, 44, 0.15, 22, false);
    const tipCurve = new THREE.CatmullRomCurve3([
      curve.getPointAt(0.78), curve.getPointAt(0.9), curve.getPointAt(1)
    ]);
    const tailBlackG = new THREE.TubeGeometry(tipCurve, 18, 0.156, 22, false);
    const tipG = new THREE.SphereGeometry(0.15, 24, 20);
    geometries.push(tailWhiteG, tailBlackG, tipG);
    const tail = new THREE.Group();
    tail.add(new THREE.Mesh(tailWhiteG, tailFurM), new THREE.Mesh(tailBlackG, blackM));
    const tip = new THREE.Mesh(tipG, blackM);
    tip.position.copy(curve.getPointAt(1));
    tail.add(tip);
    bodyLocal.push(tail);
  }

  // 팔·발.
  const armG = taperedEllipsoid(
    kind === "bear" ? 0.24 : 0.165,
    kind === "bear" ? 0.34 : 0.28,
    kind === "bear" ? 0.2 : 0.14,
    0.25, 0.45
  );
  const footG = new THREE.SphereGeometry(1, 36, 28);
  geometries.push(armG, footG);
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    const limb = new THREE.Mesh(armG, furM);
    limb.position.y = -0.14;
    arm.add(limb);
    if (kind === "cat") {
      arm.scale.setScalar(0.82);
      arm.rotation.z = side * 0.45;
      arm.rotation.x = -0.5;
      addAnchor(arm, side * 0.5, -0.62, 0.66, -0.03);
    } else if (kind === "bear") {
      arm.rotation.z = side * 0.38;
      arm.rotation.x = -0.16;
      addAnchor(arm, side * 1.06, -0.34, 0.22, -0.04);
    } else {
      arm.rotation.z = side * 0.42;
      arm.rotation.x = -0.16;
      addAnchor(arm, side * 0.96, -0.5, 0.18, -0.04);
    }
    arms.push(arm);

    const foot = new THREE.Group();
    const sole = new THREE.Mesh(footG, furM);
    sole.scale.set(kind === "bear" ? 0.32 : 0.29, 0.19, 0.36);
    foot.add(sole);
    addAnchor(foot, side * (kind === "bear" ? 0.56 : 0.45), -1.42, 0.44, -0.1);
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
