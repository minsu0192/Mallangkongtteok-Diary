import { useEffect, useRef, useState, type CSSProperties } from "react";
import * as THREE from "three";
import { buildMalangGeometry } from "./game/softbody3d/buildMalangGeometry";
import { MalangSoftBody3D } from "./game/softbody3d/MalangSoftBody3D";
import { pointerToWorldRay, raycastProxySphere, intersectPlaneZ, type Ray } from "./game/softbody3d/proxyRaycast";
import { MalangFaceTexture } from "./game/softbody3d/faceTexture";
import { platformBridge, type HapticStyle } from "./platformBridge";
import { MALANG_SPECIES, DEFAULT_SPECIES_ID, type MalangSpeciesId, type SpeechMood } from "./malangSpecies";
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
const WAX_BREAK_TARGET = 4;
const WAX_CHARGE_MS = 900;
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

interface MalangCharacter3DProps {
  speciesId?: MalangSpeciesId;
  onAffectionTick?: (deltaMs: number) => void;
}

export default function MalangCharacter3D({ speciesId = DEFAULT_SPECIES_ID, onAffectionTick }: MalangCharacter3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onAffectionTickRef = useRef(onAffectionTick);
  useEffect(() => {
    onAffectionTickRef.current = onAffectionTick;
  }, [onAffectionTick]);
  const debugPerfEnabled = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debugPerf");
  const [speech, setSpeech] = useState<Speech | null>(null);
  const [perfSnapshot, setPerfSnapshot] = useState<PerfSnapshot | null>(null);
  const [waxStatus, setWaxStatus] = useState({ breaks: 0, progress: 0, broken: false });
  const species = MALANG_SPECIES[speciesId];
  const isWaterMochi = speciesId === "waterMochi";
  const isCloud = speciesId === "cloud";
  const isSoap = speciesId === "soap";
  const isWax = Boolean(species.waxShell);
  const displayScale = speciesId === "beachBall" ? 0.88 : isWaterMochi ? 0.94 : isCloud ? 0.94 : isSoap ? 0.82 : speciesId === "custard" ? 0.84 : speciesId === "chocolateIceCream" ? 0.94 : speciesId === "rocket" ? 0.72 : 1;
  const proxySphereRadius = BLOB_RADIUS * 1.06 * Math.max(species.geometryShape.xScale, 1) * displayScale;
  const interaction = species.interaction;
  const arcadeLaunch = species.arcadeLaunch;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let speechTimer: number | null = null;
    let speechId = 0;
    let lastSpeechAt = 0;
    const lastHapticAt = new Map<HapticKey, number>();
    let wasLimitPulling = false;
    let wasDeepPressed = false;
    let wasCustardSqueezing = false;
    let wasTongueOut = false;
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
      speechTimer = window.setTimeout(() => setSpeech(null), 1450);
    };
    const showSpeech = (mood: SpeechMood, now = performance.now(), force = false) => {
      showSpeechText(randomLine(species.speechLines, mood), now, force);
    };

    window.setTimeout(() => showSpeech(timeGreetingMood(), performance.now(), true), 420);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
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

    const build = buildMalangGeometry(BLOB_RADIUS, ICOSAHEDRON_DETAIL, species.geometryColors, species.geometryShape);
    const baseColors = Float32Array.from(build.geometry.attributes.color.array as Float32Array);

    const faceTexture = new MalangFaceTexture(species.facePalette);
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: isWax ? 0.34 : isWaterMochi ? 0.08 : isCloud ? 0.68 : speciesId === "beachBall" ? 0.28 : 0.46,
      metalness: 0,
      clearcoat: isWax ? 0.92 : isWaterMochi ? 1 : speciesId === "beachBall" ? 0.42 : 0.72,
      clearcoatRoughness: isWaterMochi ? 0.04 : speciesId === "beachBall" ? 0.16 : 0.24,
      transparent: isWaterMochi,
      opacity: isWaterMochi ? 0.68 : 1,
      transmission: isWaterMochi ? 0.22 : 0,
      thickness: isWaterMochi ? 0.7 : 0,
      emissive: speciesId === "beachBall" ? "#dffaff" : speciesId === "fullMoon" ? "#ffe9a0" : "#000000",
      emissiveIntensity: speciesId === "beachBall" ? 0.18 : speciesId === "fullMoon" ? 0.2 : 0,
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
    mesh.scale.setScalar(displayScale);
    scene.add(mesh);
    const accessoryGeometries: THREE.BufferGeometry[] = [];
    const accessoryMaterials: THREE.Material[] = [];
    type WaxFragment = { mesh: THREE.Mesh; velocity: THREE.Vector3; spin: THREE.Vector3; bornAt: number };
    const waxCracks: THREE.Mesh[] = [];
    const waxRims: THREE.Mesh[] = [];
    const waxFragments: WaxFragment[] = [];
    let waxProgress = 0; let waxHoldMs = 0; let waxBreakCount = 0; let waxStrainStage = 0; let waxChargeComplete = false; let waxBroken = false;
    let lastWaxUiAt = 0; let nextStickySoundAt = 0;
    let shellMaterial: THREE.MeshPhysicalMaterial | null = null;
    let shellMesh: THREE.Mesh | null = null;
    let shellGeometry: THREE.BufferGeometry | null = null;
    let shellBaseIndex: Uint32Array | null = null;
    let shellRestPositions: Float32Array | null = null;
    const waxDamageNormals: THREE.Vector3[] = [];
    const donutFaceAnchors: Array<{ object: THREE.Object3D; anchor: THREE.Vector3; lift: number }> = [];
    if (species.waxShell) {
    if (speciesId === "donut") {
      const facePartMaterial = new THREE.MeshBasicMaterial({ color: "#54352d", depthTest: false, depthWrite: false });
      const eyeGeometry = new THREE.SphereGeometry(0.105, 16, 12);
      const noseGeometry = new THREE.SphereGeometry(0.055, 12, 8);
      const mouthGeometry = new THREE.TorusGeometry(0.105, 0.025, 8, 20, Math.PI);
      accessoryMaterials.push(facePartMaterial); accessoryGeometries.push(eyeGeometry, noseGeometry, mouthGeometry);
      const leftEye = new THREE.Mesh(eyeGeometry, facePartMaterial);
      const rightEye = new THREE.Mesh(eyeGeometry, facePartMaterial);
      const nose = new THREE.Mesh(noseGeometry, facePartMaterial);
      const mouth = new THREE.Mesh(mouthGeometry, facePartMaterial); mouth.rotation.z = Math.PI;
      [leftEye, rightEye, nose, mouth].forEach((part) => { part.renderOrder = 30; });
      // Face parts must track the deforming shell surface each frame (see
      // attachToSurface below) instead of sitting at a fixed local offset —
      // a fixed offset is what made the eyes/nose/mouth appear to float
      // above the body whenever the wax shell dented or jiggled.
      donutFaceAnchors.push(
        { object: leftEye, anchor: new THREE.Vector3(-0.28, -0.42, 0.59), lift: 0.045 },
        { object: rightEye, anchor: new THREE.Vector3(0.28, -0.42, 0.59), lift: 0.045 },
        { object: nose, anchor: new THREE.Vector3(0, -0.58, 0.63), lift: 0.045 },
        { object: mouth, anchor: new THREE.Vector3(0, -0.69, 0.61), lift: 0.03 }
      );
    }
      shellMaterial = new THREE.MeshPhysicalMaterial({ color: species.waxShell.shellColor, roughness: speciesId === "donut" ? 0.68 : 0.27, metalness: 0, clearcoat: speciesId === "donut" ? 0.08 : 1, clearcoatRoughness: speciesId === "donut" ? 0.82 : 0.12, transparent: true, opacity: speciesId === "donut" ? 0.94 : 0.58, depthWrite: false, side: THREE.DoubleSide });
      accessoryMaterials.push(shellMaterial);
      // Keep an independent index buffer so wax damage removes real shell
      // triangles instead of drawing transparent spots on an intact surface.
      shellGeometry = speciesId === "cottonCandy" ? new THREE.SphereGeometry(BLOB_RADIUS * 0.98, 56, 36) : build.geometry.clone();
      const sourceIndex = build.geometry.index?.array;
      shellBaseIndex = sourceIndex ? Uint32Array.from(sourceIndex) : null;
      if (speciesId === "cottonCandy") {
        shellBaseIndex = shellGeometry.index ? Uint32Array.from(shellGeometry.index.array) : null;
        shellRestPositions = Float32Array.from(shellGeometry.attributes.position.array as Float32Array);
      } else if (speciesId === "donut" && shellBaseIndex) {
        const p = shellGeometry.attributes.position; const icing: number[] = [];
        for (let i = 0; i < shellBaseIndex.length; i += 3) {
          const a = shellBaseIndex[i]; const b = shellBaseIndex[i + 1]; const c = shellBaseIndex[i + 2];
          const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
          const x = (p.getX(a) + p.getX(b) + p.getX(c)) / 3;
          const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3;
          if (z > 0.02 + Math.sin(x * 8.2 + y * 3.1) * 0.055) icing.push(a, b, c);
        }
        shellBaseIndex = Uint32Array.from(icing); shellGeometry.setIndex(icing);
      }
      accessoryGeometries.push(shellGeometry);
      shellMesh = new THREE.Mesh(shellGeometry, shellMaterial); shellMesh.scale.setScalar(1.014); shellMesh.renderOrder = 4; mesh.add(shellMesh);
      const crackMaterial = new THREE.MeshPhysicalMaterial({ color: species.waxShell.innerColor, roughness: 0.82, clearcoat: 0.08 }); accessoryMaterials.push(crackMaterial);
      for (let i = 0; i < 9; i += 1) {
        const points: THREE.Vector3[] = []; const angle = (i / 9) * Math.PI * 2 + (i % 2) * 0.16;
        for (let j = 0; j < 5; j += 1) { const distance = 0.04 + j * 0.075; const jitter = (j % 2 ? 0.13 : -0.08) * (i % 2 ? 1 : -1); points.push(new THREE.Vector3(Math.cos(angle + jitter) * distance, Math.sin(angle + jitter) * distance, 0)); }
        const crackGeometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 12, 0.012, 5, false); accessoryGeometries.push(crackGeometry);
        const crack = new THREE.Mesh(crackGeometry, crackMaterial); crack.visible = false; crack.renderOrder = 12; mesh.add(crack); waxCracks.push(crack);
      }
      const rimGeometry = new THREE.TorusGeometry(0.225, 0.026, 5, 9);
      const rimMaterial = new THREE.MeshPhysicalMaterial({ color: species.waxShell.shellColor, roughness: speciesId === "donut" ? 0.78 : 0.42, clearcoat: speciesId === "donut" ? 0.04 : 0.56 });
      accessoryGeometries.push(rimGeometry); accessoryMaterials.push(rimMaterial);
      for (let i = 0; i < WAX_BREAK_TARGET; i += 1) {
        const rim = new THREE.Mesh(rimGeometry, rimMaterial);
        rim.visible = false; rim.renderOrder = 11; mesh.add(rim); waxRims.push(rim);
      }
      const fragmentGeometry = new THREE.TetrahedronGeometry(0.1, 0);
      const fragmentMaterial = new THREE.MeshPhysicalMaterial({ color: species.waxShell.shellColor, roughness: speciesId === "donut" ? 0.82 : 0.3, clearcoat: speciesId === "donut" ? 0.02 : 0.88, transparent: true, opacity: 0.94 });
      accessoryGeometries.push(fragmentGeometry); accessoryMaterials.push(fragmentMaterial);
      for (let i = 0; i < 38; i += 1) { const fragment = new THREE.Mesh(fragmentGeometry, fragmentMaterial); fragment.visible = false; fragment.scale.set(0.38 + Math.random() * 0.72, 0.2 + Math.random() * 0.5, 0.14 + Math.random() * 0.34); scene.add(fragment); waxFragments.push({ mesh: fragment, velocity: new THREE.Vector3(), spin: new THREE.Vector3(), bornAt: -Infinity }); }
    }
    let rocketFlame: THREE.Mesh | null = null;
    let rocketNose: THREE.Mesh | null = null;
    let rocketEngine: THREE.Mesh | null = null;
    let rocketLeftFin: THREE.Mesh | null = null;
    let rocketRightFin: THREE.Mesh | null = null;
    let fortuneHoldMs = 0;
    let rocketFlameUntil = 0;
    let clockDial: THREE.Group | null = null;
    let toastInset: THREE.Group | null = null;
    const rabbitParticles: Array<{ object: THREE.Group; born: number; velocity: THREE.Vector3 }> = [];
    const heartParticles: Array<{ sprite: THREE.Sprite; born: number; velocity: THREE.Vector3 }> = [];
    let rabbitCursor = 0;
    let nextRabbitAt = 0;
    let heartCursor = 0;
    let nextHeartAt = 0;
    if (speciesId === "fullMoon") {
      const fur = new THREE.MeshPhysicalMaterial({ color: "#fffdf7", roughness: 0.82, clearcoat: 0.08 });
      const pink = new THREE.MeshPhysicalMaterial({ color: "#f5bdc7", roughness: 0.76 });
      const dark = new THREE.MeshBasicMaterial({ color: "#493e42" });
      const bodyG = new THREE.SphereGeometry(0.5, 16, 12); const headG = new THREE.SphereGeometry(0.36, 16, 12);
      const earG = new THREE.SphereGeometry(0.16, 12, 10); const eyeG = new THREE.SphereGeometry(0.045, 8, 6);
      const tailG = new THREE.SphereGeometry(0.18, 10, 8); const noseG = new THREE.SphereGeometry(0.055, 8, 6);
      accessoryMaterials.push(fur, pink, dark); accessoryGeometries.push(bodyG, headG, earG, eyeG, tailG, noseG);
      for (let i = 0; i < 12; i += 1) {
        const bunny = new THREE.Group();
        const body = new THREE.Mesh(bodyG, fur); body.scale.set(0.9, 1, 0.82); body.position.y = -0.18;
        const head = new THREE.Mesh(headG, fur); head.position.set(0, 0.31, 0.05);
        const leftEar = new THREE.Mesh(earG, fur); leftEar.scale.set(0.62, 1.9, 0.55); leftEar.position.set(-0.15, 0.77, 0); leftEar.rotation.z = -0.12;
        const rightEar = leftEar.clone(); rightEar.position.x = 0.15; rightEar.rotation.z = 0.12;
        const innerLeft = new THREE.Mesh(earG, pink); innerLeft.scale.set(0.28, 1.45, 0.58); innerLeft.position.set(-0.15, 0.78, 0.085); innerLeft.rotation.z = -0.12;
        const innerRight = innerLeft.clone(); innerRight.position.x = 0.15; innerRight.rotation.z = 0.12;
        const leftEye = new THREE.Mesh(eyeG, dark); leftEye.position.set(-0.13, 0.36, 0.34);
        const rightEye = leftEye.clone(); rightEye.position.x = 0.13;
        const nose = new THREE.Mesh(noseG, pink); nose.scale.set(0.75, 0.55, 0.65); nose.position.set(0, 0.23, 0.38);
        const tail = new THREE.Mesh(tailG, fur); tail.position.set(0.39, -0.26, -0.08);
        bunny.add(body, head, leftEar, rightEar, innerLeft, innerRight, leftEye, rightEye, nose, tail);
        bunny.visible = false; bunny.scale.setScalar(0.36); scene.add(bunny);
        rabbitParticles.push({ object: bunny, born: -Infinity, velocity: new THREE.Vector3() });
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
      for (let i = 0; i < 10; i += 1) {
        const sprite = new THREE.Sprite(heartMaterial); sprite.visible = false; scene.add(sprite);
        heartParticles.push({ sprite, born: -Infinity, velocity: new THREE.Vector3() });
      }
    }
    if (speciesId === "crystalBall") {
      const crumbShape = new THREE.Shape();
      crumbShape.moveTo(-0.68, -0.72); crumbShape.lineTo(0.68, -0.72); crumbShape.lineTo(0.72, 0.4);
      crumbShape.bezierCurveTo(0.72, 0.78, 0.42, 0.9, 0.16, 0.78);
      crumbShape.bezierCurveTo(0.05, 0.72, -0.05, 0.72, -0.16, 0.78);
      crumbShape.bezierCurveTo(-0.42, 0.9, -0.72, 0.78, -0.72, 0.4); crumbShape.closePath();
      const crumbG = new THREE.ExtrudeGeometry(crumbShape, { depth: 0.075, bevelEnabled: true, bevelSize: 0.055, bevelThickness: 0.035, bevelSegments: 3 });
      const crumbM = new THREE.MeshPhysicalMaterial({ color: "#fff3ce", roughness: 0.8, clearcoat: 0.08 });
      const faceM = new THREE.MeshBasicMaterial({ color: "#5b3b2a", depthTest: false });
      const eyeG = new THREE.SphereGeometry(0.055, 12, 8); const mouthG = new THREE.TorusGeometry(0.075, 0.014, 6, 16, Math.PI);
      accessoryGeometries.push(crumbG, eyeG, mouthG); accessoryMaterials.push(crumbM, faceM);
      toastInset = new THREE.Group();
      const crumb = new THREE.Mesh(crumbG, crumbM); crumb.position.z = 0.02; toastInset.add(crumb);
      const leftEye = new THREE.Mesh(eyeG, faceM); leftEye.position.set(-0.22, -0.08, 0.14);
      const rightEye = leftEye.clone(); rightEye.position.x = 0.22;
      const mouth = new THREE.Mesh(mouthG, faceM); mouth.position.set(0, -0.23, 0.14); mouth.rotation.z = Math.PI;
      toastInset.add(leftEye, rightEye, mouth); toastInset.scale.setScalar(0.92);
    }
    if (speciesId === "rocket") {
      const metal = new THREE.MeshPhysicalMaterial({ color: "#e9f3ff", roughness: 0.25, metalness: 0.28 });
      const red = new THREE.MeshPhysicalMaterial({ color: "#ef674f", roughness: 0.42 });
      const noseG = new THREE.ConeGeometry(0.63, 0.72, 24); const finG = new THREE.ConeGeometry(0.34, 0.74, 3); const engineG = new THREE.CylinderGeometry(0.38, 0.47, 0.38, 20);
      accessoryMaterials.push(metal, red); accessoryGeometries.push(noseG, finG, engineG);
      rocketNose = new THREE.Mesh(noseG, metal); rocketNose.position.y = 1.46; mesh.add(rocketNose);
      rocketEngine = new THREE.Mesh(engineG, metal); rocketEngine.position.y = -1.42; mesh.add(rocketEngine);
      rocketLeftFin = new THREE.Mesh(finG, red); rocketLeftFin.position.set(-0.72, -0.94, 0); rocketLeftFin.rotation.z = -0.18; mesh.add(rocketLeftFin);
      rocketRightFin = rocketLeftFin.clone(); rocketRightFin.position.x = 0.72; rocketRightFin.rotation.z = 0.18; mesh.add(rocketRightFin);
      const flameG = new THREE.ConeGeometry(0.24, 0.62, 16);
      const flameM = new THREE.MeshBasicMaterial({ color: "#ff8b42", transparent: true, opacity: 0.92 });
      accessoryGeometries.push(flameG); accessoryMaterials.push(flameM);
      rocketFlame = new THREE.Mesh(flameG, flameM); rocketFlame.position.set(0, -1.72, 0.02); rocketFlame.rotation.z = Math.PI; mesh.add(rocketFlame);
      rocketFlame.scale.set(0.75, 0.75, 0.75);
    }
    if (speciesId === "clock") {
      const handM = new THREE.MeshBasicMaterial({ color: "#4f3b2b", depthTest: false }); const tickM = new THREE.MeshBasicMaterial({ color: "#8f6b43", depthTest: false });
      const handG = new THREE.BoxGeometry(0.08, 0.74, 0.05); const tickG = new THREE.BoxGeometry(0.045, 0.17, 0.035);
      accessoryMaterials.push(handM, tickM); accessoryGeometries.push(handG, tickG);
      const dial = new THREE.Group(); clockDial = dial; dial.position.z = 1.22; dial.renderOrder = 25;
      const hour = new THREE.Mesh(handG, handM); hour.scale.y = 0.72; hour.position.y = 0.26; hour.rotation.z = -0.65;
      const minute = new THREE.Mesh(handG, handM); minute.position.y = 0.35; dial.add(hour, minute);
      for (let i = 0; i < 12; i += 1) {
        const mark = new THREE.Mesh(tickG, tickM); const a = i / 12 * Math.PI * 2;
        mark.position.set(Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0); mark.rotation.z = -a; dial.add(mark);
      }
    }
    const surfaceAttachments: Array<{ object: THREE.Object3D; vertex: number; lift: number; baseScale: THREE.Vector3; orientationOffset: THREE.Quaternion }> = [];
    const attachToSurface = (object: THREE.Object3D, anchor: THREE.Vector3, lift: number) => {
      let closest = 0;
      let closestDistance = Infinity;
      for (let i = 0; i < build.vertexCount; i += 1) {
        const offset = i * 3;
        const distance = (build.restPositions[offset] - anchor.x) ** 2 + (build.restPositions[offset + 1] - anchor.y) ** 2 + (build.restPositions[offset + 2] - anchor.z) ** 2;
        if (distance < closestDistance) { closest = i; closestDistance = distance; }
      }
      const restNormal = new THREE.Vector3(build.restPositions[closest * 3], build.restPositions[closest * 3 + 1], build.restPositions[closest * 3 + 2]).normalize();
      const restSurfaceOrientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), restNormal);
      const orientationOffset = restSurfaceOrientation.clone().invert().multiply(object.quaternion);
      mesh.add(object);
      surfaceAttachments.push({ object, vertex: closest, lift, baseScale: object.scale.clone(), orientationOffset });
    };
    if (clockDial) attachToSurface(clockDial, new THREE.Vector3(0, 0, 1.1), 0.08);
    if (toastInset) attachToSurface(toastInset, new THREE.Vector3(0, 0, 1.0), 0.055);
    if (rocketNose) attachToSurface(rocketNose, new THREE.Vector3(0, 1.32, 0), 0.28);
    if (rocketEngine) attachToSurface(rocketEngine, new THREE.Vector3(0, -1.28, 0), 0.08);
    if (rocketLeftFin) attachToSurface(rocketLeftFin, new THREE.Vector3(-0.64, -0.9, 0), 0.08);
    if (rocketRightFin) attachToSurface(rocketRightFin, new THREE.Vector3(0.64, -0.9, 0), 0.08);
    if (rocketFlame) attachToSurface(rocketFlame, new THREE.Vector3(0, -1.3, 0), 0.42);
    donutFaceAnchors.forEach(({ object, anchor, lift }) => attachToSurface(object, anchor, lift));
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
      const leafMaterial = new THREE.MeshPhysicalMaterial({ color: "#67b84f", roughness: 0.4, clearcoat: 0.42, clearcoatRoughness: 0.24 });
      accessoryGeometries.push(leafGeometry);
      accessoryMaterials.push(leafMaterial);
      const leafAnchor = new THREE.Group();

      const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
      leaf.position.set(0.3, 0.24, 0.045);
      leaf.rotation.set(0.2, -0.16, -0.76);
      leaf.scale.set(0.95, 0.95, 0.95);
      leafAnchor.add(leaf);
      attachToSurface(leafAnchor, new THREE.Vector3(0, 1.18, 0.34), 0.08);
    }
    if (species.accessory === "stick") {
      const stickGeometry = new THREE.CapsuleGeometry(0.17, 0.46, 6, 14);
      const stickMaterial = new THREE.MeshPhysicalMaterial({ color: "#c99663", roughness: 0.78, clearcoat: 0.08 });
      accessoryGeometries.push(stickGeometry); accessoryMaterials.push(stickMaterial);
      const stick = new THREE.Mesh(stickGeometry, stickMaterial);
      stick.position.set(0, -1.38, -0.18); stick.scale.set(0.78, 1.12, 0.5); stick.renderOrder = 0; mesh.add(stick);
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
      attachToSurface(custardMouthAnchor, new THREE.Vector3(0, -0.26, 1.12), 0.04);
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
    const updateSurfaceAttachments = () => {
      const positions = build.geometry.attributes.position.array as Float32Array;
      for (const attachment of surfaceAttachments) {
        const offset = attachment.vertex * 3;
        attachmentNormal.set(positions[offset], positions[offset + 1], positions[offset + 2]).normalize();
        attachment.object.position.copy(attachmentNormal).multiplyScalar(attachment.lift).add(new THREE.Vector3(positions[offset], positions[offset + 1], positions[offset + 2]));
        attachment.object.quaternion
          .setFromUnitVectors(new THREE.Vector3(0, 0, 1), attachmentNormal)
          .multiply(attachment.orientationOffset);
        const pressed = physics.pressDepth[attachment.vertex] / Math.max(0.001, physics.getMaxDeformation());
        attachment.object.scale.copy(attachment.baseScale).multiplyScalar(1 - Math.min(0.16, pressed * 0.16));
      }
    };


    const rigidWaxProfile = isWax ? {
      ...species.profile,
      stiffness: 230, damping: 20, pressStrength: 18, restoreSpeed: 4.2,
      jiggleStrength: 0.02, surfaceSoftness: 0.02, volumePreservation: 0.99,
      maxDeformationRatio: 0.025
    } : species.profile;
    const physics = new MalangSoftBody3D(build, rigidWaxProfile, BLOB_RADIUS);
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

    const placeWaxDamage = (localOrigin: THREE.Vector3, breakIndex: number) => {
      const surfaceNormal = localOrigin.clone().normalize();
      if (surfaceNormal.lengthSq() < 0.5) surfaceNormal.set(0, 0, 1);
      waxDamageNormals.push(surfaceNormal.clone());
      const surfacePoint = surfaceNormal.clone().multiplyScalar(BLOB_RADIUS * 1.035);
      const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), surfaceNormal);
      const rim = waxRims[breakIndex];
      if (rim) {
        rim.position.copy(surfacePoint).addScaledVector(surfaceNormal, 0.01);
        rim.quaternion.copy(orientation);
        rim.rotation.z += breakIndex * 0.71;
        rim.scale.set(0.9 + breakIndex * 0.08, 0.76 + breakIndex * 0.06, 0.72);
        rim.visible = true;
      }
      if (shellGeometry && shellBaseIndex) {
        const positions = shellGeometry.attributes.position;
        const kept: number[] = [];
        const holeCosine = Math.cos(0.17 + breakIndex * 0.018);
        const centroid = new THREE.Vector3();
        for (let offset = 0; offset < shellBaseIndex.length; offset += 3) {
          const a = shellBaseIndex[offset]; const b = shellBaseIndex[offset + 1]; const c = shellBaseIndex[offset + 2];
          centroid.set(
            positions.getX(a) + positions.getX(b) + positions.getX(c),
            positions.getY(a) + positions.getY(b) + positions.getY(c),
            positions.getZ(a) + positions.getZ(b) + positions.getZ(c)
          ).normalize();
          if (!waxDamageNormals.some((normal) => centroid.dot(normal) > holeCosine)) kept.push(a, b, c);
        }
        shellGeometry.setIndex(kept);
        shellGeometry.index!.needsUpdate = true;
        shellGeometry.computeVertexNormals();
        shellGeometry.computeBoundingSphere();
      }
      const start = breakIndex === 0 ? 0 : Math.ceil((breakIndex / WAX_BREAK_TARGET) * waxCracks.length);
      const end = Math.min(waxCracks.length, Math.ceil(((breakIndex + 1) / WAX_BREAK_TARGET) * waxCracks.length));
      for (let index = start; index < end; index += 1) {
        const line = waxCracks[index];
        line.position.copy(surfacePoint).addScaledVector(surfaceNormal, 0.012);
        line.quaternion.copy(orientation);
        line.rotation.z += (index - start) * 1.7 + breakIndex * 0.43;
        line.visible = true;
      }
    };

    const emitWaxFragments = (localOrigin: THREE.Vector3, now: number, count: number, strength: number) => {
      mesh.updateMatrixWorld(true);
      const worldOrigin = mesh.localToWorld(localOrigin.clone());
      const available = waxFragments.filter((fragment) => !fragment.mesh.visible);
      const pool = available.length >= count ? available : waxFragments;
      for (let index = 0; index < Math.min(count, pool.length); index += 1) {
        const fragment = pool[index];
        const angle = (index / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
        const baseSpeed = speciesId === "cottonCandy" ? 0.48 : speciesId === "greenApple" ? 1.45 : speciesId === "chocolateIceCream" ? 0.62 : 0.95;
        const speed = (baseSpeed + Math.random() * 0.8) * strength;
        fragment.mesh.position.copy(worldOrigin).add(new THREE.Vector3((Math.random() - 0.5) * 0.16, (Math.random() - 0.5) * 0.16, 0.08));
        fragment.mesh.scale.set(0.45 + Math.random() * 0.7, 0.25 + Math.random() * 0.45, 0.18 + Math.random() * 0.3);
        fragment.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed + 0.45 * strength, 0.25 + Math.random() * 0.5);
        fragment.spin.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 10);
        fragment.bornAt = now;
        fragment.mesh.visible = true;
      }
    };

    // The final break should read as the whole shell crumbling apart, not a
    // single chip popping off one spot — spawn debris spread evenly across
    // the shell surface (via a fibonacci sphere) instead of one local origin,
    // and bias motion downward/draggy so pieces tumble and settle instead of
    // firing outward like a fountain.
    const shatterFragmentsAcrossShell = (now: number, strength: number) => {
      mesh.updateMatrixWorld(true);
      const count = waxFragments.length;
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let index = 0; index < count; index += 1) {
        const fragment = waxFragments[index];
        const y = count <= 1 ? 0 : 1 - (index / (count - 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = golden * index;
        const localNormal = new THREE.Vector3(Math.cos(theta) * radiusAtY, y, Math.sin(theta) * radiusAtY).normalize();
        const worldPoint = mesh.localToWorld(localNormal.clone().multiplyScalar(BLOB_RADIUS * 1.01));
        const worldNormal = localNormal.clone().transformDirection(mesh.matrixWorld).normalize();
        fragment.mesh.position.copy(worldPoint);
        fragment.mesh.scale.set(0.3 + Math.random() * 0.6, 0.16 + Math.random() * 0.42, 0.12 + Math.random() * 0.3);
        fragment.velocity.copy(worldNormal).multiplyScalar((0.32 + Math.random() * 0.36) * strength);
        fragment.velocity.y -= 0.18 + Math.random() * 0.28;
        fragment.velocity.x += (Math.random() - 0.5) * 0.25;
        fragment.velocity.z += (Math.random() - 0.5) * 0.25;
        fragment.spin.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 11);
        fragment.bornAt = now;
        fragment.mesh.visible = true;
      }
    };

    const shatterWax = (localOrigin: THREE.Vector3, now: number) => {
      if (!species.waxShell || waxBroken) return;
      waxBroken = true; waxProgress = 1;
      waxCracks.forEach((line) => { line.visible = false; });
      waxRims.forEach((rim) => { rim.visible = false; });
      if (shellMesh) shellMesh.visible = false;
      physics.setProfile(species.profile);
      setWaxStatus({ breaks: WAX_BREAK_TARGET, progress: 1, broken: true });
      material.emissive.set(species.waxShell.innerColor);
      if (speciesId === "cottonCandy") { material.emissiveIntensity = 0.14; material.roughness = 0.92; material.clearcoat = 0.03; }
      else if (speciesId === "greenApple") { material.emissiveIntensity = 0.08; material.roughness = 0.16; material.clearcoat = 1; material.clearcoatRoughness = 0.06; }
      else if (speciesId === "chocolateIceCream") { material.emissiveIntensity = 0.1; material.roughness = 0.5; material.clearcoat = 0.18; }
      else { material.emissiveIntensity = 0.08; material.roughness = 0.72; material.clearcoat = 0.1; }
      shatterFragmentsAcrossShell(now, 1.1);
      const breakLine = speciesId === "cottonCandy" ? "파사사삭콩! 솜결이 쭈욱콩!" : speciesId === "greenApple" ? "오도독 콰삭콩! 과즙이 쭈욱콩!" : speciesId === "chocolateIceCream" ? "꾸덕 꽈아삭콩! 쪼꼬가 쭈욱콩!" : "아이싱 파사삭콩! 반죽이 쭈욱콩!";
      platformBridge.haptic?.(speciesId === "chocolateIceCream" ? "rumble" : speciesId === "cottonCandy" ? "medium" : "heavy"); soundEngine.play("waxBreak", { intensity: 1, speciesId }); showSpeechText(breakLine, now, true);
    };

    const pointerDown = (event: PointerEvent) => {
      event.preventDefault();
      void soundEngine.unlock();
      const world = new THREE.Vector3();
      const planeWorld = new THREE.Vector3();
      resolveWorldPosition(event, world, planeWorld);
      mesh.updateMatrixWorld(true);
      const anchorLocal = worldToMeshLocal(world);
      const startPlaneLocal = worldToMeshLocal(planeWorld);
      if (speciesId === "donut" && Math.hypot(anchorLocal.x, anchorLocal.y) < BLOB_RADIUS * 0.34) return;
      canvas.setPointerCapture(event.pointerId);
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
      grab.lastEventTime = eventTime;
      const speed = grab.world.distanceTo(grab.lastWorld);
      grab.pressure = clamp((event.pressure || 0.65) + Math.max(0, 1 - speed / (BLOB_RADIUS * 0.14)) * 0.5, 0.15, 1.4);
    };

    const pointerUp = (event: PointerEvent) => {
      event.preventDefault();
      const grab = grabs.get(event.pointerId);
      const hadTwoGrabsBeforeRelease = grabs.size === 2;
      if (grab) releasedVelocity.copy(grab.velocityWorld);
      if (isSoap && grab) {
        soapRecoveryOrigins.push(grab.anchorLocal.clone());
        if (soapRecoveryOrigins.length > 3) soapRecoveryOrigins.shift();
        soapRecoveryUntil = (event.timeStamp || performance.now()) + 800;
      }
      grabs.delete(event.pointerId);
      if (isWax && !waxBroken && grabs.size === 0) { waxHoldMs = 0; waxProgress = 0; waxStrainStage = 0; waxChargeComplete = false; setWaxStatus({ breaks: waxBreakCount, progress: 0, broken: false }); }
      const releaseNow = event.timeStamp || performance.now();
      const remainingGrabCount = grabs.size;
      if (speciesId === "rocket" && remainingGrabCount === 0 && grab) {
        const pull = clamp(grab.smoothedSignedDistance / (BLOB_RADIUS * interaction.pullLimit), 0, 1);
        if (pull > 0.12) {
          const launchDir = new THREE.Vector3(-grab.pullDirLocal.x, -grab.pullDirLocal.y, 0).transformDirection(mesh.matrixWorld).normalize();
          linearVelocity.copy(launchDir).multiplyScalar(BLOB_RADIUS * (3.2 + pull * 5.4));
          rocketFlameUntil = releaseNow + 620;
          angularVelocity += clamp(-launchDir.x * 2.2, -8, 8);
          soundEngine.play("release", { intensity: 1, speciesId });
          platformBridge.haptic?.("heavy");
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
          angularVelocity += clamp(
            -releasedVelocity.x * (isCloud ? 2.8 : 0.9),
            isCloud ? -18 : -8,
            isCloud ? 18 : 8
          );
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
        if (isWax && !waxBroken) {
          if (planarDragLength < BLOB_RADIUS * 0.07 && !waxChargeComplete) {
            waxHoldMs += dt * 1000; waxProgress = clamp(waxHoldMs / WAX_CHARGE_MS, 0, 1);
            const nextStrainStage = Math.min(3, Math.floor(waxProgress * 4));
            if (nextStrainStage > waxStrainStage && nextStrainStage < 4) {
              waxStrainStage = nextStrainStage;
              platformBridge.haptic?.(nextStrainStage >= 3 ? "medium" : "tick");
              soundEngine.play("waxStrain", { intensity: 0.28 + nextStrainStage * 0.16, pitch: 1.16 - nextStrainStage * 0.1, speciesId });
            }
            if (now - lastWaxUiAt >= 45) { setWaxStatus({ breaks: waxBreakCount, progress: waxProgress, broken: false }); lastWaxUiAt = now; }
            if (waxProgress >= 1) {
              waxChargeComplete = true; waxBreakCount = Math.min(WAX_BREAK_TARGET, waxBreakCount + 1);
              placeWaxDamage(grab.anchorLocal, waxBreakCount - 1);
              setWaxStatus({ breaks: waxBreakCount, progress: 0, broken: waxBreakCount >= WAX_BREAK_TARGET });
              if (waxBreakCount >= WAX_BREAK_TARGET) { shatterWax(grab.anchorLocal, now); }
              else {
                emitWaxFragments(grab.anchorLocal, now, 7, 0.72 + waxBreakCount * 0.09);
                const remaining = WAX_BREAK_TARGET - waxBreakCount;
                platformBridge.haptic?.(speciesId === "cottonCandy" ? "soft" : "medium");
                soundEngine.play("waxCrack", { intensity: 0.42 + waxBreakCount * 0.1, pitch: 1.12 - waxBreakCount * 0.035, speciesId });
                showSpeechText(waxBreakCount + "콰삭콩! " + remaining + "번 남았콩!", now, true);
              }
            }
          } else if (planarDragLength >= BLOB_RADIUS * 0.07 && !waxChargeComplete) {
            waxHoldMs = 0; waxProgress = 0; waxStrainStage = 0; setWaxStatus({ breaks: waxBreakCount, progress: 0, broken: false });
          }
        }
        const waxPressDepth = 0.055 + waxProgress * 0.13;
        const basePress = -BLOB_RADIUS * (isWax && !waxBroken ? waxPressDepth : 0.16) * grab.pressure;
        const waxPullLocked = isWax && !waxBroken;
        const targetSignedDistance = clamp(waxPullLocked ? basePress : planarDragLength + basePress, -BLOB_RADIUS * interaction.pressLimit, BLOB_RADIUS * interaction.pullLimit);
        grab.smoothedSignedDistance += (targetSignedDistance - grab.smoothedSignedDistance) * grabSmooth;
        const signedDistance = grab.smoothedSignedDistance;
        const pullAmount = clamp(signedDistance / (BLOB_RADIUS * interaction.pullLimit), 0, 1);
        if (speciesId === "crystalBall") {
          const still = planarDragLength < BLOB_RADIUS * 0.08;
          fortuneHoldMs = still ? fortuneHoldMs + dt * 1000 : 0;
          material.emissive.set("#ffd98b"); material.emissiveIntensity = clamp(fortuneHoldMs / 1100, 0, 1) * 0.14;
          if (fortuneHoldMs >= 1100 && now - lastSpeechAt > 1800) {
            showSpeechText("속까지 따뜻해졌콩~", now, true);
            soundEngine.play("spin", { intensity: 0.72, speciesId });
            fortuneHoldMs = 0;
          }
        }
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
          if (isWax && waxBroken && now >= nextStickySoundAt) { soundEngine.play("stickyStretch", { intensity: clamp(pullAmount, 0.3, 1), speciesId }); nextStickySoundAt = now + 95; }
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
      } else {
        wasDeepPressed = false;
        for (const grab of activeGrabs) {
          physics.applyPress(worldToMeshLocal(grab.smoothedWorld, scratchLocalA), undefined, species.profile.pressStrength * grab.pressure * 0.55);
        }
      }

      let localStretchTargets: THREE.Vector3[] | null = null;
      let localMultiStretchTargets: THREE.Vector3[] | null = null;
      if (activeGrabs.length >= 3 && (!isWax || waxBroken)) {
        worldToMeshLocal(activeGrabs[0].smoothedPlaneWorld, multiStretchTargets[0]);
        worldToMeshLocal(activeGrabs[1].smoothedPlaneWorld, multiStretchTargets[1]);
        worldToMeshLocal(activeGrabs[2].smoothedPlaneWorld, multiStretchTargets[2]);
        localMultiStretchTargets = multiStretchTargets;
      } else if (activeGrabs.length >= 2 && (!isWax || waxBroken)) {
        worldToMeshLocal(activeGrabs[0].smoothedPlaneWorld, stretchTargets[0]);
        worldToMeshLocal(activeGrabs[1].smoothedPlaneWorld, stretchTargets[1]);
        localStretchTargets = stretchTargets;
      }
      physics.setStretchTargets(localStretchTargets, 1 + interaction.pullLimit * 1.1);
      physics.setMultiStretchTargets(localMultiStretchTargets);

      if (activeGrabs.length >= 2) {
        const stretchHapticPull = localMultiStretchTargets
          ? Math.max(
              multiStretchTargets[0].distanceTo(multiStretchTargets[1]),
              multiStretchTargets[1].distanceTo(multiStretchTargets[2]),
              multiStretchTargets[2].distanceTo(multiStretchTargets[0])
            ) / Math.max(0.001, BLOB_RADIUS * 1.55)
          : stretchTargets[0].distanceTo(stretchTargets[1]) / Math.max(0.001, BLOB_RADIUS * 1.32);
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
          angularVelocity += clamp(delta / dt, -14, 14) * 0.13 * (isCloud ? 5.2 : (arcadeLaunch?.spinGain ?? 1));
          if (Math.abs(delta) > 0.045) {
            showSpeech("spin", now);
            soundEngine.play("spin", { intensity: clamp(Math.abs(delta) * 5, 0.25, 1), speciesId });
          }
        }
        lastTwoFingerAngle = angle;
      } else {
        lastTwoFingerAngle = null;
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
          angularVelocity += clamp(-linearVelocity.x * 1.1, -6, 6);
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

      mesh.rotation.z += angularVelocity * dt;
      angularVelocity *= Math.pow(isCloud ? 0.993 : 0.972, dt * 60);
      if (Math.abs(angularVelocity) < 0.002) angularVelocity = 0;

      if (rocketFlame) {
        rocketFlame.visible = speciesId === "rocket" && (activeGrabs.length > 0 || now < rocketFlameUntil);
        if (rocketFlame.visible) rocketFlame.scale.set(0.72 + Math.sin(now * 0.045) * 0.1, 0.68 + Math.random() * 0.28, 0.72 + Math.sin(now * 0.04) * 0.1);
      }
      if (speciesId === "fullMoon" && rabbitParticles.length > 0) {
        if ((linearVelocity.length() > BLOB_RADIUS * 0.24 || activeGrabs.length > 0) && now >= nextRabbitAt) {
          const rabbit = rabbitParticles[rabbitCursor % rabbitParticles.length]; rabbitCursor += 1; rabbit.born = now;
          rabbit.object.visible = true;
          rabbit.object.position.set(mesh.position.x + (Math.random() - 0.5) * 0.5, mesh.position.y - BLOB_RADIUS * 0.68, 0.42);
          rabbit.velocity.set((Math.random() - 0.5) * 0.8, 0.9 + Math.random() * 0.55, 0);
          nextRabbitAt = now + 140;
        }
        for (const rabbit of rabbitParticles) {
          if (!rabbit.object.visible) continue;
          const age = now - rabbit.born; rabbit.object.position.addScaledVector(rabbit.velocity, dt); rabbit.velocity.y -= dt * 0.7;
          const pop = clamp(age / 110, 0, 1); const fade = clamp(1 - age / 900, 0, 1);
          const endScale = clamp((900 - age) / 140, 0, 1);
          rabbit.object.scale.set(0.38 * (0.72 + pop * 0.28) * endScale, 0.38 * (1.18 - pop * 0.18) * endScale, 0.38 * endScale);
          rabbit.object.rotation.z += dt * rabbit.velocity.x * 0.35;
          if (age >= 900 || fade <= 0) rabbit.object.visible = false;
        }
      }
      if (speciesId === "peach" && heartParticles.length > 0) {
        if (activeGrabs.length > 0 && now >= nextHeartAt) {
          const heart = heartParticles[heartCursor % heartParticles.length]; heartCursor += 1; heart.born = now; heart.sprite.visible = true;
          mesh.updateMatrixWorld(true);
          const contact = activeGrabs[heartCursor % activeGrabs.length];
          const heartOrigin = mesh.localToWorld(contact.anchorLocal.clone());
          heart.sprite.position.copy(heartOrigin).add(new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.04, 0.08));
          const size = 0.27 + Math.random() * 0.11; heart.sprite.scale.setScalar(size);
          heart.velocity.set((Math.random() - 0.5) * 0.22, 0.48 + Math.random() * 0.28, 0);
          nextHeartAt = now + 220;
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
        if (shellGeometry) {
          const shellPositions = shellGeometry.attributes.position.array as Float32Array;
          const bodyPositions = build.geometry.attributes.position.array as Float32Array;
          if (speciesId === "cottonCandy" && shellRestPositions && shellPositions.length === bodyPositions.length) {
            for (let i = 0; i < shellPositions.length; i += 1) shellPositions[i] = shellRestPositions[i] + (bodyPositions[i] - build.restPositions[i]) * 0.32;
          } else shellPositions.set(bodyPositions);
          shellGeometry.attributes.position.needsUpdate = true;
        }
        deformationVisualFrame += 1;
        updateSurfaceAttachments();
        if (deformationVisualFrame >= DEFORMATION_VISUAL_UPDATE_INTERVAL) {
          deformationVisualFrame = 0;
          build.geometry.computeVertexNormals();
          if (shellGeometry) {
            (shellGeometry.attributes.normal.array as Float32Array).set(build.geometry.attributes.normal.array as Float32Array);
            shellGeometry.attributes.normal.needsUpdate = true;
          }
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
          if (speciesId === "fullMoon") rabbitParticles.forEach((particle, index) => {
            const angle = index / rabbitParticles.length * Math.PI * 2 + Math.random() * 0.3;
            particle.born = now; particle.object.visible = true; particle.object.position.set(mesh.position.x, mesh.position.y + 0.12, 0.52);
            particle.object.scale.setScalar(0.34 + Math.random() * 0.08);
            particle.velocity.set(Math.cos(angle) * (0.65 + Math.random() * 0.55), Math.sin(angle) * 0.55 + 0.75, 0);
          });
          else heartParticles.forEach((particle, index) => {
            const angle = index / heartParticles.length * Math.PI * 2 + Math.random() * 0.3;
            particle.born = now; particle.sprite.visible = true; particle.sprite.position.set(mesh.position.x, mesh.position.y + 0.12, 0.52);
            particle.sprite.scale.setScalar(0.28 + Math.random() * 0.1);
            particle.velocity.set(Math.cos(angle) * (0.65 + Math.random() * 0.55), Math.sin(angle) * 0.55 + 0.75, 0);
          });
        } else if (squeezeRatio > 0.84) cuteSqueezeLatched = false;
      } else {
        cuteSqueezeStartDistance = null; cuteSqueezeLatched = false;
      }
      if (shellMesh && shellMaterial && !waxBroken) {
        const pressurePulse = Math.sin(now * 0.045) * waxProgress * 0.0025;
        shellMesh.scale.setScalar(1.014 - waxProgress * 0.012 + pressurePulse);
        shellMaterial.emissive.set(species.waxShell?.innerColor ?? "#ffffff");
        shellMaterial.emissiveIntensity = speciesId === "donut" ? 0 : waxProgress * 0.12;
        shellMaterial.roughness = speciesId === "donut" ? 0.68 + waxProgress * 0.12 : 0.27 + waxProgress * 0.18;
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
      if (waxFragments.length > 0) {
        const fragmentLifeMs = 1300;
        for (const fragment of waxFragments) {
          if (!fragment.mesh.visible) continue; const age = now - fragment.bornAt;
          if (age > fragmentLifeMs) { fragment.mesh.visible = false; continue; }
          const fragmentGravity = speciesId === "cottonCandy" ? 1.4 : speciesId === "greenApple" ? 6.2 : speciesId === "chocolateIceCream" ? 7.6 : 6;
          fragment.velocity.y -= fragmentGravity * dt;
          fragment.velocity.multiplyScalar(Math.max(0, 1 - dt * 1.15));
          fragment.mesh.position.addScaledVector(fragment.velocity, dt);
          const life = age / fragmentLifeMs;
          const spinDamp = 1 - Math.min(0.7, life * 0.8);
          fragment.mesh.rotation.x += fragment.spin.x * dt * spinDamp; fragment.mesh.rotation.y += fragment.spin.y * dt * spinDamp; fragment.mesh.rotation.z += fragment.spin.z * dt * spinDamp;
          fragment.mesh.scale.multiplyScalar(life > 0.65 ? 0.955 : 0.998);
        }
      }
      faceTexture.update({
        pressMood: speciesId === "fullMoon" ? 0.2 + (Math.sin(now / 900) + 1) * 0.32 : clamp(maxPress - 0.45, 0, 1),
        activeStretch,
        strain: clamp(stretchPull - 0.6, 0, 1.6),
        hideMouth: speciesId === "custard" && (activeGrabs.length > 0 || custardSqueezeStrength > 0.025 || custardFlow > 0.008)
      });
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
      if (engagementAccumMs > 0) {
        onAffectionTickRef.current?.(engagementAccumMs);
        engagementAccumMs = 0;
      }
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
      accessoryGeometries.forEach((geometry) => geometry.dispose());
      accessoryMaterials.forEach((accessoryMaterial) => accessoryMaterial.dispose());
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <div className="softbody-contact-shadow" aria-hidden="true" />
      {isWax && !waxStatus.broken && (
        <div className="wax-break-meter" role="progressbar" aria-label="왁뿌 껍질 깨기" aria-valuemin={0} aria-valuemax={WAX_BREAK_TARGET} aria-valuenow={waxStatus.breaks + waxStatus.progress}>
          <span>꾸욱해서 콰삭! <b>{waxStatus.breaks}</b>/{WAX_BREAK_TARGET}</span>
          <div className="wax-break-segments">
            {Array.from({ length: WAX_BREAK_TARGET }, (_, index) => (
              <i key={index} className={index < waxStatus.breaks ? "done" : index === waxStatus.breaks ? "charging" : ""} style={{ "--wax-charge": index === waxStatus.breaks ? waxStatus.progress : 0 } as CSSProperties} />
            ))}
          </div>
        </div>
      )}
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
        aria-label="꾹 누르고 쭈우욱 잡아당기고 두 손가락으로 돌릴 수 있는 말랑말랑 콩떡이"
      />
    </>
  );
}
