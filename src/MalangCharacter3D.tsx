import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildMalangGeometry } from "./game/softbody3d/buildMalangGeometry";
import { MalangSoftBody3D } from "./game/softbody3d/MalangSoftBody3D";
import { pointerToWorldRay, raycastProxySphere, intersectPlaneZ, type Ray } from "./game/softbody3d/proxyRaycast";
import { MalangFaceTexture } from "./game/softbody3d/faceTexture";
import { buildBearParts, buildCatParts, applyPlushDeformation, type PlushParts } from "./game/softbody3d/plushParts";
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
  /** Pause physics/rendering while a menu or dialog covers the character. */
  paused?: boolean;
}

export default function MalangCharacter3D({ speciesId = DEFAULT_SPECIES_ID, onAffectionTick, paused = false }: MalangCharacter3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onAffectionTickRef = useRef(onAffectionTick);
  const pausedRef = useRef(paused);
  const resumeLoopRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) resumeLoopRef.current?.();
  }, [paused]);
  useEffect(() => {
    onAffectionTickRef.current = onAffectionTick;
  }, [onAffectionTick]);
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
  const displayScale = speciesId === "beachBall" ? 0.88 : isWaterMochi ? 0.94 : isCloud ? 0.94 : isSoap ? 0.82 : speciesId === "custard" ? 0.84 : speciesId === "chocolateIceCream" ? 0.87 : speciesId === "donut" ? 0.85 : speciesId === "rocket" ? 0.5 : speciesId === "fullMoon" ? 0.8 : 1;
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
    canvas.addEventListener("webglcontextlost", onWebglContextLost);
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
      roughness: isWaterMochi ? 0.08 : isCloud ? 0.68 : speciesId === "beachBall" ? 0.28 : (speciesId === "fullMoon" || speciesId === "chocolateIceCream" || speciesId === "donut") ? 0.92 : 0.46,
      metalness: 0,
      clearcoat: isWaterMochi ? 1 : speciesId === "beachBall" ? 0.42 : (speciesId === "fullMoon" || speciesId === "chocolateIceCream" || speciesId === "donut") ? 0 : 0.72,
      clearcoatRoughness: isWaterMochi ? 0.04 : speciesId === "beachBall" ? 0.16 : 0.24,
      transparent: isWaterMochi,
      opacity: isWaterMochi ? 0.68 : 1,
      transmission: isWaterMochi ? 0.22 : 0,
      thickness: isWaterMochi ? 0.7 : 0,
      emissive: speciesId === "beachBall" ? "#dffaff" : "#000000",
      emissiveIntensity: speciesId === "beachBall" ? 0.18 : 0,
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
    let rocketFlame: THREE.Mesh | null = null;
    let rocketNose: THREE.Mesh | null = null;
    let rocketEngine: THREE.Mesh | null = null;
    let rocketLeftFin: THREE.Mesh | null = null;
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
    let moonLeftEar: THREE.Group | null = null;
    let moonRightEar: THREE.Group | null = null;
    let moonCrescent: THREE.Group | null = null;
    let moonScarf: THREE.Group | null = null;
    let moonScarfTail: THREE.Group | null = null;
    let moonLeftArm: THREE.Group | null = null;
    let moonRightArm: THREE.Group | null = null;
    let moonLeftFoot: THREE.Group | null = null;
    let moonRightFoot: THREE.Group | null = null;
    // Vertices sampled every frame so the scarf ring hugs the deformed body
    // (center + radii) instead of floating at a fixed size/position.
    let moonScarfAnchors: number[] = [];
    let moonScarfRest = { centerY: -0.12, radiusX: 1.35, radiusZ: 1.2 };
    // Rest-pose extreme vertices: their current spread is the body's actual
    // squash/stretch, shared by every bunny part so nothing moves separately.
    let moonExtremeVertices: number[] = [];
    let moonRestSpread = { width: 1, height: 1 };
    // Bear/cat plush parts share the body's deformation ratios exactly
    // like the bunny parts (see applyPlushDeformation).
    let plushParts: PlushParts | null = null;
    let plushExtremeVertices: number[] = [];
    let plushRestSpread = { width: 1, height: 1, depth: 1 };
    const rabbitParticles: Array<{ object: THREE.Group; born: number; velocity: THREE.Vector3 }> = [];
    const heartParticles: Array<{ sprite: THREE.Sprite; born: number; velocity: THREE.Vector3 }> = [];
    let rabbitCursor = 0;
    let nextRabbitAt = 0;
    let nextIdleRabbitAt = performance.now() + 6000;
    // Camera is orthographic (see below), so animating a rabbit's z from
    // behind the moon's disc to in front of it — at a fixed rim XY — pops it
    // into view via z-buffer occlusion alone, with no XY/scale distortion.
    const RABBIT_RIM_K = 0.9;
    const RABBIT_SPAWN_Z = -0.42;
    const RABBIT_FRONT_Z = 0.6;
    let heartCursor = 0;
    let nextHeartAt = 0;
    if (speciesId === "fullMoon") {
      // Flat, hand-drawn bunny faces stay readable at particle size and feel
      // like cute stickers popping out from behind the moon.
      for (let i = 0; i < 12; i += 1) {
        const canvas = document.createElement("canvas");
        canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.translate(64, 66);
          ctx.fillStyle = "#fff8fc"; ctx.strokeStyle = "#d8b9d6"; ctx.lineWidth = 4;
          for (const side of [-1, 1]) {
            ctx.save(); ctx.rotate(side * 0.12);
            ctx.beginPath(); ctx.ellipse(side * 22, -42, 12, 31, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = "#f7bfd4"; ctx.beginPath(); ctx.ellipse(side * 22, -42, 5, 21, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore(); ctx.fillStyle = "#fff8fc";
          }
          ctx.beginPath(); ctx.arc(0, 3, 43, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#5b4364";
          if (i % 3 === 0) {
            ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath();
            ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-15, -8, -6, 0);
            ctx.moveTo(6, 0); ctx.quadraticCurveTo(15, -8, 24, 0); ctx.stroke();
          } else {
            ctx.beginPath(); ctx.ellipse(-16, -1, 5.5, 8, 0, 0, Math.PI * 2); ctx.ellipse(16, -1, 5.5, 8, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "white"; ctx.beginPath(); ctx.arc(-18, -4, 2, 0, Math.PI * 2); ctx.arc(14, -4, 2, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = "rgba(255,151,181,.48)"; ctx.beginPath(); ctx.ellipse(-28, 13, 9, 5, 0, 0, Math.PI * 2); ctx.ellipse(28, 13, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#ef9fba"; ctx.beginPath(); ctx.moveTo(-4, 8); ctx.quadraticCurveTo(0, 4, 4, 8); ctx.quadraticCurveTo(0, 13, -4, 8); ctx.fill();
          ctx.strokeStyle = "#76536f"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 12, 8, 0.18, Math.PI - 0.18); ctx.stroke();
        }
        const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
        const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true, depthWrite: false });
        const sprite = new THREE.Sprite(material); sprite.scale.set(1.05, 1.05, 1);
        const bunny = new THREE.Group(); bunny.add(sprite); bunny.visible = false; bunny.scale.setScalar(0.4); scene.add(bunny);
        accessoryMaterials.push(material);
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
      for (let i = 0; i < 18; i += 1) {
        const sprite = new THREE.Sprite(heartMaterial); sprite.visible = false; scene.add(sprite);
        heartParticles.push({ sprite, born: -Infinity, velocity: new THREE.Vector3() });
      }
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
      // A plain watch face (hands + ticks painted on a round body) doesn't
      // read as "alarm clock" — the recognizable silhouette is the metal
      // bezel ring, twin bells on top with a striker between them, and two
      // little feet at the base. Add those around the existing dial instead
      // of just the hands/ticks.
      const metalM = new THREE.MeshPhysicalMaterial({ color: "#d8c8a0", roughness: 0.3, metalness: 0.55, clearcoat: 0.4 });
      const bellM = new THREE.MeshPhysicalMaterial({ color: "#c9a86a", roughness: 0.26, metalness: 0.62, clearcoat: 0.5 });
      const footG = new THREE.ConeGeometry(0.13, 0.32, 10);
      const bellG = new THREE.SphereGeometry(0.34, 14, 10);
      const knobG = new THREE.SphereGeometry(0.1, 10, 8);
      const legG = new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8);
      accessoryMaterials.push(metalM, bellM);
      accessoryGeometries.push(footG, bellG, knobG, legG);

      const buildBell = (side: number) => {
        const bell = new THREE.Group();
        const dome = new THREE.Mesh(bellG, bellM); dome.scale.set(1, 0.86, 0.92);
        const leg = new THREE.Mesh(legG, metalM); leg.position.y = -0.24; leg.rotation.z = side * 0.55;
        bell.add(dome, leg);
        return bell;
      };
      clockLeftBell = buildBell(-1);
      clockRightBell = buildBell(1);
      clockHammer = new THREE.Mesh(knobG, metalM); clockHammer.scale.setScalar(0.6);
      clockLeftFoot = new THREE.Mesh(footG, metalM);
      clockRightFoot = new THREE.Mesh(footG, metalM);
    }
    if (speciesId === "fullMoon") {
      // A bunny, not a moon. Proportions measured off the illustration:
      // chubby pear body (bunny silhouette), ears about half the body
      // height and plump rather than stick-like, face in the upper half,
      // scarf wrapped right under the chin with its tail in front, tiny
      // arms at the sides, plain oval feet tucked under the belly, and
      // only a small gold crescent on the forehead.
      const furM = new THREE.MeshPhysicalMaterial({
        color: "#fffaf3", roughness: 0.92, clearcoat: 0,
        sheen: 0.9, sheenRoughness: 0.65, sheenColor: new THREE.Color("#ffe3d9")
      });
      const innerEarM = new THREE.MeshPhysicalMaterial({
        color: "#f7c3cf", roughness: 0.9, clearcoat: 0,
        sheen: 0.7, sheenRoughness: 0.7, sheenColor: new THREE.Color("#ffd9e2")
      });
      const innerEarCoreM = new THREE.MeshPhysicalMaterial({ color: "#f9c9d4", roughness: 0.92, clearcoat: 0 });
      const goldM = new THREE.MeshPhysicalMaterial({ color: "#e9c979", roughness: 0.38, metalness: 0.35, clearcoat: 0.25 });
      // Knitted scarf: ribbed stripe texture wrapped around the torus so it
      // reads as yarn, not a plastic ring.
      const knitCanvas = document.createElement("canvas");
      knitCanvas.width = 128; knitCanvas.height = 32;
      const knitCtx = knitCanvas.getContext("2d");
      if (knitCtx) {
        knitCtx.fillStyle = "#f4bcc7"; knitCtx.fillRect(0, 0, 128, 32);
        for (let x = 0; x < 128; x += 8) {
          knitCtx.fillStyle = "rgba(205,110,140,0.32)"; knitCtx.fillRect(x, 0, 3, 32);
          knitCtx.fillStyle = "rgba(255,225,233,0.4)"; knitCtx.fillRect(x + 4, 0, 2, 32);
        }
      }
      const knitTexture = new THREE.CanvasTexture(knitCanvas);
      knitTexture.wrapS = THREE.RepeatWrapping;
      knitTexture.repeat.set(42, 1);
      knitTexture.colorSpace = THREE.SRGBColorSpace;
      const scarfM = new THREE.MeshPhysicalMaterial({
        map: knitTexture, roughness: 0.96, clearcoat: 0, side: THREE.DoubleSide,
        sheen: 0.8, sheenRoughness: 0.8, sheenColor: new THREE.Color("#ffd3de")
      });
      // Same knit for the tail, at tail scale (its UVs run across the width).
      const tailKnitTexture = knitTexture.clone();
      tailKnitTexture.repeat.set(0.55, 1);
      tailKnitTexture.needsUpdate = true;
      const scarfPlainM = new THREE.MeshPhysicalMaterial({
        map: tailKnitTexture, roughness: 0.96, clearcoat: 0,
        sheen: 0.8, sheenRoughness: 0.8, sheenColor: new THREE.Color("#ffd3de")
      });
      const scarfDarkM = new THREE.MeshPhysicalMaterial({ color: "#e28ba2", roughness: 0.96, clearcoat: 0 });

      // Plump teardrop ear, extruded with a fat bevel so it is a soft solid,
      // not a flattened capsule stick. Base is sunk into the crown.
      const earShape = new THREE.Shape();
      earShape.moveTo(0, 0);
      earShape.bezierCurveTo(0.17, 0.04, 0.225, 0.3, 0.21, 0.58);
      earShape.bezierCurveTo(0.2, 0.84, 0.12, 1.02, 0, 1.04);
      earShape.bezierCurveTo(-0.12, 1.02, -0.2, 0.84, -0.21, 0.58);
      earShape.bezierCurveTo(-0.225, 0.3, -0.17, 0.04, 0, 0);
      const earG = new THREE.ExtrudeGeometry(earShape, {
        depth: 0.1, steps: 1, bevelEnabled: true,
        bevelThickness: 0.085, bevelSize: 0.07, bevelSegments: 5, curveSegments: 24
      });
      earG.center();
      earG.translate(0, 0.5, 0);
      // Inner ear: a smaller, softer teardrop sitting in a shallow dish on
      // the front face, with a paler core for depth.
      const innerShape = new THREE.Shape();
      innerShape.moveTo(0, 0);
      innerShape.bezierCurveTo(0.085, 0.03, 0.115, 0.24, 0.105, 0.46);
      innerShape.bezierCurveTo(0.098, 0.66, 0.055, 0.8, 0, 0.82);
      innerShape.bezierCurveTo(-0.055, 0.8, -0.098, 0.66, -0.105, 0.46);
      innerShape.bezierCurveTo(-0.115, 0.24, -0.085, 0.03, 0, 0);
      const innerEarG = new THREE.ExtrudeGeometry(innerShape, {
        depth: 0.02, steps: 1, bevelEnabled: true,
        bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 4, curveSegments: 20
      });
      innerEarG.center();
      innerEarG.translate(0, 0.42, 0);

      // The scarf must wrap OUTSIDE the body, not slice through it. A torus
      // centred inside the body's cross-section (the old 1.18 ring vs a
      // ~1.31 body radius at chin height) buries most of the tube in the
      // body, so only a thin band shows and its ends vanish into the sides.
      // Instead the ring is a tube whose centreline follows the body's own
      // cross-section at chin height, offset outward by a third of the tube
      // radius: soft knit squashes against the fur, the rest of the tube
      // sits visibly outside the silhouette all the way around.
      const scarfCenterY = 0.0;
      const scarfTubeRadius = 0.17;
      // Body cross-section radii at a given height, mirroring the bunny
      // silhouette profile in buildMalangGeometry.
      const bunnySection = (y: number) => {
        const t = THREE.MathUtils.clamp(y / (BLOB_RADIUS * species.geometryShape.ySquash), -1, 1);
        const profile =
          0.99 - 0.11 * THREE.MathUtils.smoothstep(t, -0.1, 1) +
          0.012 * Math.exp(-Math.pow((t - 0.08) / 0.5, 2)); // smooth pear, mirrors buildMalangGeometry
        const horizontal = Math.sqrt(Math.max(0, 1 - t * t));
        return {
          rx: BLOB_RADIUS * species.geometryShape.xScale * profile * horizontal,
          rz: BLOB_RADIUS * 0.92 * (0.94 + (profile - 0.94) * 0.55) * horizontal
        };
      };
      const bunnySurfaceZ = (x: number, y: number) => {
        const { rx, rz } = bunnySection(y);
        return rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
      };
      // Custom tube with a varying radius: full thickness at the front and
      // back, slimmer where it wraps around the sides, and a centreline
      // that dips under the chin at the front and rides higher at the
      // sides/back. A constant-radius horizontal torus reads as a rigid
      // hoop stuck through the body; this reads as fabric wound around it.
      const scarfRingG = (() => {
        const segments = 160;
        const radialSegments = 20;
        const centers: THREE.Vector3[] = [];
        const radii: number[] = [];
        for (let i = 0; i < segments; i += 1) {
          const theta = (i / segments) * Math.PI * 2;
          const cos = Math.cos(theta);
          const sin = Math.sin(theta); // sin = +1 at the front (+z)
          const y = scarfCenterY - 0.045 * Math.max(sin, 0) + 0.018 * Math.max(-sin, 0) - 0.02 * cos * Math.max(sin, 0);
          const tubeRadius = scarfTubeRadius * (0.86 + 0.14 * sin * sin);
          const { rx, rz } = bunnySection(y);
          const surfaceRadius = 1 / Math.sqrt((cos / rx) ** 2 + (sin / rz) ** 2);
          const centerlineRadius = surfaceRadius - 0.03;
          centers.push(new THREE.Vector3(cos * centerlineRadius, y - scarfCenterY, sin * centerlineRadius));
          radii.push(tubeRadius);
        }
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        const tangent = new THREE.Vector3();
        const outward = new THREE.Vector3();
        const binormal = new THREE.Vector3();
        for (let i = 0; i <= segments; i += 1) {
          const index = i % segments;
          const center = centers[index];
          tangent.subVectors(centers[(index + 1) % segments], centers[(index + segments - 1) % segments]).normalize();
          outward.set(center.x, 0, center.z).normalize();
          binormal.crossVectors(tangent, outward).normalize();
          // Re-orthogonalise the outward axis against the tangent.
          outward.crossVectors(binormal, tangent).normalize();
          for (let j = 0; j <= radialSegments; j += 1) {
            const phi = (j / radialSegments) * Math.PI * 2;
            // Elliptical cross-section: tall and thin, like a flat knitted
            // band hugging the neck — a round tube read as a hula hoop
            // floating around the body, nothing like the illustration.
            const offset = new THREE.Vector3()
              .addScaledVector(outward, Math.cos(phi) * radii[index] * 0.62)
              .addScaledVector(binormal, Math.sin(phi) * radii[index] * 1.22);
            positions.push(center.x + offset.x, center.y + offset.y, center.z + offset.z);
            uvs.push(i / segments, j / radialSegments);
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
      })();

      // Scarf tail: a ribbon that lies ON the belly. Its vertices are built
      // in body-local space from the belly surface itself (front face a
      // little outside the fur, back face just touching it), so it follows
      // the belly curve instead of hanging as a flat slab that either
      // floats off the body or stabs into it. The top tucks under the ring.
      const buildScarfTailRibbon = (vStart: number, vEnd: number, lift: number) => {
        const rows = 28;
        const cols = 10;
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        const pointAt = (u: number, v: number, front: boolean) => {
          const centerX = 0.44 + 0.05 * v;
          const y = 0.14 - 0.64 * v;
          // Rounded bottom corners: narrow the ribbon near the end.
          const endRound = 1 - 0.55 * THREE.MathUtils.smoothstep(v, 0.88, 1) * Math.abs(u) ** 2;
          const halfWidth = 0.27 * (1 - 0.14 * v) * endRound;
          const x = centerX + u * halfWidth;
          // Slight crown across the width so the tail reads as soft knit,
          // not a flat board.
          const crown = (1 - u * u) * 0.022;
          const z = bunnySurfaceZ(x, y) + (front ? 0.052 + crown : -0.018) + lift;
          return [x, y, z] as const;
        };
        for (const front of [true, false]) {
          for (let r = 0; r <= rows; r += 1) {
            const v = vStart + (vEnd - vStart) * (r / rows);
            for (let c = 0; c <= cols; c += 1) {
              const u = (c / cols) * 2 - 1;
              positions.push(...pointAt(u, v, front));
              uvs.push((u + 1) / 2, v);
            }
          }
        }
        const rowStride = cols + 1;
        const backOffset = (rows + 1) * rowStride;
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const a = r * rowStride + c;
            const b = a + 1;
            const d = a + rowStride;
            const e = d + 1;
            indices.push(a, d, b, b, d, e); // front face
            indices.push(backOffset + a, backOffset + b, backOffset + d, backOffset + b, backOffset + e, backOffset + d); // back face
          }
        }
        // Side walls around the ribbon edge.
        const edgeLoop: number[] = [];
        for (let c = 0; c <= cols; c += 1) edgeLoop.push(c);
        for (let r = 1; r <= rows; r += 1) edgeLoop.push(r * rowStride + cols);
        for (let c = cols - 1; c >= 0; c -= 1) edgeLoop.push(rows * rowStride + c);
        for (let r = rows - 1; r >= 1; r -= 1) edgeLoop.push(r * rowStride);
        for (let i = 0; i < edgeLoop.length; i += 1) {
          const a = edgeLoop[i];
          const b = edgeLoop[(i + 1) % edgeLoop.length];
          indices.push(a, b, backOffset + a, b, backOffset + b, backOffset + a);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        return geometry;
      };
      const scarfTailG = buildScarfTailRibbon(0, 1, 0);
      const scarfTailBandG = buildScarfTailRibbon(0.8, 0.9, 0.014);
      const fringeG = new THREE.CapsuleGeometry(0.026, 0.1, 4, 8);
      const armG = new THREE.CapsuleGeometry(0.16, 0.18, 8, 16);
      const footG = new THREE.SphereGeometry(0.3, 20, 16);
      const toeG = new THREE.CapsuleGeometry(0.016, 0.09, 4, 8);
      const toeM = new THREE.MeshPhysicalMaterial({ color: "#e3c4b4", roughness: 0.9, clearcoat: 0 });
      // A real crescent, not a gold blob: outer arc on the left, inner
      // arc bowing back toward it so the band stays thin with two clear
      // horns. (The old inner curve bowed the other way and filled the
      // shape into a teardrop.)
      const crescentShape = new THREE.Shape();
      crescentShape.absarc(0, 0, 0.17, Math.PI * 0.36, Math.PI * 1.64, false);
      crescentShape.bezierCurveTo(-0.115, -0.1, -0.115, 0.1, Math.cos(Math.PI * 0.36) * 0.17, Math.sin(Math.PI * 0.36) * 0.17);
      const crescentG = new THREE.ExtrudeGeometry(crescentShape, { depth: 0.028, steps: 1, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.009, bevelSegments: 3, curveSegments: 32 });
      crescentG.center();
      accessoryMaterials.push(furM, innerEarM, innerEarCoreM, goldM, scarfM, scarfPlainM, scarfDarkM, toeM);
      accessoryGeometries.push(earG, innerEarG, scarfRingG, scarfTailG, scarfTailBandG, fringeG, armG, footG, toeG, crescentG);

      const buildEar = (side: number) => {
        const ear = new THREE.Group();
        const outer = new THREE.Mesh(earG, furM);
        const inner = new THREE.Mesh(innerEarG, innerEarM);
        inner.position.set(0, 0.06, 0.1);
        const core = new THREE.Mesh(innerEarG, innerEarCoreM);
        core.position.set(0, 0.1, 0.125);
        core.scale.set(0.45, 0.68, 0.5);
        ear.add(outer, inner, core);
        // Barely-there outward tip, like the illustration — not a flop.
        ear.rotation.z = side * -0.07;
        ear.scale.set(1.1, 0.9, 1);
        ear.rotation.x = -0.05;
        return ear;
      };
      moonLeftEar = buildEar(-1);
      moonRightEar = buildEar(1);

      moonCrescent = new THREE.Group();
      const crescent = new THREE.Mesh(crescentG, goldM);
      // Horns up, opening toward the upper right, lying almost flat on
      // the forehead like the illustration mark.
      crescent.rotation.z = 1.05;
      crescent.rotation.x = -0.22;
      crescent.scale.setScalar(0.68);
      moonCrescent.add(crescent);

      // Scarf sits under the chin (body-local y ≈ -0.12 at the sides) as one wound wrap
      // outside the body; the tail tucks under it in front and lies on the
      // belly, like the illustration. Both geometries are already built in
      // body-local space, so no surface attachment is needed — deformation
      // is applied by scaling the groups with the body's own spread.
      moonScarf = new THREE.Group();
      const scarfRing = new THREE.Mesh(scarfRingG, scarfM);
      moonScarf.add(scarfRing);
      moonScarf.position.set(0, scarfCenterY, 0);
      mesh.add(moonScarf);

      moonScarfTail = new THREE.Group();
      const scarfTail = new THREE.Mesh(scarfTailG, scarfPlainM);
      const tailBand = new THREE.Mesh(scarfTailBandG, scarfDarkM);
      moonScarfTail.add(scarfTail, tailBand);
      for (let i = -1.5; i <= 1.5; i += 1) {
        const fringe = new THREE.Mesh(fringeG, scarfDarkM);
        const fringeX = 0.49 + i * 0.075;
        const fringeY = -0.83;
        fringe.position.set(fringeX, fringeY, bunnySurfaceZ(fringeX, fringeY) + 0.035);
        fringe.rotation.x = 0.42;
        fringe.rotation.z = i * 0.06;
        moonScarfTail.add(fringe);
      }
      mesh.add(moonScarfTail);

      const buildArm = (side: number) => {
        const arm = new THREE.Group();
        const limb = new THREE.Mesh(armG, furM);
        limb.position.y = -0.16;
        limb.scale.set(1, 1, 0.78);
        arm.add(limb);
        arm.rotation.z = side * 0.42;
        arm.rotation.x = -0.18;
        return arm;
      };
      moonLeftArm = buildArm(-1);
      moonRightArm = buildArm(1);

      const buildFoot = () => {
        const foot = new THREE.Group();
        const sole = new THREE.Mesh(footG, furM);
        sole.scale.set(1.05, 0.75, 1.2);
        foot.add(sole);
        // Two subtle toe grooves on top; no pink pad (that read as a
        // fried egg from the front).
        for (const dx of [-0.11, 0.11]) {
          const toe = new THREE.Mesh(toeG, toeM);
          toe.position.set(dx, 0.1, 0.3);
          toe.rotation.x = Math.PI / 2 - 0.5;
          foot.add(toe);
        }
        return foot;
      };
      moonLeftFoot = buildFoot();
      moonRightFoot = buildFoot();

      // Sample the rest pose: extreme vertices (squash/stretch spread) and
      // the four scarf-ring anchor vertices (left/right/front/back).
      const nearestVertex = (x: number, y: number, z: number) => {
        let closest = 0;
        let closestDistance = Infinity;
        for (let i = 0; i < build.vertexCount; i += 1) {
          const o = i * 3;
          const d = (build.restPositions[o] - x) ** 2 + (build.restPositions[o + 1] - y) ** 2 + (build.restPositions[o + 2] - z) ** 2;
          if (d < closestDistance) { closest = i; closestDistance = d; }
        }
        return closest;
      };
      let leftV = 0, rightV = 0, topV = 0, bottomV = 0;
      for (let i = 1; i < build.vertexCount; i += 1) {
        const o = i * 3;
        if (build.restPositions[o] < build.restPositions[leftV * 3]) leftV = i;
        if (build.restPositions[o] > build.restPositions[rightV * 3]) rightV = i;
        if (build.restPositions[o + 1] > build.restPositions[topV * 3 + 1]) topV = i;
        if (build.restPositions[o + 1] < build.restPositions[bottomV * 3 + 1]) bottomV = i;
      }
      moonExtremeVertices = [leftV, rightV, topV, bottomV];
      moonRestSpread = {
        width: Math.max(0.001, build.restPositions[rightV * 3] - build.restPositions[leftV * 3]),
        height: Math.max(0.001, build.restPositions[topV * 3 + 1] - build.restPositions[bottomV * 3 + 1])
      };
      moonScarfAnchors = [
        nearestVertex(-1.35, scarfCenterY, 0),
        nearestVertex(1.35, scarfCenterY, 0),
        nearestVertex(0, scarfCenterY - 0.14, 1.2),
        nearestVertex(0, scarfCenterY + 0.02, -1.2)
      ];
      const [sl, sr, sf, sb] = moonScarfAnchors;
      moonScarfRest = {
        centerY: (build.restPositions[sl * 3 + 1] + build.restPositions[sr * 3 + 1]) / 2,
        radiusX: Math.max(0.001, (build.restPositions[sr * 3] - build.restPositions[sl * 3]) / 2),
        radiusZ: Math.max(0.001, (build.restPositions[sf * 3 + 2] - build.restPositions[sb * 3 + 2]) / 2)
      };
    }
    if (speciesId === "chocolateIceCream" || speciesId === "donut") {
      plushParts = speciesId === "chocolateIceCream" ? buildBearParts() : buildCatParts();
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
    if (clockDial) mesh.add(clockDial);
    if (clockLeftBell) attachToSurface(clockLeftBell, new THREE.Vector3(-0.56, 1.0, 0.48), 0.24);
    if (clockRightBell) attachToSurface(clockRightBell, new THREE.Vector3(0.56, 1.0, 0.48), 0.24);
    if (clockHammer) attachToSurface(clockHammer, new THREE.Vector3(0, 0.84, 0.66), 0.1);
    if (clockLeftFoot) attachToSurface(clockLeftFoot, new THREE.Vector3(-0.46, -1.06, 0.34), 0.08);
    if (clockRightFoot) attachToSurface(clockRightFoot, new THREE.Vector3(0.46, -1.06, 0.34), 0.08);
    if (rocketNose) attachToSurface(rocketNose, new THREE.Vector3(0, 1.32, 0), 0.28);
    if (rocketEngine) attachToSurface(rocketEngine, new THREE.Vector3(0, -1.28, 0), 0.08);
    if (rocketLeftFin) attachToSurface(rocketLeftFin, new THREE.Vector3(-0.64, -0.9, 0), 0.08);
    if (rocketRightFin) attachToSurface(rocketRightFin, new THREE.Vector3(0.64, -0.9, 0), 0.08);
    if (rocketFlame) attachToSurface(rocketFlame, new THREE.Vector3(0, -1.3, 0), 0.42);
    if (moonLeftEar) attachToSurface(moonLeftEar, new THREE.Vector3(-0.38, 1.3, 0.1), -0.16);
    if (moonRightEar) attachToSurface(moonRightEar, new THREE.Vector3(0.38, 1.3, 0.1), -0.16);
    if (moonCrescent) attachToSurface(moonCrescent, new THREE.Vector3(0, 0.92, 1.02), 0.03);
    if (moonLeftArm) attachToSurface(moonLeftArm, new THREE.Vector3(-1.08, -0.5, 0.34), -0.1);
    if (moonRightArm) attachToSurface(moonRightArm, new THREE.Vector3(1.08, -0.5, 0.34), -0.1);
    if (moonLeftFoot) attachToSurface(moonLeftFoot, new THREE.Vector3(-0.48, -1.12, 0.42), -0.08);
    if (moonRightFoot) attachToSurface(moonRightFoot, new THREE.Vector3(0.48, -1.12, 0.42), -0.08);
    if (plushParts) {
      for (const part of plushParts.anchors) attachToSurface(part.object, part.anchor, part.lift);
    }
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
      if (speciesId === "fullMoon" && moonExtremeVertices.length === 4) {
        // Every bunny part shares the body's actual deformation: ears shorten
        // and flop outward as the body squashes (and lengthen when stretched),
        // the crescent/scarf tail/feet flatten with it, and the scarf ring is
        // re-fitted to the deformed surface so nothing floats or lags behind.
        const [leftV, rightV, topV, bottomV] = moonExtremeVertices;
        const widthRatio = clamp((positions[rightV * 3] - positions[leftV * 3]) / moonRestSpread.width, 0.5, 1.7);
        const heightRatio = clamp((positions[topV * 3 + 1] - positions[bottomV * 3 + 1]) / moonRestSpread.height, 0.42, 1.6);
        const squash = clamp(1 - heightRatio, -0.35, 0.6);
        const fold = new THREE.Quaternion();
        const zAxis = new THREE.Vector3(0, 0, 1);
        const applyEar = (ear: THREE.Group | null, side: number) => {
          if (!ear) return;
          ear.scale.set(1.1 * Math.pow(widthRatio, 0.4), 0.9 * clamp(Math.pow(heightRatio, 0.9), 0.45, 1.4), 1);
          fold.setFromAxisAngle(zAxis, -side * squash * 0.5);
          ear.quaternion.multiply(fold);
        };
        applyEar(moonLeftEar, -1);
        applyEar(moonRightEar, 1);
        if (moonCrescent) moonCrescent.scale.set(Math.pow(widthRatio, 0.8), Math.pow(heightRatio, 0.8), 1);
        // The tail ribbon is built in body-local space hugging the belly,
        // so scaling it by the body's own width/height/depth spread keeps
        // it lying on the deformed belly instead of floating or sinking in.
        if (moonScarfTail && moonScarfAnchors.length === 4) {
          const [sl, sr, sf, sb] = moonScarfAnchors;
          moonScarfTail.scale.set(
            clamp(((positions[sr * 3] - positions[sl * 3]) / 2) / moonScarfRest.radiusX, 0.5, 1.8),
            clamp(heightRatio, 0.5, 1.3),
            clamp(((positions[sf * 3 + 2] - positions[sb * 3 + 2]) / 2) / moonScarfRest.radiusZ, 0.5, 1.8)
          );
        }
        for (const arm of [moonLeftArm, moonRightArm]) {
          if (arm) arm.scale.set(Math.pow(widthRatio, 0.5), clamp(Math.pow(heightRatio, 0.75), 0.55, 1.3), 1);
        }
        for (const foot of [moonLeftFoot, moonRightFoot]) {
          if (foot) foot.scale.set(Math.pow(widthRatio, 0.6), clamp(Math.pow(heightRatio, 0.5), 0.55, 1.25), 1);
        }
        if (moonScarf && moonScarfAnchors.length === 4) {
          const [sl, sr, sf, sb] = moonScarfAnchors;
          const centerX = (positions[sl * 3] + positions[sr * 3]) / 2;
          const centerY = (positions[sl * 3 + 1] + positions[sr * 3 + 1]) / 2;
          const centerZ = (positions[sf * 3 + 2] + positions[sb * 3 + 2]) / 2;
          moonScarf.position.set(centerX, centerY, centerZ);
          moonScarf.rotation.set(0, 0, Math.atan2(positions[sr * 3 + 1] - positions[sl * 3 + 1], Math.max(0.001, positions[sr * 3] - positions[sl * 3])));
          moonScarf.scale.set(
            clamp(((positions[sr * 3] - positions[sl * 3]) / 2) / moonScarfRest.radiusX, 0.5, 1.8),
            clamp(heightRatio, 0.5, 1.3),
            clamp(((positions[sf * 3 + 2] - positions[sb * 3 + 2]) / 2) / moonScarfRest.radiusZ, 0.5, 1.8)
          );
        }
      }
      if (plushParts && plushExtremeVertices.length === 6) {
        const [leftV, rightV, topV, bottomV, frontV, backV] = plushExtremeVertices;
        const widthRatio = clamp((positions[rightV * 3] - positions[leftV * 3]) / plushRestSpread.width, 0.5, 1.7);
        const heightRatio = clamp((positions[topV * 3 + 1] - positions[bottomV * 3 + 1]) / plushRestSpread.height, 0.42, 1.6);
        const depthRatio = clamp((positions[frontV * 3 + 2] - positions[backV * 3 + 2]) / plushRestSpread.depth, 0.5, 1.7);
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
      const releaseNow = event.timeStamp || performance.now();
      const remainingGrabCount = grabs.size;
      if (speciesId === "rocket" && remainingGrabCount === 0 && grab) {
        const pull = clamp(grab.smoothedSignedDistance / (BLOB_RADIUS * interaction.pullLimit), 0, 1);
        if (pull > 0.12) {
          const launchDir = new THREE.Vector3(-grab.pullDirLocal.x, -grab.pullDirLocal.y, 0).transformDirection(mesh.matrixWorld).normalize();
          linearVelocity.copy(launchDir).multiplyScalar(BLOB_RADIUS * (2.8 + pull * 4.5));
          rocketFlameUntil = releaseNow + 980;
          angularVelocity += clamp(-launchDir.x * 2.2, -8, 8);
          soundEngine.play("rocketLaunch", { intensity: 1, speciesId });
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
          const throwSpinGain = isCloud ? 2.8 : speciesId === "greenApple" ? 2.6 : 0.9;
          const throwSpinLimit = isCloud ? 18 : speciesId === "greenApple" ? 16 : 8;
          angularVelocity += clamp(
            -releasedVelocity.x * throwSpinGain,
            -throwSpinLimit,
            throwSpinLimit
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
      if (pausedRef.current || document.hidden) {
        // Menu/dialog open or app backgrounded: stop the loop entirely
        // (physics + vertex normals + render) to save battery and heat.
        // resumeLoop / visibilitychange restarts it; dt is clamped on resume.
        frameHandle = null;
        lastTickAt = null;
        return;
      }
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
        const basePress = -BLOB_RADIUS * 0.16 * grab.pressure;
        const targetSignedDistance = clamp(planarDragLength + basePress, -BLOB_RADIUS * interaction.pressLimit, BLOB_RADIUS * interaction.pullLimit);
        grab.smoothedSignedDistance += (targetSignedDistance - grab.smoothedSignedDistance) * grabSmooth;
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
      } else {
        wasDeepPressed = false;
        for (const grab of activeGrabs) {
          physics.applyPress(worldToMeshLocal(grab.smoothedWorld, scratchLocalA), undefined, species.profile.pressStrength * grab.pressure * 0.55);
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
          const speciesSpinGain = speciesId === "greenApple" ? 3.2 : 1;
          angularVelocity += clamp(delta / dt, -14, 14) * 0.13 * speciesSpinGain * (isCloud ? 5.2 : (arcadeLaunch?.spinGain ?? 1));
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
      if (isCloud && Math.abs(angularVelocity) >= 10.5) {
        soundEngine.playWind(clamp((Math.abs(angularVelocity) - 8) / 10, 0.45, 1));
      }
      angularVelocity *= Math.pow(isCloud ? 0.993 : speciesId === "greenApple" ? 0.99 : 0.972, dt * 60);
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
      if (speciesId === "fullMoon" && rabbitParticles.length > 0) {
        // 대기 중에도 6~9초마다 토끼 한 마리가 빼꼼 인사한다(소리 없음).
        const idlePeek = activeGrabs.length === 0 && linearVelocity.length() <= BLOB_RADIUS * 0.24 && now >= nextIdleRabbitAt;
        if (((linearVelocity.length() > BLOB_RADIUS * 0.24 || activeGrabs.length > 0) && now >= nextRabbitAt) || idlePeek) {
          const rabbit = rabbitParticles[rabbitCursor % rabbitParticles.length]; rabbitCursor += 1; rabbit.born = now;
          rabbit.object.visible = true;
          if (!idlePeek) soundEngine.playRabbitPop();
          // Spawn on the moon's rim, biased to the upper ~250° arc (top +
          // both sides, never straight below), so each rabbit visibly hops
          // out from behind a specific point on the disc's edge.
          const angle = -Math.PI * 0.2 + Math.random() * Math.PI * 1.4;
          rabbit.object.position.set(
            mesh.position.x + Math.cos(angle) * BLOB_RADIUS * RABBIT_RIM_K,
            mesh.position.y + Math.sin(angle) * BLOB_RADIUS * RABBIT_RIM_K,
            RABBIT_SPAWN_Z
          );
          rabbit.velocity.set(Math.cos(angle) * (0.35 + Math.random() * 0.35), 0.55 + Math.random() * 0.5, 0);
          nextRabbitAt = now + 140;
          if (idlePeek) nextIdleRabbitAt = now + 6000 + Math.random() * 3000;
        }
        for (const rabbit of rabbitParticles) {
          if (!rabbit.object.visible) continue;
          const age = now - rabbit.born; rabbit.object.position.addScaledVector(rabbit.velocity, dt); rabbit.velocity.y -= dt * 0.7;
          const pop = clamp(age / 110, 0, 1); const fade = clamp(1 - age / 900, 0, 1);
          const endScale = clamp((900 - age) / 140, 0, 1);
          rabbit.object.scale.set(0.38 * (0.72 + pop * 0.28) * endScale, 0.38 * (1.18 - pop * 0.18) * endScale, 0.38 * endScale);
          rabbit.object.rotation.z += dt * rabbit.velocity.x * 0.35;
          const depthT = clamp(age / 260, 0, 1);
          const depthEase = depthT * depthT * (3 - 2 * depthT);
          rabbit.object.position.z = THREE.MathUtils.lerp(RABBIT_SPAWN_Z, RABBIT_FRONT_Z, depthEase);
          if (age >= 900 || fade <= 0) rabbit.object.visible = false;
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
            rabbitParticles.forEach((particle, index) => {
            // Full-rim burst (all 360°, unlike the drag trigger's upper-arc
            // bias): a rare, deliberate squeeze should feel like the moon is
            // surrounded by rabbits popping out from every side at once.
            const angle = (index / rabbitParticles.length) * Math.PI * 2 + Math.random() * 0.2;
            particle.born = now; particle.object.visible = true;
            particle.object.position.set(
              mesh.position.x + Math.cos(angle) * BLOB_RADIUS * RABBIT_RIM_K,
              mesh.position.y + Math.sin(angle) * BLOB_RADIUS * RABBIT_RIM_K,
              RABBIT_SPAWN_Z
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
      faceTexture.update({
        pressMood: speciesId === "fullMoon" ? 0.2 + (Math.sin(now / 900) + 1) * 0.32 : clamp(maxPress - 0.45, 0, 1),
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
        soundEngine.suspendForAd();
      } else {
        soundEngine.resumeAfterAd();
        resumeLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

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
      window.clearTimeout(greetingTimer);
      keyboardPressRef.current = null;
      resumeLoopRef.current = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("webglcontextlost", onWebglContextLost);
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
