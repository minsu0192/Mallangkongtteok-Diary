import type { MalangSoftBodyProfile } from "./MalangSoftBodyProfile";

/**
 * 촉감별 기본 프리셋. "potato/jelly" 같은 이름은 촉감의 성격(둔탁함 ↔ 탱글함 스펙트럼)을
 * 나타낼 뿐, 실제로는 어떤 malkong breed 아트에도 그대로 적용 가능한 범용 프로필이다.
 * 나중에 성격(personality)이나 breed별로 다른 프리셋을 끼우고 싶을 때 이 목록에서 골라 쓰면 된다.
 */

/** 둔탁하고 무거움. 잘 안 눌리고, 눌려도 거의 안 출렁이며 천천히 복원된다. */
const potato: MalangSoftBodyProfile = {
  stiffness: 90,
  damping: 14,
  pressRadius: 120,
  pressStrength: 70,
  restoreSpeed: 0.6,
  jiggleStrength: 0.15,
  squashAmount: 0.25,
  bounce: 0.05,
  surfaceSoftness: 0.25,
  volumePreservation: 0.5,
  weight: 2.2,
  maxDeformation: 50
};

/** 감자보다 탄성이 조금 더 있음. 길쭉한 실루엣의 끝부분도 자연스럽게 따라 휜다. */
const sweetPotato: MalangSoftBodyProfile = {
  stiffness: 55,
  damping: 9,
  pressRadius: 120,
  pressStrength: 75,
  restoreSpeed: 1,
  jiggleStrength: 0.4,
  squashAmount: 0.5,
  bounce: 0.12,
  surfaceSoftness: 0.4,
  volumePreservation: 0.45,
  weight: 1.4,
  maxDeformation: 65
};

/** 가장 잘 눌리고 복원이 느림. 눌린 부위가 넓고 깊게 따라 들어가는 쫀득한 느낌. */
const riceCake: MalangSoftBodyProfile = {
  stiffness: 22,
  damping: 16,
  pressRadius: 135,
  pressStrength: 80,
  restoreSpeed: 0.4,
  jiggleStrength: 0.15,
  squashAmount: 1.2,
  bounce: 0.02,
  surfaceSoftness: 0.85,
  volumePreservation: 0.55,
  weight: 1.6,
  maxDeformation: 90
};

/** 감쇠가 낮고 출렁임이 큼. 복원하며 여러 번 크게 흔들리고 바닥에서 잘 튕긴다. */
const jelly: MalangSoftBodyProfile = {
  stiffness: 60,
  damping: 3,
  pressRadius: 115,
  pressStrength: 75,
  restoreSpeed: 2.2,
  jiggleStrength: 1.8,
  squashAmount: 0.6,
  bounce: 0.55,
  surfaceSoftness: 0.4,
  volumePreservation: 0.4,
  weight: 0.8,
  maxDeformation: 70
};

/** 표면만 귀엽게 눌리고 전체 실루엣(캐릭터 얼굴/몸 형태)은 거의 유지됨. */
const character: MalangSoftBodyProfile = {
  stiffness: 100,
  damping: 10,
  pressRadius: 95,
  pressStrength: 60,
  restoreSpeed: 1.8,
  jiggleStrength: 0.5,
  squashAmount: 0.3,
  bounce: 0.15,
  surfaceSoftness: 0.3,
  volumePreservation: 0.9,
  weight: 1.2,
  maxDeformation: 28
};

/** 말랑콩 방의 기본 촉감. 저항(stiffness*restoreSpeed)은 확실히 높여 얕게 눌리게 하고,
 * 무게(weight)와 감쇠(damping)는 별도로 높여 반응을 느리고 출렁임 없이 묵직하게 만든다. */
const standard: MalangSoftBodyProfile = {
  stiffness: 130,
  damping: 26,
  pressRadius: 90,
  pressStrength: 55,
  restoreSpeed: 0.9,
  jiggleStrength: 0.12,
  squashAmount: 0.3,
  bounce: 0.06,
  surfaceSoftness: 0.15,
  volumePreservation: 0.5,
  weight: 2.8,
  maxDeformation: 30
};

export const MALANG_PROFILE_PRESETS = {
  standard,
  potato,
  sweetPotato,
  riceCake,
  jelly,
  character
} as const;

export type MalangProfilePresetId = keyof typeof MALANG_PROFILE_PRESETS;

export const DEFAULT_MALANG_PROFILE = MALANG_PROFILE_PRESETS.standard;
