import * as THREE from "three";

/**
 * 봉제 인형 파츠(귀·팔·발·꼬리) — 곰돌이/야옹이 일러스트 재현용.
 *
 * 달토끼 v4와 같은 원칙: 파츠는 몸 표면에 붙되(anchor), 찌그러짐/늘어남은
 * 몸의 실제 변형 비율(width/height/depth ratio)을 공유한다. 파츠가 따로
 * 놀거나 몸을 뚫지 않도록 베이스는 몸 안에 살짝 묻고, 꼬리는 몸 실루엣
 * 바깥 곡선을 따라 커스텀 튜브로 만든다.
 *
 * 좌표계는 몸 로컬(BLOB_RADIUS = 1.4 기준), 정면이 +z.
 */

export interface PlushPartAnchor {
  object: THREE.Group;
  anchor: THREE.Vector3;
  lift: number;
}

export interface PlushParts {
  anchors: PlushPartAnchor[];
  /** 몸 로컬 좌표로 이미 지어진 파츠(꼬리). mesh에 그대로 붙인다. */
  bodyLocal: THREE.Group[];
  ears: Array<{ object: THREE.Group; side: number }>;
  arms: THREE.Group[];
  feet: THREE.Group[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function plushMaterial(color: string, sheenColor: string): THREE.MeshPhysicalMaterial {
  // 무광 봉제 질감: clearcoat 없이 sheen만 살짝.
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.58,
    clearcoat: 0.32,
    clearcoatRoughness: 0.55,
    sheen: 0.5,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(sheenColor)
  });
}

/** 반지름이 변하는 튜브(꼬리용). 곡선 구간 [tStart, tEnd]만 만든다. */
function taperedTube(
  curve: THREE.CatmullRomCurve3,
  tStart: number,
  tEnd: number,
  radiusAt: (t: number) => number,
  segments = 40,
  radialSegments = 16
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
 * 몸 변형 비율을 모든 파츠에 공유 적용한다.
 * 귀는 몸이 눌리면 짧아지며 바깥으로 접히고, 늘어나면 길어진다.
 * 호출 전에 각 파츠의 quaternion은 표면 부착(또는 기본 자세)으로
 * 리셋되어 있어야 한다 — 여기서 접힘 회전만 곱한다.
 */
export function applyPlushDeformation(
  parts: PlushParts,
  widthRatio: number,
  heightRatio: number,
  depthRatio: number
) {
  const squash = clamp(1 - heightRatio, -0.22, 0.32);
  const fold = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  for (const { object, side } of parts.ears) {
    const base = object.userData.baseScale as THREE.Vector3;
    object.scale.set(
      base.x * clamp(Math.pow(widthRatio, 0.35), 0.88, 1.12),
      base.y * clamp(Math.pow(heightRatio, 0.5), 0.84, 1.14),
      base.z
    );
    fold.setFromAxisAngle(zAxis, -side * squash * 0.08);
    object.quaternion.multiply(fold);
  }
  for (const arm of parts.arms) {
    const base = arm.userData.baseScale as THREE.Vector3;
    arm.scale.set(
      base.x * clamp(Math.pow(widthRatio, 0.4), 0.9, 1.1),
      base.y * clamp(Math.pow(heightRatio, 0.5), 0.86, 1.12),
      base.z
    );
  }
  for (const foot of parts.feet) {
    const base = foot.userData.baseScale as THREE.Vector3;
    foot.scale.set(
      base.x * clamp(Math.pow(widthRatio, 0.45), 0.88, 1.12),
      base.y * clamp(Math.pow(heightRatio, 0.4), 0.85, 1.1),
      base.z * clamp(Math.pow(depthRatio, 0.4), 0.88, 1.12)
    );
  }
  for (const local of parts.bodyLocal) {
    // 꼬리처럼 몸 로컬로 지어진 파츠는 몸의 폭/높이/깊이 비율 그대로
    // 스케일해야 몸 표면에 붙은 채 따라간다(뚫거나 뜨지 않는다).
    local.scale.set(
      clamp(widthRatio, 0.8, 1.22),
      clamp(heightRatio, 0.8, 1.2),
      clamp(depthRatio, 0.8, 1.22)
    );
  }
}

/** 곰돌이: 갈색 둥근 몸, 둥근 귀(안쪽 크림/분홍), 작은 팔/발. 머리 위 아무것도 없음. */
export function buildBearParts(): PlushParts {
  const furM = plushMaterial("#dda468", "#f2cb9c");
  const innerEarM = plushMaterial("#f3ddba", "#fbeed3");
  const innerEarCoreM = plushMaterial("#eec39f", "#f6d9ba");
  const padM = plushMaterial("#e8bd8a", "#f6d9ba");

  const earG = new THREE.SphereGeometry(0.4, 28, 20);
  const innerEarG = new THREE.SphereGeometry(0.205, 20, 14);
  const coreG = new THREE.SphereGeometry(0.08, 16, 12);
  const armG = new THREE.CapsuleGeometry(0.23, 0.2, 10, 20);
  const footG = new THREE.SphereGeometry(0.32, 24, 18);
  const padG = new THREE.SphereGeometry(0.165, 20, 14);

  const buildEar = (side: number) => {
    const ear = new THREE.Group();
    const outer = new THREE.Mesh(earG, furM);
    outer.scale.set(1, 1, 0.58);
    const inner = new THREE.Mesh(innerEarG, innerEarM);
    inner.position.set(0, -0.01, 0.14);
    inner.scale.set(1, 1, 0.42);
    const core = new THREE.Mesh(coreG, innerEarCoreM);
    core.position.set(0, -0.02, 0.205);
    core.scale.set(0.72, 0.72, 0.4);
    ear.add(outer, inner, core);
    ear.rotation.z = side * -0.1;
    rememberBase(ear);
    return ear;
  };
  const buildArm = (side: number) => {
    const arm = new THREE.Group();
    const limb = new THREE.Mesh(armG, furM);
    limb.position.y = -0.18;
    limb.scale.set(1, 1, 0.82);
    arm.add(limb);
    arm.rotation.z = side * 0.3;
    arm.rotation.x = -0.22;
    rememberBase(arm);
    return arm;
  };
  const buildFoot = () => {
    const foot = new THREE.Group();
    const sole = new THREE.Mesh(footG, furM);
    sole.scale.set(1.02, 0.78, 1.18);
    const pad = new THREE.Mesh(padG, padM);
    pad.position.set(0, -0.06, 0.34);
    pad.scale.set(1, 0.88, 0.45);
    foot.add(sole, pad);
    rememberBase(foot);
    return foot;
  };

  const leftEar = buildEar(-1);
  const rightEar = buildEar(1);
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  const leftFoot = buildFoot();
  const rightFoot = buildFoot();

  return {
    anchors: [
      { object: leftEar, anchor: new THREE.Vector3(-0.84, 1.34, 0.02), lift: -0.02 },
      { object: rightEar, anchor: new THREE.Vector3(0.84, 1.34, 0.02), lift: -0.02 },
      { object: leftArm, anchor: new THREE.Vector3(-1.12, -0.42, 0.18), lift: -0.06 },
      { object: rightArm, anchor: new THREE.Vector3(1.12, -0.42, 0.18), lift: -0.06 },
      { object: leftFoot, anchor: new THREE.Vector3(-0.55, -1.16, 0.42), lift: -0.1 },
      { object: rightFoot, anchor: new THREE.Vector3(0.55, -1.16, 0.42), lift: -0.1 }
    ],
    bodyLocal: [],
    ears: [
      { object: leftEar, side: -1 },
      { object: rightEar, side: 1 }
    ],
    arms: [leftArm, rightArm],
    feet: [leftFoot, rightFoot],
    geometries: [earG, innerEarG, coreG, armG, footG, padG],
    materials: [furM, innerEarM, innerEarCoreM, padM]
  };
}

/**
 * 야옹이: 흰 몸, 삼각 귀(캐릭터 왼쪽 = 정면 기준 오른쪽 귀에 검은 반점),
 * 꼬리 끝 검정, 작은 앞발/발.
 */
export function buildCatParts(): PlushParts {
  const furM = plushMaterial("#fffaf2", "#ffe9dc");
  const blackM = plushMaterial("#35302f", "#5a4f4c");
  const innerEarM = plushMaterial("#f4b8c4", "#ffd3dd");
  const toeM = plushMaterial("#e3c4b4", "#f3ddd2");

  // 둥근 삼각 귀: 뾰족하지 않게 베벨을 두껍게 준 압출 솔리드.
  const earShape = new THREE.Shape();
  earShape.moveTo(-0.27, 0);
  earShape.bezierCurveTo(-0.29, 0.24, -0.18, 0.42, -0.05, 0.5);
  earShape.bezierCurveTo(0.02, 0.54, 0.1, 0.52, 0.16, 0.42);
  earShape.bezierCurveTo(0.26, 0.26, 0.28, 0.12, 0.27, 0);
  earShape.bezierCurveTo(0.13, -0.06, -0.13, -0.06, -0.27, 0);
  const earG = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.08,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.075,
    bevelSize: 0.065,
    bevelSegments: 5,
    curveSegments: 20
  });
  earG.center();
  earG.translate(0, 0.23, 0);

  const innerShape = new THREE.Shape();
  innerShape.moveTo(-0.13, 0);
  innerShape.bezierCurveTo(-0.14, 0.14, -0.07, 0.27, 0, 0.32);
  innerShape.bezierCurveTo(0.07, 0.27, 0.14, 0.14, 0.13, 0);
  innerShape.bezierCurveTo(0.06, -0.03, -0.06, -0.03, -0.13, 0);
  const innerEarG = new THREE.ExtrudeGeometry(innerShape, {
    depth: 0.02,
    steps: 1,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 16
  });
  innerEarG.center();
  innerEarG.translate(0, 0.16, 0);

  const capG = new THREE.SphereGeometry(0.36, 24, 16);
  const armG = new THREE.CapsuleGeometry(0.155, 0.16, 10, 18);
  const footG = new THREE.SphereGeometry(0.3, 24, 18);
  const toeG = new THREE.CapsuleGeometry(0.015, 0.085, 4, 8);

  const buildEar = (side: number) => {
    const ear = new THREE.Group();
    // 캐릭터 왼쪽 귀(side=+1, 정면에서는 오른쪽)가 검은 반점 귀다.
    const patched = side > 0;
    const outer = new THREE.Mesh(earG, patched ? blackM : furM);
    const inner = new THREE.Mesh(innerEarG, innerEarM);
    inner.position.set(0, 0.02, 0.1);
    ear.add(outer, inner);
    if (patched) {
      // 반점이 정수리까지 살짝 번지는 일러스트 표현: 크라운에 묻힌
      // 납작한 검은 캡이 귀 베이스와 이어져 보이게 한다.
      const cap = new THREE.Mesh(capG, blackM);
      cap.position.set(-0.38, 0.02, 0.1);
      cap.scale.set(1.7, 0.66, 1.15);
      cap.rotation.z = 0.35;
      ear.add(cap);
    }
    ear.rotation.z = side * -0.14;
    ear.scale.set(1.02, 1.12, 1);
    rememberBase(ear);
    return ear;
  };
  const buildArm = (side: number) => {
    const arm = new THREE.Group();
    const limb = new THREE.Mesh(armG, furM);
    limb.position.y = -0.15;
    limb.scale.set(1, 1, 0.8);
    arm.add(limb);
    for (const dx of [-0.055, 0.055]) {
      const toe = new THREE.Mesh(toeG, toeM);
      toe.position.set(dx, -0.3, 0.12);
      toe.rotation.x = 0.5;
      arm.add(toe);
    }
    // 앞발은 몸 앞쪽에서 안쪽으로 살짝 모인다.
    arm.rotation.z = side * 0.32;
    arm.rotation.x = -0.3;
    rememberBase(arm);
    return arm;
  };
  const buildFoot = () => {
    const foot = new THREE.Group();
    const sole = new THREE.Mesh(footG, furM);
    sole.scale.set(1, 0.72, 1.15);
    foot.add(sole);
    for (const dx of [-0.1, 0.1]) {
      const toe = new THREE.Mesh(toeG, toeM);
      toe.position.set(dx, 0.09, 0.27);
      toe.rotation.x = Math.PI / 2 - 0.5;
      foot.add(toe);
    }
    rememberBase(foot);
    return foot;
  };

  const leftEar = buildEar(-1);
  const rightEar = buildEar(1);
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  const leftFoot = buildFoot();
  const rightFoot = buildFoot();

  // 꼬리: 일러스트처럼 몸 왼쪽 아래 뒤에서 나와 바닥을 따라 바깥으로
  // 빠진 뒤, 몸 실루엣과 살짝 떨어져 낮게 서고 위쪽 1/3만 검다.
  // 예전 곡선은 몸에 너무 붙어 정면에서 검은 끝만 덩어리로 보였고
  // 흰 부분은 몸 뒤에 숨어 있었다. 그래서 더 바깥·더 낮게 빼고
  // 굵게 했으며, 흰 부분은 몸보다 살짝 따뜻한 톤으로 구분한다.
  const tailFurM = plushMaterial("#f8ecdc", "#ffe9dc");
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, -1.1, -0.48),
    new THREE.Vector3(-1.24, -1.16, -0.3),
    new THREE.Vector3(-1.5, -1.02, -0.1),
    new THREE.Vector3(-1.58, -0.68, -0.02),
    new THREE.Vector3(-1.55, -0.42, 0.02)
  ]);
  const tailRadius = (t: number) => 0.165 - 0.03 * t + 0.012 * Math.sin(t * Math.PI);
  const tailWhiteG = taperedTube(tailCurve, 0, 0.7, tailRadius);
  const tailBlackG = taperedTube(tailCurve, 0.68, 1, tailRadius);
  const tailTipG = new THREE.SphereGeometry(0.136, 20, 16);
  const tail = new THREE.Group();
  const tailWhite = new THREE.Mesh(tailWhiteG, tailFurM);
  const tailBlack = new THREE.Mesh(tailBlackG, blackM);
  const tailTip = new THREE.Mesh(tailTipG, blackM);
  tailTip.position.copy(tailCurve.getPointAt(1));
  tailTip.scale.set(1, 1.1, 1);
  tail.add(tailWhite, tailBlack, tailTip);

  return {
    anchors: [
      { object: leftEar, anchor: new THREE.Vector3(-0.7, 1.3, 0), lift: -0.14 },
      { object: rightEar, anchor: new THREE.Vector3(0.7, 1.3, 0), lift: -0.14 },
      { object: leftArm, anchor: new THREE.Vector3(-0.72, -0.52, 0.66), lift: -0.04 },
      { object: rightArm, anchor: new THREE.Vector3(0.72, -0.52, 0.66), lift: -0.04 },
      { object: leftFoot, anchor: new THREE.Vector3(-0.5, -1.16, 0.42), lift: -0.1 },
      { object: rightFoot, anchor: new THREE.Vector3(0.5, -1.16, 0.42), lift: -0.1 }
    ],
    bodyLocal: [tail],
    ears: [
      { object: leftEar, side: -1 },
      { object: rightEar, side: 1 }
    ],
    arms: [leftArm, rightArm],
    feet: [leftFoot, rightFoot],
    geometries: [earG, innerEarG, capG, armG, footG, toeG, tailWhiteG, tailBlackG, tailTipG],
    materials: [furM, tailFurM, blackM, innerEarM, toeM]
  };
}
