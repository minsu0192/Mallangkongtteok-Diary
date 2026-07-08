import * as THREE from "three";

export interface MalangGeometryBuild {
  geometry: THREE.BufferGeometry;
  /** 빌드 시점의 정점 위치(로컬 좌표). 물리 시뮬레이션의 "원래 위치" 기준점 — 절대 바뀌지 않는다. */
  restPositions: Float32Array;
  /** 빌드 시점의 정점 노멀. 눌림 힘의 방향(표면 안쪽) 계산에 쓰인다. */
  restNormals: Float32Array;
  originalCenter: THREE.Vector3;
  originalAvgRadius: number;
  vertexCount: number;
}

const HIGHLIGHT_DIR = new THREE.Vector3(-0.35, 0.32, 0.9).normalize();
const COLOR_INNER = new THREE.Color("#f0c98d");
const COLOR_MID = new THREE.Color("#c8884b");
const COLOR_OUTER = new THREE.Color("#865030");

function bakeBaseColor(nx: number, ny: number, nz: number): THREE.Color {
  const proximity = THREE.MathUtils.clamp(nx * HIGHLIGHT_DIR.x + ny * HIGHLIGHT_DIR.y + nz * HIGHLIGHT_DIR.z, -1, 1);
  const t = (1 - proximity) / 2; // 0 = 하이라이트 극점, 1 = 반대편 극점
  const color = new THREE.Color();
  if (t < 0.42) {
    color.lerpColors(COLOR_INNER, COLOR_MID, t / 0.42);
  } else {
    color.lerpColors(COLOR_MID, COLOR_OUTER, (t - 0.42) / 0.58);
  }
  return color;
}

/**
 * 감자형 말랑이 블롭 지오메트리를 만든다.
 *
 * 아이코사헤드론을 베이스로, 2D 앱(App.tsx makePotatoPoints)의 wobble 공식을 구면 각도(theta/phi)
 * 기준 2변수 버전으로 이식해 울퉁불퉁한 실루엣을 재현하고, Y축을 살짝 눌러 기존의 납작한 비율
 * (ry = rx*0.8)도 맞춘다.
 *
 * 이 함수는 빌드 시 한 번만 호출된다 — 정점별 할당(new THREE.Color 등)이 있어도 매 프레임 실행되는
 * 물리 루프와는 무관하므로 성능에 영향이 없다.
 */
export function buildMalangGeometry(radius: number, detail = 3): MalangGeometryBuild {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const position = geometry.attributes.position;
  const vertexCount = position.count;

  const uv = new Float32Array(vertexCount * 2);
  const color = new Float32Array(vertexCount * 3);
  const ySquash = 0.85;

  for (let i = 0; i < vertexCount; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);

    const theta = Math.atan2(z, x);
    const phi = Math.acos(THREE.MathUtils.clamp(y / radius, -1, 1));
    const wobble = 1 + Math.sin(theta * 3.1) * 0.05 + Math.cos(phi * 5.3) * 0.03 + Math.sin(theta * 2.2 + phi * 1.7) * 0.02;

    const nx = (x / radius) * wobble;
    const ny = (y / radius) * wobble * ySquash;
    const nz = (z / radius) * wobble;
    const newX = nx * radius;
    const newY = ny * radius;
    const newZ = nz * radius;
    position.setXYZ(i, newX, newY, newZ);

    // 정면 직교 투영 UV(아이코사헤드론 기본 UV의 극점 이음선을 피하기 위해 별도로 굽는다).
    uv[i * 2] = THREE.MathUtils.clamp(newX / radius, -1, 1) * 0.5 + 0.5;
    uv[i * 2 + 1] = THREE.MathUtils.clamp(newY / (radius * ySquash), -1, 1) * 0.5 + 0.5;

    const dirLen = Math.hypot(newX, newY, newZ) || 1;
    const baseColor = bakeBaseColor(newX / dirLen, newY / dirLen, newZ / dirLen);
    color[i * 3] = baseColor.r;
    color[i * 3 + 1] = baseColor.g;
    color[i * 3 + 2] = baseColor.b;
  }

  position.needsUpdate = true;
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.computeVertexNormals();

  const restPositions = Float32Array.from(position.array as Float32Array);
  const restNormals = Float32Array.from(geometry.attributes.normal.array as Float32Array);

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
  const originalAvgRadius = radiusSum / vertexCount;

  return { geometry, restPositions, restNormals, originalCenter, originalAvgRadius, vertexCount };
}
