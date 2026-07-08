import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { buildMalangGeometry } from "./game/softbody3d/buildMalangGeometry";
import { MalangSoftBody3D } from "./game/softbody3d/MalangSoftBody3D";
import { DEFAULT_MALANG_3D_PROFILE } from "./game/softbody3d/malangProfilePresets3D";
import { pointerToWorldRay, raycastProxySphere, intersectPlaneZ, type Ray } from "./game/softbody3d/proxyRaycast";
import { MalangFaceTexture } from "./game/softbody3d/faceTexture";
import { platformBridge, type HapticStyle } from "./platformBridge";

const BLOB_RADIUS = 1.4;
const ICOSAHEDRON_DETAIL = 4;
const PROXY_SPHERE_RADIUS = BLOB_RADIUS * 1.06;
const PROXY_SPHERE_LOCAL_CENTER = new THREE.Vector3(0, 0, 0);
const FRUSTUM_HALF_HEIGHT = BLOB_RADIUS * 1.34;
const GRAB_RADIUS = BLOB_RADIUS * 0.62;
const THROW_SPEED_LIMIT = BLOB_RADIUS * 6.4;
const GRAB_SMOOTHING_HZ = 18;
const PERF_SAMPLE_INTERVAL_MS = 250;

const SPEECH_LINES = {
  press: ["꾹 눌림", "말랑 눌림", "폭신하게 포옥", "야르 꾹", "포옥 들어감", "탱글 참는중", "깜쟈 눌림", "깜쟈 포옥", "말랑꾹"],
  pull: ["쭈우욱 늘어남", "앗 길어져따", "나 떡가래야?", "살살 당겨죠", "야호 늘어난다", "탱글 길어짐", "놓으면 돌아갈게", "깜쟈 길어짐", "말랑 늘어남"],
  spin: ["빙글감자", "어질야르...", "또르르르", "몬스터콩!", "깜쟈 회전"],
  bounce: ["통! 괜차나", "데굴 복귀중", "콩 하고 닿음", "집에 갈래앵", "깜쟈 통통"],
  idle: ["오늘 기분 야르하다", "구황작물처럼 포근해", "나 지금 꼬물꼬물", "말랑한 하루야", "야호", "야르", "탱글탱글 대기중", "깜쟈 대기중", "깜쟈야르"],
  hold: ["야르", "야호", "계속 눌림", "말랑 버티는중", "꾹 야르", "탱글 유지", "깜쟈 버티는중", "오오 말랑", "깜쟈야호", "말랑꾹"],
  morning: ["좋은 아침!", "아침 말랑 충전", "오늘도 폭신하게"],
  lunch: ["점심 먹었어?", "잘 챙겨먹어야지", "밥 먹고 말랑하자"],
  night: ["잘자~~", "밤말랑 꿈꿔", "이불 속으로 쏙"]
} as const;

type SpeechMood = keyof typeof SPEECH_LINES;

type Speech = {
  id: number;
  text: string;
};

type PerfSnapshot = {
  fps: number;
  frameMs: number;
  physicsMs: number;
  normalUpdates: number;
  vertexCount: number;
};

type HapticKey = "touch" | "press" | "pull" | "limit" | "release" | "wall" | "floor" | "compressed";

type Grab = {
  pointerId: number;
  world: THREE.Vector3;
  lastWorld: THREE.Vector3;
  planeWorld: THREE.Vector3;
  lastPlaneWorld: THREE.Vector3;
  smoothedWorld: THREE.Vector3;
  smoothedPlaneWorld: THREE.Vector3;
  smoothedSignedDistance: number;
  startPlaneLocal: THREE.Vector3;
  anchorLocal: THREE.Vector3;
  normalLocal: THREE.Vector3;
  velocityWorld: THREE.Vector3;
  lastEventTime: number;
  pressure: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function shortestAngleDelta(a: number, b: number) {
  let delta = a - b;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function clampVectorLength(v: THREE.Vector3, maxLength: number) {
  const len = v.length();
  if (len > maxLength) v.multiplyScalar(maxLength / len);
  return v;
}

function randomLine(mood: SpeechMood) {
  const lines = SPEECH_LINES[mood];
  return lines[Math.floor(Math.random() * lines.length)];
}

function timeGreetingMood(): SpeechMood {
  const hour = new Date().getHours();
  if (hour < 11) return "morning";
  if (hour < 15) return "lunch";
  if (hour >= 21 || hour < 5) return "night";
  return "idle";
}

export default function MalangCharacter3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugPerfEnabled = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debugPerf");
  const [speech, setSpeech] = useState<Speech | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const [perfSnapshot, setPerfSnapshot] = useState<PerfSnapshot | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let speechTimer: number | null = null;
    let speechId = 0;
    let lastSpeechAt = 0;
    const lastHapticAt = new Map<HapticKey, number>();
    let wasLimitPulling = false;
    let wasDeepPressed = false;
    const pulseHaptic = (style: HapticStyle, key: HapticKey, now: number, cooldownMs: number) => {
      const last = lastHapticAt.get(key) ?? -Infinity;
      if (now - last < cooldownMs) return;
      lastHapticAt.set(key, now);
      platformBridge.haptic?.(style);
    };
    const showSpeechText = (text: string, now = performance.now(), force = false) => {
      if (!force && now - lastSpeechAt < 1200) return;
      lastSpeechAt = now;
      speechId += 1;
      setSpeech({ id: speechId, text });
      if (speechTimer !== null) window.clearTimeout(speechTimer);
      speechTimer = window.setTimeout(() => setSpeech(null), 1450);
    };
    const showSpeech = (mood: SpeechMood, now = performance.now(), force = false) => {
      showSpeechText(randomLine(mood), now, force);
    };

    window.setTimeout(() => showSpeech(timeGreetingMood(), performance.now(), true), 420);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    camera.position.set(0, 0, 9);
    camera.lookAt(0, 0, 0);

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
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.46,
      metalness: 0,
      clearcoat: 0.72,
      clearcoatRoughness: 0.24,
      map: faceTexture.texture,
      side: THREE.DoubleSide
    });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <map_fragment>", "// map_fragment suppressed; face texture blended in color_fragment below")
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n" +
            "#ifdef USE_MAP\n" +
            "{\n" +
            "  vec4 faceTexel = texture2D( map, vMapUv );\n" +
            "  diffuseColor.rgb = mix( diffuseColor.rgb, faceTexel.rgb, faceTexel.a );\n" +
            "}\n" +
            "#endif"
        );
    };

    const mesh = new THREE.Mesh(build.geometry, material);
    scene.add(mesh);


    const physics = new MalangSoftBody3D(build, DEFAULT_MALANG_3D_PROFILE, BLOB_RADIUS);

    const grabs = new Map<number, Grab>();
    const scratchRay: Ray = { origin: new THREE.Vector3(), direction: new THREE.Vector3() };
    const proxySphereCenter = new THREE.Vector3(0, 0, 0);
    const linearVelocity = new THREE.Vector3();
    const releasedVelocity = new THREE.Vector3();
    const activeGrabs: Grab[] = [];
    const stretchTargets = [new THREE.Vector3(), new THREE.Vector3()];
    const bubbleWorld = new THREE.Vector3();
    const bubbleScreen = new THREE.Vector3();
    const multiStretchTargets = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const scratchLocalA = new THREE.Vector3();
    const scratchReturnForce = new THREE.Vector3();
    let angularVelocity = 0;
    let lastTwoFingerAngle: number | null = null;
    let normalUpdateCount = 0;
    let perfFrameCount = 0;
    let perfFrameMsTotal = 0;
    let perfPhysicsMsTotal = 0;
    let lastPerfSample = 0;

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

    const updateBubblePosition = () => {
      const bubble = bubbleRef.current;
      if (!bubble) return;
      const rect = canvas.getBoundingClientRect();
      mesh.updateMatrixWorld(true);
      mesh.localToWorld(bubbleWorld.set(0, BLOB_RADIUS * 1.18, 0));
      bubbleScreen.copy(bubbleWorld).project(camera);
      const bubbleWidth = bubble.offsetWidth || 120;
      const bubbleHeight = bubble.offsetHeight || 44;
      const margin = 14;
      const x = rect.left + (bubbleScreen.x * 0.5 + 0.5) * rect.width;
      const y = rect.top + (-bubbleScreen.y * 0.5 + 0.5) * rect.height - bubbleHeight - 18;
      bubble.style.setProperty("--bubble-x", clamp(x - bubbleWidth * 0.5, margin, window.innerWidth - bubbleWidth - margin) + "px");
      bubble.style.setProperty("--bubble-y", clamp(y, margin + 8, window.innerHeight - bubbleHeight - margin) + "px");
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
      mesh.updateMatrixWorld(true);
      mesh.localToWorld(proxySphereCenter.copy(PROXY_SPHERE_LOCAL_CENTER));
      raycastProxySphere(scratchRay.origin, scratchRay.direction, proxySphereCenter, PROXY_SPHERE_RADIUS, outSurface);
      intersectPlaneZ(scratchRay.origin, scratchRay.direction, proxySphereCenter.z, outPlane);
    };

    const worldToMeshLocal = (world: THREE.Vector3, out = new THREE.Vector3()) => mesh.worldToLocal(out.copy(world));
    const preventDefaultGesture = (event: Event) => event.preventDefault();

    const makeGrabNormal = (localSurface: THREE.Vector3) => {
      const normal = new THREE.Vector3(localSurface.x, localSurface.y, 0);
      if (normal.lengthSq() < 0.04) normal.copy(localSurface);
      if (normal.lengthSq() < 1e-6) normal.set(0, 1, 0);
      return normal.normalize();
    };

    const pointerDown = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId);
      const world = new THREE.Vector3();
      const planeWorld = new THREE.Vector3();
      resolveWorldPosition(event, world, planeWorld);
      mesh.updateMatrixWorld(true);
      const anchorLocal = worldToMeshLocal(world);
      const startPlaneLocal = worldToMeshLocal(planeWorld);
      grabs.set(event.pointerId, {
        pointerId: event.pointerId,
        world,
        lastWorld: world.clone(),
        planeWorld,
        lastPlaneWorld: planeWorld.clone(),
        smoothedWorld: world.clone(),
        smoothedPlaneWorld: planeWorld.clone(),
        smoothedSignedDistance: 0,
        startPlaneLocal,
        anchorLocal,
        normalLocal: makeGrabNormal(anchorLocal),
        velocityWorld: new THREE.Vector3(),
        lastEventTime: event.timeStamp || performance.now(),
        pressure: event.pressure || 0.65
      });
      linearVelocity.multiplyScalar(0.25);
      pulseHaptic("soft", "touch", event.timeStamp || performance.now(), 90);
    };

    const pointerMove = (event: PointerEvent) => {
      const grab = grabs.get(event.pointerId);
      if (!grab) return;
      grab.lastWorld.copy(grab.world);
      grab.lastPlaneWorld.copy(grab.planeWorld);
      resolveWorldPosition(event, grab.world, grab.planeWorld);
      const eventTime = event.timeStamp || performance.now();
      const eventDt = Math.max(0.008, (eventTime - grab.lastEventTime) / 1000);
      grab.velocityWorld.subVectors(grab.planeWorld, grab.lastPlaneWorld).divideScalar(eventDt);
      grab.lastEventTime = eventTime;
      const speed = grab.world.distanceTo(grab.lastWorld);
      grab.pressure = clamp((event.pressure || 0.65) + Math.max(0, 1 - speed / (BLOB_RADIUS * 0.14)) * 0.5, 0.15, 1.4);
    };

    const pointerUp = (event: PointerEvent) => {
      const grab = grabs.get(event.pointerId);
      if (grab) releasedVelocity.copy(grab.velocityWorld);
      grabs.delete(event.pointerId);
      if (grabs.size === 0 && grab) {
        clampVectorLength(releasedVelocity, THROW_SPEED_LIMIT);
        if (releasedVelocity.length() > BLOB_RADIUS * 0.8) {
          linearVelocity.copy(releasedVelocity).multiplyScalar(0.55);
          angularVelocity += clamp(-releasedVelocity.x * 0.9, -8, 8);
          const releaseNow = event.timeStamp || performance.now();
          pulseHaptic(releasedVelocity.length() > BLOB_RADIUS * 3.2 ? "heavy" : "medium", "release", releaseNow, 160);
          showSpeech("bounce", releaseNow, true);
        }
        lastTwoFingerAngle = null;
      }
    };

    let frameHandle: number | null = null;
    let lastTime = 0;

    const tick = (now: number) => {
      const frameStart = performance.now();
      const dt = clamp((now - lastTime) / 1000 || 0.016, 0.001, 0.022);
      lastTime = now;

      activeGrabs.length = 0;
      grabs.forEach((grab) => activeGrabs.push(grab));
      const grabSmooth = 1 - Math.exp(-GRAB_SMOOTHING_HZ * dt);
      for (const grab of activeGrabs) {
        grab.smoothedWorld.lerp(grab.world, grabSmooth);
        grab.smoothedPlaneWorld.lerp(grab.planeWorld, grabSmooth);
      }
      mesh.updateMatrixWorld(true);
      let multiCompressActive = false;
      if (activeGrabs.length === 1) {
        const grab = activeGrabs[0];
        const currentPlaneLocal = worldToMeshLocal(grab.smoothedPlaneWorld);
        const dragLocal = currentPlaneLocal.sub(grab.startPlaneLocal);
        const signedDrag = dragLocal.dot(grab.normalLocal);
        const basePress = -BLOB_RADIUS * 0.16 * grab.pressure;
        const targetSignedDistance = clamp(signedDrag + basePress, -BLOB_RADIUS * 0.74, BLOB_RADIUS * 1.35);
        grab.smoothedSignedDistance += (targetSignedDistance - grab.smoothedSignedDistance) * grabSmooth;
        const signedDistance = grab.smoothedSignedDistance;
        const pullAmount = clamp(signedDistance / (BLOB_RADIUS * 1.35), 0, 1);
        physics.applySurfaceGrab(
          grab.anchorLocal,
          grab.normalLocal,
          signedDistance,
          GRAB_RADIUS * (1.2 + pullAmount * 0.18),
          DEFAULT_MALANG_3D_PROFILE.pressStrength * (1.02 + grab.pressure * 0.24) * (1 - pullAmount * 0.12)
        );
        const pressAmount = clamp(-signedDistance / (BLOB_RADIUS * 0.74), 0, 1);
        if (pressAmount > 0.34) {
          if (!wasDeepPressed) pulseHaptic("soft", "press", now, 130);
          wasDeepPressed = true;
        } else if (pressAmount < 0.22) {
          wasDeepPressed = false;
        }
        if (pressAmount > 0.86) {
          pulseHaptic("rumble", "compressed", now, 105);
        }
        if (pullAmount > 0.18) {
          const pullStyle: HapticStyle = pullAmount > 0.72 ? "medium" : pullAmount > 0.46 ? "light" : "tick";
          pulseHaptic(pullStyle, "pull", now, 145 - pullAmount * 62);
        }
        if (pullAmount > 0.88) {
          if (!wasLimitPulling) pulseHaptic("warning", "limit", now, 260);
          wasLimitPulling = true;
        } else if (pullAmount < 0.72) {
          wasLimitPulling = false;
        }
        if (signedDistance < -BLOB_RADIUS * 0.22) showSpeech(pressAmount > 0.5 ? "press" : "hold", now);
        if (signedDistance > BLOB_RADIUS * 0.24) showSpeech(pullAmount > 0.38 ? "pull" : "hold", now);
      } else {
        let compressedCount = 0;
        for (const grab of activeGrabs) {
          const currentPlaneLocal = worldToMeshLocal(grab.smoothedPlaneWorld);
          const dragLocal = currentPlaneLocal.sub(grab.startPlaneLocal);
          const signedDrag = dragLocal.dot(grab.normalLocal);
          const targetSignedDistance = clamp(signedDrag - BLOB_RADIUS * 0.08 * grab.pressure, -BLOB_RADIUS * 0.48, BLOB_RADIUS * 1.2);
          grab.smoothedSignedDistance += (targetSignedDistance - grab.smoothedSignedDistance) * grabSmooth;
          if (grab.smoothedSignedDistance < -BLOB_RADIUS * 0.12) compressedCount += 1;
        }
        multiCompressActive = compressedCount >= Math.min(2, activeGrabs.length);
        if (multiCompressActive) {
          wasDeepPressed = true;
          for (const grab of activeGrabs) {
            physics.applySurfaceGrab(
              grab.anchorLocal,
              grab.normalLocal,
              grab.smoothedSignedDistance,
              GRAB_RADIUS * 1.12,
              DEFAULT_MALANG_3D_PROFILE.pressStrength * (0.82 + grab.pressure * 0.18)
            );
          }
          pulseHaptic("soft", "press", now, 160);
          showSpeech("hold", now);
        } else {
          wasDeepPressed = false;
          for (const grab of activeGrabs) {
            physics.applyPress(worldToMeshLocal(grab.smoothedWorld, scratchLocalA), undefined, DEFAULT_MALANG_3D_PROFILE.pressStrength * grab.pressure * 0.42);
          }
        }
      }

      let localStretchTargets: THREE.Vector3[] | null = null;
      let localMultiStretchTargets: THREE.Vector3[] | null = null;
      if (!multiCompressActive && activeGrabs.length >= 3) {
        worldToMeshLocal(activeGrabs[0].smoothedPlaneWorld, multiStretchTargets[0]);
        worldToMeshLocal(activeGrabs[1].smoothedPlaneWorld, multiStretchTargets[1]);
        worldToMeshLocal(activeGrabs[2].smoothedPlaneWorld, multiStretchTargets[2]);
        localMultiStretchTargets = multiStretchTargets;
      } else if (!multiCompressActive && activeGrabs.length >= 2) {
        worldToMeshLocal(activeGrabs[0].smoothedPlaneWorld, stretchTargets[0]);
        worldToMeshLocal(activeGrabs[1].smoothedPlaneWorld, stretchTargets[1]);
        localStretchTargets = stretchTargets;
      }
      physics.setStretchTargets(localStretchTargets);
      physics.setMultiStretchTargets(localMultiStretchTargets);

      if (!multiCompressActive && activeGrabs.length >= 2) {
        const stretchHapticPull = localMultiStretchTargets
          ? Math.max(
              multiStretchTargets[0].distanceTo(multiStretchTargets[1]),
              multiStretchTargets[1].distanceTo(multiStretchTargets[2]),
              multiStretchTargets[2].distanceTo(multiStretchTargets[0])
            ) / Math.max(0.001, BLOB_RADIUS * 1.55)
          : stretchTargets[0].distanceTo(stretchTargets[1]) / Math.max(0.001, BLOB_RADIUS * 1.32);
        if (stretchHapticPull > 0.62) {
          const stretchStyle: HapticStyle = stretchHapticPull > 1.24 ? "medium" : "light";
          pulseHaptic(stretchStyle, "pull", now, 135 - clamp(stretchHapticPull, 0, 1.5) * 42);
        }
        if (stretchHapticPull > 1.55) {
          if (!wasLimitPulling) pulseHaptic("warning", "limit", now, 280);
          wasLimitPulling = true;
        } else if (stretchHapticPull < 1.18) {
          wasLimitPulling = false;
        }
        const [a, b] = activeGrabs;
        const dx = b.smoothedPlaneWorld.x - a.smoothedPlaneWorld.x;
        const dy = b.smoothedPlaneWorld.y - a.smoothedPlaneWorld.y;
        const angle = Math.atan2(dy, dx);
        if (lastTwoFingerAngle !== null) {
          const delta = shortestAngleDelta(angle, lastTwoFingerAngle);
          angularVelocity += clamp(delta / dt, -14, 14) * 0.13;
          if (Math.abs(delta) > 0.045) showSpeech("spin", now);
        }
        lastTwoFingerAngle = angle;
      } else {
        lastTwoFingerAngle = null;
        if (activeGrabs.length === 0) wasLimitPulling = false;
      }

      if (activeGrabs.length === 0) {
        scratchReturnForce.copy(mesh.position).multiplyScalar(-4.2);
        linearVelocity.addScaledVector(scratchReturnForce, dt);
        linearVelocity.multiplyScalar(Math.pow(0.965, dt * 60));
        mesh.position.addScaledVector(linearVelocity, dt);

        const limitX = Math.max(BLOB_RADIUS * 0.5, Math.abs(camera.right) - BLOB_RADIUS * 0.74);
        const limitY = Math.max(BLOB_RADIUS * 0.5, Math.abs(camera.top) - BLOB_RADIUS * 0.72);
        let bounced = false;
        let wallImpact = 0;
        let floorImpact = 0;
        if (Math.abs(mesh.position.x) > limitX) {
          wallImpact = Math.max(wallImpact, Math.abs(linearVelocity.x));
          mesh.position.x = Math.sign(mesh.position.x) * limitX;
          linearVelocity.x *= -0.46;
          bounced = true;
        }
        if (Math.abs(mesh.position.y) > limitY) {
          const yImpact = Math.abs(linearVelocity.y);
          if (mesh.position.y < -limitY) floorImpact = Math.max(floorImpact, yImpact);
          else wallImpact = Math.max(wallImpact, yImpact);
          mesh.position.y = Math.sign(mesh.position.y) * limitY;
          linearVelocity.y *= -0.46;
          bounced = true;
        }
        if (bounced) {
          angularVelocity += clamp(-linearVelocity.x * 1.1, -6, 6);
          showSpeech("bounce", now);
          if (floorImpact > BLOB_RADIUS * 0.9) {
            pulseHaptic("rumble", "floor", now, 220);
          } else if (wallImpact > BLOB_RADIUS * 0.9) {
            pulseHaptic(wallImpact > BLOB_RADIUS * 3.4 ? "heavy" : "medium", "wall", now, 180);
          }
        }
        if (mesh.position.lengthSq() < 0.0008 && linearVelocity.lengthSq() < 0.002) {
          mesh.position.set(0, 0, 0);
          linearVelocity.set(0, 0, 0);
        }
      }

      mesh.rotation.z += angularVelocity * dt;
      angularVelocity *= Math.pow(0.972, dt * 60);
      if (Math.abs(angularVelocity) < 0.002) angularVelocity = 0;

      const physicsStart = performance.now();
      const dirty = physics.step(dt);
      const physicsMs = performance.now() - physicsStart;
      if (dirty) {
        build.geometry.attributes.position.needsUpdate = true;
        build.geometry.computeVertexNormals();
        normalUpdateCount += 1;

        const colorAttr = build.geometry.attributes.color.array as Float32Array;
        const maxDef = physics.getMaxDeformation();
        for (let i = 0; i < physics.vertexCount; i += 1) {
          const darken = clamp(physics.pressDepth[i] / (maxDef * 1.35), 0, 1) * 0.14;
          colorAttr[i * 3] = baseColors[i * 3] * (1 - darken);
          colorAttr[i * 3 + 1] = baseColors[i * 3 + 1] * (1 - darken);
          colorAttr[i * 3 + 2] = baseColors[i * 3 + 2] * (1 - darken);
        }
        build.geometry.attributes.color.needsUpdate = true;
      }

      const activeStretch = !multiCompressActive && activeGrabs.length >= 2;
      const maxPress = activeGrabs.reduce((max, grab) => Math.max(max, grab.pressure), 0);
      const stretchPull = activeStretch
        ? activeGrabs[0].smoothedPlaneWorld.distanceTo(activeGrabs[1].smoothedPlaneWorld) / Math.max(0.001, BLOB_RADIUS * 1.32)
        : 0;
      faceTexture.update({
        pressMood: clamp(maxPress - 0.45, 0, 1),
        activeStretch,
        strain: clamp(stretchPull - 0.6, 0, 1.6)
      });

      updateBubblePosition();
      renderer.render(scene, camera);

      if (debugPerfEnabled) {
        const frameMs = performance.now() - frameStart;
        perfFrameCount += 1;
        perfFrameMsTotal += frameMs;
        perfPhysicsMsTotal += physicsMs;
        if (now - lastPerfSample >= PERF_SAMPLE_INTERVAL_MS) {
          const elapsed = Math.max(1, now - lastPerfSample || PERF_SAMPLE_INTERVAL_MS);
          setPerfSnapshot({
            fps: Math.round((perfFrameCount * 1000) / elapsed),
            frameMs: perfFrameMsTotal / Math.max(1, perfFrameCount),
            physicsMs: perfPhysicsMsTotal / Math.max(1, perfFrameCount),
            normalUpdates: normalUpdateCount,
            vertexCount: physics.vertexCount
          });
          perfFrameCount = 0;
          perfFrameMsTotal = 0;
          perfPhysicsMsTotal = 0;
          normalUpdateCount = 0;
          lastPerfSample = now;
        }
      }

      frameHandle = requestAnimationFrame(tick);
    };

    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", pointerUp);
    canvas.addEventListener("contextmenu", preventDefaultGesture);
    canvas.addEventListener("selectstart", preventDefaultGesture);
    canvas.addEventListener("dragstart", preventDefaultGesture);
    frameHandle = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("contextmenu", preventDefaultGesture);
      canvas.removeEventListener("selectstart", preventDefaultGesture);
      canvas.removeEventListener("dragstart", preventDefaultGesture);
      if (frameHandle !== null) cancelAnimationFrame(frameHandle);
      if (speechTimer !== null) window.clearTimeout(speechTimer);
      faceTexture.dispose();
      build.geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <div className="softbody-contact-shadow" aria-hidden="true" />
      {speech && (
        <div ref={bubbleRef} className="malang-bubble" key={speech.id} aria-live="polite">
          {speech.text}
        </div>
      )}
      {debugPerfEnabled && perfSnapshot && (
        <div className="perf-overlay" aria-hidden="true">
          <span>{perfSnapshot.fps} fps</span>
          <span>{perfSnapshot.frameMs.toFixed(1)} ms</span>
          <span>phys {perfSnapshot.physicsMs.toFixed(1)} ms</span>
          <span>normal {perfSnapshot.normalUpdates}</span>
          <span>vtx {perfSnapshot.vertexCount}</span>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="softbody-canvas"
        aria-label="꾹 누르고 쭈우욱 잡아당기고 두 손가락으로 돌릴 수 있는 말랑콩떡이"
      />
    </>
  );
}
