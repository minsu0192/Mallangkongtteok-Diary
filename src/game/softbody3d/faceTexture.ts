import * as THREE from "three";

export interface MalangMood {
  /** 0~1, 눌림 정도. App.tsx의 pressMood와 동일한 의미. */
  pressMood: number;
  activeStretch: boolean;
  /** 0~1.6, 스트레치 정도. App.tsx의 strain과 동일한 의미. */
  strain: number;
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
  spots: readonly (readonly [number, number, number])[];
  /** 지정하면 소금빵 특유의 대각선 칼집(스코어링) 자국을 그린다. */
  seamColor?: string;
  surfacePattern?: "beachBall";
}

function moodKey(mood: MalangMood): string {
  // 미세한 값 변화마다 다시 그리지 않도록 적당히 양자화한다.
  const p = Math.round(mood.pressMood * 20);
  const s = Math.round(mood.strain * 20);
  return `${mood.activeStretch ? 1 : 0}:${p}:${s}`;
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
    const { activeStretch, pressMood, strain } = mood;
    ctx.clearRect(0, 0, size, size);

    if (this.palette.surfacePattern === "beachBall") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.04, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#f7c94e";
      ctx.fillRect(0, 0, size, size);
      const panel = (color: string, offset: number, flip: number) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.35 + offset, -rx * 0.22);
        ctx.bezierCurveTo(rx * 0.16 + offset, rx * 0.1 * flip, rx * 0.12 + offset, rx * 0.86 * flip, rx * 0.72 + offset, rx * 1.25);
        ctx.lineTo(rx * 1.12 + offset, rx * 1.25);
        ctx.bezierCurveTo(rx * 0.52 + offset, rx * 0.66 * flip, rx * 0.58 + offset, -rx * 0.04 * flip, rx * 0.1 + offset, -rx * 0.3);
        ctx.closePath();
        ctx.fill();
      };
      panel("#48a9dd", -rx * 0.62, 1);
      panel("#fff9e9", -rx * 0.08, -1);
      panel("#48a9dd", rx * 0.53, 1);
      ctx.strokeStyle = "rgba(255,255,255,0.82)";
      ctx.lineWidth = rx * 0.024;
      for (const offset of [-rx * 0.62, -rx * 0.08, rx * 0.53]) {
        ctx.beginPath();
        ctx.moveTo(-rx * 0.32 + offset, -rx * 0.2);
        ctx.bezierCurveTo(rx * 0.17 + offset, rx * 0.06, rx * 0.15 + offset, rx * 0.74, rx * 0.7 + offset, rx * 1.2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.28, cy - rx * 0.36, rx * 0.24, rx * 0.1, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (this.palette.seamColor) {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = this.palette.seamColor;
      ctx.lineWidth = Math.max(2, rx * 0.014);
      ctx.lineCap = "round";
      const seamOffsets = [-0.16, 0, 0.16];
      for (const offset of seamOffsets) {
        ctx.beginPath();
        ctx.moveTo(cx + offset * rx - rx * 0.22, cy - rx * 0.52);
        ctx.quadraticCurveTo(cx + offset * rx, cy - rx * 0.1, cx + offset * rx + rx * 0.22, cy + rx * 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    for (const [px, py, pr] of this.palette.spots) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = this.palette.spotColor;
      ctx.beginPath();
      ctx.ellipse(size * px, size * py, size * pr, size * pr * 0.72, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const blushAlpha = 0.2 + Math.min(0.2, pressMood * 0.16 + strain * 0.05);
    ctx.save();
    ctx.globalAlpha = blushAlpha;
    ctx.fillStyle = this.palette.blushColor;
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.31, cy + rx * 0.09, rx * 0.075, rx * 0.032, -0.12, 0, Math.PI * 2);
    ctx.ellipse(cx + rx * 0.31, cy + rx * 0.09, rx * 0.075, rx * 0.032, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const eyeY = cy - rx * 0.02;
    ctx.fillStyle = this.palette.eyeColor;
    ctx.beginPath();
    if (activeStretch) {
      ctx.ellipse(cx - rx * 0.18, eyeY, rx * 0.058, rx * 0.018, -0.08, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.18, eyeY, rx * 0.058, rx * 0.018, 0.08, 0, Math.PI * 2);
    } else if (pressMood > 0.18) {
      ctx.ellipse(cx - rx * 0.18, eyeY + rx * 0.012, rx * 0.052, rx * 0.015, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.18, eyeY + rx * 0.012, rx * 0.052, rx * 0.015, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(cx - rx * 0.18, eyeY, rx * 0.045, 0, Math.PI * 2);
      ctx.arc(cx + rx * 0.18, eyeY, rx * 0.045, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.strokeStyle = this.palette.mouthColor;
    ctx.fillStyle = this.palette.mouthColor;
    ctx.lineWidth = Math.max(3, rx * 0.018);
    ctx.beginPath();
    if (activeStretch) {
      ctx.ellipse(cx, cy + rx * 0.075, rx * (0.045 + strain * 0.018), rx * (0.078 + strain * 0.038), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (pressMood > 0.18) {
      ctx.moveTo(cx - rx * 0.07, cy + rx * 0.09);
      ctx.quadraticCurveTo(cx, cy + rx * (0.035 - pressMood * 0.015), cx + rx * 0.07, cy + rx * 0.09);
      ctx.stroke();
    } else {
      ctx.arc(cx, cy + rx * 0.06, rx * 0.075, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }
}
