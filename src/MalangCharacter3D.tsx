import { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildMalangGeometry } from "./game/softbody3d/buildMalangGeometry";
import { MalangSoftBody3D } from "./game/softbody3d/MalangSoftBody3D";
import { DEFAULT_MALANG_3D_PROFILE } from "./game/softbody3d/malangProfilePresets3D";
import { pointerToWorldRay, raycastProxySphere, intersectPlaneZ, type Ray } from "./game/softbody3d/proxyRaycast";
import { MalangFaceTexture } from "./game/softbody3d/faceTexture";
import { platformBridge } from "./platformBridge";

// Three.js 월드 단위. MalangSoftBody3D의 물리 상수(VOLUME_FORCE_SCALE, sleep epsilon 등)는
// blobRadius가 대략 1 안팎인 스케일을 기준으로 튜닝돼 있다.
const BLOB_RADIUS = 1.4;
// detail=3(642 정점)은 실루엣/스페큘러 하이라이트에 각진 면이 눈에 띄게 남아 detail=4(2562 정점)로
// 올렸다. 정점 간 엣지 릴랙세이션이 없는 O(V) 물리 루프라 이 정도 정점 수 증가는 비용이 크지 않다.
const ICOSAHEDRON_DETAIL = 4;
const PROXY_SPHERE_RADIUS = BLOB_RADIUS * 1.02;
// 오소그래픽 카메라의 절반 높이. 값이 작을수록 블롭이 화면에 크게 찬다 — 2D 앱의
// `rx = Math.min(width*0.43, 285)` 캡과 같은 역할(화면 비율과 무관하게 일정한 크기로 고정).
const FRUSTUM_HALF_HEIGHT = BLOB_RADIUS * 1.56;

type Grab = {
  pointerId: number;
  /** 프록시 구 표면에 클램프된 위치 — 눌림(applyPress)의 표면 접촉점으로 쓴다. */
  world: THREE.Vector3;
  lastWorld: THREE.Vector3;
  /** 구 중심을 지나는 평면에 투영된, 클램프되지 않은 위치 — 두 손가락 사이 거리(스트레치)를
   * 재는 데 쓴다. raycastProxySphere로 구한 world는 구 표면에 묶여 있어서, 손가락을 실루엣
   * 밖으로 아무리 멀리 끌어도 두 grab 사이 거리가 구 지름 이상 벌어지지 않는다 — 스트레치가
   * 거의 안 먹히는 것처럼 보이는 원인이라 별도로 추적한다. */
  planeWorld: THREE.Vector3;
  pressure: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function MalangCharacter3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    camera.position.set(0, 0, 9);
    camera.lookAt(0, 0, 0);

    // 키 라이트를 기존 2D 앱의 하이라이트 위치(좌상단)와 비슷한 방향에 둔다. 정점 노멀이 매 프레임
    // 다시 계산되므로, 여기서 나오는 스페큘러 하이라이트는 실시간으로 변형된 표면을 따라간다 —
    // "이마 빛자국이 따로 논다" 문제의 구조적 해결책.
    const keyLight = new THREE.DirectionalLight(0xfff2df, 1.9);
    keyLight.position.set(-2.2, 2.6, 3.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe9d6, 0.65);
    fillLight.position.set(2.4, -1.0, 2.0);
    scene.add(fillLight);

    const hemiLight = new THREE.HemisphereLight(0xfff8f0, 0x6b4a34, 0.78);
    scene.add(hemiLight);

    const build = buildMalangGeometry(BLOB_RADIUS, ICOSAHEDRON_DETAIL);
    const baseColors = Float32Array.from(build.geometry.attributes.color.array as Float32Array);

    const faceTexture = new MalangFaceTexture();
    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0,
      map: faceTexture.texture
    });
    // 기본 map_fragment(곱셈 블렌드)를 쓰면 얼굴 텍스처의 투명 영역(alpha=0)이 몸통 색 전체를
    // 검게 뭉개버린다. 대신 몸통 정점 컬러(color_fragment)가 먼저 적용된 뒤, 그 위에 얼굴
    // 텍스처를 알파값 기준으로 mix해 얹는다 — 눈/입이 UV를 통해 표면에 물리적으로 붙어
    // 변형되면서도, 몸통 그라디언트를 오염시키지 않는다.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <map_fragment>", "// map_fragment suppressed; face texture blended in color_fragment below")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          #ifdef USE_MAP
          {
            vec4 faceTexel = texture2D( map, vMapUv );
            diffuseColor.rgb = mix( diffuseColor.rgb, faceTexel.rgb, faceTexel.a );
          }
          #endif`
        );
    };

    const mesh = new THREE.Mesh(build.geometry, material);
    scene.add(mesh);

    const physics = new MalangSoftBody3D(build, DEFAULT_MALANG_3D_PROFILE, BLOB_RADIUS);

    const grabs = new Map<number, Grab>();
    const scratchRay: Ray = { origin: new THREE.Vector3(), direction: new THREE.Vector3() };
    const proxySphereCenter = new THREE.Vector3(0, 0, 0);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      renderer.setSize(width, height, false);
      const aspect = width / height;
      if (aspect >= 1) {
        camera.left = -FRUSTUM_HALF_HEIGHT * aspect;
        camera.right = FRUSTUM_HALF_HEIGHT * aspect;
        camera.top = FRUSTUM_HALF_HEIGHT;
        camera.bottom = -FRUSTUM_HALF_HEIGHT;
      } else {
        camera.left = -FRUSTUM_HALF_HEIGHT;
        camera.right = FRUSTUM_HALF_HEIGHT;
        camera.top = FRUSTUM_HALF_HEIGHT / aspect;
        camera.bottom = -FRUSTUM_HALF_HEIGHT / aspect;
      }
      camera.updateProjectionMatrix();
    };

    const toNDC = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -(((event.clientY - rect.top) / rect.height) * 2 - 1)
      };
    };

    const resolveWorldPosition = (event: PointerEvent, outSurface: THREE.Vector3, outPlane: THREE.Vector3) => {
      const { x, y } = toNDC(event);
      pointerToWorldRay(x, y, camera, scratchRay);
      raycastProxySphere(scratchRay.origin, scratchRay.direction, proxySphereCenter, PROXY_SPHERE_RADIUS, outSurface);
      intersectPlaneZ(scratchRay.origin, scratchRay.direction, proxySphereCenter.z, outPlane);
    };

    const pointerDown = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      const world = new THREE.Vector3();
      const planeWorld = new THREE.Vector3();
      resolveWorldPosition(event, world, planeWorld);
      grabs.set(event.pointerId, {
        pointerId: event.pointerId,
        world,
        lastWorld: world.clone(),
        planeWorld,
        pressure: event.pressure || 0.65
      });
      platformBridge.haptic?.("light");
    };

    const pointerMove = (event: PointerEvent) => {
      const grab = grabs.get(event.pointerId);
      if (!grab) return;
      grab.lastWorld.copy(grab.world);
      resolveWorldPosition(event, grab.world, grab.planeWorld);
      const speed = grab.world.distanceTo(grab.lastWorld);
      grab.pressure = clamp((event.pressure || 0.65) + Math.max(0, 1 - speed / (BLOB_RADIUS * 0.12)) * 0.45, 0.15, 1.35);
    };

    const pointerUp = (event: PointerEvent) => {
      grabs.delete(event.pointerId);
    };

    let frameHandle: number | null = null;
    let lastTime = 0;

    const tick = (now: number) => {
      const dt = clamp((now - lastTime) / 1000 || 0.016, 0.001, 0.026);
      lastTime = now;

      const activeGrabs = [...grabs.values()];
      for (const grab of activeGrabs) {
        physics.applyPress(grab.world, undefined, DEFAULT_MALANG_3D_PROFILE.pressStrength * grab.pressure);
      }
      // 스트레치 목표는 구 표면에 클램프되지 않는 planeWorld로 계산해야, 손가락을 실루엣 밖으로
      // 멀리 끌수록 실제로 더 세게 늘어난다(위 Grab 타입 주석 참고).
      physics.setStretchTargets(activeGrabs.length >= 2 ? activeGrabs.map((g) => g.planeWorld) : null);

      const dirty = physics.step(dt);
      if (dirty) {
        build.geometry.attributes.position.needsUpdate = true;
        build.geometry.computeVertexNormals();

        // 별도로 쌓아 관리하는 "터치 자국" 목록 없이, 매 프레임 살아있는 시뮬레이션 변위에서
        // 직접 눌림 음영을 도출한다 — 2D 앱의 dentsRef가 stacking 버그를 냈던 것과 달리,
        // 누적 리스트 자체가 없으므로 구조적으로 다시 쌓일 수 없다.
        const colorAttr = build.geometry.attributes.color.array as Float32Array;
        const maxDef = physics.getMaxDeformation();
        for (let i = 0; i < physics.vertexCount; i += 1) {
          const darken = clamp(physics.pressDepth[i] / maxDef, 0, 1) * 0.24;
          colorAttr[i * 3] = baseColors[i * 3] * (1 - darken);
          colorAttr[i * 3 + 1] = baseColors[i * 3 + 1] * (1 - darken);
          colorAttr[i * 3 + 2] = baseColors[i * 3 + 2] * (1 - darken);
        }
        build.geometry.attributes.color.needsUpdate = true;
      }

      const activeStretch = activeGrabs.length >= 2;
      const maxPress = activeGrabs.reduce((max, grab) => Math.max(max, grab.pressure), 0);
      const stretchPull = activeStretch
        ? activeGrabs[0].planeWorld.distanceTo(activeGrabs[1].planeWorld) / Math.max(0.001, BLOB_RADIUS * 1.45)
        : 0;
      faceTexture.update({
        pressMood: clamp(maxPress - 0.55, 0, 1),
        activeStretch,
        strain: clamp(stretchPull - 0.72, 0, 1.6)
      });

      renderer.render(scene, camera);
      frameHandle = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", pointerUp);
    frameHandle = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      if (frameHandle !== null) cancelAnimationFrame(frameHandle);
      faceTexture.dispose();
      build.geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <div className="softbody-contact-shadow" aria-hidden="true" />
      <canvas
        ref={canvasRef}
        className="softbody-canvas"
        aria-label="두 손가락으로 잡아당기고 꾹 누를 수 있는 말랑콩떡이"
      />
    </>
  );
}
