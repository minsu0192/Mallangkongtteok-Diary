import * as THREE from "three";

export interface MalangMood {
  /** 0~1, 눌림 정도. App.tsx의 pressMood와 동일한 의미. */
  pressMood: number;
  activeStretch: boolean;
  /** 0~1.6, 스트레치 정도. App.tsx의 strain과 동일한 의미. */
  strain: number;
  /** Hide the mouth while an accessory effect emerges from that spot. */
  hideMouth?: boolean;
}

const TEXTURE_SIZE = 512;
const DEFAULT_SPOTS = [
  [0.25, 0.28, 0.018],
  [0.74, 0.31, 0.014],
  [0.2, 0.58, 0.013],
  [0.8, 0.62, 0.018],
  [0.33, 0.74, 0.011],
  [0.65, 0.76, 0.012],
  [0.5, 0.22, 0.01],
  [0.12, 0.43, 0.01]
] as const;
const DEFAULT_SPOT_COLOR = "#7f5134";
const DEFAULT_BLUSH_COLOR = "#ef8f83";
const DEFAULT_EYE_COLOR = "#3d2924";
const DEFAULT_MOUTH_COLOR = "#4d312a";

export interface MalangFacePalette {
  spotColor: string;
  blushColor: string;
  eyeColor: string;
  mouthColor: string;
  spots: readonly (readonly [number, number, number, string?])[];
  spotOpacity?: number;
  surfacePattern?: "beachBall" | "clock" | "hotteok" | "friedEgg" | "gyoza" | "cat" | "dog" | "bunny";
  expression?: "curious" | "gentle" | "excited" | "dreamy";
  /** Only the melon-bread character uses the pull-to-blep mouth. */
  tongueOnPull?: boolean;
}

function moodKey(mood: MalangMood): string {
  // 미세한 값 변화마다 다시 그리지 않도록 적당히 양자화한다.
  const p = Math.round(mood.pressMood * 20);
  const s = Math.round(mood.strain * 20);
  return `${mood.activeStretch ? 1 : 0}:${p}:${s}:${mood.hideMouth ? 1 : 0}`;
}

/**
 * 눈/입을 그린 오프스크린 캔버스를 CanvasTexture로 노출한다. 지오메트리에 구운 정면 직교
 * UV(buildMalangGeometry.ts)로 매핑되므로, 정점이 물리적으로 움직이면 이 텍스처도 함께
 * 변형된다 — 별도로 위치를 갱신해야 하는 2D 앱의 화면공간 오버레이와 달리, "표면에서 분리되어
 * 떠 보이는" 문제가 구조적으로 발생하지 않는다.
 *
 * 무드(pressMood/activeStretch/strain, App.tsx draw()의 로직을 그대로 이식)가 실제로 바뀔
 * 때만 다시 그려서 매 프레임 캔버스 재드로우 비용을 피한다.
 */
export class MalangFaceTexture {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly palette: MalangFacePalette;
  private lastKey = "";

  constructor(palette?: MalangFacePalette) {
    this.palette = palette ?? {
      spotColor: DEFAULT_SPOT_COLOR,
      blushColor: DEFAULT_BLUSH_COLOR,
      eyeColor: DEFAULT_EYE_COLOR,
      mouthColor: DEFAULT_MOUTH_COLOR,
      spots: DEFAULT_SPOTS
    };
    const canvas = document.createElement("canvas");
    canvas.width = TEXTURE_SIZE;
    canvas.height = TEXTURE_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable for face texture");
    this.ctx = ctx;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw({ pressMood: 0, activeStretch: false, strain: 0 });
    this.texture.needsUpdate = true;
  }

  update(mood: MalangMood, force = false) {
    const key = moodKey(mood);
    if (!force && key === this.lastKey) return;
    this.lastKey = key;
    this.draw(mood);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }

  private draw(mood: MalangMood) {
    const { ctx } = this;
    const size = TEXTURE_SIZE;
    const cx = size / 2;
    const cy = size / 2;
    const rx = size / 2;
    const { activeStretch, pressMood, strain, hideMouth = false } = mood;
    const expression = this.palette.expression;
    ctx.clearRect(0, 0, size, size);

    if (this.palette.surfacePattern === "beachBall") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.04, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#fcfeff";
      ctx.fillRect(0, 0, size, size);
      // Two clean, broad panels run smoothly from the crown to the base.
      // Their continuous curves deliberately avoid a segmented, camouflage look.
      const verticalPanel = (center: number, bow: number) => {
        ctx.fillStyle = "#9ce5f5";
        ctx.beginPath();
        ctx.moveTo(cx + (center - 0.19) * rx, -rx * 0.05);
        ctx.bezierCurveTo(cx + (center - 0.34 + bow) * rx, cy - rx * 0.22, cx + (center - 0.3 - bow) * rx, cy + rx * 0.42, cx + (center - 0.13) * rx, size + rx * 0.05);
        ctx.lineTo(cx + (center + 0.18) * rx, size + rx * 0.05);
        ctx.bezierCurveTo(cx + (center + 0.34 - bow) * rx, cy + rx * 0.36, cx + (center + 0.3 + bow) * rx, cy - rx * 0.22, cx + (center + 0.16) * rx, -rx * 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(78, 179, 207, 0.42)";
        ctx.lineWidth = rx * 0.013;
        ctx.stroke();
      };
      verticalPanel(-0.53, 0.14);
      verticalPanel(0.53, -0.14);
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.24, cy - rx * 0.4, rx * 0.26, rx * 0.075, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "hotteok") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2);
      ctx.clip();
      const crust = ctx.createRadialGradient(cx - rx * 0.14, cy - rx * 0.18, rx * 0.04, cx, cy, rx);
      crust.addColorStop(0, "#ffd98a");
      crust.addColorStop(0.42, "#eaaa52");
      crust.addColorStop(0.7, "#c77a35");
      crust.addColorStop(0.86, "#9f5829");
      crust.addColorStop(1, "#d28a43");
      ctx.fillStyle = crust;
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = "rgba(104, 52, 23, 0.34)";
      ctx.shadowColor = "rgba(76, 35, 15, 0.26)";
      ctx.shadowBlur = rx * 0.055;
      ctx.lineWidth = rx * 0.045;
      ctx.beginPath();
      ctx.arc(cx, cy + rx * 0.015, rx * 0.7, 0, Math.PI * 2);
      ctx.stroke();

      const toastedMarks = [
        [0.3, 0.29, 0.075, 0.028, -0.32],
        [0.72, 0.38, 0.065, 0.025, 0.24],
        [0.35, 0.73, 0.07, 0.026, 0.2]
      ] as const;
      ctx.fillStyle = "#a76431";
      for (const [x, y, w, h, rotation] of toastedMarks) {
        ctx.globalAlpha = 0.12;
        ctx.beginPath();
        ctx.ellipse(size * x, size * y, size * w, size * h, rotation, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 0.32;
      ctx.fillStyle = "#fff0b0";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.22, cy - rx * 0.31, rx * 0.16, rx * 0.052, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "friedEgg") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#ffc928";
      ctx.beginPath();
      ctx.ellipse(cx, cy + rx * 0.015, rx * 0.47, rx * 0.43, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = "#fff9ce";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.14, cy - rx * 0.17, rx * 0.12, rx * 0.055, -0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "gyoza") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2);
      ctx.clip();
      const wrapper = ctx.createLinearGradient(0, cy - rx, 0, cy + rx);
      wrapper.addColorStop(0, "#ffe09a");
      wrapper.addColorStop(0.58, "#e8aa5b");
      wrapper.addColorStop(1, "#c77a3d");
      ctx.fillStyle = wrapper;
      ctx.fillRect(0, 0, size, size);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = "#fff1bd";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.2, cy - rx * 0.3, rx * 0.24, rx * 0.055, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "clock") {
      ctx.save();
      ctx.strokeStyle = "#9a784d";
      ctx.lineCap = "round";
      ctx.lineWidth = rx * 0.045;
      ctx.beginPath(); ctx.arc(cx, cy, rx * 0.89, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = rx * 0.018;
      for (let i = 0; i < 12; i += 1) {
        const a = i / 12 * Math.PI * 2 - Math.PI / 2;
        const inner = i % 3 === 0 ? 0.69 : 0.74;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rx * inner, cy + Math.sin(a) * rx * inner);
        ctx.lineTo(cx + Math.cos(a) * rx * 0.82, cy + Math.sin(a) * rx * 0.82);
        ctx.stroke();
      }
      ctx.strokeStyle = "#493a2d"; ctx.lineWidth = rx * 0.026;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - rx * 0.3, cy - rx * 0.22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + rx * 0.04, cy - rx * 0.46); ctx.stroke();
      ctx.fillStyle = "#493a2d"; ctx.beginPath(); ctx.arc(cx, cy, rx * 0.035, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    ctx.save();
    for (const [px, py, pr, color] of this.palette.spots) {
      ctx.globalAlpha = this.palette.spotOpacity ?? 0.16;
      ctx.fillStyle = color ?? this.palette.spotColor;
      ctx.beginPath();
      ctx.ellipse(size * px, size * py, size * pr, size * pr * 0.72, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Keep the dumpling face centered so its features read symmetrically.
    ctx.save();
    if (this.palette.surfacePattern === "cat" || this.palette.surfacePattern === "dog") {
      ctx.translate(cx, cy);
      const faceScale = this.palette.surfacePattern === "cat" ? 1.34 : 1.18;
      ctx.scale(faceScale, faceScale);
      ctx.translate(-cx, -cy);
    }

    if (this.palette.surfacePattern === "cat") {
      ctx.save();
      ctx.fillStyle = "#29252a";
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.3, cy - rx * 0.34, rx * 0.16, rx * 0.19, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d67c43";
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.31, cy - rx * 0.33, rx * 0.15, rx * 0.18, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.palette.mouthColor;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = rx * 0.014;
      ctx.lineCap = "round";
      for (const side of [-1, 1]) {
        for (const offset of [-0.045, 0.045]) {
          ctx.beginPath();
          ctx.moveTo(cx + side * rx * 0.13, cy + rx * (0.12 + offset * 0.3));
          ctx.quadraticCurveTo(
            cx + side * rx * 0.27,
            cy + rx * (0.12 + offset),
            cx + side * rx * 0.4,
            cy + rx * (0.105 + offset * 1.15)
          );
          ctx.stroke();
        }
      }
      ctx.fillStyle = "#d7838f";
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.052, cy + rx * 0.052);
      ctx.quadraticCurveTo(cx, cy + rx * 0.038, cx + rx * 0.052, cy + rx * 0.052);
      ctx.quadraticCurveTo(cx + rx * 0.032, cy + rx * 0.105, cx, cy + rx * 0.112);
      ctx.quadraticCurveTo(cx - rx * 0.032, cy + rx * 0.105, cx - rx * 0.052, cy + rx * 0.052);
      ctx.fill();
      ctx.restore();
    }

    if (this.palette.surfacePattern === "dog") {
      ctx.save();
      ctx.fillStyle = "#f1ece5";
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy + rx * 0.125, rx * 0.205, rx * 0.125, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#302b2a";
      ctx.beginPath();
      ctx.ellipse(cx, cy + rx * 0.082, rx * 0.072, rx * 0.052, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.palette.surfacePattern === "bunny") {
      // The illustration face sits in the upper half: closed happy arc eyes,
      // a tiny pink nose, a small "w" mouth and big diffuse blush. The
      // scarf (a real 3D part) wraps below the chin, so the belly patch
      // below it stays plain cream.
      const lightPressB = pressMood > 0.18 && !activeStretch;
      const deepPressB = pressMood > 0.55 && !activeStretch;
      const pullingB = activeStretch && strain <= 0.72;
      const strongPullB = activeStretch && strain > 0.72;
      ctx.save();
      // Belly patch, soft-edged.
      const belly = ctx.createRadialGradient(cx, cy + rx * 0.52, rx * 0.05, cx, cy + rx * 0.52, rx * 0.5);
      belly.addColorStop(0, "rgba(255,253,248,0.75)");
      belly.addColorStop(0.75, "rgba(255,250,240,0.45)");
      belly.addColorStop(1, "rgba(255,250,240,0)");
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(cx, cy + rx * 0.52, rx * 0.48, rx * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      // Diffuse blush, wider and softer than the generic dots.
      for (const side of [-1, 1]) {
        const bx = cx + side * rx * 0.54;
        const by = cy - rx * 0.3;
        const blush = ctx.createRadialGradient(bx, by, 0, bx, by, rx * 0.24);
        const strength = 0.62 + Math.min(0.25, pressMood * 0.18 + strain * 0.05);
        blush.addColorStop(0, `rgba(244,150,165,${strength})`);
        blush.addColorStop(1, "rgba(244,150,165,0)");
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx * 0.24, rx * 0.14, side * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      const eyeY = cy - rx * 0.4;
      ctx.strokeStyle = this.palette.eyeColor;
      ctx.fillStyle = this.palette.eyeColor;
      ctx.lineCap = "round";
      if (pullingB || strongPullB) {
        // Stretched: eyes pop open, round and surprised.
        const tall = strongPullB ? 0.085 : 0.072;
        ctx.beginPath();
        ctx.ellipse(cx - rx * 0.36, eyeY, rx * 0.052, rx * tall, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + rx * 0.36, eyeY, rx * 0.052, rx * tall, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath();
        ctx.arc(cx - rx * 0.378, eyeY - rx * 0.028, rx * 0.016, 0, Math.PI * 2);
        ctx.arc(cx + rx * 0.342, eyeY - rx * 0.028, rx * 0.016, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Resting / pressed: closed happy arcs, tighter when squished.
        const half = deepPressB ? 0.082 : 0.095;
        const lift = deepPressB ? 0.08 : lightPressB ? 0.07 : 0.06;
        ctx.lineWidth = Math.max(3, rx * 0.026);
        ctx.beginPath();
        for (const side of [-1, 1]) {
          const ex = cx + side * rx * 0.36;
          ctx.moveTo(ex - rx * half, eyeY + rx * 0.012);
          ctx.quadraticCurveTo(ex, eyeY - rx * lift, ex + rx * half, eyeY + rx * 0.012);
        }
        ctx.stroke();
      }
      // Tiny pink nose.
      ctx.fillStyle = "#ef93a8";
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.038, cy - rx * 0.315);
      ctx.quadraticCurveTo(cx, cy - rx * 0.345, cx + rx * 0.038, cy - rx * 0.315);
      ctx.quadraticCurveTo(cx, cy - rx * 0.265, cx - rx * 0.038, cy - rx * 0.315);
      ctx.fill();
      // Small "w" mouth under the nose; an open oval when stretched hard.
      ctx.strokeStyle = this.palette.mouthColor;
      ctx.fillStyle = this.palette.mouthColor;
      ctx.lineWidth = Math.max(2.5, rx * 0.015);
      ctx.beginPath();
      if (strongPullB) {
        ctx.ellipse(cx, cy - rx * 0.235, rx * 0.04, rx * 0.055, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (!hideMouth) {
        ctx.moveTo(cx - rx * 0.09, cy - rx * 0.255);
        ctx.quadraticCurveTo(cx - rx * 0.046, cy - rx * 0.205, cx, cy - rx * 0.242);
        ctx.quadraticCurveTo(cx + rx * 0.046, cy - rx * 0.205, cx + rx * 0.09, cy - rx * 0.255);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore(); // balance the face-centering save above
      return;
    }

    const blushAlpha = 0.2 + Math.min(0.2, pressMood * 0.16 + strain * 0.05);
    ctx.save();
    ctx.globalAlpha = blushAlpha;
    ctx.fillStyle = this.palette.blushColor;
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.31, cy + rx * 0.09, rx * 0.075, rx * 0.032, -0.12, 0, Math.PI * 2);
    ctx.ellipse(cx + rx * 0.31, cy + rx * 0.09, rx * 0.075, rx * 0.032, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Five shared interaction stages: idle, light press, deep press, pull,
    // and strong pull. Each personality keeps the familiar base face at idle.
    const eyeY = cy - rx * (this.palette.surfacePattern === "dog" ? 0.1 : 0.02);
    const lightPress = pressMood > 0.18 && !activeStretch;
    const deepPress = pressMood > 0.55 && !activeStretch;
    const pulling = activeStretch && strain <= 0.72;
    const strongPull = activeStretch && strain > 0.72;
    ctx.fillStyle = this.palette.eyeColor;
    ctx.strokeStyle = this.palette.eyeColor;
    ctx.lineWidth = Math.max(3, rx * 0.017);
    ctx.lineCap = "round";
    const dotEyes = (wide = 0.045, tall = wide) => {
      const fishFace = this.palette.surfacePattern === "gyoza";
      const eyeGap = fishFace ? 0.155 : this.palette.surfacePattern === "dog" ? 0.205 : 0.18;
      const eyeScale = fishFace ? 1.12 : 1;
      ctx.beginPath();
      ctx.ellipse(cx - rx * eyeGap, eyeY, rx * wide * eyeScale, rx * tall * eyeScale, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * eyeGap, eyeY, rx * wide * eyeScale, rx * tall * eyeScale, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    // Keep all non-ENFP eyes as separated dots; line eyes read as glasses at this size.
    const softEyes = () => dotEyes(0.038, 0.03);
    const pleasedEyes = () => dotEyes(0.04, 0.025);
    const squeezedEyes = () => {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.25, eyeY - rx * 0.055); ctx.lineTo(cx - rx * 0.16, eyeY); ctx.lineTo(cx - rx * 0.25, eyeY + rx * 0.055);
      ctx.moveTo(cx + rx * 0.25, eyeY - rx * 0.055); ctx.lineTo(cx + rx * 0.16, eyeY); ctx.lineTo(cx + rx * 0.25, eyeY + rx * 0.055);
      ctx.stroke();
    };
    const flatBearEyes = () => {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.265, eyeY); ctx.lineTo(cx - rx * 0.145, eyeY);
      ctx.moveTo(cx + rx * 0.145, eyeY); ctx.lineTo(cx + rx * 0.265, eyeY);
      ctx.stroke();
    };
    const catSquintEyes = () => {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.265, eyeY + rx * 0.012);
      ctx.quadraticCurveTo(cx - rx * 0.18, eyeY - rx * 0.038, cx - rx * 0.095, eyeY + rx * 0.012);
      ctx.moveTo(cx + rx * 0.095, eyeY + rx * 0.012);
      ctx.quadraticCurveTo(cx + rx * 0.18, eyeY - rx * 0.038, cx + rx * 0.265, eyeY + rx * 0.012);
      ctx.stroke();
    };

    if (this.palette.surfacePattern === "dog" && (lightPress || deepPress || pulling || strongPull)) {
      flatBearEyes();
    } else if (this.palette.surfacePattern === "cat") {
      if (pulling || strongPull || deepPress) squeezedEyes();
      else catSquintEyes();
    } else if (expression === "excited") {
      // ENFP: base → sparkling press → delighted squish → >.< pull → >O< strong pull.
      if (strongPull || pulling || deepPress) squeezedEyes();
      else if (lightPress) pleasedEyes();
      else dotEyes();
    } else if (expression === "dreamy") {
      // INFP: base → shy → blushy squish → nervous → tears only at the limit.
      if (strongPull) softEyes();
      else if (pulling) dotEyes(0.035, 0.06);
      else if (deepPress) pleasedEyes();
      else if (lightPress) softEyes();
      else dotEyes();
    } else if (expression === "gentle") {
      // The custard puff squeezes its eyes shut while the mouth is covered by cream.
      if (hideMouth) squeezedEyes();
      else if (strongPull) { softEyes(); }
      else if (pulling) { pleasedEyes(); }
      else if (deepPress) { ctx.beginPath(); ctx.arc(cx - rx * 0.18, eyeY, rx * 0.045, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx + rx * 0.18, eyeY, rx * 0.032, rx * 0.05, 0, 0, Math.PI * 2); ctx.fill(); }
      else if (lightPress) pleasedEyes();
      else dotEyes();
    } else {
      // INTP: base → analytical squint → compact squish → curious pull → surprised pull.
      if (strongPull) dotEyes(0.06, 0.025);
      else if (pulling) { ctx.beginPath(); ctx.ellipse(cx - rx * 0.18, eyeY, rx * 0.035, rx * 0.06, 0, 0, Math.PI * 2); ctx.ellipse(cx + rx * 0.18, eyeY, rx * 0.035, rx * 0.06, 0, 0, Math.PI * 2); ctx.fill(); }
      else if (deepPress) softEyes();
      else if (lightPress) dotEyes(0.04, 0.028);
      else dotEyes();
    }

    if (expression === "dreamy" && strongPull) {
      ctx.fillStyle = "rgba(150, 205, 232, 0.82)";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.18, eyeY + rx * 0.105, rx * 0.022, rx * 0.04, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.18, eyeY + rx * 0.105, rx * 0.022, rx * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    if (this.palette.surfacePattern === "cat" || this.palette.surfacePattern === "dog") ctx.translate(0, rx * 0.075);
    if (this.palette.surfacePattern === "dog") ctx.translate(0, rx * 0.1);
    if (!hideMouth) {
      ctx.strokeStyle = this.palette.mouthColor;
      ctx.fillStyle = this.palette.mouthColor;
      ctx.lineWidth = Math.max(3, rx * 0.018);
      ctx.beginPath();
    if (this.palette.surfacePattern === "cat" && strongPull) {
      // Keep the open mouth clearly below the nose instead of letting its
      // upper edge cover the lower half of the nose.
      ctx.ellipse(cx, cy + rx * 0.155, rx * 0.052, rx * 0.062, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.palette.surfacePattern === "cat") {
      // A round, readable cat mouth: two soft lobes meeting in the middle ("w").
      ctx.moveTo(cx - rx * 0.095, cy + rx * 0.075);
      ctx.quadraticCurveTo(cx - rx * 0.05, cy + rx * 0.135, cx, cy + rx * 0.09);
      ctx.quadraticCurveTo(cx + rx * 0.05, cy + rx * 0.135, cx + rx * 0.095, cy + rx * 0.075);
      ctx.stroke();
    } else if (expression === "excited" && strongPull) {
      ctx.ellipse(cx, cy + rx * 0.08, rx * 0.065, rx * 0.086, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === "excited" && (pulling || deepPress)) {
      ctx.ellipse(cx, cy + rx * 0.078, rx * 0.052, rx * 0.064, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (expression === "dreamy" && strongPull) {
      ctx.moveTo(cx - rx * 0.055, cy + rx * 0.085);
      ctx.quadraticCurveTo(cx, cy + rx * 0.055, cx + rx * 0.055, cy + rx * 0.085);
      ctx.stroke();
    } else if (expression === "dreamy" && (lightPress || deepPress)) {
      ctx.arc(cx, cy + rx * 0.062, rx * 0.052, 0.3, Math.PI - 0.3);
      ctx.stroke();
    } else if (this.palette.tongueOnPull && expression === "gentle" && (pulling || strongPull)) {
      // The mischievous melon bread sticks its tongue out whenever it is stretched.
      ctx.fillStyle = "#f29a9b";
      ctx.beginPath();
      // The tongue itself is the whole mouth: no dark oval behind it.
      ctx.ellipse(cx, cy + rx * 0.146, rx * 0.042, rx * (strongPull ? 0.072 : 0.06), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(185, 91, 102, .46)";
      ctx.lineWidth = Math.max(2, rx * 0.009);
      ctx.beginPath(); ctx.moveTo(cx, cy + rx * 0.132); ctx.lineTo(cx, cy + rx * (strongPull ? 0.206 : 0.186)); ctx.stroke();
    } else if (this.palette.surfacePattern === "dog" && !lightPress && !deepPress && !pulling && !strongPull) {
      // Neutral bear: the muzzle and nose are enough; leave the resting mouth blank.
    } else if (expression === "gentle" && deepPress) {
      ctx.moveTo(cx - rx * 0.075, cy + rx * 0.065);
      ctx.quadraticCurveTo(cx, cy + rx * 0.13, cx + rx * 0.075, cy + rx * 0.065);
      ctx.stroke();
    } else if (strongPull) {
      ctx.ellipse(cx, cy + rx * 0.075, rx * 0.05, rx * 0.068, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pulling) {
      ctx.ellipse(cx, cy + rx * 0.075, rx * 0.044, rx * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (lightPress) {
      ctx.moveTo(cx - rx * 0.07, cy + rx * 0.09);
      ctx.quadraticCurveTo(cx, cy + rx * (0.035 - pressMood * 0.015), cx + rx * 0.07, cy + rx * 0.09);
      ctx.stroke();
    } else {
      ctx.arc(cx, cy + rx * 0.06, rx * 0.075, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
    }
    ctx.restore();
    ctx.restore();
  }
}
