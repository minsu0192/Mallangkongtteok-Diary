import type { MalangSoftBody3DProfile } from "./MalangSoftBody3DProfile";

/**
 * ../softbody/malangProfilePresets.ts의 6개 프리셋을 3D로 이식한 것.
 *
 * stiffness/damping/restoreSpeed/jiggleStrength/squashAmount/bounce/surfaceSoftness/
 * volumePreservation/weight는 무차원 비율이라 2D 값을 그대로 복사했다.
 *
 * pressRadius/maxDeformation은 2D 앱(App.tsx)의 기준 치수인 rx=285px, ry=rx*0.8=228px 대비
 * 비율로 재환산했다: pressRadiusRatio = pressRadius / 285, maxDeformationRatio = maxDeformation
 * / min(rx, ry)(=228). 사용하는 쪽에서 실제 blobRadius를 곱해 절대 거리로 되돌린다.
 */

/** 둔탁하고 무거움. 잘 안 눌리고, 눌려도 거의 안 출렁이며 천천히 복원된다. */
const potato: MalangSoftBody3DProfile = {
  stiffness: 90,
  damping: 14,
  pressRadiusRatio: 120 / 285,
  pressStrength: 70,
  restoreSpeed: 0.6,
  jiggleStrength: 0.15,
  squashAmount: 0.25,
  bounce: 0.05,
  surfaceSoftness: 0.25,
  volumePreservation: 0.5,
  weight: 2.2,
  maxDeformationRatio: 50 / 228
};

/** 감자보다 탄성이 조금 더 있음. 길쭉한 실루엣의 끝부분도 자연스럽게 따라 휜다. */
const sweetPotato: MalangSoftBody3DProfile = {
  stiffness: 55,
  damping: 9,
  pressRadiusRatio: 120 / 285,
  pressStrength: 75,
  restoreSpeed: 1,
  jiggleStrength: 0.4,
  squashAmount: 0.5,
  bounce: 0.12,
  surfaceSoftness: 0.4,
  volumePreservation: 0.45,
  weight: 1.4,
  maxDeformationRatio: 65 / 228
};

/** 가장 잘 눌리고 복원이 느림. 눌린 부위가 넓고 깊게 따라 들어가는 쫀득한 느낌. */
const riceCake: MalangSoftBody3DProfile = {
  stiffness: 22,
  damping: 16,
  pressRadiusRatio: 135 / 285,
  pressStrength: 80,
  restoreSpeed: 0.4,
  jiggleStrength: 0.15,
  squashAmount: 1.2,
  bounce: 0.02,
  surfaceSoftness: 0.85,
  volumePreservation: 0.55,
  weight: 1.6,
  maxDeformationRatio: 90 / 228
};

/** 감쇠가 낮고 출렁임이 큼. 복원하며 여러 번 크게 흔들리고 바닥에서 잘 튕긴다. */
const jelly: MalangSoftBody3DProfile = {
  stiffness: 60,
  damping: 3,
  pressRadiusRatio: 115 / 285,
  pressStrength: 75,
  restoreSpeed: 2.2,
  jiggleStrength: 1.8,
  squashAmount: 0.6,
  bounce: 0.55,
  surfaceSoftness: 0.4,
  volumePreservation: 0.4,
  weight: 0.8,
  maxDeformationRatio: 70 / 228
};

/** 표면만 귀엽게 눌리고 전체 실루엣(캐릭터 얼굴/몸 형태)은 거의 유지됨. */
const character: MalangSoftBody3DProfile = {
  stiffness: 100,
  damping: 10,
  pressRadiusRatio: 95 / 285,
  pressStrength: 60,
  restoreSpeed: 1.8,
  jiggleStrength: 0.5,
  squashAmount: 0.3,
  bounce: 0.15,
  surfaceSoftness: 0.3,
  volumePreservation: 0.9,
  weight: 1.2,
  maxDeformationRatio: 28 / 228
};

/** 촉촉하고 폭신한 반죽 느낌. 깊게 눌리지만 출렁임 없이 천천히 제자리로 돌아오고,
 * 많이 안 늘어난다(당김 한계가 감자보다도 짧음) — 결이 부들부들 끊어질 듯한 느낌. */
const saltBread: MalangSoftBody3DProfile = {
  stiffness: 32,
  damping: 19,
  pressRadiusRatio: 130 / 285,
  pressStrength: 72,
  restoreSpeed: 0.5,
  jiggleStrength: 0.18,
  squashAmount: 0.75,
  bounce: 0.05,
  surfaceSoftness: 0.7,
  volumePreservation: 0.5,
  weight: 1.1,
  maxDeformationRatio: 50 / 228
};

const beachBall: MalangSoftBody3DProfile = {
  stiffness: 115, damping: 7, pressRadiusRatio: 105 / 285, pressStrength: 56,
  restoreSpeed: 3.55, jiggleStrength: 1.18, squashAmount: 0.1, bounce: 0.99,
  surfaceSoftness: 0.08, volumePreservation: 0.985, weight: 0.34, maxDeformationRatio: 22 / 228
};

const peach: MalangSoftBody3DProfile = {
  stiffness: 30, damping: 16, pressRadiusRatio: 138 / 285, pressStrength: 76,
  restoreSpeed: 0.58, jiggleStrength: 0.28, squashAmount: 0.82, bounce: 0.06,
  surfaceSoftness: 0.78, volumePreservation: 0.58, weight: 1.15, maxDeformationRatio: 78 / 228
};

/** 흰자는 부드럽게 눌리되 손을 떼면 반숙 노른자처럼 재빨리 오므라든다. */
const friedEgg: MalangSoftBody3DProfile = {
  ...riceCake,
  stiffness: 38, damping: 15, restoreSpeed: 1.35, jiggleStrength: 0.2,
  surfaceSoftness: 0.76, volumePreservation: 0.68, weight: 1.28
};

/** 꿀호떡의 쫀득한 눌림은 유지하되 손을 놓으면 갓 구운 반죽처럼 재빨리 오므라든다. */
const hotteok: MalangSoftBody3DProfile = {
  ...riceCake,
  stiffness: 48, damping: 14, restoreSpeed: 2.8, jiggleStrength: 0.2,
  surfaceSoftness: 0.78, volumePreservation: 0.7, weight: 1.3
};

/** 곰의 포근한 깊이는 유지하면서 눌린 얼굴과 몸이 조금 더 빨리 돌아온다. */
const bear: MalangSoftBody3DProfile = {
  ...riceCake,
  stiffness: 34, damping: 14, restoreSpeed: 1.35, jiggleStrength: 0.18,
  volumePreservation: 0.62, weight: 1.42
};

/** 말랑콩 방의 기본 촉감. 저항(stiffness*restoreSpeed)은 확실히 높여 얕게 눌리게 하고,
 * 무게(weight)와 감쇠(damping)는 별도로 높여 반응을 느리고 출렁임 없이 묵직하게 만든다. */
const standard: MalangSoftBody3DProfile = {
  stiffness: 72,
  damping: 13,
  pressRadiusRatio: 148 / 285,
  pressStrength: 78,
  restoreSpeed: 1.05,
  jiggleStrength: 0.7,
  squashAmount: 0.3,
  bounce: 0.08,
  surfaceSoftness: 0.42,
  volumePreservation: 0.84,
  weight: 2.0,
  maxDeformationRatio: 74 / 228
};

export const MALANG_3D_PROFILE_PRESETS = {
  standard,
  potato,
  sweetPotato,
  riceCake,
  jelly,
  character,
  saltBread,
  beachBall,
  peach,
  friedEgg,
  hotteok,
  bear
} as const;

export type Malang3DProfilePresetId = keyof typeof MALANG_3D_PROFILE_PRESETS;

export const DEFAULT_MALANG_3D_PROFILE = MALANG_3D_PROFILE_PRESETS.standard;
