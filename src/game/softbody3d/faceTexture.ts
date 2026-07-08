import * as THREE from "three";

export interface MalangMood {
  /** 0~1, 눌림 정도. App.tsx의 pressMood와 동일한 의미. */
  pressMood: number;
  activeStretch: boolean;
  /** 0~1.6, 스트레치 정도. App.tsx의 strain과 동일한 의미. */
  strain: number;
}

const TEXTURE_SIZE = 512;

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
  private lastKey = "";

  constructor() {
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

    const eyeY = cy - rx * 0.02;
    ctx.fillStyle = "#3d2924";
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

    ctx.strokeStyle = "#4d312a";
    ctx.fillStyle = "#4d312a";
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
