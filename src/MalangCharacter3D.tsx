import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildMalangGeometry, plushHalfWidth } from "./game/softbody3d/buildMalangGeometry";
import { MalangSoftBody3D } from "./game/softbody3d/MalangSoftBody3D";
import { pointerToWorldRay, raycastProxySphere, intersectPlaneZ, type Ray } from "./game/softbody3d/proxyRaycast";
import { MalangFaceTexture } from "./game/softbody3d/faceTexture";
import { applyPlushDeformation, type PlushParts } from "./game/softbody3d/plushParts";
import { buildDedicatedModel, type DedicatedKind, type DedicatedModel } from "./game/softbody3d/dedicatedModels";
import { platformBridge, type HapticStyle } from "./platformBridge";
import { MALANG_SPECIES, DEFAULT_SPECIES_ID, type MalangSpeciesId, type SpeechMood, REPEAT_REACTIONS } from "./malangSpecies";
import { soundEngine, type SoundCue } from "./soundEngine";

const BLOB_RADIUS = 1.4;
const ICOSAHEDRON_DETAIL = 4;
const PROXY_SPHERE_LOCAL_CENTER = new THREE.Vector3(0, 0, 0);
const FRUSTUM_HALF_HEIGHT = BLOB_RADIUS * 1.34;
const GRAB_RADIUS = BLOB_RADIUS * 0.62;
const THROW_SPEED_LIMIT = BLOB_RADIUS * 6.4;
const GRAB_SMOOTHING_HZ = 18;
const PERF_SAMPLE_INTERVAL_MS = 250;
const DEFORMATION_VISUAL_UPDATE_INTERVAL = 2;
const HOLD_SPEECH_DELAY_MS = 1500;
const IDLE_SPEECH_MIN_INTERVAL_MS = 18000;
const IDLE_SPEECH_MAX_INTERVAL_MS = 32000;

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
  appliedPlaneWorld: THREE.Vector3;
  smoothedWorld: THREE.Vector3;
  smoothedPlaneWorld: THREE.Vector3;
  smoothedSignedDistance: number;
  startPlaneWorld: THREE.Vector3;
  maxSideDrag: number;
  verticalDragAtMaxSide: number;
  maxDownDrag: number;
  horizontalDragAtMaxDown: number;
  startPlaneLocal: THREE.Vector3;
  anchorLocal: THREE.Vector3;
  normalLocal: THREE.Vector3;
  velocityWorld: THREE.Vector3;
  lastEventTime: number;
  pressure: number;
  pullDirLocal: THREE.Vector3;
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

function randomLine(speechLines: Record<SpeechMood, readonly string[]>, mood: SpeechMood) {
  const lines = speechLines[mood];
  return lines[Math.floor(Math.random() * lines.length)];
}

function timeGreetingMood(): SpeechMood {
  const hour = new Date().getHours();
  if (hour < 11) return "morning";
  if (hour < 15) return "lunch";
  if (hour >= 21 || hour < 5) return "night";
  return "idle";
}

export type TutorialAction = "spinRadians" | "sidePull" | "pullCycle" | "rocketLaunch";

interface MalangCharacter3DProps {
  speciesId?: MalangSpeciesId;
  onAffectionTick?: (deltaMs: number) => void;
  /** 튜토리얼 미션 판정용: 실제 상호작용 동작이 일어났을 때만 호출된다. */
  onInteractionMood?: (mood: SpeechMood) => void;
  /** 튜토리얼 미션 진행량: 회전 라디안 누적, 튕김/당김 횟수, 로켓 발사. */
  onTutorialAction?: (action: TutorialAction, amount?: number) => void;
  /** 튜토리얼 중이면 로켓 불꽃·연출을 길게 보여준다. */
  tutorialActive?: boolean;
  /** Pause physics/rendering while a menu or dialog covers the character. */
  paused?: boolean;
}

export default function MalangCharacter3D({ speciesId = DEFAULT_SPECIES_ID, onAffectionTick, onInteractionMood, onTutorialAction, tutorialActive = false, paused = false }: MalangCharacter3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onAffectionTickRef = useRef(onAffectionTick);
  const onInteractionMoodRef = useRef(onInteractionMood);
  const onTutorialActionRef = useRef(onTutorialAction);
  const tutorialActiveRef = useRef(tutorialActive);
  const pausedRef = useRef(paused);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) resumeLoopRef.current?.();
  }, [paused]);
  useEffect(() => {
    onAffectionTickRef.current = onAffectionTick;
  }, [onAffectionTick]);
  useEffect(() => {
    onInteractionMoodRef.current = onInteractionMood;
  }, [onInteractionMood]);
  useEffect(() => {
    onTutorialActionRef.current = onTutorialAction;
  }, [onTutorialAction]);
  useEffect(() => {
    tutorialActiveRef.current = tutorialActive;
  }, [tutorialActive]);
  const debugPerfEnabled = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debugPerf");
  const [speech, setSpeech] = useState<Speech | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [perfSnapshot, setPerfSnapshot] = useState<PerfSnapshot | null>(null);
  const keyboardPressRef = useRef<(() => void) | null>(null);
  const species = MALANG_SPECIES[speciesId];
  const isWaterMochi = speciesId === "waterMochi";
  const isCloud = speciesId === "cloud";
  const isSoap = speciesId === "soap";
  const isStar = speciesId === "star";
  // 전체 표시 크기를 조금 줄인다(실기기에서 화면을 너무 꽉 채운다는 지적).
  const displayScale = 0.9 * (speciesId === "beachBall" ? 0.88 : isWaterMochi ? 0.94 : isCloud ? 0.94 : isSoap ? 0.82 : speciesId === "custard" ? 0.9 : speciesId === "chocolateIceCream" ? 0.88 : speciesId === "donut" ? 0.87 : speciesId === "rocket" ? 0.5 : speciesId === "fullMoon" ? 0.79 : speciesId === "star" ? 0.92 : 1);
  const proxySphereRadius = BLOB_RADIUS * 1.06 * Math.max(species.geometryShape.xScale, 1) * displayScale;
  const interaction = species.interaction;
  const arcadeLaunch = species.arcadeLaunch;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let speechTimer: number | null = null;
    let speechId = 0;
    let lastSpeechAt = 0;
    let lastSpeechText = "";
    let lastSpeechMood: SpeechMood | null = null;
    let repeatedSpeechMoodCount = 0;
    const lastHapticAt = new Map<HapticKey, number>();
    let wasLimitPulling = false;
    let wasDeepPressed = false;
    let wasCustardSqueezing = false;
    let wasTongueOut = false;
    let wasClockPulling = false;
    let pullCycleArmed = false;
    let twoHandPullArmed = false;
    let twoHandStartDistance: number | null = null;
    let spinReportAccum = 0;
    const soundForHaptic: Record<HapticKey, SoundCue> = {
      touch: "touch", press: "press", pull: "pull", limit: "compressed",
      release: "release", wall: "wall", floor: "floor", compressed: "compressed"
    };
    const hapticIntensity: Record<HapticStyle, number> = {
      soft: 0.34, light: 0.46, tick: 0.28, medium: 0.68,
      heavy: 0.94, warning: 0.86, rumble: 1
    };
    const pulseHaptic = (style: HapticStyle, key: HapticKey, now: number, cooldownMs: number, soundIntensity?: number) => {
      const last = lastHapticAt.get(key) ?? -Infinity;
      if (now - last < cooldownMs) return;
      lastHapticAt.set(key, now);
      platformBridge.haptic?.(style);
      soundEngine.play(soundForHaptic[key], { intensity: soundIntensity ?? hapticIntensity[style], speciesId });
    };
    const showSpeechText = (text: string, now = performance.now(), force = false) => {
      if (!force && now - lastSpeechAt < 1200) return;
      lastSpeechAt = now;
      speechId += 1;
      setSpeech({ id: speechId, text });
      if (speechTimer !== null) window.clearTimeout(speechTimer);
      // Longer lines stay up long enough to read (approx. 90ms per character).
    speechTimer = window.setTimeout(() => setSpeech(null), clamp(1400 + text.length * 90, 1800, 4200));
    };
    const showSpeech = (mood: SpeechMood, now = performance.now(), force = false) => {
      if (mood === "press" || mood === "pull" || mood === "spin" || mood === "bounce" || mood === "hold") {
        onInteractionMoodRef.current?.(mood);
      }
      repeatedSpeechMoodCount = lastSpeechMood === mood ? repeatedSpeechMoodCount + 1 : 1;
      lastSpeechMood = mood;
      const repeatLines = REPEAT_REACTIONS[speciesId];
      let text = repeatedSpeechMoodCount >= 3 ? repeatLines[Math.floor(Math.random() * repeatLines.length)] : randomLine(species.speechLines, mood);
      if (text === lastSpeechText) {
        const alternatives = species.speechLines[mood].filter((line) => line !== lastSpeechText);
        if (alternatives.length) text = alternatives[Math.floor(Math.random() * alternatives.length)];
      }
      lastSpeechText = text;
      if (repeatedSpeechMoodCount >= 3) repeatedSpeechMoodCount = 0;
      showSpeechText(text, now, force);
    };

    const greetingTimer = window.setTimeout(() => showSpeech(timeGreetingMood(), performance.now(), true), 420);
    keyboardPressRef.current = () => showSpeech("press", performance.now(), true);

    const renderer = (() => {
      try {
        return new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
      } catch {
        return null;
      }
    })();
    if (!renderer) {
      setWebglFailed(true);
      return;
    }
    const onWebglContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFailed(true);
    };
    const onWebglContextRestored = () => {
      setWebglFailed(false);
      setRetryNonce((nonce) => nonce + 1);
    };
    canvas.addEventListener("webglcontextlost", onWebglContextLost);
    canvas.addEventListener("webglcontextrestored", onWebglContextRestored);
    renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1));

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

    const dedicatedKind: DedicatedKind | null = speciesId === "fullMoon" ? "bunny" : speciesId === "chocolateIceCream" ? "bear" : speciesId === "donut" ? "cat" : null;
    const dedicated: DedicatedModel | null = dedicatedKind ? buildDedicatedModel(dedicatedKind) : null;
    const build = dedicated ? dedicated.body : buildMalangGeometry(BLOB_RADIUS, ICOSAHEDRON_DETAIL, species.geometryColors, species.geometryShape);
    const baseColors = Float32Array.from(build.geometry.attributes.color.array as Float32Array);

    // 전용 모델(bunny/bear/cat)은 얼굴을 3D 파츠로 그리므로 얼굴 텍스처를
    // 아예 만들지 않는다. 512 캔버스 생성과 매 프레임 재드로우가 낭비였다.
    const faceTexture = dedicated ? null : new MalangFaceTexture(species.facePalette);
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: speciesId === "star" ? 0.62 : isWaterMochi ? 0.08 : isCloud ? 0.72 : speciesId === "beachBall" ? 0.28 : speciesId === "rocket" ? 0.52 : (speciesId === "fullMoon" || speciesId === "chocolateIceCream" || speciesId === "donut") ? 0.58 : 0.5,
      metalness: 0,
      clearcoat: speciesId === "star" ? 0.12 : isWaterMochi ? 1 : isCloud ? 0.08 : speciesId === "beachBall" ? 0.42 : speciesId === "rocket" ? 0.3 : (speciesId === "fullMoon" || speciesId === "chocolateIceCream" || speciesId === "donut") ? 0.32 : 0.38,
      clearcoatRoughness: speciesId === "star" ? 0.6 : isWaterMochi ? 0.04 : isCloud ? 0.6 : speciesId === "beachBall" ? 0.16 : (speciesId === "fullMoon" || speciesId === "chocolateIceCream" || speciesId === "donut") ? 0.55 : 0.38,
      transparent: isWaterMochi,
      opacity: isWaterMochi ? 0.68 : 1,
      transmission: isWaterMochi ? 0.22 : 0,
      thickness: isWaterMochi ? 0.7 : 0,
      emissive: speciesId === "star" ? "#ffaa00" : speciesId === "beachBall" ? "#dffaff" : speciesId === "saltBread" ? "#e8f5c0" : speciesId === "cottonCandy" ? "#fff2d8" : "#000000",
      emissiveIntensity: speciesId === "star" ? 0.06 : speciesId === "beachBall" ? 0.18 : speciesId === "saltBread" ? 0.1 : speciesId === "cottonCandy" ? 0.09 : 0,
      // 별 쿠션의 보송한 솜털 질감(sheen). 반짝임은 주변 별빛이 맡는다.
      sheen: speciesId === "star" ? 0.25 : 0,
      sheenColor: new THREE.Color("#ffe066"),
      sheenRoughness: 0.85,
      map: faceTexture?.texture,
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
    mesh.scale.setScalar(displayScale);
    scene.add(mesh);
    const accessoryGeometries: THREE.BufferGeometry[] = [];
    const accessoryMaterials: THREE.Material[] = [];
    let rocketFlame: THREE.Mesh | null = null;
    let rocketEngine: THREE.Mesh | null = null;
    let rocketLeftFin: THREE.Mesh | null = null;
    let rocketWindow: THREE.Group | null = null;
    let rocketRightFin: THREE.Mesh | null = null;
    let rocketFlameUntil = 0;
    const rocketSmoke: Array<{ object: THREE.Group; material: THREE.MeshBasicMaterial; born: number; velocity: THREE.Vector3; baseScale: number }> = [];
    let rocketSmokeCursor = 0;
    let nextRocketSmokeAt = 0;
    let clockDial: THREE.Group | null = null;
    let clockLeftBell: THREE.Group | null = null;
    let clockRightBell: THREE.Group | null = null;
    let clockHammer: THREE.Mesh | null = null;
    let clockLeftFoot: THREE.Mesh | null = null;
    let clockRightFoot: THREE.Mesh | null = null;
    // Bear/cat plush parts share the body's deformation ratios exactly
    // like the bunny parts (see applyPlushDeformation).
    let plushParts: PlushParts | null = null;
    let plushExtremeVertices: number[] = [];
    let plushRestSpread = { width: 1, height: 1, depth: 1 };
    const crescentParticles: Array<{ object: THREE.Group; material: THREE.SpriteMaterial; born: number; velocity: THREE.Vector3; phase: number }> = [];
    const heartParticles: Array<{ sprite: THREE.Sprite; born: number; velocity: THREE.Vector3 }> = [];
    let crescentCursor = 0;
    let nextCrescentAt = 0;
    let nextIdleCrescentAt = performance.now() + 6000;
    // Camera is orthographic (see below), so animating a crescent's z from
    // behind the moon's disc to in front of it — at a fixed rim XY — pops it
    // into view via z-buffer occlusion alone, with no XY/scale distortion.
    const CRESCENT_RIM_K = 0.9;
    const CRESCENT_SPAWN_Z = -0.42;
    const CRESCENT_FRONT_Z = 0.6;
    let heartCursor = 0;
    let nextHeartAt = 0;
    // 별말랑이 전용: 주변에서 계속 반짝이는 4각 별빛.
    const starTwinkles: Array<{ sprite: THREE.Sprite; material: THREE.SpriteMaterial; angle: number; distance: number; phase: number; speed: number; size: number }> = [];
    // 별말랑이 전용: 만지면 뾰로롱 튀어나오고 움직이면 뒤로 날리는 별 파티클 풀.
    const starBursts: Array<{ sprite: THREE.Sprite; material: THREE.SpriteMaterial; born: number; life: number; velocity: THREE.Vector3; spin: number; baseSize: number }> = [];
    let starBurstCursor = 0;
    let nextStarTrailAt = 0;
    const emitStarBurst = (origin: THREE.Vector3, count: number, power: number, now: number) => {
      for (let n = 0; n < count && starBursts.length > 0; n += 1) {
        const burst = starBursts[starBurstCursor % starBursts.length];
        starBurstCursor += 1;
        const angle = Math.random() * Math.PI * 2;
        const speed = power * (0.55 + Math.random() * 0.85);
        burst.born = now;
        burst.life = 620 + Math.random() * 380;
        burst.baseSize = 0.3 + Math.random() * 0.3;
        burst.spin = (Math.random() - 0.5) * 9;
        burst.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed + power * 0.35, 0);
        burst.sprite.position.set(
          origin.x + (Math.random() - 0.5) * 0.22,
          origin.y + (Math.random() - 0.5) * 0.22,
          1.05
        );
        burst.sprite.visible = true;
        burst.material.opacity = 1;
      }
    };
    if (speciesId === "fullMoon") {
      // 달토끼 다리 전용: 미니 토끼 대신 반짝반짝한 금빛 초승달이 팡
      // 터져 나온다. 글로우 + 4각 반짝이 별을 캔버스에 그려 스프라이트로
      // 쓰고, 파티클마다 재질을 복제해 개별 페이드·반짝임을 준다.
      const crescentTextures: THREE.CanvasTexture[] = [];
      for (let v = 0; v < 3; v += 1) {
        const canvas = document.createElement("canvas");
        canvas.width = 160; canvas.height = 160;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.translate(80, 80);
          ctx.rotate((v - 1) * 0.35);
          // 금빛 글로우
          const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 72);
          glow.addColorStop(0, "rgba(255,214,110,.55)");
          glow.addColorStop(0.55, "rgba(255,196,80,.22)");
          glow.addColorStop(1, "rgba(255,196,80,0)");
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(0, 0, 72, 0, Math.PI * 2); ctx.fill();
          // 초승달: 큰 원에서 오른쪽으로 치우친 원을 파낸다(evenodd).
          const moon = ctx.createLinearGradient(-40, -48, 34, 52);
          moon.addColorStop(0, "#fff3c4");
          moon.addColorStop(0.5, "#ffd968");
          moon.addColorStop(1, "#f5b93f");
          ctx.fillStyle = moon;
          ctx.shadowColor = "rgba(255,190,60,.85)";
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(-6, 0, 46, 0, Math.PI * 2);
          ctx.arc(16, -8, 40, 0, Math.PI * 2);
          ctx.fill("evenodd");
          ctx.shadowBlur = 0;
          // 반짝이 별(4각) 몇 개 — 변형마다 위치를 달리한다.
          const sparkles: Array<[number, number, number]> = v === 0
            ? [[34, -38, 13], [44, 8, 9], [-42, 34, 8]]
            : v === 1
              ? [[40, -26, 10], [30, 30, 12], [-46, -30, 8]]
              : [[28, -46, 9], [48, 22, 11], [-36, 42, 9]];
          for (const [sx, sy, sr] of sparkles) {
            ctx.save(); ctx.translate(sx, sy);
            ctx.fillStyle = "#fff7d6";
            ctx.shadowColor = "rgba(255,220,120,.95)"; ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.moveTo(0, -sr);
            ctx.quadraticCurveTo(sr * 0.16, -sr * 0.16, sr, 0);
            ctx.quadraticCurveTo(sr * 0.16, sr * 0.16, 0, sr);
            ctx.quadraticCurveTo(-sr * 0.16, sr * 0.16, -sr, 0);
            ctx.quadraticCurveTo(-sr * 0.16, -sr * 0.16, 0, -sr);
            ctx.fill();
            ctx.restore();
          }
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        crescentTextures.push(texture);
      }
      for (let i = 0; i < 14; i += 1) {
        const material = new THREE.SpriteMaterial({ map: crescentTextures[i % 3], transparent: true, depthTest: true, depthWrite: false });
        const sprite = new THREE.Sprite(material); sprite.scale.set(1.05, 1.05, 1);
        const crescent = new THREE.Group(); crescent.add(sprite); crescent.visible = false; crescent.scale.setScalar(0.4); scene.add(crescent);
        accessoryMaterials.push(material);
        crescentParticles.push({ object: crescent, material, born: -Infinity, velocity: new THREE.Vector3(), phase: Math.random() * Math.PI * 2 });
      }
    }
    if (speciesId === "peach") {
      const heartCanvas = document.createElement("canvas"); heartCanvas.width = 96; heartCanvas.height = 96;
      const ctx = heartCanvas.getContext("2d");
      if (ctx) {
        ctx.translate(48, 49); ctx.beginPath(); ctx.moveTo(0, 29);
        ctx.bezierCurveTo(-7, 18, -31, 5, -29, -12); ctx.bezierCurveTo(-27, -30, -7, -34, 0, -19);
        ctx.bezierCurveTo(7, -34, 27, -30, 29, -12); ctx.bezierCurveTo(31, 5, 7, 18, 0, 29);
        const gradient = ctx.createLinearGradient(-20, -25, 22, 26); gradient.addColorStop(0, "#fff2f5"); gradient.addColorStop(0.38, "#ffabc0"); gradient.addColorStop(1, "#ef668e");
        ctx.fillStyle = gradient; ctx.shadowColor = "rgba(255,120,160,.55)"; ctx.shadowBlur = 10; ctx.fill();
      }
      const heartTexture = new THREE.CanvasTexture(heartCanvas);
      const heartMaterial = new THREE.SpriteMaterial({ map: heartTexture, transparent: true, depthTest: false });
      accessoryMaterials.push(heartMaterial);
      for (let i = 0; i < 18; i += 1) {
        const sprite = new THREE.Sprite(heartMaterial); sprite.visible = false; scene.add(sprite);
        heartParticles.push({ sprite, born: -Infinity, velocity: new THREE.Vector3() });
      }
    }
    if (speciesId === "star") {
      const sparkCanvas = document.createElement("canvas"); sparkCanvas.width = 128; sparkCanvas.height = 128;
      const sctx = sparkCanvas.getContext("2d");
      if (sctx) {
        sctx.translate(64, 64);
        const grad = sctx.createRadialGradient(0, 0, 0, 0, 0, 62);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.35, "rgba(255,236,170,0.95)");
        grad.addColorStop(1, "rgba(255,200,60,0)");
        sctx.fillStyle = grad;
        sctx.beginPath();
        // 길고 뾰족한 4각 반짝이
        sctx.moveTo(0, -62); sctx.quadraticCurveTo(7, -7, 62, 0); sctx.quadraticCurveTo(7, 7, 0, 62);
        sctx.quadraticCurveTo(-7, 7, -62, 0); sctx.quadraticCurveTo(-7, -7, 0, -62);
        sctx.fill();
        sctx.beginPath(); sctx.arc(0, 0, 9, 0, Math.PI * 2); sctx.fillStyle = "#ffffff"; sctx.fill();
      }
      const sparkTexture = new THREE.CanvasTexture(sparkCanvas);
      for (let i = 0; i < 16; i += 1) {
        const material = new THREE.SpriteMaterial({ map: sparkTexture, transparent: true, depthTest: false, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending });
        accessoryMaterials.push(material);
        const sprite = new THREE.Sprite(material);
        sprite.renderOrder = 30;
        scene.add(sprite);
        starTwinkles.push({
          sprite, material,
          angle: (i / 16) * Math.PI * 2 + (i % 3) * 0.37,
          distance: 1.55 + (i % 4) * 0.22,
          phase: i * 1.37,
          speed: 1.6 + (i % 5) * 0.45,
          size: 0.26 + (i % 4) * 0.1
        });
      }
      for (let i = 0; i < 44; i += 1) {
        const material = new THREE.SpriteMaterial({ map: sparkTexture, transparent: true, depthTest: false, depthWrite: false, opacity: 0, blending: THREE.AdditiveBlending });
        accessoryMaterials.push(material);
        const sprite = new THREE.Sprite(material);
        sprite.renderOrder = 31;
        sprite.visible = false;
        scene.add(sprite);
        starBursts.push({ sprite, material, born: -Infinity, life: 800, velocity: new THREE.Vector3(), spin: 0, baseSize: 0.4 });
      }
    }
    if (speciesId === "rocket") {
      // 일러스트 기준: 몸통 자체가 뾰족한 코끝까지 이어지고 파란
      // 코끝은 몸통 표면의 색 영역이다(buildMalangGeometry의 rocket
      // 실루엣). 별도 코캡 메쉬를 얹으면 어깨 단차가 생겨 모자처럼
      // 보이므로 여기서는 날개·창문·엔진만 몸에 붙인다.
      const skyDeep = new THREE.MeshPhysicalMaterial({ color: "#6fa8d8", roughness: 0.42 });
      const ringM = new THREE.MeshPhysicalMaterial({ color: "#b9c9d6", roughness: 0.3, metalness: 0.35 });
      const glassM = new THREE.MeshPhysicalMaterial({ color: "#a8d4f2", roughness: 0.12, clearcoat: 0.8, emissive: "#5ea9dd", emissiveIntensity: 0.32 });
      const finG = new THREE.SphereGeometry(0.5, 24, 18);
      // 날개는 타원 패들이 아니라 위쪽이 몸에 붙고 아래로 갈수록
      // 좁아지는 일러스트형 둥근 삼각형에 가깝게 테이퍼를 준다.
      {
        const finPos = finG.attributes.position;
        for (let i = 0; i < finPos.count; i += 1) {
          const fy = finPos.getY(i);
          const topAmount = THREE.MathUtils.clamp(fy / 0.5 * 0.5 + 0.5, 0, 1);
          finPos.setX(i, finPos.getX(i) * (0.52 + topAmount * 0.48));
          finPos.setZ(i, finPos.getZ(i) * (0.72 + topAmount * 0.28));
        }
        finG.computeVertexNormals();
      }
      const engineG = new THREE.CylinderGeometry(0.3, 0.38, 0.3, 20);
      const ringG = new THREE.TorusGeometry(0.38, 0.075, 14, 36); const glassG = new THREE.CircleGeometry(0.37, 36);
      accessoryMaterials.push(skyDeep, ringM, glassM); accessoryGeometries.push(finG, engineG, ringG, glassG);
      rocketEngine = new THREE.Mesh(engineG, ringM); rocketEngine.position.y = -1.36; mesh.add(rocketEngine);
      rocketLeftFin = new THREE.Mesh(finG, skyDeep); rocketLeftFin.scale.set(0.82, 1.25, 0.42); rocketLeftFin.position.set(-1, -0.62, 0); rocketLeftFin.rotation.z = 0.22; mesh.add(rocketLeftFin);
      rocketRightFin = rocketLeftFin.clone(); rocketRightFin.position.x = 1; rocketRightFin.rotation.z = -0.22; mesh.add(rocketRightFin);
      rocketWindow = new THREE.Group();
      const ring = new THREE.Mesh(ringG, ringM);
      const glass = new THREE.Mesh(glassG, glassM); glass.position.z = 0.012;
      rocketWindow.add(ring, glass);
      rocketWindow.position.set(0, 0.58, 1.08);
      rocketWindow.rotation.x = -0.22;
      mesh.add(rocketWindow);
      const flameG = new THREE.ConeGeometry(0.24, 0.62, 16);
      const flameM = new THREE.MeshBasicMaterial({ color: "#ff8b42", transparent: true, opacity: 0.92 });
      const smokeG = new THREE.SphereGeometry(0.22, 10, 8);
      accessoryGeometries.push(flameG, smokeG); accessoryMaterials.push(flameM);
      rocketFlame = new THREE.Mesh(flameG, flameM); rocketFlame.position.set(0, -1.72, 0.02); rocketFlame.rotation.z = Math.PI; mesh.add(rocketFlame);
      rocketFlame.scale.set(0.75, 0.75, 0.75);
      for (let index = 0; index < 18; index += 1) {
        const smokeMaterial = new THREE.MeshBasicMaterial({
          color: index % 3 === 0 ? "#fff0d8" : "#d5d8dc",
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        const smoke = new THREE.Group();
        const puffA = new THREE.Mesh(smokeG, smokeMaterial);
        const puffB = new THREE.Mesh(smokeG, smokeMaterial);
        const puffC = new THREE.Mesh(smokeG, smokeMaterial);
        puffA.scale.setScalar(1.08);
        puffB.position.set(-0.15, 0.08, -0.01); puffB.scale.setScalar(0.78);
        puffC.position.set(0.14, 0.1, 0.02); puffC.scale.setScalar(0.66);
        smoke.add(puffA, puffB, puffC);
        smoke.visible = false;
        scene.add(smoke);
        accessoryMaterials.push(smokeMaterial);
        rocketSmoke.push({ object: smoke, material: smokeMaterial, born: -Infinity, velocity: new THREE.Vector3(), baseScale: 1 });
      }
    }
    if (speciesId === "clock") {
      // 일러스트 정본: 쌍종 자명종이 아니라 나무·금색 테두리의 둥근
      // 탁상시계. 꼭대기 작은 손잡이 하나, 옆구리 작은 팔, 둥근 발.
      const woodM = new THREE.MeshPhysicalMaterial({ color: "#d9a960", roughness: 0.42, metalness: 0.18, clearcoat: 0.45, clearcoatRoughness: 0.3 });
      const goldM = new THREE.MeshPhysicalMaterial({ color: "#e8bc72", roughness: 0.3, metalness: 0.45, clearcoat: 0.5 });
      const rimG = new THREE.TorusGeometry(1.34, 0.13, 20, 72);
      const knobG = new THREE.SphereGeometry(0.16, 20, 16);
      const stemG = new THREE.CylinderGeometry(0.07, 0.09, 0.16, 14);
      const armG = new THREE.SphereGeometry(0.2, 20, 16);
      const footG = new THREE.SphereGeometry(0.22, 20, 16);
      accessoryMaterials.push(woodM, goldM);
      accessoryGeometries.push(rimG, knobG, stemG, armG, footG);
      clockDial = new THREE.Group();
      const rim = new THREE.Mesh(rimG, woodM);
      rim.position.z = 0.52;
      clockDial.add(rim);
      const knobGroup = new THREE.Group();
      const stem = new THREE.Mesh(stemG, goldM); stem.position.y = -0.08;
      const knob = new THREE.Mesh(knobG, goldM); knob.scale.set(1.15, 0.9, 1);
      knobGroup.add(stem, knob);
      clockHammer = knobGroup as unknown as THREE.Mesh;
      const buildSideArm = (side: number) => {
        const arm = new THREE.Group();
        const limb = new THREE.Mesh(armG, woodM);
        limb.scale.set(0.72, 1.25, 0.72);
        limb.rotation.z = side * 0.3;
        arm.add(limb);
        return arm;
      };
      clockLeftBell = buildSideArm(-1);
      clockRightBell = buildSideArm(1);
      clockLeftFoot = new THREE.Mesh(footG, woodM);
      clockLeftFoot.scale.set(1.1, 0.72, 1);
      clockRightFoot = new THREE.Mesh(footG, woodM);
      clockRightFoot.scale.set(1.1, 0.72, 1);
    }
    if (dedicated) {
      plushParts = dedicated.parts;
      accessoryGeometries.push(...plushParts.geometries);
      accessoryMaterials.push(...plushParts.materials);
      for (const local of plushParts.bodyLocal) mesh.add(local);
      let leftV = 0, rightV = 0, topV = 0, bottomV = 0, frontV = 0, backV = 0;
      for (let i = 1; i < build.vertexCount; i += 1) {
        const o = i * 3;
        if (build.restPositions[o] < build.restPositions[leftV * 3]) leftV = i;
        if (build.restPositions[o] > build.restPositions[rightV * 3]) rightV = i;
        if (build.restPositions[o + 1] > build.restPositions[topV * 3 + 1]) topV = i;
        if (build.restPositions[o + 1] < build.restPositions[bottomV * 3 + 1]) bottomV = i;
        if (build.restPositions[o + 2] > build.restPositions[frontV * 3 + 2]) frontV = i;
        if (build.restPositions[o + 2] < build.restPositions[backV * 3 + 2]) backV = i;
      }
      plushExtremeVertices = [leftV, rightV, topV, bottomV, frontV, backV];
      plushRestSpread = {
        width: Math.max(0.001, build.restPositions[rightV * 3] - build.restPositions[leftV * 3]),
        height: Math.max(0.001, build.restPositions[topV * 3 + 1] - build.restPositions[bottomV * 3 + 1]),
        depth: Math.max(0.001, build.restPositions[frontV * 3 + 2] - build.restPositions[backV * 3 + 2])
      };
    }
    // 파츠 스키닝: 앵커 주변 몸 정점들의 변위를 가중 평균해 파츠가
    // 몸 표면에 직접 붙어 하나로 움직인다. 전체 비율만 따라가면 국소
    // 당김에서 몸만 늘어나고 귀·꼬리·발이 떨어져 보인다(실기기 확인).
    // 전용 모델은 몸 정점이 8천 개가 넘어, 캐시 미스마다 전체를 스캔하면
    // 달토끼·야옹이 시작 때 크게 멈춘다. 몸 정점을 공간 격자에 넣어 두고
    // 가까운 셀부터 넓혀 가며 찾는다. 탐색한 박스 밖 정점은 박스 경계까지의
    // 거리보다 가까울 수 없으므로, 그 거리보다 가까운 count개를 확보하면
    // 전체 스캔과 같은 최근접 집합이 보장된다(동거리 타이만 순서가 다를 수 있음).
    const SKIN_CELL_SIZE = 0.14;
    let skinGrid: { minX: number; minY: number; minZ: number; dimX: number; dimY: number; dimZ: number; buckets: Map<number, number[]> } | null = null;
    const buildSkinGrid = () => {
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < build.vertexCount; i += 1) {
        const o = i * 3;
        const x = build.restPositions[o], y = build.restPositions[o + 1], z = build.restPositions[o + 2];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
      }
      const dimX = Math.floor((maxX - minX) / SKIN_CELL_SIZE) + 1;
      const dimY = Math.floor((maxY - minY) / SKIN_CELL_SIZE) + 1;
      const dimZ = Math.floor((maxZ - minZ) / SKIN_CELL_SIZE) + 1;
      const buckets = new Map<number, number[]>();
      for (let i = 0; i < build.vertexCount; i += 1) {
        const o = i * 3;
        const cx = Math.floor((build.restPositions[o] - minX) / SKIN_CELL_SIZE);
        const cy = Math.floor((build.restPositions[o + 1] - minY) / SKIN_CELL_SIZE);
        const cz = Math.floor((build.restPositions[o + 2] - minZ) / SKIN_CELL_SIZE);
        const key = (cx * dimY + cy) * dimZ + cz;
        const bucket = buckets.get(key);
        if (bucket) bucket.push(i); else buckets.set(key, [i]);
      }
      skinGrid = { minX, minY, minZ, dimX, dimY, dimZ, buckets };
      return skinGrid;
    };
    const nearestBodyVertices = (point: THREE.Vector3, count: number) => {
      const grid = skinGrid ?? buildSkinGrid();
      const picked: Array<{ v: number; d2: number }> = [];
      let worst = -Infinity;
      let worstIndex = -1;
      const consider = (i: number) => {
        const o = i * 3;
        const dx = build.restPositions[o] - point.x;
        const dy = build.restPositions[o + 1] - point.y;
        const dz = build.restPositions[o + 2] - point.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (picked.length < count) {
          picked.push({ v: i, d2 });
          if (d2 > worst) { worst = d2; worstIndex = picked.length - 1; }
        } else if (d2 < worst) {
          picked[worstIndex] = { v: i, d2 };
          worst = -Infinity;
          for (let j = 0; j < picked.length; j += 1) {
            if (picked[j].d2 > worst) { worst = picked[j].d2; worstIndex = j; }
          }
        }
      };
      const pcx = Math.floor((point.x - grid.minX) / SKIN_CELL_SIZE);
      const pcy = Math.floor((point.y - grid.minY) / SKIN_CELL_SIZE);
      const pcz = Math.floor((point.z - grid.minZ) / SKIN_CELL_SIZE);
      // 격자 전체를 덮는 데 필요한 최대 링. 그 전에 보통 종료 조건에 걸린다.
      const maxRing = Math.max(pcx, grid.dimX - 1 - pcx, pcy, grid.dimY - 1 - pcy, pcz, grid.dimZ - 1 - pcz);
      for (let ring = 0; ring <= maxRing; ring += 1) {
        for (let dx = -ring; dx <= ring; dx += 1) {
          for (let dy = -ring; dy <= ring; dy += 1) {
            for (let dz = -ring; dz <= ring; dz += 1) {
              if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== ring) continue;
              const cx = pcx + dx, cy = pcy + dy, cz = pcz + dz;
              if (cx < 0 || cy < 0 || cz < 0 || cx >= grid.dimX || cy >= grid.dimY || cz >= grid.dimZ) continue;
              const bucket = grid.buckets.get((cx * grid.dimY + cy) * grid.dimZ + cz);
              if (!bucket) continue;
              for (const i of bucket) consider(i);
            }
          }
        }
        if (picked.length >= count) {
          // 탐색한 박스 밖으로 나가려면 최소 이만큼은 이동해야 한다.
          const escape = Math.min(
            point.x - (grid.minX + (pcx - ring) * SKIN_CELL_SIZE),
            grid.minX + (pcx + ring + 1) * SKIN_CELL_SIZE - point.x,
            point.y - (grid.minY + (pcy - ring) * SKIN_CELL_SIZE),
            grid.minY + (pcy + ring + 1) * SKIN_CELL_SIZE - point.y,
            point.z - (grid.minZ + (pcz - ring) * SKIN_CELL_SIZE),
            grid.minZ + (pcz + ring + 1) * SKIN_CELL_SIZE - point.z
          );
          if (worst < escape * escape) break;
        }
        if (picked.length >= build.vertexCount) break;
      }
      return picked;
    };
    const skinWeightsCache = new Map<string, { indices: number[]; weights: number[] }>();
    const skinWeightsFor = (point: THREE.Vector3, count: number, sigma: number) => {
      const cacheKey = `${count}:${sigma}:${Math.round(point.x / 0.06)}:${Math.round(point.y / 0.06)}:${Math.round(point.z / 0.06)}`;
      const cached = skinWeightsCache.get(cacheKey);
      if (cached) return cached;
      const picked = nearestBodyVertices(point, count);
      let total = 0;
      const weights = picked.map(({ d2 }) => { const w = Math.exp(-d2 / (2 * sigma * sigma)) + 1e-6; total += w; return w; });
      const result = { indices: picked.map((c) => c.v), weights: weights.map((w) => w / total) };
      skinWeightsCache.set(cacheKey, result);
      return result;
    };
    type SkinWeights = ReturnType<typeof skinWeightsFor>;
    const surfaceAttachments: Array<{ object: THREE.Object3D; vertex: number; lift: number; baseScale: THREE.Vector3; orientationOffset: THREE.Quaternion; restAnchor: THREE.Vector3; restQuaternion: THREE.Quaternion; plush: boolean; skin: SkinWeights | null }> = [];
    const plushAnchorObjects = new Set<THREE.Object3D>(plushParts ? plushParts.anchors.map((part) => part.object) : []);
    const attachToSurface = (object: THREE.Object3D, anchor: THREE.Vector3, lift: number, skinned = false) => {
      const closest = nearestBodyVertices(anchor, 1)[0]?.v ?? 0;
      const restNormal = new THREE.Vector3(build.restPositions[closest * 3], build.restPositions[closest * 3 + 1], build.restPositions[closest * 3 + 2]).normalize();
      const restSurfaceOrientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), restNormal);
      const orientationOffset = restSurfaceOrientation.clone().invert().multiply(object.quaternion);
      mesh.add(object);
      const isPlush = plushAnchorObjects.has(object) || skinned;
      surfaceAttachments.push({ object, vertex: closest, lift, baseScale: object.scale.clone(), orientationOffset, restAnchor: anchor.clone(), restQuaternion: object.quaternion.clone(), plush: isPlush, skin: isPlush ? skinWeightsFor(anchor, 40, 0.42) : null });
    };
    if (clockDial) mesh.add(clockDial);
    if (clockLeftBell) attachToSurface(clockLeftBell, new THREE.Vector3(-1.36, -0.34, 0.18), 0, true);
    if (clockRightBell) attachToSurface(clockRightBell, new THREE.Vector3(1.36, -0.34, 0.18), 0, true);
    if (clockHammer) attachToSurface(clockHammer, new THREE.Vector3(0, 1.48, 0.1), 0, true);
    if (clockLeftFoot) attachToSurface(clockLeftFoot, new THREE.Vector3(-0.62, -1.32, 0.3), 0, true);
    if (clockRightFoot) attachToSurface(clockRightFoot, new THREE.Vector3(0.62, -1.32, 0.3), 0, true);
    // 로켓 파츠도 정점 하나를 쫓으면 몸만 늘어나고 날개·창문 링이
    // 따로 논다(시계 링과 같은 원인). 앵커 주변 몸 변위를 가중
    // 평균하는 스키닝으로 붙인다. 앵커는 파츠의 원래 위치 그대로다.
    if (rocketEngine) attachToSurface(rocketEngine, new THREE.Vector3(0, -1.36, 0), 0, true);
    if (rocketLeftFin) attachToSurface(rocketLeftFin, new THREE.Vector3(-1.08, -0.62, 0.12), 0, true);
    if (rocketRightFin) attachToSurface(rocketRightFin, new THREE.Vector3(1.08, -0.62, 0.12), 0, true);
    if (rocketFlame) attachToSurface(rocketFlame, new THREE.Vector3(0, -1.72, 0.02), 0, true);
    if (rocketWindow) attachToSurface(rocketWindow, new THREE.Vector3(0, 0.58, 1.08), 0, true);
    if (plushParts) {
      for (const part of plushParts.anchors) attachToSurface(part.object, part.anchor, part.lift);
    }
    // 몸 로컬 파츠(목도리·꼬리)도 정점 단위로 스키닝한다. 그룹 스케일만
    // 하면 당길 때 몸에서 떨어진다. 각 정점이 가까운 몸 정점 변위를 따른다.
    const bodyLocalSkins: Array<{ geometry: THREE.BufferGeometry; rest: Float32Array; skins: SkinWeights[]; invLinear: THREE.Matrix3 }> = [];
    const bodyLocalSeenGeo = new Set<THREE.BufferGeometry>();
    // 몸 로컬 파츠를 정점 단위로 스키닝한다. 그룹 스케일/강체 앵커만
    // 하면 당길 때 몸에서 떨어진다. 각 정점이 가까운 몸 정점 변위를 따른다.
    const registerBodyLocalSkin = (root: THREE.Object3D) => {
      root.traverse((child) => {
        const meshChild = child as THREE.Mesh;
        if (!meshChild.isMesh || bodyLocalSeenGeo.has(meshChild.geometry)) return;
        bodyLocalSeenGeo.add(meshChild.geometry);
        const pos = meshChild.geometry.attributes.position;
        const rest = Float32Array.from(pos.array as Float32Array);
        // 자식→몸 변환: 부모 체인을 mesh(몸) 직전까지 합성한다.
        // meshChild.matrix만 쓰면 중간 그룹의 변환이 빠진다.
        const childToBody = new THREE.Matrix4();
        const chain: THREE.Object3D[] = [];
        for (let node: THREE.Object3D | null = meshChild; node && node !== mesh; node = node.parent) chain.push(node);
        for (let i = chain.length - 1; i >= 0; i -= 1) {
          chain[i].updateMatrix();
          childToBody.multiply(chain[i].matrix);
        }
        // 변위(dx,dy,dz)는 몸 로컬 값이다. 자식 로컬 정점에 그대로 더하면
        // 렌더링 때 자식의 회전/스케일이 변위에도 다시 적용돼, 인접한
        // 밴드·꼬리(변환 없음)와 다르게 움직여 따로 논다(목도리 자락
        // 회전, 꼬리 끝 스케일). 역 선형 변환으로 변위를 자식 로컬로
        // 되돌린 뒤 더하면 렌더링 후 몸과 정확히 같은 변위를 받는다.
        const invLinear = new THREE.Matrix3().setFromMatrix4(childToBody).invert();
        const skins: SkinWeights[] = [];
        const tmp = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += 1) {
          tmp.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).applyMatrix4(childToBody);
          skins.push(skinWeightsFor(tmp, 10, 0.34));
        }
        bodyLocalSkins.push({ geometry: meshChild.geometry, rest, skins, invLinear });
      });
    };
    if (plushParts) {
      for (const local of plushParts.bodyLocal) registerBodyLocalSkin(local);
    }
    // 시계 테두리 링: 강체 토러스를 그냥 얹으면 몸이 대각선으로
    // 늘어날 때 링만 동그랗게 남아 끝이 몸에서 떨어져 보인다(실기기
    // 지적). 링 정점마다 몸 변위를 스키닝해 몸과 하나로 늘어난다.
    if (clockDial) registerBodyLocalSkin(clockDial);
    if (species.accessory === "leaf") {
      // Rebuild the peach topper from dedicated beveled shapes instead of a
      // stretched sphere, matching the reference icon silhouette.
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, -0.58);
      leafShape.bezierCurveTo(-0.34, -0.34, -0.38, 0.22, 0, 0.6);
      leafShape.bezierCurveTo(0.42, 0.2, 0.34, -0.34, 0, -0.58);
      const leafGeometry = new THREE.ExtrudeGeometry(leafShape, {
        depth: 0.12,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 4
      });
      leafGeometry.center();
      leafGeometry.computeVertexNormals();
      const leafMaterial = new THREE.MeshPhysicalMaterial({ color: "#8fce62", roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.26 });
      accessoryGeometries.push(leafGeometry);
      accessoryMaterials.push(leafMaterial);
      const leafAnchor = new THREE.Group();

      const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
      leaf.position.set(-0.36, 0.3, 0.045);
      leaf.rotation.set(0.2, -0.12, 1.35);
      leaf.scale.set(0.64, 0.74, 0.34);
      // 꼭지는 복숭아 위쪽 홈에 밑동이 깊이 묻힌 채 붙어 있어야 한다.
      // 잎자루가 꼭지 윗부분과 잎 밑동을 이어 한 덩어리로 보이게 한다.
      const stemGeometry = new THREE.CapsuleGeometry(0.045, 0.42, 6, 10);
      const stemMaterial = new THREE.MeshPhysicalMaterial({ color: "#8a6844", roughness: 0.6 });
      accessoryGeometries.push(stemGeometry);
      accessoryMaterials.push(stemMaterial);
      const stem = new THREE.Mesh(stemGeometry, stemMaterial);
      stem.position.set(0.02, -0.1, 0.02);
      stem.rotation.z = -0.3;
      stem.scale.set(1.15, 1.25, 1.15);
      const petioleGeometry = new THREE.CapsuleGeometry(0.028, 0.34, 6, 8);
      const petioleMaterial = new THREE.MeshPhysicalMaterial({ color: "#6fae4e", roughness: 0.5 });
      accessoryGeometries.push(petioleGeometry);
      accessoryMaterials.push(petioleMaterial);
      const petiole = new THREE.Mesh(petioleGeometry, petioleMaterial);
      petiole.position.set(-0.14, 0.22, 0.04);
      petiole.rotation.z = 1.15;
      leafAnchor.add(stem, petiole, leaf);
      // 잎·꼭지를 강체 앵커로 매달지 않는다. 정점 단위로 몸에
      // 스키닝해 눌리고 당겨질 때 몸 표면과 같은 변위를 받아
      // 하나의 모델링처럼 움직인다(따로 놀면 안 된다는 사용자 지적).
      leafAnchor.position.set(0.02, 0.98, 0.3);
      mesh.add(leafAnchor);
      leafAnchor.traverse((child) => {
        const meshChild = child as THREE.Mesh;
        if (!meshChild.isMesh) return;
        const pos = meshChild.geometry.attributes.position;
        const rest = Float32Array.from(pos.array as Float32Array);
        const childToBody = new THREE.Matrix4();
        const chain: THREE.Object3D[] = [];
        for (let node: THREE.Object3D | null = meshChild; node && node !== mesh; node = node.parent) chain.push(node);
        for (let i = chain.length - 1; i >= 0; i -= 1) {
          chain[i].updateMatrix();
          childToBody.multiply(chain[i].matrix);
        }
        const invLinear = new THREE.Matrix3().setFromMatrix4(childToBody).invert();
        const skins: SkinWeights[] = [];
        const tmp = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += 1) {
          tmp.set(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]).applyMatrix4(childToBody);
          skins.push(skinWeightsFor(tmp, 10, 0.34));
        }
        bodyLocalSkins.push({ geometry: meshChild.geometry, rest, skins, invLinear });
      });
    }
    if (species.accessory === "sprout") {
      // 일러스트 감자 싹: 짧은 줄기 위에 잎 두 장. 줄기 밑동은 몸 안에
      // 묻히게 두고 표면 앵커로 붙여 몸과 하나로 움직인다.
      const stemGeometry = new THREE.CapsuleGeometry(0.045, 0.34, 6, 12);
      const stemMaterial = new THREE.MeshPhysicalMaterial({ color: "#5da24a", roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3 });
      const sproutLeafShape = new THREE.Shape();
      sproutLeafShape.moveTo(0, -0.3);
      sproutLeafShape.bezierCurveTo(-0.3, -0.18, -0.34, 0.16, 0, 0.34);
      sproutLeafShape.bezierCurveTo(0.34, 0.16, 0.3, -0.18, 0, -0.3);
      const sproutLeafGeometry = new THREE.ExtrudeGeometry(sproutLeafShape, {
        depth: 0.07, steps: 1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4
      });
      sproutLeafGeometry.center();
      sproutLeafGeometry.computeVertexNormals();
      const sproutLeafMaterial = new THREE.MeshPhysicalMaterial({ color: "#7cc24f", roughness: 0.4, clearcoat: 0.42, clearcoatRoughness: 0.24 });
      accessoryGeometries.push(stemGeometry, sproutLeafGeometry);
      accessoryMaterials.push(stemMaterial, sproutLeafMaterial);
      const sproutAnchor = new THREE.Group();
      const stem = new THREE.Mesh(stemGeometry, stemMaterial);
      stem.position.set(0, 0.08, 0);
      stem.rotation.z = 0.08;
      sproutAnchor.add(stem);
      const leftLeaf = new THREE.Mesh(sproutLeafGeometry, sproutLeafMaterial);
      leftLeaf.position.set(-0.3, 0.36, 0.02);
      leftLeaf.rotation.set(0.15, -0.1, 1.25);
      leftLeaf.scale.set(0.78, 1.05, 1);
      sproutAnchor.add(leftLeaf);
      const rightLeaf = new THREE.Mesh(sproutLeafGeometry, sproutLeafMaterial);
      rightLeaf.position.set(0.27, 0.42, 0.02);
      rightLeaf.rotation.set(0.15, 0.1, -1.05);
      rightLeaf.scale.set(0.72, 0.98, 1);
      sproutAnchor.add(rightLeaf);
      attachToSurface(sproutAnchor, new THREE.Vector3(0, 1.02, 0.3), 0.02, true);
    }
    if (species.accessory === "stick") {
      const stickGeometry = new THREE.CapsuleGeometry(0.17, 0.46, 6, 14);
      const stickMaterial = new THREE.MeshPhysicalMaterial({ color: "#c99663", roughness: 0.78, clearcoat: 0.08 });
      accessoryGeometries.push(stickGeometry); accessoryMaterials.push(stickMaterial);
      const stick = new THREE.Mesh(stickGeometry, stickMaterial);
      stick.position.set(0, -1.38, -0.18); stick.scale.set(0.78, 1.12, 0.5); stick.renderOrder = 0; mesh.add(stick);
    }

    // 일러스트 정본의 작은 팔·발. 몸에 깊이 묻고 스키닝으로 붙여
    // 눌리고 늘어나도 몸과 하나로 움직인다.
    const limbSpecs: Record<string, { color: string; arms: boolean; footY: number; armX?: number; armY?: number; footX?: number; armScale?: number; footScale?: number; armShape?: [number, number]; footShape?: [number, number]; footZ?: number }> = {
      saltBread: { color: "#dcecae", arms: true, footY: -1.2, armX: 1.3, armY: -0.38 },
      custard: { color: "#eebd7d", arms: true, footY: -1.34, armX: 1.14, armY: -0.55, footX: 0.46 },
      // 군만두 정본에는 팔이 없고 작은 발만 있다.
      greenApple: { color: "#f3cd8d", arms: false, footY: -1.02, footX: 0.44, footShape: [0.19, 0.11], footZ: 0.25 },
      // 꿀호떡 정본: 팔은 옆으로 짧게 튀어나온 작은 돌기(가로로
      // 넓고 세로로 짧다), 발은 몸 아래에 살짝만 보이는 작은 돌기.
      cottonCandy: { color: "#f0b96e", arms: true, footY: -1.16, armX: 1.24, armY: -0.3, footX: 0.46, armShape: [0.27, 0.19], footShape: [0.21, 0.12], footZ: 0.2 },
      peach: { color: "#ffa08e", arms: true, footY: -1.26, armX: 1.3, armY: -0.42, footX: 0.5, armScale: 1.1, footScale: 1.05 },
      crystalBall: { color: "#fff3da", arms: true, footY: -1.28 }
    };
    const limbSpec = limbSpecs[speciesId];
    if (limbSpec) {
      const limbM = new THREE.MeshPhysicalMaterial({ color: limbSpec.color, roughness: 0.48, clearcoat: 0.32, clearcoatRoughness: 0.36 });
      const limbG = new THREE.SphereGeometry(1, 24, 18);
      accessoryMaterials.push(limbM);
      accessoryGeometries.push(limbG);
      for (const side of [-1, 1]) {
        if (limbSpec.arms) {
          const arm = new THREE.Group();
          const limb = new THREE.Mesh(limbG, limbM);
          if (limbSpec.armShape) {
            limb.scale.set(limbSpec.armShape[0], limbSpec.armShape[1], limbSpec.armShape[1]);
            limb.rotation.z = side * -0.18;
          } else {
            limb.scale.set(0.17 * (limbSpec.armScale ?? 1), 0.27 * (limbSpec.armScale ?? 1), 0.17 * (limbSpec.armScale ?? 1));
            limb.rotation.z = side * 0.32;
          }
          arm.add(limb);
          attachToSurface(arm, new THREE.Vector3(side * (limbSpec.armX ?? 1.3), limbSpec.armY ?? -0.3, 0.24), 0, true);
        }
        const foot = new THREE.Group();
        const sole = new THREE.Mesh(limbG, limbM);
        if (limbSpec.footShape) {
          sole.scale.set(limbSpec.footShape[0], limbSpec.footShape[1], limbSpec.footShape[0] * 1.1);
        } else {
          sole.scale.set(0.25 * (limbSpec.footScale ?? 1), 0.17 * (limbSpec.footScale ?? 1), 0.27 * (limbSpec.footScale ?? 1));
        }
        foot.add(sole);
        attachToSurface(foot, new THREE.Vector3(side * (limbSpec.footX ?? 0.54), limbSpec.footY, limbSpec.footZ ?? 0.32), 0, true);
      }
    }

    let custardMouthAnchor: THREE.Group | null = null;
    let custardCream: THREE.Group | null = null;
    let custardSpray: THREE.Group | null = null;
    let custardMouthCap: THREE.Mesh | null = null;
    let custardVomitMouth: THREE.Mesh | null = null;
    let custardFlowMesh: THREE.Mesh | null = null;
    let custardFlowBasePositions: Float32Array | null = null;
    let custardCreamMaterial: THREE.MeshPhysicalMaterial | null = null;
    let custardMouthMaterial: THREE.MeshBasicMaterial | null = null;
    let custardFlow = 0;
    let custardFlowClock = 0;
    let custardReleaseAge = 1;
    const custardParentWorldQuaternion = new THREE.Quaternion();
    if (speciesId === "custard") {
      custardMouthAnchor = new THREE.Group();
      custardCream = new THREE.Group();
      custardSpray = new THREE.Group();
      const creamBlobGeometry = new THREE.SphereGeometry(0.19, 20, 16);
      const vomitMouthGeometry = new THREE.CircleGeometry(0.19, 64);
      const creamFlowShape = new THREE.Shape();
      creamFlowShape.moveTo(-0.1, -0.03);
      creamFlowShape.bezierCurveTo(-0.2, -0.1, -0.23, -0.25, -0.3, -0.38);
      creamFlowShape.bezierCurveTo(-0.38, -0.52, -0.31, -0.67, -0.43, -0.73);
      creamFlowShape.quadraticCurveTo(-0.3, -0.83, -0.14, -0.74);
      creamFlowShape.quadraticCurveTo(0, -0.86, 0.15, -0.73);
      creamFlowShape.quadraticCurveTo(0.3, -0.82, 0.43, -0.7);
      creamFlowShape.bezierCurveTo(0.32, -0.61, 0.38, -0.5, 0.29, -0.37);
      creamFlowShape.bezierCurveTo(0.22, -0.24, 0.2, -0.1, 0.1, -0.03);
      creamFlowShape.quadraticCurveTo(0, 0.015, -0.1, -0.03);
      const creamFlowGeometry = new THREE.ExtrudeGeometry(creamFlowShape, {
        depth: 0.11,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.018,
        bevelSegments: 3
      });
      creamFlowGeometry.computeVertexNormals();
      custardCreamMaterial = new THREE.MeshPhysicalMaterial({
        color: "#fff3b6",
        roughness: 0.3,
        clearcoat: 0.34,
        clearcoatRoughness: 0.2,
        emissive: "#fff0aa",
        emissiveIntensity: 0.055,
        transparent: true,
        opacity: 1,
        depthTest: false,
        depthWrite: false
      });
      custardMouthMaterial = new THREE.MeshBasicMaterial({
        color: "#4b2824",
        depthTest: false,
        depthWrite: false
      });
      accessoryGeometries.push(creamBlobGeometry, creamFlowGeometry, vomitMouthGeometry);
      accessoryMaterials.push(custardCreamMaterial, custardMouthMaterial);
      custardFlowMesh = new THREE.Mesh(creamFlowGeometry, custardCreamMaterial);
      custardFlowMesh.position.z = -0.015;
      custardFlowMesh.renderOrder = 21;
      custardFlowBasePositions = Float32Array.from(creamFlowGeometry.attributes.position.array as ArrayLike<number>);
      custardSpray.add(custardFlowMesh);
      custardVomitMouth = new THREE.Mesh(vomitMouthGeometry, custardMouthMaterial);
      custardVomitMouth.position.set(0, 0.01, 0.018);
      custardVomitMouth.scale.set(1.06, 1.18, 1);
      custardVomitMouth.visible = false;
      custardVomitMouth.renderOrder = 20;
      custardMouthCap = new THREE.Mesh(creamBlobGeometry, custardCreamMaterial);
      custardMouthCap.renderOrder = 22;
      custardSpray.visible = false;
      custardMouthCap.visible = false;
      custardCream.add(custardVomitMouth, custardSpray, custardMouthCap);
      custardMouthAnchor.add(custardCream);
      attachToSurface(custardMouthAnchor, new THREE.Vector3(0, -0.26, 1.12), 0.04, true);
      // 일러스트 정본: 머리 위 흰 크림 돌롭 + 민트 잎. 몸에 묻어 붙인다.
      const dollopM = new THREE.MeshPhysicalMaterial({ color: "#fffdf6", roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.28, emissive: "#fff6e0", emissiveIntensity: 0.22 });
      const mintM = new THREE.MeshPhysicalMaterial({ color: "#7cc98a", roughness: 0.45, clearcoat: 0.3 });
      const dollopG = new THREE.SphereGeometry(1, 28, 22);
      const mintG = new THREE.SphereGeometry(1, 20, 14);
      accessoryMaterials.push(dollopM, mintM);
      accessoryGeometries.push(dollopG, mintG);
      const dollop = new THREE.Group();
      // 정본: 좁은 소용돌이가 아니라 넓고 폭신한 크림 구름.
      // 아래 둘레에 로브를 둘러 휘핑크림의 물결 가장자리를 만든다.
      const base = new THREE.Mesh(dollopG, dollopM); base.scale.set(0.66, 0.34, 0.58); base.position.y = -0.1;
      dollop.add(base);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const lobe = new THREE.Mesh(dollopG, dollopM);
        lobe.scale.set(0.24, 0.2, 0.22);
        lobe.position.set(Math.cos(a) * 0.48, -0.16, Math.sin(a) * 0.42);
        dollop.add(lobe);
      }
      const mid = new THREE.Mesh(dollopG, dollopM); mid.scale.set(0.5, 0.32, 0.45); mid.position.set(0.02, 0.16, 0);
      const upper = new THREE.Mesh(dollopG, dollopM); upper.scale.set(0.34, 0.26, 0.31); upper.position.set(0.06, 0.4, 0);
      const tip = new THREE.Mesh(dollopG, dollopM); tip.scale.set(0.18, 0.24, 0.17); tip.position.set(0.18, 0.6, 0); tip.rotation.z = -0.6;
      const mintA = new THREE.Mesh(mintG, mintM); mintA.scale.set(0.2, 0.06, 0.11); mintA.position.set(0.38, 0.56, 0.12); mintA.rotation.set(0.2, 0.2, -0.85);
      const mintB = new THREE.Mesh(mintG, mintM); mintB.scale.set(0.16, 0.05, 0.1); mintB.position.set(0.52, 0.46, 0.02); mintB.rotation.set(0.1, -0.2, -1.35);
      dollop.add(mid, upper, tip, mintA, mintB);
      dollop.scale.setScalar(1.08);
      attachToSurface(dollop, new THREE.Vector3(0, 1.24, 0.12), 0, true);
    }

    type SoapBubble = {
      mesh: THREE.Mesh;
      material: THREE.ShaderMaterial;
      bornAt: number;
      lifeMs: number;
      riseSpeed: number;
      drift: number;
      phase: number;
      baseScale: number;
    };
    const soapBubbles: SoapBubble[] = [];
    let soapBubbleCursor = 0;
    let nextSoapBubbleAt = 0;
    let soapRecoveryUntil = 0;
    const soapRecoveryOrigins: THREE.Vector3[] = [];
    let soapSqueezeStartDistance: number | null = null;
    let soapSqueezeLatched = false;
    let cuteSqueezeStartDistance: number | null = null;
    let cuteSqueezeLatched = false;
    let soapWholeBodyBursts = 0;
    if (isSoap) {
      const bubbleGeometry = new THREE.SphereGeometry(0.13, 18, 12);
      accessoryGeometries.push(bubbleGeometry);
      for (let i = 0; i < 54; i += 1) {
        const bubbleMaterial = new THREE.ShaderMaterial({
          uniforms: { uOpacity: { value: 0 } },
          vertexShader: [
            "varying vec3 vNormalView;",
            "varying vec3 vViewPosition;",
            "void main() {",
            "  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);",
            "  vViewPosition = mvPosition.xyz;",
            "  vNormalView = normalize(normalMatrix * normal);",
            "  gl_Position = projectionMatrix * mvPosition;",
            "}"
          ].join("\n"),
          fragmentShader: [
            "uniform float uOpacity;",
            "varying vec3 vNormalView;",
            "varying vec3 vViewPosition;",
            "void main() {",
            "  vec3 normal = normalize(vNormalView);",
            "  vec3 viewDir = normalize(-vViewPosition);",
            "  float rim = pow(1.0 - abs(dot(normal, viewDir)), 2.15);",
            "  float sparkle = pow(max(dot(normal, normalize(vec3(-0.42, 0.72, 0.55))), 0.0), 28.0);",
            "  float tinyGlint = pow(max(dot(normal, normalize(vec3(0.58, 0.38, 0.72))), 0.0), 42.0);",
            "  vec3 clearBlue = vec3(0.68, 0.94, 1.0);",
            "  vec3 pearlPink = vec3(1.0, 0.82, 0.94);",
            "  vec3 color = mix(clearBlue, pearlPink, rim * 0.38) + vec3(sparkle + tinyGlint) * 1.4;",
            "  float alpha = uOpacity * (0.035 + rim * 0.9 + sparkle * 1.6 + tinyGlint * 1.25);",
            "  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.82));",
            "}"
          ].join("\n"),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending
        });
        const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
        bubble.visible = false;
        scene.add(bubble);
        accessoryMaterials.push(bubbleMaterial);
        soapBubbles.push({ mesh: bubble, material: bubbleMaterial, bornAt: -Infinity, lifeMs: 3200, riseSpeed: 0.62, drift: 0, phase: 0, baseScale: 1 });
      }
    }
    const emitSoapBubbles = (localOrigin: THREE.Vector3, now: number, count = 4) => {
      if (soapBubbles.length === 0) return;
      soundEngine.play("soapBubble", { intensity: clamp(count / 5, 0.45, 1), speciesId });
      mesh.updateMatrixWorld(true);
      const worldOrigin = mesh.localToWorld(localOrigin.clone());
      for (let i = 0; i < count; i += 1) {
        const bubble = soapBubbles[soapBubbleCursor % soapBubbles.length];
        soapBubbleCursor += 1;
        bubble.bornAt = now;
        bubble.lifeMs = 2800 + Math.random() * 1200;
        bubble.riseSpeed = 0.48 + Math.random() * 0.34;
        bubble.drift = (Math.random() - 0.5) * 0.16;
        bubble.phase = Math.random() * Math.PI * 2;
        bubble.baseScale = 0.72 + Math.random() * 0.78;
        bubble.mesh.position.set(
          worldOrigin.x + (Math.random() - 0.5) * 0.22,
          worldOrigin.y + (Math.random() - 0.5) * 0.12,
          Math.max(0.3, worldOrigin.z + 0.08 + Math.random() * 0.08)
        );
        bubble.mesh.scale.setScalar(bubble.baseScale);
        bubble.material.uniforms.uOpacity.value = 0;
        bubble.mesh.visible = true;
      }
    };
    const emitSoapBubblesAcrossBody = (now: number, count = 10) => {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const radial = Math.sqrt(Math.random()) * BLOB_RADIUS * 0.72;
        emitSoapBubbles(new THREE.Vector3(
          Math.cos(angle) * radial, Math.sin(angle) * radial * 0.82,
          BLOB_RADIUS * (0.48 + Math.random() * 0.32)
        ), now, 1);
      }
    };
    const attachmentNormal = new THREE.Vector3();
    const skinDisplacement = new THREE.Vector3();
    const updateSurfaceAttachments = () => {
      const positions = build.geometry.attributes.position.array as Float32Array;
      // 전용 모델(달토끼·곰돌이·야옹이) 파츠는 정점 하나를 쫓지 않는다.
      // 정점 법선을 따라가면 당길 때 귀·목도리·얼굴이 제멋대로 회전해
      // 몸에서 분리돼 보인다. 대신 몸 전체 변형 비율로 앵커 위치를
      // 비례 이동시키고 자세는 기본 자세를 유지해 몸에 붙은 채 따라간다.
      let widthRatio = 1, heightRatio = 1, depthRatio = 1;
      if (plushParts && plushExtremeVertices.length === 6) {
        const [leftV, rightV, topV, bottomV, frontV, backV] = plushExtremeVertices;
        widthRatio = clamp((positions[rightV * 3] - positions[leftV * 3]) / plushRestSpread.width, 0.72, 1.32);
        heightRatio = clamp((positions[topV * 3 + 1] - positions[bottomV * 3 + 1]) / plushRestSpread.height, 0.68, 1.3);
        depthRatio = clamp((positions[frontV * 3 + 2] - positions[backV * 3 + 2]) / plushRestSpread.depth, 0.72, 1.32);
      }
      for (const attachment of surfaceAttachments) {
        const offset = attachment.vertex * 3;
        if (attachment.plush && attachment.skin) {
          let dx = 0, dy = 0, dz = 0;
          const { indices, weights } = attachment.skin;
          for (let k = 0; k < indices.length; k += 1) {
            const o = indices[k] * 3;
            dx += weights[k] * (positions[o] - build.restPositions[o]);
            dy += weights[k] * (positions[o + 1] - build.restPositions[o + 1]);
            dz += weights[k] * (positions[o + 2] - build.restPositions[o + 2]);
          }
          attachment.object.position.set(
            attachment.restAnchor.x + dx,
            attachment.restAnchor.y + dy,
            attachment.restAnchor.z + dz + attachment.lift
          );
          attachment.object.quaternion.copy(attachment.restQuaternion);
          continue;
        }
        attachmentNormal.set(positions[offset], positions[offset + 1], positions[offset + 2]).normalize();
        attachment.object.position.copy(attachmentNormal).multiplyScalar(attachment.lift).add(new THREE.Vector3(positions[offset], positions[offset + 1], positions[offset + 2]));
        attachment.object.quaternion
          .setFromUnitVectors(new THREE.Vector3(0, 0, 1), attachmentNormal)
          .multiply(attachment.orientationOffset);
        const pressed = physics.pressDepth[attachment.vertex] / Math.max(0.001, physics.getMaxDeformation());
        attachment.object.scale.copy(attachment.baseScale).multiplyScalar(1 - Math.min(0.16, pressed * 0.16));
      }
      for (const skinGeo of bodyLocalSkins) {
        const posAttr = skinGeo.geometry.attributes.position;
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < skinGeo.skins.length; i += 1) {
          const { indices, weights } = skinGeo.skins[i];
          let dx = 0, dy = 0, dz = 0;
          for (let k = 0; k < indices.length; k += 1) {
            const o = indices[k] * 3;
            dx += weights[k] * (positions[o] - build.restPositions[o]);
            dy += weights[k] * (positions[o + 1] - build.restPositions[o + 1]);
            dz += weights[k] * (positions[o + 2] - build.restPositions[o + 2]);
          }
          skinDisplacement.set(dx, dy, dz).applyMatrix3(skinGeo.invLinear);
          arr[i * 3] = skinGeo.rest[i * 3] + skinDisplacement.x;
          arr[i * 3 + 1] = skinGeo.rest[i * 3 + 1] + skinDisplacement.y;
          arr[i * 3 + 2] = skinGeo.rest[i * 3 + 2] + skinDisplacement.z;
        }
        posAttr.needsUpdate = true;
        skinGeo.geometry.computeVertexNormals();
      }
      if (plushParts && plushExtremeVertices.length === 6) {
        applyPlushDeformation(plushParts, widthRatio, heightRatio, depthRatio);
      }
    };


    const physics = new MalangSoftBody3D(build, species.profile, BLOB_RADIUS);
    updateSurfaceAttachments();

    const grabs = new Map<number, Grab>();
    const scratchRay: Ray = { origin: new THREE.Vector3(), direction: new THREE.Vector3() };
    const proxySphereCenter = new THREE.Vector3(0, 0, 0);
    const linearVelocity = new THREE.Vector3();
    const releasedVelocity = new THREE.Vector3();
    const activeGrabs: Grab[] = [];
    const stretchTargets = [new THREE.Vector3(), new THREE.Vector3()];
    const multiStretchTargets = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const scratchLocalA = new THREE.Vector3();
    const scratchGrabAnchor = new THREE.Vector3();
    const scratchGrabNormal = new THREE.Vector3();
    const scratchReturnForce = new THREE.Vector3();
    let angularVelocity = 0;
    let lastTwoFingerAngle: number | null = null;
    let normalUpdateCount = 0;
    let perfFrameCount = 0;
    let perfFrameMsTotal = 0;
    let perfPhysicsMsTotal = 0;
    let lastPerfSample = 0;
    let deformationVisualFrame = 0;
    let engagementAccumMs = 0;
    let lastEngagementFlushAt = performance.now();
    let lastTickAt: number | null = null;
    let lastCharacterVoiceAt = -Infinity;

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
      mesh.updateMatrixWorld(true);
      mesh.localToWorld(proxySphereCenter.copy(PROXY_SPHERE_LOCAL_CENTER));
      raycastProxySphere(scratchRay.origin, scratchRay.direction, proxySphereCenter, proxySphereRadius, outSurface);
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
      if (pausedRef.current) return;
      event.preventDefault();
      void soundEngine.unlock();
      const voiceNow = event.timeStamp || performance.now();
      if (speciesId === "clock") soundEngine.playAlarm();
      const characterVoiceReady = voiceNow - lastCharacterVoiceAt >= 900;
      if (characterVoiceReady) {
        lastCharacterVoiceAt = voiceNow;
        soundEngine.playCharacterVoice(speciesId, event.pressure >= 0.72);
      }
      const world = new THREE.Vector3();
      const planeWorld = new THREE.Vector3();
      resolveWorldPosition(event, world, planeWorld);
      mesh.updateMatrixWorld(true);
      const anchorLocal = worldToMeshLocal(world);
      const startPlaneLocal = worldToMeshLocal(planeWorld);
      try { canvas.setPointerCapture(event.pointerId); } catch { /* 캡처 실패해도 터치 자체는 계속 받는다 */ }
      const normalLocal = makeGrabNormal(anchorLocal);
      grabs.set(event.pointerId, {
        pointerId: event.pointerId,
        world,
        lastWorld: world.clone(),
        planeWorld,
        lastPlaneWorld: planeWorld.clone(),
        appliedPlaneWorld: planeWorld.clone(),
        smoothedWorld: world.clone(),
        smoothedPlaneWorld: planeWorld.clone(),
        smoothedSignedDistance: 0,
        startPlaneWorld: planeWorld.clone(),
        maxSideDrag: 0,
        verticalDragAtMaxSide: 0,
        maxDownDrag: 0,
        horizontalDragAtMaxDown: 0,
        startPlaneLocal,
        anchorLocal,
        normalLocal,
        velocityWorld: new THREE.Vector3(),
        lastEventTime: event.timeStamp || performance.now(),
        pressure: event.pressure || 0.65,
        pullDirLocal: normalLocal.clone()
      });
      linearVelocity.multiplyScalar(0.25);
      const touchNow = event.timeStamp || performance.now();
      if (isSoap) emitSoapBubbles(anchorLocal, touchNow, 5);
      if (isStar) {
        // 만지는 순간 별이 뾰로롱 튀어나오고 살짝 빙글 돈다.
        emitStarBurst(planeWorld, 16, 1.7, touchNow);
        angularVelocity += (planeWorld.x < mesh.position.x ? 1 : -1) * 1.1;
        soundEngine.playHeartSparkle();
      }
      pulseHaptic("soft", "touch", touchNow, 90);
    };

    const pointerMove = (event: PointerEvent) => {
      event.preventDefault();
      const grab = grabs.get(event.pointerId);
      if (!grab) return;
      grab.lastWorld.copy(grab.world);
      grab.lastPlaneWorld.copy(grab.planeWorld);
      resolveWorldPosition(event, grab.world, grab.planeWorld);
      const eventTime = event.timeStamp || performance.now();
      const eventDt = Math.max(0.008, (eventTime - grab.lastEventTime) / 1000);
      grab.velocityWorld.subVectors(grab.planeWorld, grab.lastPlaneWorld).divideScalar(eventDt);
      // 빠른 당김은 틱의 스무딩이 따라가기 전에 끝나므로 원시 위치로도 최대 당김을 기록한다.
      const rawDragX = grab.planeWorld.x - grab.startPlaneWorld.x;
      const rawDragY = grab.planeWorld.y - grab.startPlaneWorld.y;
      if (Math.abs(rawDragX) > grab.maxSideDrag) {
        grab.maxSideDrag = Math.abs(rawDragX);
        grab.verticalDragAtMaxSide = rawDragY;
      }
      if (-rawDragY > grab.maxDownDrag) {
        grab.maxDownDrag = -rawDragY;
        grab.horizontalDragAtMaxDown = rawDragX;
      }
      grab.lastEventTime = eventTime;
      const speed = grab.world.distanceTo(grab.lastWorld);
      grab.pressure = clamp((event.pressure || 0.65) + Math.max(0, 1 - speed / (BLOB_RADIUS * 0.14)) * 0.5, 0.15, 1.4);
    };

    // 시스템이 터치를 취소하면(알림·제스처 경합 등) 정상 릴리스가 아니다.
    // 로켓 발사·튜토리얼 완료·던지기로 처리하지 않고 잡기만 조용히 푼다.
    const pointerCancel = (event: PointerEvent) => {
      event.preventDefault();
      grabs.delete(event.pointerId);
      if (grabs.size === 0) {
        pullCycleArmed = false;
        lastTwoFingerAngle = null;
      }
      twoHandPullArmed = false;
      twoHandStartDistance = null;
    };

    const pointerUp = (event: PointerEvent) => {
      event.preventDefault();
      const grab = grabs.get(event.pointerId);
      const hadTwoGrabsBeforeRelease = grabs.size === 2;
      if (grab) {
        // 놓는 순간의 최종 위치까지 판정에 반영한다. 마지막 move 이후
        // 더 당긴 채로 떼면 그만큼이 발사 판정에서 빠지던 문제.
        resolveWorldPosition(event, grab.world, grab.planeWorld);
        const finalDragX = grab.planeWorld.x - grab.startPlaneWorld.x;
        const finalDragY = grab.planeWorld.y - grab.startPlaneWorld.y;
        if (Math.abs(finalDragX) > grab.maxSideDrag) {
          grab.maxSideDrag = Math.abs(finalDragX);
          grab.verticalDragAtMaxSide = finalDragY;
        }
        if (-finalDragY > grab.maxDownDrag) {
          grab.maxDownDrag = -finalDragY;
          grab.horizontalDragAtMaxDown = finalDragX;
        }
      }
      if (grab) {
        // 틱이 멈춰 있던 동안(메뉴·백그라운드) 감쇠가 돌지 않았을 수 있어
        // 놓는 시점에도 마지막 이동 이후 시간만큼 속도를 감쇠시킨다.
        const staleMs = (event.timeStamp || performance.now()) - grab.lastEventTime - 80;
        if (staleMs > 0) grab.velocityWorld.multiplyScalar(Math.exp(-(staleMs / 1000) * 12));
        releasedVelocity.copy(grab.velocityWorld);
      }
      if (isSoap && grab) {
        soapRecoveryOrigins.push(grab.anchorLocal.clone());
        if (soapRecoveryOrigins.length > 3) soapRecoveryOrigins.shift();
        soapRecoveryUntil = (event.timeStamp || performance.now()) + 800;
      }
      grabs.delete(event.pointerId);
      const releaseNow = event.timeStamp || performance.now();
      if (pullCycleArmed && grabs.size === 0) {
        pullCycleArmed = false;
        onTutorialActionRef.current?.("pullCycle");
      }
      const remainingGrabCount = grabs.size;
      // 감자: 양손으로 양쪽을 잡고 쫘압 당긴 뒤 한쪽이라도 놓으면 1회.
      if (speciesId === "potato" && twoHandPullArmed && remainingGrabCount < 2) {
        twoHandPullArmed = false;
        twoHandStartDistance = null;
        onTutorialActionRef.current?.("pullCycle");
      }
      // 비치볼: 돌리거나 튕긴 횟수가 아니라 옆으로 쭉 당겼다 놓은 동작을 센다.
      if (
        speciesId === "beachBall" && remainingGrabCount === 0 && grab &&
        grab.maxSideDrag > BLOB_RADIUS * 0.44 &&
        grab.maxSideDrag > Math.abs(grab.verticalDragAtMaxSide) * 1.35
      ) {
        onTutorialActionRef.current?.("sidePull");
      }
      if (speciesId === "rocket" && remainingGrabCount === 0 && grab) {
        const pull = clamp(
          Math.max(grab.smoothedSignedDistance, grab.maxDownDrag * 0.82) / (BLOB_RADIUS * interaction.pullLimit),
          0, 1
        );
        // 로켓 아래쪽(발사 부위)을 한 손가락으로 아래로 쭉 당기면 발사한다.
        // 대각선으로 당기거나 몸통 가운데 아래를 잡아도 되게 판정을 넓힌다.
        const grabbedLaunchPart = grab.anchorLocal.y < -0.1;
        const pulledDown = grab.maxDownDrag > BLOB_RADIUS * 0.22 &&
          grab.maxDownDrag > Math.abs(grab.horizontalDragAtMaxDown) * 0.82;
        if (pull > 0.08 && grabbedLaunchPart && pulledDown) {
          const launchDir = new THREE.Vector3(
            clamp(-grab.horizontalDragAtMaxDown * 0.18, -0.28, 0.28), 1, 0
          ).normalize();
          linearVelocity.copy(launchDir).multiplyScalar(BLOB_RADIUS * (2.8 + pull * 4.5));
          rocketFlameUntil = releaseNow + (tutorialActiveRef.current ? 2_600 : 980);
          angularVelocity += clamp(-launchDir.x * 2.2, -8, 8);
          soundEngine.play("rocketLaunch", { intensity: 1, speciesId });
          platformBridge.haptic?.("heavy");
          onInteractionMoodRef.current?.("bounce");
          onTutorialActionRef.current?.("rocketLaunch");
          showSpeechText("화성 갈 끄니까! 🚀", releaseNow, true);
        }
      }

      // 두 손가락으로 쭉 늘렸다가 한쪽만 놓으면, 남은 손가락 쪽을 지나 그 반대편으로
      // 고무줄을 쏘듯 날아간다. (비치볼 전용 기믹)
      if (arcadeLaunch && grab && hadTwoGrabsBeforeRelease && remainingGrabCount === 1) {
        const remainingGrab = grabs.values().next().value as Grab;
        const slingDir = new THREE.Vector3().subVectors(remainingGrab.smoothedPlaneWorld, grab.planeWorld);
        const slingDistance = slingDir.length();
        const stretchAmount = clamp(slingDistance / (BLOB_RADIUS * 1.6), 0, 1.8);
        if (stretchAmount > 0.5) {
          slingDir.normalize();
          const launchSpeed = clamp(stretchAmount * BLOB_RADIUS * arcadeLaunch.slingshotLaunchScale * interaction.throwMultiplier, 0, THROW_SPEED_LIMIT);
          linearVelocity.copy(slingDir).multiplyScalar(launchSpeed);
          angularVelocity += clamp(-slingDir.x * 3, -8, 8);
          pulseHaptic("heavy", "release", releaseNow, 160);
          showSpeech("bounce", releaseNow, true);
        }
      }

      if (remainingGrabCount === 0 && grab) {
        soundEngine.play("release", {
          intensity: clamp(
            Math.max(Math.abs(grab.smoothedSignedDistance) / (BLOB_RADIUS * 0.7), releasedVelocity.length() / (BLOB_RADIUS * 3)),
            0.25,
            1
          ),
          speciesId
        });
        // 천천히 쭉 당기기만 하고 손가락은 거의 안 움직인 채 뗀 경우에도, 당겨진
        // 거리 자체를 발사 속도에 더해 고무줄처럼 날아가게 한다. (비치볼 전용 기믹)
        if (arcadeLaunch && grab.smoothedSignedDistance > BLOB_RADIUS * 0.15) {
          const pullAmount = clamp(grab.smoothedSignedDistance / (BLOB_RADIUS * interaction.pullLimit), 0, 1);
          const pullDirWorld = new THREE.Vector3(grab.pullDirLocal.x, grab.pullDirLocal.y, 0)
            .transformDirection(mesh.matrixWorld)
            .normalize();
          releasedVelocity.addScaledVector(pullDirWorld, pullAmount * BLOB_RADIUS * arcadeLaunch.pullLaunchScale);
        }
        clampVectorLength(releasedVelocity, THROW_SPEED_LIMIT);
        if (arcadeLaunch && Math.abs(angularVelocity) > arcadeLaunch.spinLaunchThreshold) {
          const launchSpeed = clamp(Math.abs(angularVelocity) * arcadeLaunch.spinLaunchScale, 0, THROW_SPEED_LIMIT);
          const spinDir = Math.sign(angularVelocity) || 1;
          linearVelocity.set(-Math.sin(mesh.rotation.z), Math.cos(mesh.rotation.z), 0).multiplyScalar(spinDir * launchSpeed);
          pulseHaptic("heavy", "release", releaseNow, 160);
          showSpeech("spin", releaseNow, true);
        } else if (releasedVelocity.length() > BLOB_RADIUS * 0.8) {
          linearVelocity.copy(releasedVelocity).multiplyScalar(interaction.throwMultiplier);
          const throwSpinGain = isCloud || isStar ? 2.8 : speciesId === "greenApple" ? 2.6 : 0.9;
          const throwSpinLimit = isCloud || isStar ? 18 : speciesId === "greenApple" ? 16 : 8;
          angularVelocity += clamp(
            -releasedVelocity.x * throwSpinGain,
            -throwSpinLimit,
            throwSpinLimit
          );
          pulseHaptic(releasedVelocity.length() > BLOB_RADIUS * 3.2 ? "heavy" : "medium", "release", releaseNow, 160);
          showSpeech("bounce", releaseNow, true);
        }
        if (isStar) emitStarBurst(mesh.position, 12, 1.5, releaseNow);
        lastTwoFingerAngle = null;
      }
    };

    let frameHandle: number | null = null;
    let lastTime = 0;
    let lastRenderedAt = 0;

    const tick = (now: number) => {
      if (pausedRef.current || document.hidden) {
        // Menu/dialog open or app backgrounded: stop the loop entirely
        // (physics + vertex normals + render) to save battery and heat.
        // resumeLoop / visibilitychange restarts it; dt is clamped on resume.
        frameHandle = null;
        lastTickAt = null;
        return;
      }
      // 유휴 캡: 잡고 있지 않고 속도도 거의 없으면 30fps로만 그린다.
      // 가만히 둬도 매 프레임 물리+렌더가 돌아 발열로 점점 느려지는 것을 막는다.
      // 숨쉬기·반짝임 같은 유휴 연출은 30fps에서도 그대로 보인다.
      const idle = grabs.size === 0 && linearVelocity.lengthSq() < 0.04 && Math.abs(angularVelocity) < 0.35;
      if (idle && now - lastRenderedAt < 32) {
        frameHandle = requestAnimationFrame(tick);
        return;
      }
      lastRenderedAt = now;
      const frameStart = performance.now();
      const dt = clamp((now - lastTime) / 1000 || 0.016, 0.001, 0.022);
      lastTime = now;

      activeGrabs.length = 0;
      grabs.forEach((grab) => activeGrabs.push(grab));

      if (lastTickAt !== null) {
        const dtMs = Math.min(now - lastTickAt, 250);
        if (activeGrabs.length > 0) engagementAccumMs += dtMs;
      }
      lastTickAt = now;
      if (now - lastEngagementFlushAt >= 1000) {
        if (engagementAccumMs > 0) {
          onAffectionTickRef.current?.(engagementAccumMs);
          engagementAccumMs = 0;
        }
        lastEngagementFlushAt = now;
      }

      const grabSmooth = 1 - Math.exp(-GRAB_SMOOTHING_HZ * dt);
      for (const grab of activeGrabs) {
        grab.smoothedWorld.lerp(grab.world, grabSmooth);
        grab.smoothedPlaneWorld.lerp(grab.planeWorld, grabSmooth);
        // 손가락을 멈춘 채 잡고 있으면 move 이벤트가 오지 않아 마지막 속도가
        // 그대로 남는다. 그대로 놓으면 멈춰 있던 손인데도 던져지므로,
        // 마지막 이동 뒤 시간이 지나면 잡기 속도를 빠르게 감쇠시킨다.
        if (now - grab.lastEventTime > 80) {
          grab.velocityWorld.multiplyScalar(Math.exp(-dt * 12));
        }
      }
      mesh.updateMatrixWorld(true);
      if (isSoap && activeGrabs.length === 1) {
        // One finger glides the firm bar instead of denting it. The latest hand
        // velocity is retained so release feels slick and carries momentum.
        const grab = activeGrabs[0];
        scratchLocalA.subVectors(grab.smoothedPlaneWorld, grab.appliedPlaneWorld);
        scratchLocalA.z = 0;
        mesh.position.addScaledVector(scratchLocalA, 1.12);
        grab.appliedPlaneWorld.copy(grab.smoothedPlaneWorld);
        grab.smoothedSignedDistance = 0;
        linearVelocity.lerp(grab.velocityWorld, 0.38);
        clampVectorLength(linearVelocity, THROW_SPEED_LIMIT);
        wasDeepPressed = false;
      } else if (activeGrabs.length === 1) {
        const grab = activeGrabs[0];
        const currentPlaneLocal = worldToMeshLocal(grab.smoothedPlaneWorld);
        const dragLocal = currentPlaneLocal.sub(grab.startPlaneLocal);
        const planarDragLength = Math.hypot(dragLocal.x, dragLocal.y);
        scratchGrabAnchor.copy(grab.anchorLocal);
        if (planarDragLength > BLOB_RADIUS * 0.035) {
          scratchGrabNormal.set(dragLocal.x / planarDragLength, dragLocal.y / planarDragLength, 0);
        } else {
          scratchGrabNormal.copy(grab.normalLocal);
        }
        grab.pullDirLocal.copy(scratchGrabNormal);
        if (isStar) {
          // 비누처럼 미끄러지듯 손가락을 따라오며 별을 뒤로 날린다.
          scratchLocalA.subVectors(grab.smoothedPlaneWorld, grab.appliedPlaneWorld);
          scratchLocalA.z = 0;
          mesh.position.addScaledVector(scratchLocalA, 0.62);
          const glideLimitX = Math.max(BLOB_RADIUS * 0.5, Math.abs(camera.right) - BLOB_RADIUS * 0.74);
          const glideLimitY = Math.max(BLOB_RADIUS * 0.5, Math.abs(camera.top) - BLOB_RADIUS * 0.72);
          mesh.position.x = clamp(mesh.position.x, -glideLimitX, glideLimitX);
          mesh.position.y = clamp(mesh.position.y, -glideLimitY, glideLimitY);
          grab.appliedPlaneWorld.copy(grab.smoothedPlaneWorld);
          linearVelocity.lerp(grab.velocityWorld, 0.45);
          clampVectorLength(linearVelocity, THROW_SPEED_LIMIT);
          angularVelocity += clamp(-grab.velocityWorld.x * 0.22, -2.4, 2.4) * dt * 8;
        }
        const basePress = -BLOB_RADIUS * 0.16 * grab.pressure;
        const targetSignedDistance = clamp(planarDragLength + basePress, -BLOB_RADIUS * interaction.pressLimit, BLOB_RADIUS * interaction.pullLimit);
        grab.smoothedSignedDistance += (targetSignedDistance - grab.smoothedSignedDistance) * grabSmooth;
        const worldDragX = grab.smoothedPlaneWorld.x - grab.startPlaneWorld.x;
        const worldDragY = grab.smoothedPlaneWorld.y - grab.startPlaneWorld.y;
        if (Math.abs(worldDragX) > grab.maxSideDrag) {
          grab.maxSideDrag = Math.abs(worldDragX);
          grab.verticalDragAtMaxSide = worldDragY;
        }
        if (-worldDragY > grab.maxDownDrag) {
          grab.maxDownDrag = -worldDragY;
          grab.horizontalDragAtMaxDown = worldDragX;
        }
        const signedDistance = grab.smoothedSignedDistance;
        const pullAmount = clamp(signedDistance / (BLOB_RADIUS * interaction.pullLimit), 0, 1);
        physics.applySurfaceGrab(
          scratchGrabAnchor,
          scratchGrabNormal,
          signedDistance,
          GRAB_RADIUS * (1.18 + pullAmount * 0.18),
          species.profile.pressStrength * (0.98 + grab.pressure * 0.24) * (1 - pullAmount * 0.12)
        );
        const pressAmount = clamp(-signedDistance / (BLOB_RADIUS * 0.77), 0, 1);
        if (pressAmount > 0.34) {
          if (!wasDeepPressed) pulseHaptic("soft", "press", now, 130, pressAmount);
          wasDeepPressed = true;
        } else if (pressAmount < 0.22) {
          wasDeepPressed = false;
        }
        if (pressAmount > 0.86) {
          pulseHaptic("rumble", "compressed", now, 105, pressAmount);
        }
        if (pullAmount > 0.18) {
          const pullStyle: HapticStyle = pullAmount > 0.72 ? "medium" : pullAmount > 0.46 ? "light" : "tick";
          pulseHaptic(pullStyle, "pull", now, 145 - pullAmount * 62, pullAmount);
        }
        if (pullAmount > 0.88) {
          if (!wasLimitPulling) pulseHaptic("warning", "limit", now, 260);
          wasLimitPulling = true;
        } else if (pullAmount < 0.72) {
          wasLimitPulling = false;
        }
        if (signedDistance < -BLOB_RADIUS * 0.38) showSpeech("press", now);
        if (signedDistance > BLOB_RADIUS * 0.42) showSpeech("pull", now);
        // 한 손 당김 사이클. 감자는 양손 쫘압 당기기만 세므로 제외한다.
        if (speciesId !== "potato" && pullAmount > 0.55) pullCycleArmed = true;
        else if (pullCycleArmed && pullAmount < 0.25) {
          pullCycleArmed = false;
          onTutorialActionRef.current?.("pullCycle");
        }
      } else {
        wasDeepPressed = false;
        for (const grab of activeGrabs) {
          // 구름은 양손 엄지로 돌리는 피젯이라 잡은 자리가 찌그러지면 안 된다.
          const pressScale = isCloud ? 0.14 : 0.55;
          physics.applyPress(worldToMeshLocal(grab.smoothedWorld, scratchLocalA), undefined, species.profile.pressStrength * grab.pressure * pressScale);
        }
      }

      let localStretchTargets: THREE.Vector3[] | null = null;
      let localMultiStretchTargets: THREE.Vector3[] | null = null;
      if (activeGrabs.length >= 3) {
        worldToMeshLocal(activeGrabs[0].smoothedPlaneWorld, multiStretchTargets[0]);
        worldToMeshLocal(activeGrabs[1].smoothedPlaneWorld, multiStretchTargets[1]);
        worldToMeshLocal(activeGrabs[2].smoothedPlaneWorld, multiStretchTargets[2]);
        localMultiStretchTargets = multiStretchTargets;
      } else if (activeGrabs.length >= 2) {
        worldToMeshLocal(activeGrabs[0].smoothedPlaneWorld, stretchTargets[0]);
        worldToMeshLocal(activeGrabs[1].smoothedPlaneWorld, stretchTargets[1]);
        localStretchTargets = stretchTargets;
      }
      // 구름 양손 제스처는 늘리기가 아니라 회전이다. 엄지 간격 변화가
      // 캡슐 스트레치로 들어가 돌아갈 때 찌그러져 보이던 것을 막는다.
      physics.setStretchTargets(isCloud ? null : localStretchTargets, 1 + interaction.pullLimit * 1.1);
      physics.setMultiStretchTargets(localMultiStretchTargets);

      if (activeGrabs.length >= 2) {
        const stretchHapticPull = localMultiStretchTargets
          ? Math.max(
              multiStretchTargets[0].distanceTo(multiStretchTargets[1]),
              multiStretchTargets[1].distanceTo(multiStretchTargets[2]),
              multiStretchTargets[2].distanceTo(multiStretchTargets[0])
            ) / Math.max(0.001, BLOB_RADIUS * 1.55)
          : stretchTargets[0].distanceTo(stretchTargets[1]) / Math.max(0.001, BLOB_RADIUS * 1.32);
        if (speciesId === "potato" && activeGrabs.length === 2) {
          const twoHandDistance = activeGrabs[0].smoothedPlaneWorld.distanceTo(activeGrabs[1].smoothedPlaneWorld);
          if (twoHandStartDistance === null) twoHandStartDistance = twoHandDistance;
          if (twoHandDistance > twoHandStartDistance + BLOB_RADIUS * 0.4 && twoHandDistance > BLOB_RADIUS * 1.3) {
            twoHandPullArmed = true;
          } else if (twoHandPullArmed && twoHandDistance < twoHandStartDistance + BLOB_RADIUS * 0.14) {
            // 놓지 않고 다시 모아도 쫘압 당긴 1회로 센다.
            twoHandPullArmed = false;
            twoHandStartDistance = twoHandDistance;
            onTutorialActionRef.current?.("pullCycle");
          }
        }
        if (stretchHapticPull > 0.62) {
          const stretchStyle: HapticStyle = stretchHapticPull > 1.24 ? "medium" : "light";
          pulseHaptic(stretchStyle, "pull", now, 135 - clamp(stretchHapticPull, 0, 1.5) * 42, clamp(stretchHapticPull / 1.55, 0.2, 1));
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
          const speciesSpinGain = speciesId === "greenApple" ? 3.2 : 1;
          angularVelocity += clamp(delta / dt, -18, 18) * 0.13 * speciesSpinGain * (isCloud ? 6.4 : isStar ? 5.2 : (arcadeLaunch?.spinGain ?? 1));
          if (Math.abs(delta) > 0.045) {
            showSpeech("spin", now);
            soundEngine.play("spin", { intensity: clamp(Math.abs(delta) * 5, 0.25, 1), speciesId });
          }
        }
        lastTwoFingerAngle = angle;
      } else {
        lastTwoFingerAngle = null;
        if (!twoHandPullArmed) twoHandStartDistance = null;
        if (activeGrabs.length === 0) wasLimitPulling = false;
      }

      if (activeGrabs.length === 0) {
        scratchReturnForce.copy(mesh.position).multiplyScalar(-interaction.returnForce);
        linearVelocity.addScaledVector(scratchReturnForce, dt);
        linearVelocity.multiplyScalar(Math.pow(interaction.movementDrag, dt * 60));
        mesh.position.addScaledVector(linearVelocity, dt);

        const limitX = Math.max(BLOB_RADIUS * 0.5, Math.abs(camera.right) - BLOB_RADIUS * 0.74);
        const limitY = Math.max(BLOB_RADIUS * 0.5, Math.abs(camera.top) - BLOB_RADIUS * 0.72);
        let bounced = false;
        let wallImpact = 0;
        let floorImpact = 0;
        if (Math.abs(mesh.position.x) > limitX) {
          wallImpact = Math.max(wallImpact, Math.abs(linearVelocity.x));
          mesh.position.x = Math.sign(mesh.position.x) * limitX;
          linearVelocity.x *= -interaction.collisionRestitution;
          bounced = true;
        }
        if (Math.abs(mesh.position.y) > limitY) {
          const yImpact = Math.abs(linearVelocity.y);
          if (mesh.position.y < -limitY) floorImpact = Math.max(floorImpact, yImpact);
          else wallImpact = Math.max(wallImpact, yImpact);
          mesh.position.y = Math.sign(mesh.position.y) * limitY;
          linearVelocity.y *= -interaction.collisionRestitution;
          bounced = true;
        }
        if (bounced) {
          angularVelocity += clamp(-linearVelocity.x * (isStar ? 2.2 : 1.1), isStar ? -10 : -6, isStar ? 10 : 6);
          showSpeech("bounce", now);
          if (floorImpact > BLOB_RADIUS * 0.9) {
            pulseHaptic("rumble", "floor", now, 220, clamp(floorImpact / (BLOB_RADIUS * 4), 0.22, 1));
          } else if (wallImpact > BLOB_RADIUS * 0.9) {
            pulseHaptic(wallImpact > BLOB_RADIUS * 3.4 ? "heavy" : "medium", "wall", now, 180, clamp(wallImpact / (BLOB_RADIUS * 4), 0.22, 1));
          }
        }
        if (mesh.position.lengthSq() < 0.0008 && linearVelocity.lengthSq() < 0.002) {
          mesh.position.set(0, 0, 0);
          linearVelocity.set(0, 0, 0);
        }
      }

      const rotationDelta = angularVelocity * dt;
      mesh.rotation.z += rotationDelta;
      if (isCloud && Math.abs(rotationDelta) > 0) {
        spinReportAccum += Math.abs(rotationDelta);
        if (spinReportAccum >= 0.3) {
          onTutorialActionRef.current?.("spinRadians", spinReportAccum);
          spinReportAccum = 0;
        }
      }
      if ((isCloud || isStar) && Math.abs(angularVelocity) >= 10.5) {
        soundEngine.playWind(clamp((Math.abs(angularVelocity) - 8) / 10, 0.45, 1));
      }
      // 양손 엄지로 세게 밀면 피젯처럼 빠르게 돌되, 화면이 스트로브처럼
      // 깜빡일 만큼 폭주하지 않게 상한을 둔다. 붙잡고 있는 동안에도
      // 각속도가 천천히 줄어들며 계속 돈다.
      angularVelocity = clamp(angularVelocity, -30, 30);
      angularVelocity *= Math.pow(isCloud ? 0.9978 : isStar ? 0.993 : speciesId === "greenApple" ? 0.99 : 0.972, dt * 60);
      if (Math.abs(angularVelocity) < 0.002) angularVelocity = 0;

      if (rocketFlame) {
        rocketFlame.visible = speciesId === "rocket" && (activeGrabs.length > 0 || now < rocketFlameUntil);
        if (rocketFlame.visible) rocketFlame.scale.set(0.9 + Math.sin(now * 0.045) * 0.12, 1.05 + Math.random() * 0.42, 0.9 + Math.sin(now * 0.04) * 0.12);
        const isThrusting = now < rocketFlameUntil && linearVelocity.length() > BLOB_RADIUS * 0.3;
        if (isThrusting && now >= nextRocketSmokeAt && rocketSmoke.length > 0) {
          const smoke = rocketSmoke[rocketSmokeCursor % rocketSmoke.length];
          rocketSmokeCursor += 1;
          smoke.born = now;
          smoke.baseScale = 0.42 + Math.random() * 0.3;
          smoke.object.visible = true;
          smoke.material.opacity = 0.68;
          const travelDir = linearVelocity.clone().normalize();
          smoke.object.position.copy(mesh.position)
            .addScaledVector(travelDir, -BLOB_RADIUS * (0.78 + Math.random() * 0.24))
            .add(new THREE.Vector3((Math.random() - 0.5) * 0.13, (Math.random() - 0.5) * 0.13, 0.18));
          smoke.object.rotation.z = Math.random() * Math.PI * 2;
          smoke.velocity.copy(travelDir).multiplyScalar(-0.16 - Math.random() * 0.16);
          smoke.velocity.x += (Math.random() - 0.5) * 0.16;
          smoke.velocity.y += (Math.random() - 0.5) * 0.16;
          nextRocketSmokeAt = now + 34;
        }
        for (const smoke of rocketSmoke) {
          if (!smoke.object.visible) continue;
          const age = now - smoke.born;
          smoke.object.position.addScaledVector(smoke.velocity, dt);
          smoke.object.rotation.z += dt * 0.32;
          smoke.velocity.multiplyScalar(Math.pow(0.97, dt * 60));
          const life = clamp(1 - age / 560, 0, 1);
          const softFade = life * life;
          const growth = smoke.baseScale * (1 + age / 250);
          smoke.object.scale.setScalar(growth);
          smoke.material.opacity = softFade * 0.66;
          if (age >= 560) smoke.object.visible = false;
        }
      }
      if (speciesId === "fullMoon" && crescentParticles.length > 0) {
        // 대기 중에도 6~9초마다 초승달 하나가 빼꼼 반짝인다(소리 없음).
        const idlePeek = activeGrabs.length === 0 && linearVelocity.length() <= BLOB_RADIUS * 0.24 && now >= nextIdleCrescentAt;
        if (((linearVelocity.length() > BLOB_RADIUS * 0.24 || activeGrabs.length > 0) && now >= nextCrescentAt) || idlePeek) {
          const crescent = crescentParticles[crescentCursor % crescentParticles.length]; crescentCursor += 1; crescent.born = now;
          crescent.object.visible = true; crescent.object.rotation.z = 0; crescent.material.opacity = 1;
          if (!idlePeek) soundEngine.playRabbitPop();
          // Spawn on the rim, biased to the upper ~250° arc (top + both
          // sides, never straight below), so each crescent visibly pops
          // out from behind a specific point on the body's edge.
          const angle = -Math.PI * 0.2 + Math.random() * Math.PI * 1.4;
          crescent.object.position.set(
            mesh.position.x + Math.cos(angle) * BLOB_RADIUS * CRESCENT_RIM_K,
            mesh.position.y + Math.sin(angle) * BLOB_RADIUS * CRESCENT_RIM_K,
            CRESCENT_SPAWN_Z
          );
          crescent.velocity.set(Math.cos(angle) * (0.35 + Math.random() * 0.35), 0.55 + Math.random() * 0.5, 0);
          nextCrescentAt = now + 140;
          if (idlePeek) nextIdleCrescentAt = now + 6000 + Math.random() * 3000;
        }
        for (const crescent of crescentParticles) {
          if (!crescent.object.visible) continue;
          const age = now - crescent.born; crescent.object.position.addScaledVector(crescent.velocity, dt); crescent.velocity.y -= dt * 0.7;
          const pop = clamp(age / 110, 0, 1); const fade = clamp(1 - age / 900, 0, 1);
          const endScale = clamp((900 - age) / 140, 0, 1);
          // 반짝임: 크기·투명도가 빠르게 맥동해 금빛이 깜빡인다.
          const twinkle = 0.86 + 0.14 * Math.sin(now / 55 + crescent.phase);
          const base = 0.38 * (0.72 + pop * 0.28) * endScale * twinkle;
          crescent.object.scale.set(base, base, 0.38 * endScale);
          crescent.material.opacity = clamp(fade * 1.6, 0, 1) * (0.82 + 0.18 * Math.sin(now / 55 + crescent.phase));
          crescent.object.rotation.z += dt * (0.6 + crescent.velocity.x * 0.35);
          const depthT = clamp(age / 260, 0, 1);
          const depthEase = depthT * depthT * (3 - 2 * depthT);
          crescent.object.position.z = THREE.MathUtils.lerp(CRESCENT_SPAWN_Z, CRESCENT_FRONT_Z, depthEase);
          if (age >= 900 || fade <= 0) crescent.object.visible = false;
        }
      }
      if (speciesId === "star" && starTwinkles.length > 0) {
        const t = now / 1000;
        for (const tw of starTwinkles) {
          const pulse = Math.max(0, Math.sin(t * tw.speed + tw.phase));
          const twinkle = pulse * pulse * pulse;
          const orbit = tw.angle + t * 0.12;
          tw.sprite.position.set(
            mesh.position.x + Math.cos(orbit) * tw.distance,
            mesh.position.y + Math.sin(orbit) * tw.distance * 0.92 + Math.sin(t * 0.9 + tw.phase) * 0.06,
            0.9
          );
          const scale = tw.size * (0.35 + twinkle * 1.15);
          tw.sprite.scale.set(scale, scale, 1);
          tw.material.opacity = twinkle;
          tw.material.rotation = tw.phase + t * 0.6;
        }
        // 몸 자체도 은은하게 숨쉬듯 반짝인다.
        material.emissiveIntensity = 0.26 + Math.sin(t * 2.4) * 0.1;
        // 움직이는 동안 뒤로 별을 날리는 꼬리.
        const moveSpeed = activeGrabs.length > 0
          ? Math.max(...activeGrabs.map((grab) => grab.velocityWorld.length()))
          : linearVelocity.length();
        if (moveSpeed > 1.1 && now >= nextStarTrailAt) {
          emitStarBurst(mesh.position, 3, 0.55, now);
          nextStarTrailAt = now + 46;
        }
        for (const burst of starBursts) {
          if (!burst.sprite.visible) continue;
          const age = now - burst.born;
          const lifeT = clamp(age / burst.life, 0, 1);
          burst.sprite.position.addScaledVector(burst.velocity, dt);
          burst.velocity.y -= dt * 0.55;
          burst.velocity.multiplyScalar(Math.pow(0.92, dt * 60));
          // 뾰로롱: 처음에 확 커졌다가 살짝 줄며 사라진다.
          const pop = lifeT < 0.28
            ? 0.25 + (lifeT / 0.28) * 1.15
            : 1.4 - ((lifeT - 0.28) / 0.72) * 0.75;
          const scale = burst.baseSize * pop;
          burst.sprite.scale.set(scale, scale, 1);
          burst.material.opacity = 1 - lifeT * lifeT;
          burst.material.rotation += burst.spin * dt;
          if (age >= burst.life) burst.sprite.visible = false;
        }
      }
      if (speciesId === "peach" && heartParticles.length > 0) {
        if (activeGrabs.length > 0 && now >= nextHeartAt) {
          const heart = heartParticles[heartCursor % heartParticles.length]; heartCursor += 1; heart.born = now; heart.sprite.visible = true;
          soundEngine.playHeartSparkle();
          const contact = activeGrabs[heartCursor % activeGrabs.length];
          // smoothedWorld is already world-space and updated live every tick
          // (unlike anchorLocal, which is captured once at pointerDown), so
          // hearts spawn where the finger currently is, not where it first
          // touched down.
          const heartOrigin = contact.smoothedWorld;
          heart.sprite.position.copy(heartOrigin).add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.04, 0.08));
          const size = activeGrabs.length === 1 ? 0.4 + Math.random() * 0.15 : 0.27 + Math.random() * 0.11;
          heart.sprite.scale.setScalar(size);
          heart.velocity.set((Math.random() - 0.5) * 0.22, 0.48 + Math.random() * 0.28, 0);
          nextHeartAt = now + 110;
        }
        for (const heart of heartParticles) {
          if (!heart.sprite.visible) continue;
          const age = now - heart.born; heart.sprite.position.addScaledVector(heart.velocity, dt);
          heart.sprite.material.opacity = clamp(1 - age / 1050, 0, 1);
          if (age >= 1050) { heart.sprite.visible = false; heart.sprite.material.opacity = 1; }
        }
      }
      const physicsStart = performance.now();
      const dirty = physics.step(dt);
      const physicsMs = performance.now() - physicsStart;
      if (dirty) {
        build.geometry.attributes.position.needsUpdate = true;
        deformationVisualFrame += 1;
        updateSurfaceAttachments();
        if (deformationVisualFrame >= DEFORMATION_VISUAL_UPDATE_INTERVAL) {
          deformationVisualFrame = 0;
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
      }

      const activeStretch = activeGrabs.length >= 2;
      const maxPress = isSoap && activeGrabs.length < 2 ? 0 : activeGrabs.reduce((max, grab) => Math.max(max, grab.pressure), 0);
      const stretchPull = activeStretch
        ? activeGrabs[0].smoothedPlaneWorld.distanceTo(activeGrabs[1].smoothedPlaneWorld) / Math.max(0.001, BLOB_RADIUS * 1.32)
        : 0;
      let custardSqueezeStrength = 0;
      if (custardMouthAnchor && custardCream && custardSpray && custardMouthCap && custardVomitMouth && custardFlowMesh && custardFlowBasePositions && custardCreamMaterial) {
        const rawPress = activeGrabs.reduce(
          (amount, grab) => Math.max(amount, clamp(-grab.smoothedSignedDistance / (BLOB_RADIUS * 0.48), 0, 1)),
          0
        );
        const contactPressure = activeGrabs.reduce((amount, grab) => Math.max(amount, grab.pressure), 0);
        const contactStrength = activeGrabs.length > 0 ? clamp(0.62 + contactPressure * 0.32, 0.62, 1) : 0;
        const squeezeStrength = Math.max(contactStrength, clamp(rawPress * 1.18, 0, 1));
        custardSqueezeStrength = squeezeStrength;
        const isCustardSqueezing = squeezeStrength > 0.025;
        if (isCustardSqueezing) {
          custardFlow += (squeezeStrength - custardFlow) * Math.min(1, dt * 9);
          custardReleaseAge = 0;
          custardFlowClock += dt * (2 + squeezeStrength * 2.6);
        } else {
          custardReleaseAge += dt;
          custardFlow = Math.max(0, custardFlow - dt / 0.32);
          custardFlowClock += dt * 1.8;
        }

        mesh.getWorldQuaternion(custardParentWorldQuaternion);
        custardMouthAnchor.quaternion.copy(custardParentWorldQuaternion).invert().multiply(camera.quaternion);

        const visibleFlow = clamp(custardFlow, 0, 1);
        const releaseOpacity = isCustardSqueezing ? 1 : clamp(1 - custardReleaseAge / 0.32, 0, 1);
        const cutePulse = 1 + Math.sin(custardFlowClock * 5.4) * visibleFlow * 0.08;
        custardCream.visible = visibleFlow > 0.008 && releaseOpacity > 0.01;
        custardCream.position.set(0, 0, 0);
        custardCreamMaterial.opacity = releaseOpacity;
        custardSpray.visible = custardCream.visible;
        custardMouthCap.visible = custardCream.visible;
        custardVomitMouth.visible = custardCream.visible;
        const flowWave = Math.sin(custardFlowClock * 7.8) * visibleFlow;
        const flowSurge = 0.86 + ((custardFlowClock * 1.65) % 1) * 0.14;
        const mouthPulse = 1 + Math.sin(custardFlowClock * 4.6) * visibleFlow * 0.07;
        custardVomitMouth.position.set(0, 0.01, 0.018);
        custardVomitMouth.rotation.z = 0;
        custardVomitMouth.scale.set(
          (1.06 + visibleFlow * 0.08) * mouthPulse,
          (1.18 + visibleFlow * 0.1) * mouthPulse,
          1
        );
        custardSpray.position.set(flowWave * 0.055, -0.13, 0);
        custardSpray.rotation.z = flowWave * 0.065;
        custardSpray.scale.set(
          (0.9 + visibleFlow * 0.5) * (1 + flowWave * 0.045),
          (0.28 + visibleFlow * 0.58) * flowSurge,
          0.86 + visibleFlow * 0.14
        );
        custardMouthCap.position.set(flowWave * 0.018, -0.15, 0.055);
        custardMouthCap.scale.set(
          (0.76 + visibleFlow * 0.22) * cutePulse,
          0.25 + visibleFlow * 0.1,
          0.72 + visibleFlow * 0.14
        );

        const flowPosition = custardFlowMesh.geometry.attributes.position as THREE.BufferAttribute;
        const flowPositions = flowPosition.array as Float32Array;
        for (let index = 0; index < flowPositions.length; index += 3) {
          const baseX = custardFlowBasePositions[index];
          const baseY = custardFlowBasePositions[index + 1];
          const downFlow = clamp((-baseY - 0.02) / 0.84, 0, 1);
          flowPositions[index] = baseX
            + Math.sin(custardFlowClock * 9.5 - downFlow * 10.5) * downFlow * visibleFlow * 0.052;
          flowPositions[index + 1] = baseY
            + Math.sin(custardFlowClock * 13 - downFlow * 14) * downFlow * visibleFlow * 0.016;
        }
        flowPosition.needsUpdate = true;
        custardFlowMesh.geometry.computeVertexNormals();

        if (isCustardSqueezing && !wasCustardSqueezing) {
          soundEngine.play("custardSqueeze", { intensity: Math.max(0.25, squeezeStrength), speciesId });
        } else if (!isCustardSqueezing && wasCustardSqueezing) {
          soundEngine.play("custardRetract", { intensity: Math.max(0.3, custardFlow), speciesId });
        }
        wasCustardSqueezing = isCustardSqueezing;
      }
      if (isSoap && activeGrabs.length === 2) {
        const currentDistance = activeGrabs[0].smoothedPlaneWorld.distanceTo(activeGrabs[1].smoothedPlaneWorld);
        if (soapSqueezeStartDistance === null) soapSqueezeStartDistance = currentDistance;
        const squeezeRatio = currentDistance / Math.max(BLOB_RADIUS * 0.35, soapSqueezeStartDistance);
        if (squeezeRatio <= 0.7 && !soapSqueezeLatched) {
          soapSqueezeLatched = true;
          soapWholeBodyBursts = 3;
          platformBridge.haptic?.("medium");
          emitSoapBubblesAcrossBody(now, 12);
          nextSoapBubbleAt = now + 90;
        } else if (squeezeRatio > 0.82) {
          soapSqueezeLatched = false;
        }
      } else {
        soapSqueezeStartDistance = null;
        soapSqueezeLatched = false;
      }
      if ((speciesId === "fullMoon" || speciesId === "peach") && activeGrabs.length === 2) {
        const currentDistance = activeGrabs[0].smoothedPlaneWorld.distanceTo(activeGrabs[1].smoothedPlaneWorld);
        if (cuteSqueezeStartDistance === null) cuteSqueezeStartDistance = currentDistance;
        const squeezeRatio = currentDistance / Math.max(BLOB_RADIUS * 0.35, cuteSqueezeStartDistance);
        if (squeezeRatio <= 0.7 && !cuteSqueezeLatched) {
          cuteSqueezeLatched = true; platformBridge.haptic?.("heavy");
          soundEngine.play("release", { intensity: 1, pitch: 1.22, speciesId });
          if (speciesId === "fullMoon") {
            soundEngine.playRabbitPop(3);
            crescentParticles.forEach((particle, index) => {
            // Full-rim burst (all 360°, unlike the drag trigger's upper-arc
            // bias): a rare, deliberate squeeze surrounds Dari with
            // sparkling crescents popping out from every side at once.
            const angle = (index / crescentParticles.length) * Math.PI * 2 + Math.random() * 0.2;
            particle.born = now; particle.object.visible = true; particle.object.rotation.z = 0; particle.material.opacity = 1;
            particle.object.position.set(
              mesh.position.x + Math.cos(angle) * BLOB_RADIUS * CRESCENT_RIM_K,
              mesh.position.y + Math.sin(angle) * BLOB_RADIUS * CRESCENT_RIM_K,
              CRESCENT_SPAWN_Z
            );
            particle.object.scale.setScalar(0.34 + Math.random() * 0.08);
            particle.velocity.set(Math.cos(angle) * (0.5 + Math.random() * 0.45), 0.55 + Math.random() * 0.55, 0);
            });
          } else {
            soundEngine.playHeartSparkle(3);
            heartParticles.forEach((particle, index) => {
            const angle = index / heartParticles.length * Math.PI * 2 + Math.random() * 0.3;
            particle.born = now; particle.sprite.visible = true; particle.sprite.position.set(mesh.position.x, mesh.position.y + 0.12, 0.52);
            particle.sprite.scale.setScalar(0.28 + Math.random() * 0.1);
            particle.velocity.set(Math.cos(angle) * (0.65 + Math.random() * 0.55), Math.sin(angle) * 0.55 + 0.75, 0);
            });
          }
        } else if (squeezeRatio > 0.84) cuteSqueezeLatched = false;
      } else {
        cuteSqueezeStartDistance = null; cuteSqueezeLatched = false;
      }
      if (soapWholeBodyBursts > 0 && now >= nextSoapBubbleAt) {
        emitSoapBubblesAcrossBody(now, 7);
        soapWholeBodyBursts -= 1;
        nextSoapBubbleAt = now + 95;
      }
      if (soapBubbles.length > 0) {
        if (activeGrabs.length > 0 && now >= nextSoapBubbleAt) {
          for (const grab of activeGrabs) emitSoapBubbles(grab.anchorLocal, now, 3 + Math.floor(Math.random() * 3));
          nextSoapBubbleAt = now + 115;
        } else if (activeGrabs.length === 0 && now < soapRecoveryUntil && now >= nextSoapBubbleAt && soapRecoveryOrigins.length > 0) {
          const origin = soapRecoveryOrigins[Math.floor(Math.random() * soapRecoveryOrigins.length)];
          emitSoapBubbles(origin, now, 4);
          nextSoapBubbleAt = now + 125;
        }
        for (const bubble of soapBubbles) {
          if (!bubble.mesh.visible) continue;
          const age = now - bubble.bornAt;
          if (age >= bubble.lifeMs) {
            bubble.mesh.visible = false;
            bubble.material.uniforms.uOpacity.value = 0;
            continue;
          }
          const life = clamp(age / bubble.lifeMs, 0, 1);
          bubble.material.uniforms.uOpacity.value = Math.sin(life * Math.PI) * 0.62;
          bubble.mesh.position.y += bubble.riseSpeed * dt;
          bubble.mesh.position.x += (bubble.drift + Math.sin(life * Math.PI * 3 + bubble.phase) * 0.035) * dt;
          bubble.mesh.scale.setScalar(bubble.baseScale * (1 + life * 0.48));
        }
      }
      dedicated?.setExpression(clamp(maxPress - 0.3, 0, 1), clamp(stretchPull - 0.5, 0, 1));
      // 전용 모델은 faceTexture가 없어 유휴 상태에서도 캔버스를 다시 그리지 않는다.
      faceTexture?.update({
        pressMood: clamp(maxPress - 0.45, 0, 1),
        activeStretch,
        strain: clamp(stretchPull - 0.6, 0, 1.6),
        hideMouth: speciesId === "custard" && (activeGrabs.length > 0 || custardSqueezeStrength > 0.025 || custardFlow > 0.008)
      });
      const clockPulling = speciesId === "clock" && activeStretch && stretchPull > 0.72;
      if (clockPulling && !wasClockPulling) soundEngine.playClockPullAlarm();
      wasClockPulling = clockPulling;

      const tongueOut = speciesId === "saltBread" && activeStretch && stretchPull > 0.62;
      if (tongueOut && !wasTongueOut) soundEngine.play("tongue", { intensity: 0.62, speciesId });
      wasTongueOut = tongueOut;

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

    const resumeLoop = () => {
      if (frameHandle === null && !pausedRef.current && !document.hidden) {
        lastTime = performance.now();
        frameHandle = requestAnimationFrame(tick);
      }
    };
    resumeLoopRef.current = resumeLoop;
    const onVisibilityChange = () => {
      if (document.hidden) {
        // Silence BGM/ambience while backgrounded; unlock() on next touch
        // (or resumeAfterAd) brings audio back.
        soundEngine.suspendForVisibility();
      } else {
        soundEngine.resumeForVisibility();
        resumeLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", pointerDown);
    canvas.addEventListener("pointermove", pointerMove);
    canvas.addEventListener("pointerup", pointerUp);
    canvas.addEventListener("pointercancel", pointerCancel);
    canvas.addEventListener("contextmenu", preventDefaultGesture);
    canvas.addEventListener("selectstart", preventDefaultGesture);
    canvas.addEventListener("dragstart", preventDefaultGesture);
    frameHandle = requestAnimationFrame(tick);

    return () => {
      if (engagementAccumMs > 0) {
        onAffectionTickRef.current?.(engagementAccumMs);
        engagementAccumMs = 0;
      }
      window.clearTimeout(greetingTimer);
      keyboardPressRef.current = null;
      resumeLoopRef.current = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      // Unmounting while hidden must not leave a stale "visibility"
      // suspension behind; the engine still refuses to resume while
      // the document is actually hidden.
      soundEngine.resumeForVisibility();
      canvas.removeEventListener("webglcontextlost", onWebglContextLost);
      canvas.removeEventListener("webglcontextrestored", onWebglContextRestored);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerCancel);
      canvas.removeEventListener("contextmenu", preventDefaultGesture);
      canvas.removeEventListener("selectstart", preventDefaultGesture);
      canvas.removeEventListener("dragstart", preventDefaultGesture);
      if (frameHandle !== null) cancelAnimationFrame(frameHandle);
      if (speechTimer !== null) window.clearTimeout(speechTimer);
      faceTexture?.dispose();
      build.geometry.dispose();
      material.dispose();
      accessoryGeometries.forEach((geometry) => geometry.dispose());
      accessoryMaterials.forEach((accessoryMaterial) => {
        const m = accessoryMaterial as THREE.MeshStandardMaterial;
        m.map?.dispose();
        accessoryMaterial.dispose();
      });
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        mats.forEach((mat) => { (mat as THREE.MeshStandardMaterial).map?.dispose(); mat.dispose(); });
      });
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [retryNonce]);

  if (webglFailed) {
    return (
      <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: 24, textAlign: "center" }}>
        <p style={{ margin: 0 }}>콩떡이를 불러오지 못했어요. 기기에서 3D 그래픽(WebGL)을 사용할 수 없는 상태일 수 있어요.</p>
        <button type="button" onClick={() => { setWebglFailed(false); setRetryNonce((nonce) => nonce + 1); }}>다시 시도</button>
      </div>
    );
  }

  return (
    <>
      <div className="softbody-contact-shadow" aria-hidden="true" />
      {speech && (
        <div className="malang-bubble" key={speech.id} aria-live="polite">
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
        tabIndex={0}
        role="button"
        aria-label="말랑말랑 콩떡이. 꾹 누르고 쭈우욱 잡아당기고 두 손가락으로 돌릴 수 있어요. 스페이스 키를 눌러도 반응해요"
        onKeyDown={(event) => {
          if (event.repeat || (event.key !== " " && event.key !== "Enter")) return;
          event.preventDefault();
          platformBridge.haptic?.("medium");
          soundEngine.play("press", { intensity: 0.7, speciesId });
          keyboardPressRef.current?.();
        }}
      />
    </>
  );
}
