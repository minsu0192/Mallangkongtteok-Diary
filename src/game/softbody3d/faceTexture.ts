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
  surfacePattern?: "beachBall" | "clock" | "melonBread" | "custard" | "hotteok" | "friedEgg" | "gyoza" | "peach" | "cat" | "dog" | "bunny" | "bear" | "star";
  expression?: "curious" | "gentle" | "excited" | "dreamy";
  /** Generic face vertical offset in rx units (positive = lower). */
  faceOffsetY?: number;
  /** Only the melon-bread character uses the pull-to-blep mouth. */
  tongueOnPull?: boolean;
  /** 일러스트 정본의 ^^ 감은 눈을 기본 표정으로 쓴다. */
  happyArcEyes?: boolean;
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
      ctx.fillStyle = "#fff3d6";
      ctx.fillRect(0, 0, size, size);
      // 일러스트 색: 크림 바탕에 코랄 패널과 하늘색 패널이 세로로 이어진다.
      const verticalPanel = (center: number, bow: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx + (center - 0.19) * rx, -rx * 0.05);
        ctx.bezierCurveTo(cx + (center - 0.34 + bow) * rx, cy - rx * 0.22, cx + (center - 0.3 - bow) * rx, cy + rx * 0.42, cx + (center - 0.13) * rx, size + rx * 0.05);
        ctx.lineTo(cx + (center + 0.18) * rx, size + rx * 0.05);
        ctx.bezierCurveTo(cx + (center + 0.34 - bow) * rx, cy + rx * 0.36, cx + (center + 0.3 + bow) * rx, cy - rx * 0.22, cx + (center + 0.16) * rx, -rx * 0.05);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(160, 110, 80, 0.28)";
        ctx.lineWidth = rx * 0.013;
        ctx.stroke();
      };
      verticalPanel(-0.62, 0.14, "#f28b82");
      verticalPanel(0.42, -0.12, "#7fc4e8");
      verticalPanel(0.92, -0.1, "#f28b82");
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.24, cy - rx * 0.4, rx * 0.26, rx * 0.075, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "melonBread") {
      // 메론빵 정본: 머리 위 쿠키 크러스트 격자. 홈은 진한 연초록,
      // 칸은 부풀어 오른 연한 크림빛, 경계는 물결치는 아치.
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2); ctx.clip();
      const capGrad = ctx.createLinearGradient(0, cy - rx, 0, cy - rx * 0.1);
      capGrad.addColorStop(0, "#e6f6bd"); capGrad.addColorStop(1, "#cdeea0");
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 1.02, cy - rx * 0.18);
      ctx.bezierCurveTo(cx - rx * 0.95, cy - rx * 0.85, cx - rx * 0.45, cy - rx * 1.05, cx, cy - rx * 1.05);
      ctx.bezierCurveTo(cx + rx * 0.45, cy - rx * 1.05, cx + rx * 0.95, cy - rx * 0.85, cx + rx * 1.02, cy - rx * 0.18);
      for (let i = 6; i >= 0; i -= 1) {
        const x = -0.88 + i * 0.295;
        ctx.quadraticCurveTo(cx + rx * (x + 0.15), cy - rx * (0.3 - Math.abs(x) * 0.14), cx + rx * x, cy - rx * (0.38 - Math.abs(x) * 0.2));
      }
      ctx.closePath(); ctx.fill();
      ctx.save(); ctx.clip();
      ctx.strokeStyle = "rgba(127, 178, 84, 0.28)"; ctx.lineWidth = rx * 0.03; ctx.lineCap = "round";
      for (let i = -5; i <= 5; i += 1) {
        ctx.beginPath(); ctx.moveTo(cx + rx * (i * 0.42 - 0.55), cy - rx * 1.08); ctx.lineTo(cx + rx * (i * 0.42 + 0.55), cy + rx * 0.02); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx + rx * (i * 0.42 + 0.55), cy - rx * 1.08); ctx.lineTo(cx + rx * (i * 0.42 - 0.55), cy + rx * 0.02); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,240,0.3)"; ctx.lineWidth = rx * 0.012;
      for (let i = -5; i <= 5; i += 1) {
        ctx.beginPath(); ctx.moveTo(cx + rx * (i * 0.42 - 0.52), cy - rx * 1.08); ctx.lineTo(cx + rx * (i * 0.42 + 0.58), cy + rx * 0.02); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = "rgba(110, 165, 70, 0.7)"; ctx.lineWidth = rx * 0.028;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.92, cy - rx * 0.2);
      for (let i = 0; i <= 6; i += 1) {
        const x = -0.88 + i * 0.295;
        ctx.quadraticCurveTo(cx + rx * (x + 0.15), cy - rx * (0.3 - Math.abs(x) * 0.14), cx + rx * (x + 0.295), cy - rx * (0.38 - Math.abs(x + 0.295) * 0.2));
      }
      ctx.stroke();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "custard") {
      // 슈크림 정본: 몸 전체가 크라클랑 껍질. 촘촘한 갈라짐 그물과
      // 노릇한 얼룩이 얼굴 주변까지 이어진다.
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2); ctx.clip();
      const shell = ctx.createLinearGradient(0, cy - rx, 0, cy + rx);
      shell.addColorStop(0, "#f0b45e"); shell.addColorStop(0.3, "#f8d08a");
      shell.addColorStop(0.42, "#ffe6ba"); shell.addColorStop(1, "#ffedca");
      ctx.fillStyle = shell; ctx.fillRect(0, 0, size, size);
      const cells: Array<[number, number, number]> = [];
      let seed = 7;
      const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 90; i += 1) cells.push([(rand() * 2 - 1) * 0.95, (rand() * 2 - 1) * 0.95, 0.035 + rand() * 0.05]);
      for (const [x, y, r] of cells) {
        // 크리스피는 눈 위쪽에만: 눈 높이(y≈-0.02) 아래에는 셀을 그리지 않는다.
        if (x * x + y * y > 0.92 || y > -0.34) continue;
        ctx.fillStyle = "rgba(255, 240, 200, 0.28)";
        ctx.beginPath(); ctx.ellipse(cx + rx * x, cy + rx * y, rx * r, rx * r * 0.78, x * 2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(178, 110, 44, 0.42)"; ctx.lineWidth = rx * 0.01;
        ctx.beginPath(); ctx.ellipse(cx + rx * x, cy + rx * y, rx * r, rx * r * 0.78, x * 2, 0, Math.PI * 2); ctx.stroke();
      }
      for (let i = 0; i < 26; i += 1) {
        const x = (rand() * 2 - 1) * 0.9, y = (rand() * 2 - 1) * 0.9;
        if (x * x + y * y > 0.85 || y > -0.36) continue;
        ctx.fillStyle = "rgba(170, 100, 36, 0.2)";
        ctx.beginPath(); ctx.ellipse(cx + rx * x, cy + rx * y, rx * 0.045, rx * 0.03, rand() * 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    if (this.palette.surfacePattern === "hotteok") {
      // 꿀호떡 정본: 노릇한 둥근 빵 + 머리 위 꿀 드립 + 앞치마.
      // 원반처럼 보이는 안쪽 원 테두리는 그리지 않는다.
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2);
      ctx.clip();
      const crust = ctx.createRadialGradient(cx - rx * 0.18, cy - rx * 0.24, rx * 0.05, cx, cy, rx * 1.05);
      crust.addColorStop(0, "#fff0c8");
      crust.addColorStop(0.45, "#fad08c");
      crust.addColorStop(0.78, "#f0b968");
      crust.addColorStop(1, "#e09a48");
      ctx.fillStyle = crust;
      ctx.fillRect(0, 0, size, size);
      // 구운 반점들
      const speckles = [
        [0.24, 0.34, 0.05], [0.78, 0.3, 0.042], [0.16, 0.58, 0.038], [0.86, 0.55, 0.046],
        [0.3, 0.82, 0.04], [0.7, 0.84, 0.036], [0.58, 0.2, 0.03], [0.4, 0.16, 0.026]
      ] as const;
      for (const [x, y, r] of speckles) {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = "#9c5a24";
        ctx.beginPath();
        ctx.ellipse(size * x, size * y, size * r, size * r * 0.62, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 머리 위 꿀 드립: 길이가 다른 방울이 흘러내린다.
      const honey = ctx.createLinearGradient(0, cy - rx, 0, cy - rx * 0.3);
      honey.addColorStop(0, "#ffc44d");
      honey.addColorStop(1, "#e8890c");
      ctx.fillStyle = honey;
      ctx.strokeStyle = "rgba(166, 92, 18, 0.55)";
      ctx.lineWidth = rx * 0.016;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.62, cy - rx * 0.62);
      ctx.bezierCurveTo(cx - rx * 0.74, cy - rx * 1.04, cx + rx * 0.74, cy - rx * 1.04, cx + rx * 0.62, cy - rx * 0.62);
      const drips: Array<[number, number]> = [[0.52, -0.44], [0.34, -0.6], [0.14, -0.4], [-0.06, -0.58], [-0.26, -0.42], [-0.46, -0.56]];
      let prevX = 0.62;
      for (const [dx, dy] of drips) {
        ctx.bezierCurveTo(cx + rx * (prevX - 0.04), cy + rx * (dy + 0.16), cx + rx * (dx + 0.07), cy + rx * dy, cx + rx * dx, cy + rx * dy);
        ctx.bezierCurveTo(cx + rx * (dx - 0.07), cy + rx * dy, cx + rx * (dx - 0.05), cy + rx * (dy + 0.14), cx + rx * (dx - 0.1), cy + rx * (dy + 0.08));
        prevX = dx - 0.1;
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 꿀 광택
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.24, cy - rx * 0.86, rx * 0.17, rx * 0.045, -0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.3, cy - rx * 0.78, rx * 0.09, rx * 0.032, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // 앞치마: 어깨끈 + 가슴받이 + 허리끈 + 주머니 + 꿀뜨개 자수
      ctx.strokeStyle = "rgba(243, 227, 200, 0.75)";
      ctx.lineWidth = rx * 0.034;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.68, cy + rx * 0.3);
      ctx.quadraticCurveTo(cx - rx * 0.86, cy + rx * 0.12, cx - rx * 0.98, cy - rx * 0.02);
      ctx.moveTo(cx + rx * 0.68, cy + rx * 0.3);
      ctx.quadraticCurveTo(cx + rx * 0.86, cy + rx * 0.12, cx + rx * 0.98, cy - rx * 0.02);
      ctx.stroke();
      const apronGrad = ctx.createLinearGradient(0, cy + rx * 0.2, 0, cy + rx * 0.9);
      apronGrad.addColorStop(0, "#ffffff");
      apronGrad.addColorStop(1, "#fffaf0");
      ctx.fillStyle = apronGrad;
      ctx.strokeStyle = "rgba(190, 150, 105, 0.85)";
      ctx.lineWidth = rx * 0.015;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.68, cy + rx * 0.26);
      ctx.lineTo(cx + rx * 0.68, cy + rx * 0.26);
      ctx.bezierCurveTo(cx + rx * 0.72, cy + rx * 0.5, cx + rx * 0.74, cy + rx * 0.68, cx + rx * 0.71, cy + rx * 0.82);
      ctx.quadraticCurveTo(cx, cy + rx * 0.9, cx - rx * 0.71, cy + rx * 0.82);
      ctx.bezierCurveTo(cx - rx * 0.74, cy + rx * 0.68, cx - rx * 0.72, cy + rx * 0.5, cx - rx * 0.68, cy + rx * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 앞치마 디테일: 안쪽 박음질선, 세로 주름 음영, 가슴받이 윗단
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.68, cy + rx * 0.26);
      ctx.lineTo(cx + rx * 0.68, cy + rx * 0.26);
      ctx.bezierCurveTo(cx + rx * 0.72, cy + rx * 0.5, cx + rx * 0.74, cy + rx * 0.68, cx + rx * 0.71, cy + rx * 0.82);
      ctx.quadraticCurveTo(cx, cy + rx * 0.9, cx - rx * 0.71, cy + rx * 0.82);
      ctx.bezierCurveTo(cx - rx * 0.74, cy + rx * 0.68, cx - rx * 0.72, cy + rx * 0.5, cx - rx * 0.68, cy + rx * 0.26);
      ctx.closePath();
      ctx.clip();
      for (const fx of [-0.34, -0.12, 0.12, 0.34]) {
        const fold = ctx.createLinearGradient(cx + rx * (fx - 0.07), 0, cx + rx * (fx + 0.07), 0);
        fold.addColorStop(0, "rgba(214, 178, 128, 0)");
        fold.addColorStop(0.5, "rgba(214, 178, 128, 0.28)");
        fold.addColorStop(1, "rgba(214, 178, 128, 0)");
        ctx.fillStyle = fold;
        ctx.fillRect(cx + rx * (fx - 0.07), cy + rx * 0.24, rx * 0.14, rx * 0.68);
      }
      ctx.fillStyle = "rgba(255, 243, 214, 0.85)";
      ctx.fillRect(cx - rx * 0.72, cy + rx * 0.26, rx * 1.44, rx * 0.055);
      ctx.restore();
      ctx.strokeStyle = "rgba(198, 152, 96, 0.75)";
      ctx.lineWidth = rx * 0.011;
      ctx.setLineDash([rx * 0.035, rx * 0.026]);
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.62, cy + rx * 0.32);
      ctx.lineTo(cx + rx * 0.62, cy + rx * 0.32);
      ctx.bezierCurveTo(cx + rx * 0.66, cy + rx * 0.68, cx + rx * 0.68, cy + rx * 0.67, cx + rx * 0.65, cy + rx * 0.78);
      ctx.quadraticCurveTo(cx, cy + rx * 0.85, cx - rx * 0.65, cy + rx * 0.78);
      ctx.bezierCurveTo(cx - rx * 0.68, cy + rx * 0.67, cx - rx * 0.66, cy + rx * 0.68, cx - rx * 0.62, cy + rx * 0.32);
      ctx.stroke();
      ctx.setLineDash([]);
      // 허리끈
      ctx.strokeStyle = "rgba(214, 178, 128, 0.9)";
      ctx.lineWidth = rx * 0.028;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.69, cy + rx * 0.42);
      ctx.quadraticCurveTo(cx, cy + rx * 0.48, cx + rx * 0.69, cy + rx * 0.42);
      ctx.stroke();
      // 허리끈 리본 (왼쪽 옆)
      ctx.fillStyle = "#fff3d6";
      ctx.strokeStyle = "rgba(190, 150, 105, 0.85)";
      ctx.lineWidth = rx * 0.012;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx - rx * 0.72 + side * rx * 0.055, cy + rx * 0.42, rx * 0.062, rx * 0.038, side * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx - rx * 0.72, cy + rx * 0.42, rx * 0.026, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 주머니
      ctx.strokeStyle = "rgba(190, 150, 105, 0.7)";
      ctx.lineWidth = rx * 0.013;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.3, cy + rx * 0.74);
      ctx.lineTo(cx - rx * 0.08, cy + rx * 0.74);
      ctx.lineTo(cx - rx * 0.1, cy + rx * 0.76);
      ctx.quadraticCurveTo(cx - rx * 0.19, cy + rx * 0.8, cx - rx * 0.28, cy + rx * 0.76);
      ctx.closePath();
      ctx.stroke();
      // 주머니 박음질 + 윗단
      ctx.strokeStyle = "rgba(198, 152, 96, 0.65)";
      ctx.lineWidth = rx * 0.009;
      ctx.setLineDash([rx * 0.028, rx * 0.02]);
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.27, cy + rx * 0.62);
      ctx.lineTo(cx - rx * 0.11, cy + rx * 0.62);
      ctx.lineTo(cx - rx * 0.13, cy + rx * 0.74);
      ctx.quadraticCurveTo(cx - rx * 0.19, cy + rx * 0.77, cx - rx * 0.25, cy + rx * 0.74);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(214, 178, 128, 0.9)";
      ctx.lineWidth = rx * 0.02;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.3, cy + rx * 0.74);
      ctx.lineTo(cx - rx * 0.08, cy + rx * 0.74);
      ctx.stroke();
      // 꿀뜨개 자수 (오른쪽)
      ctx.strokeStyle = "#c47f2a";
      ctx.lineWidth = rx * 0.034;
      ctx.beginPath();
      ctx.moveTo(cx + rx * 0.24, cy + rx * 0.68);
      ctx.lineTo(cx + rx * 0.38, cy + rx * 0.76);
      ctx.stroke();
      for (let i = 0; i < 4; i += 1) {
        ctx.fillStyle = i % 2 ? "#e8a83e" : "#f2bc55";
        ctx.beginPath();
        ctx.ellipse(cx + rx * (0.17 + i * 0.034), cy + rx * (0.48 + i * 0.042), rx * (0.105 - i * 0.014), rx * 0.04, 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
      // 꿀 한 방울
      ctx.fillStyle = "#f0a832";
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.44, cy + rx * 0.86, rx * 0.032, rx * 0.048, 0, 0, Math.PI * 2);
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
      ctx.ellipse(cx, cy + rx * 0.015, rx * 0.62, rx * 0.43, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = "#fff9ce";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.14, cy - rx * 0.17, rx * 0.12, rx * 0.055, -0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (this.palette.surfacePattern === "gyoza") {
      // 군만두 정본: 둥근 몸통 위쪽 아치를 따라 주름 봉합선이 이어진다.
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2);
      ctx.clip();
      const wrapper = ctx.createLinearGradient(0, cy - rx, 0, cy + rx);
      wrapper.addColorStop(0, "#ffe3ae");
      wrapper.addColorStop(0.55, "#f4c57c");
      wrapper.addColorStop(0.85, "#e8a855");
      wrapper.addColorStop(1, "#d98e3e");
      ctx.fillStyle = wrapper;
      ctx.fillRect(0, 0, size, size);
      // 봉합 띠: 위쪽 아치 안쪽을 옅게 칠하고 주름선을 그린다.
      ctx.fillStyle = "rgba(255, 232, 190, 0.8)";
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 0.99, Math.PI * 0.98, Math.PI * 2.02);
      ctx.arc(cx, cy, rx * 0.8, Math.PI * 2.02, Math.PI * 0.98, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(176, 112, 52, 0.55)";
      ctx.lineWidth = rx * 0.016;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 0.8, Math.PI * 1.02, Math.PI * 1.98);
      ctx.stroke();
      // 주름: 봉합선을 따라 작은 접힌 자국
      const pleats = 19;
      for (let i = 0; i < pleats; i += 1) {
        const a = Math.PI * (1.04 + (i / (pleats - 1)) * 0.92);
        const inner = rx * 0.82;
        const outer = rx * 0.97;
        ctx.strokeStyle = "rgba(166, 95, 49, 0.42)";
        ctx.lineWidth = rx * 0.02;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.quadraticCurveTo(
          cx + Math.cos(a + 0.05) * rx * 0.88,
          cy + Math.sin(a + 0.05) * rx * 0.88,
          cx + Math.cos(a + 0.1) * outer,
          cy + Math.sin(a + 0.1) * outer
        );
        ctx.stroke();
        ctx.strokeStyle = "rgba(255, 248, 220, 0.8)";
        ctx.lineWidth = rx * 0.012;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a + 0.045) * inner, cy + Math.sin(a + 0.045) * inner);
        ctx.lineTo(cx + Math.cos(a + 0.13) * outer, cy + Math.sin(a + 0.13) * outer);
        ctx.stroke();
      }
      // 노릇한 반점과 광택
      const toast = [[0.26, 0.72, 0.05], [0.74, 0.76, 0.044], [0.5, 0.88, 0.04]] as const;
      for (const [x, y, r] of toast) {
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = "#a86428";
        ctx.beginPath();
        ctx.ellipse(size * x, size * y, size * r, size * r * 0.6, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      // 바삭한 레이스 스커트: 아래 가장자리의 얇은 튀김 날개
      ctx.fillStyle = "rgba(255, 226, 170, 0.75)";
      for (let i = 0; i < 22; i += 1) {
        const a = Math.PI * (0.08 + (i / 21) * 0.84);
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * rx * 0.96, cy + Math.sin(a) * rx * 0.96, rx * 0.055, rx * 0.028, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = "#fff6d8";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.24, cy - rx * 0.18, rx * 0.2, rx * 0.05, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (this.palette.surfacePattern === "peach") {
      // 복숭아 정본: 크림빛에서 볼 쪽으로 번지는 분홍 그라데이션.
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 1.02, 0, Math.PI * 2);
      ctx.clip();
      const flesh = ctx.createRadialGradient(cx - rx * 0.22, cy - rx * 0.3, rx * 0.05, cx, cy, rx * 1.08);
      flesh.addColorStop(0, "#fff8ee");
      flesh.addColorStop(0.42, "#ffe3d0");
      flesh.addColorStop(0.74, "#ffc4b2");
      flesh.addColorStop(1, "#ffa8a4");
      ctx.fillStyle = flesh;
      ctx.fillRect(0, 0, size, size);
      for (const side of [-1, 1]) {
        const blush = ctx.createRadialGradient(cx + side * rx * 0.42, cy + rx * 0.14, 0, cx + side * rx * 0.42, cy + rx * 0.14, rx * 0.34);
        blush.addColorStop(0, "rgba(244, 114, 130, 0.55)");
        blush.addColorStop(1, "rgba(244, 114, 130, 0)");
        ctx.fillStyle = blush;
        ctx.fillRect(0, 0, size, size);
      }
      // 위쪽 홈에서 짧게 내려오는 골
      ctx.strokeStyle = "rgba(214, 110, 116, 0.25)";
      ctx.lineWidth = rx * 0.018;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx, cy - rx * 0.82);
      ctx.quadraticCurveTo(cx + rx * 0.03, cy - rx * 0.35, cx, cy + rx * 0.08);
      ctx.stroke();
      let pseed = 13;
      const prand = () => { pseed = (pseed * 16807) % 2147483647; return pseed / 2147483647; };
      ctx.fillStyle = "rgba(255, 150, 150, 0.35)";
      for (let i = 0; i < 140; i += 1) {
        const x = (prand() * 2 - 1) * 0.92, y = (prand() * 2 - 1) * 0.92;
        if (x * x + y * y > 0.9) continue;
        ctx.beginPath(); ctx.arc(cx + rx * x, cy + rx * y, rx * 0.008, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.3, cy - rx * 0.42, rx * 0.15, rx * 0.045, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (this.palette.surfacePattern === "clock") {
      // 일러스트: 나무·금색 테두리, 크림 문자판, 눈금은 최소한,
      // 바늘 둘 다 오른쪽 위를 가리킨다.
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rx * 0.98, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "#fff8ea"; ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = "#c9974f";
      ctx.lineCap = "round";
      ctx.lineWidth = rx * 0.11;
      ctx.beginPath(); ctx.arc(cx, cy, rx * 0.9, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "#e3b978"; ctx.lineWidth = rx * 0.03;
      ctx.beginPath(); ctx.arc(cx, cy, rx * 0.83, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#b98a52";
      for (let i = 0; i < 12; i += 1) {
        const a = i / 12 * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rx * 0.76, cy + Math.sin(a) * rx * 0.76, rx * (i % 3 === 0 ? 0.022 : 0.013), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "#7a5426"; ctx.lineWidth = rx * 0.045;
      ctx.beginPath(); ctx.moveTo(cx, cy - rx * 0.08); ctx.lineTo(cx + rx * 0.3, cy - rx * 0.34); ctx.stroke();
      ctx.lineWidth = rx * 0.036;
      ctx.beginPath(); ctx.moveTo(cx, cy - rx * 0.08); ctx.lineTo(cx + rx * 0.16, cy - rx * 0.42); ctx.stroke();
      ctx.fillStyle = "#7a5426"; ctx.beginPath(); ctx.arc(cx, cy - rx * 0.08, rx * 0.04, 0, Math.PI * 2); ctx.fill();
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
    if (this.palette.surfacePattern === "dog") {
      ctx.translate(cx, cy);
      const faceScale = 1.18;
      ctx.scale(faceScale, faceScale);
      ctx.translate(-cx, -cy);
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

    if (this.palette.surfacePattern === "bear" || this.palette.surfacePattern === "cat") {
      // Illustration faces, measured off the species thumbnails:
      // bear — closed happy arc eyes high on the face, big cream muzzle with
      // a small brown nose and an open laughing mouth, diffuse blush, soft
      // cream belly patch low on the body, nothing on the head.
      // cat — half-lidded annoyed eyes (slanted upper lids), tiny nose,
      // small "w" mouth, three whiskers a side, blush, pale belly.
      const isBear = this.palette.surfacePattern === "bear";
      const lightPressP = pressMood > 0.18 && !activeStretch;
      const deepPressP = pressMood > 0.55 && !activeStretch;
      const pullingP = activeStretch && strain <= 0.72;
      const strongPullP = activeStretch && strain > 0.72;
      ctx.save();
      // Soft belly patch.
      const bellyY = cy + rx * (isBear ? 0.56 : 0.6);
      const belly = ctx.createRadialGradient(cx, bellyY, rx * 0.04, cx, bellyY, rx * 0.52);
      belly.addColorStop(0, isBear ? "rgba(250,232,200,0.16)" : "rgba(255,253,248,0.45)");
      belly.addColorStop(0.72, isBear ? "rgba(248,226,188,0.07)" : "rgba(255,250,240,0.2)");
      belly.addColorStop(1, "rgba(255,250,240,0)");
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(cx, bellyY, rx * 0.42, rx * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      // Diffuse blush.
      for (const side of [-1, 1]) {
        const bx = cx + side * rx * (isBear ? 0.46 : 0.44);
        const by = cy - rx * (isBear ? 0.24 : 0.2);
        const blush = ctx.createRadialGradient(bx, by, 0, bx, by, rx * 0.145);
        const strength = (isBear ? 0.52 : 0.38) + Math.min(0.2, pressMood * 0.15 + strain * 0.04);
        blush.addColorStop(0, `rgba(242,140,130,${strength})`);
        blush.addColorStop(1, "rgba(242,140,130,0)");
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx * 0.15, rx * 0.105, side * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineCap = "round";
      if (isBear) {
        // Cream muzzle, soft-edged so it melts into the fur.
        const muzzleY = cy - rx * 0.2;
        for (const [scale, alpha] of [[1.14, 0.35], [1.05, 0.55], [1, 0.97]] as const) {
          ctx.fillStyle = `rgba(253,240,214,${alpha})`;
          ctx.beginPath();
          ctx.ellipse(cx, muzzleY, rx * 0.33 * scale, rx * 0.24 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // Eyes: closed happy arcs; pop open round when stretched.
        const eyeY = cy - rx * 0.4;
        ctx.strokeStyle = this.palette.eyeColor;
        ctx.fillStyle = this.palette.eyeColor;
        if (pullingP || strongPullP) {
          ctx.beginPath();
          ctx.ellipse(cx - rx * 0.28, eyeY, rx * 0.05, rx * (strongPullP ? 0.082 : 0.07), 0, 0, Math.PI * 2);
          ctx.ellipse(cx + rx * 0.28, eyeY, rx * 0.05, rx * (strongPullP ? 0.082 : 0.07), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.9)";
          ctx.beginPath();
          ctx.arc(cx - rx * 0.297, eyeY - rx * 0.026, rx * 0.015, 0, Math.PI * 2);
          ctx.arc(cx + rx * 0.263, eyeY - rx * 0.026, rx * 0.015, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const half = deepPressP ? 0.08 : 0.092;
          const lift = deepPressP ? 0.078 : lightPressP ? 0.068 : 0.058;
          ctx.lineWidth = Math.max(3, rx * 0.025);
          ctx.beginPath();
          for (const side of [-1, 1]) {
            const ex = cx + side * rx * 0.28;
            ctx.moveTo(ex - rx * half, eyeY + rx * 0.01);
            ctx.quadraticCurveTo(ex, eyeY - rx * lift, ex + rx * half, eyeY + rx * 0.01);
          }
          ctx.stroke();
        }
        // Small brown nose on top of the muzzle.
        ctx.fillStyle = "#6b4230";
        ctx.beginPath();
        ctx.ellipse(cx, cy - rx * 0.28, rx * 0.06, rx * 0.044, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath();
        ctx.ellipse(cx - rx * 0.016, cy - rx * 0.283, rx * 0.015, rx * 0.009, -0.4, 0, Math.PI * 2);
        ctx.fill();
        if (!hideMouth) {
          if (strongPullP) {
            // Stretched hard: round surprised "o" inside the muzzle.
            ctx.fillStyle = "#7a3b32";
            ctx.beginPath();
            ctx.ellipse(cx, cy - rx * 0.13, rx * 0.045, rx * 0.06, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#f2a0a0";
            ctx.beginPath();
            ctx.ellipse(cx, cy - rx * 0.098, rx * 0.03, rx * 0.025, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Open laughing mouth: dark crescent with a pink tongue,
            // narrower when pressed, wider when pulled.
            const mouthW = (deepPressP ? 0.085 : pullingP ? 0.11 : 0.098) * rx;
            const mouthTop = cy - rx * 0.2;
            const mouthDepth = (deepPressP ? 0.085 : 0.105) * rx;
            ctx.fillStyle = "#7a3b32";
            ctx.beginPath();
            ctx.moveTo(cx - mouthW, mouthTop);
            ctx.quadraticCurveTo(cx, mouthTop + rx * 0.045, cx + mouthW, mouthTop);
            ctx.quadraticCurveTo(cx + mouthW * 0.82, mouthTop + mouthDepth, cx, mouthTop + mouthDepth * 1.08);
            ctx.quadraticCurveTo(cx - mouthW * 0.82, mouthTop + mouthDepth, cx - mouthW, mouthTop);
            ctx.fill();
            ctx.fillStyle = "#f49bab";
            ctx.beginPath();
            ctx.ellipse(cx, mouthTop + mouthDepth * 0.82, mouthW * 0.58, mouthDepth * 0.34, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else {
        // Cat eyes: sleepy and soft, never sinister. The old thick lid
        // slanted down toward the nose like angry brows ("음험해").
        // Illustration look instead: a thin, nearly level lid with a
        // gentle downward bow, a round half-oval iris under it in warm
        // brown, and a clear highlight. Annoyed-cute, not villain.
        // Cat eyes per the 3D illustration design: BIG, round, sparkling
        // brown eyes — never half-lidded/sinister ("게슴츠레"). Warm iris
        // gradient, dark pupil, two highlights, and only a soft thin upper
        // lid line. Pressed = happy closed arcs; pulled = even bigger.
        const eyeY = cy - rx * 0.3;
        const catEye = "#4a3226";
        ctx.strokeStyle = catEye;
        ctx.fillStyle = catEye;
        if (deepPressP) {
          ctx.lineWidth = Math.max(3, rx * 0.022);
          ctx.beginPath();
          for (const side of [-1, 1]) {
            const ex = cx + side * rx * 0.27;
            ctx.moveTo(ex - rx * 0.085, eyeY + rx * 0.02);
            ctx.quadraticCurveTo(ex, eyeY - rx * 0.055, ex + rx * 0.085, eyeY + rx * 0.02);
          }
          ctx.stroke();
        } else {
          const eyeRx = rx * (strongPullP ? 0.1 : pullingP ? 0.095 : 0.09);
          const eyeRy = rx * (strongPullP ? 0.126 : pullingP ? 0.118 : 0.11) * (lightPressP ? 0.92 : 1);
          for (const side of [-1, 1]) {
            const ex = cx + side * rx * 0.27;
            const iris = ctx.createRadialGradient(ex, eyeY - eyeRy * 0.25, eyeRx * 0.1, ex, eyeY, eyeRy);
            iris.addColorStop(0, "#a06a42");
            iris.addColorStop(0.55, "#6f452b");
            iris.addColorStop(1, "#3d2718");
            ctx.fillStyle = iris;
            ctx.beginPath();
            ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
            ctx.fill();
            // Pupil + sparkle highlights.
            ctx.fillStyle = "#241610";
            ctx.beginPath();
            ctx.ellipse(ex, eyeY + eyeRy * 0.08, eyeRx * 0.52, eyeRy * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.95)";
            ctx.beginPath();
            ctx.arc(ex - eyeRx * 0.32, eyeY - eyeRy * 0.38, eyeRx * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "rgba(255,255,255,0.75)";
            ctx.beginPath();
            ctx.arc(ex + eyeRx * 0.34, eyeY + eyeRy * 0.42, eyeRx * 0.16, 0, Math.PI * 2);
            ctx.fill();
            // Soft thin upper lid line, arcing over the eye (not a brow).
            ctx.strokeStyle = "rgba(74,50,38,0.85)";
            ctx.lineWidth = Math.max(2.5, rx * 0.014);
            ctx.beginPath();
            ctx.ellipse(ex, eyeY, eyeRx * 1.02, eyeRy * 1.02, 0, Math.PI * 1.08, Math.PI * 1.92);
            ctx.stroke();
          }
          ctx.fillStyle = catEye;
        }
        // Whiskers: three fine lines a side, fanning from the cheeks.
        ctx.strokeStyle = "rgba(150,125,115,0.42)";
        ctx.lineWidth = Math.max(1.4, rx * 0.006);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i += 1) {
            const startY = cy - rx * (0.17 - i * 0.045);
            const endY = cy - rx * (0.22 - i * 0.09);
            ctx.beginPath();
            ctx.moveTo(cx + side * rx * 0.3, startY);
            ctx.quadraticCurveTo(cx + side * rx * 0.46, (startY + endY) / 2 + rx * 0.012, cx + side * rx * 0.62, endY);
            ctx.stroke();
          }
        }
        // Tiny pink-brown nose and small "w" mouth.
        ctx.fillStyle = "#d98a94";
        ctx.beginPath();
        ctx.moveTo(cx - rx * 0.026, cy - rx * 0.165);
        ctx.quadraticCurveTo(cx, cy - rx * 0.185, cx + rx * 0.026, cy - rx * 0.165);
        ctx.quadraticCurveTo(cx, cy - rx * 0.13, cx - rx * 0.026, cy - rx * 0.165);
        ctx.fill();
        if (!hideMouth) {
          ctx.strokeStyle = this.palette.mouthColor;
          ctx.fillStyle = this.palette.mouthColor;
          ctx.lineWidth = Math.max(2.5, rx * 0.014);
          ctx.beginPath();
          if (strongPullP) {
            ctx.ellipse(cx, cy - rx * 0.07, rx * 0.032, rx * 0.045, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.moveTo(cx - rx * 0.062, cy - rx * 0.105);
            ctx.quadraticCurveTo(cx - rx * 0.032, cy - rx * 0.065, cx, cy - rx * 0.09);
            ctx.quadraticCurveTo(cx + rx * 0.032, cy - rx * 0.065, cx + rx * 0.062, cy - rx * 0.105);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      ctx.restore(); // balance the face-centering save above
      return;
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
      belly.addColorStop(0, "rgba(255,253,248,0.5)");
      belly.addColorStop(0.75, "rgba(255,250,240,0.28)");
      belly.addColorStop(1, "rgba(255,250,240,0)");
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(cx, cy + rx * 0.52, rx * 0.48, rx * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      // Diffuse blush, wider and softer than the generic dots.
      for (const side of [-1, 1]) {
        const bx = cx + side * rx * 0.44;
        const by = cy - rx * 0.3;
        const blush = ctx.createRadialGradient(bx, by, 0, bx, by, rx * 0.2);
        const strength = 0.44 + Math.min(0.22, pressMood * 0.16 + strain * 0.05);
        blush.addColorStop(0, `rgba(244,150,165,${strength})`);
        blush.addColorStop(1, "rgba(244,150,165,0)");
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx * 0.2, rx * 0.115, side * 0.1, 0, Math.PI * 2);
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
        ctx.ellipse(cx - rx * 0.29, eyeY, rx * 0.052, rx * tall, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + rx * 0.29, eyeY, rx * 0.052, rx * tall, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath();
        ctx.arc(cx - rx * 0.308, eyeY - rx * 0.028, rx * 0.016, 0, Math.PI * 2);
        ctx.arc(cx + rx * 0.272, eyeY - rx * 0.028, rx * 0.016, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Resting / pressed: closed happy arcs, tighter when squished.
        const half = deepPressB ? 0.082 : 0.095;
        const lift = deepPressB ? 0.08 : lightPressB ? 0.07 : 0.06;
        ctx.lineWidth = Math.max(3, rx * 0.026);
        ctx.beginPath();
        for (const side of [-1, 1]) {
          const ex = cx + side * rx * 0.29;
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

    if (this.palette.surfacePattern === "star") {
      // 승인 일러스트 시안 얼굴: 큰 동그란 눈, 넓은 미소,
      // 볼 홍조는 시안보다 작게(사용자 지시). 얼굴 전체를 위쪽으로 올려
      // 아래 두 다리 쪽에 여백이 남게 한다(사용자 지시).
      const lightPressS = pressMood > 0.18 && !activeStretch;
      const deepPressS = pressMood > 0.55 && !activeStretch;
      const pullingS = activeStretch && strain <= 0.72;
      const strongPullS = activeStretch && strain > 0.72;
      ctx.save();
      const eyeY = cy - rx * 0.09;
      // 작은 볼 홍조
      for (const side of [-1, 1]) {
        const bx = cx + side * rx * 0.43;
        const by = eyeY + rx * 0.045;
        const blush = ctx.createRadialGradient(bx, by, 0, bx, by, rx * 0.058);
        const strength = 0.78 + Math.min(0.15, pressMood * 0.12 + strain * 0.03);
        blush.addColorStop(0, `rgba(246,169,126,${strength})`);
        blush.addColorStop(1, "rgba(246,169,126,0)");
        ctx.fillStyle = blush;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx * 0.058, rx * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineCap = "round";
      ctx.strokeStyle = this.palette.eyeColor;
      ctx.fillStyle = this.palette.eyeColor;
      if (deepPressS) {
        ctx.lineWidth = Math.max(3, rx * 0.024);
        ctx.beginPath();
        for (const side of [-1, 1]) {
          const ex = cx + side * rx * 0.22;
          ctx.moveTo(ex - rx * 0.07, eyeY + rx * 0.015);
          ctx.quadraticCurveTo(ex, eyeY - rx * 0.06, ex + rx * 0.07, eyeY + rx * 0.015);
        }
        ctx.stroke();
      } else {
        const eyeR = rx * (strongPullS ? 0.07 : pullingS ? 0.066 : lightPressS ? 0.06 : 0.064);
        ctx.beginPath();
        ctx.ellipse(cx - rx * 0.24, eyeY, eyeR, eyeR * (pullingS || strongPullS ? 1.18 : 1.05), 0, 0, Math.PI * 2);
        ctx.ellipse(cx + rx * 0.24, eyeY, eyeR, eyeR * (pullingS || strongPullS ? 1.18 : 1.05), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!hideMouth) {
        ctx.strokeStyle = this.palette.mouthColor;
        ctx.fillStyle = this.palette.mouthColor;
        if (strongPullS) {
          ctx.beginPath();
          ctx.ellipse(cx, cy + rx * 0.1, rx * 0.045, rx * 0.062, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.lineWidth = Math.max(3, rx * 0.022);
          ctx.beginPath();
          ctx.arc(cx, cy + rx * 0.01, rx * 0.19, 0.35, Math.PI - 0.35);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.restore(); // balance the face-centering save above
      return;
    }
    const faceDy = (this.palette.faceOffsetY ?? 0) * rx;
    // 메론빵 정본은 볼 홍조가 넓고 진하다.
    const melonBlush = this.palette.surfacePattern === "melonBread";
    const blushAlpha = (melonBlush ? 0.42 : 0.2) + Math.min(0.2, pressMood * 0.16 + strain * 0.05);
    ctx.save();
    if (melonBlush) {
      for (const side of [-1, 1]) {
        const bx = cx + side * rx * 0.34;
        const by = cy + rx * 0.08 + faceDy;
        const grad = ctx.createRadialGradient(bx, by, 0, bx, by, rx * 0.17);
        grad.addColorStop(0, `rgba(244, 130, 110, ${blushAlpha})`);
        grad.addColorStop(1, "rgba(244, 130, 110, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx * 0.17, rx * 0.11, side * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.globalAlpha = blushAlpha;
      ctx.fillStyle = this.palette.blushColor;
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.31, cy + rx * 0.09 + faceDy, rx * 0.075, rx * 0.032, -0.12, 0, Math.PI * 2);
      ctx.ellipse(cx + rx * 0.31, cy + rx * 0.09 + faceDy, rx * 0.075, rx * 0.032, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Five shared interaction stages: idle, light press, deep press, pull,
    // and strong pull. Each personality keeps the familiar base face at idle.
    const eyeY = cy - rx * (this.palette.surfacePattern === "dog" ? 0.1 : 0.02) + faceDy;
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
    const happyArcEyes = () => {
      ctx.lineWidth = Math.max(3.5, rx * 0.024);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * rx * 0.19, eyeY + rx * 0.035, rx * 0.075, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
    };
    const happyArcSpecies = ["clock", "hotteok", "friedEgg", "gyoza"].includes(this.palette.surfacePattern ?? "")
      || this.palette.tongueOnPull === true || this.palette.happyArcEyes === true;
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

    if (happyArcSpecies && !deepPress && !pulling && !strongPull) {
      happyArcEyes();
    } else if (happyArcSpecies && (deepPress || pulling || strongPull)) {
      squeezedEyes();
    } else if (this.palette.surfacePattern === "dog" && (lightPress || deepPress || pulling || strongPull)) {
      flatBearEyes();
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
    if (faceDy) ctx.translate(0, faceDy);
    if (this.palette.surfacePattern === "dog") ctx.translate(0, rx * 0.075);
    if (this.palette.surfacePattern === "dog") ctx.translate(0, rx * 0.1);
    if (!hideMouth) {
      ctx.strokeStyle = this.palette.mouthColor;
      ctx.fillStyle = this.palette.mouthColor;
      ctx.lineWidth = Math.max(3, rx * 0.018);
      ctx.beginPath();
    if (expression === "excited" && strongPull) {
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
    } else if (this.palette.surfacePattern === "hotteok" && !lightPress && !deepPress && !pulling && !strongPull) {
      // 꿀호떡 정본의 활짝 웃는 입
      ctx.fillStyle = "#7a3b26";
      ctx.beginPath();
      ctx.arc(cx, cy + rx * 0.045, rx * 0.085, 0.15, Math.PI - 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f29a9b";
      ctx.beginPath();
      ctx.ellipse(cx, cy + rx * 0.105, rx * 0.045, rx * 0.026, 0, 0, Math.PI);
      ctx.fill();
    } else if (this.palette.tongueOnPull && expression === "gentle" && (pulling || strongPull || (!lightPress && !deepPress))) {
      // 메론빵 정본: 크게 벌린 웃는 입 안에 메롱 혀가 나와 있다.
      const mouthW = rx * (strongPull ? 0.13 : 0.115);
      const mouthTop = cy + rx * 0.055;
      const mouthDepth = rx * (strongPull ? 0.15 : 0.13);
      ctx.fillStyle = "#8a4a3a";
      ctx.beginPath();
      ctx.moveTo(cx - mouthW, mouthTop);
      ctx.quadraticCurveTo(cx, mouthTop + rx * 0.035, cx + mouthW, mouthTop);
      ctx.quadraticCurveTo(cx + mouthW * 0.8, mouthTop + mouthDepth, cx, mouthTop + mouthDepth * 1.05);
      ctx.quadraticCurveTo(cx - mouthW * 0.8, mouthTop + mouthDepth, cx - mouthW, mouthTop);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f29a9b";
      ctx.beginPath();
      ctx.ellipse(cx, mouthTop + mouthDepth * 0.78, mouthW * 0.62, mouthDepth * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(185, 91, 102, .5)";
      ctx.lineWidth = Math.max(2, rx * 0.01);
      ctx.beginPath(); ctx.moveTo(cx, mouthTop + mouthDepth * 0.52); ctx.lineTo(cx, mouthTop + mouthDepth * 1.02); ctx.stroke();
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
