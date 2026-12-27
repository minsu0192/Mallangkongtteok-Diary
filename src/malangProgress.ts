import { HIDDEN_SPECIES_ID, MALANG_SPECIES, type MalangSpeciesId } from "./malangSpecies";
import { safeStorageGet, safeStorageSet } from "./safeStorage";

// 해금 설계 (2026-12-19 튜토리얼 개편)
// - 신규 사용자는 가벼운 튜토리얼 미션으로 특징 있는 4종을 전부 얻고,
//   완료 보상으로 남은 일반 12종 중 1종을 골라 총 5종으로 시작한다.
// - 튜토리얼 4종은 짧은 등장 컷만 보여주고, 풀 해금 영상은 도감 다시보기로 본다.
//   보너스 선택 1종만 기존 해금 영상 풀버전을 보여준다.
// - 나머지 종은 종별 달성도(%)를 100까지 채우면 해금된다. 달성도는 달성도 탭에서만 본다.
// - 달성도는 (1) 놀아주기(활성 터치 시간), (2) 일일 미션, (3) 보상형 광고 부스트로 오른다.
// - 광고는 추가 혜택이다: 광고 없이도 미션+놀이만으로 해금 가능하고, 보상은 시청 완료 시에만 지급된다.
// - 광고 보상 1회 = 5분 미리체험 + 달성도 +50%. 해금되는 회차에는 체험 없이 해금된다.
// - 기존 사용자(전부 보유/시작 4종 보유)는 보유 상태가 그대로 유지되고 온보딩을 다시 보지 않는다.
// 스타터는 인스타 메인 3인방(감자·메론빵·야옹이)+복숭아. 비치볼은 달성도 해금 종으로 이동.
export const STARTER_CHOICES: MalangSpeciesId[] = ["potato", "saltBread", "donut", "peach"];
export const UNLOCK_ORDER: MalangSpeciesId[] = [
  "custard", "soap", "waterMochi", "cloud", "cottonCandy", "greenApple",
  "chocolateIceCream", "beachBall", "crystalBall", "rocket", "fullMoon", "clock"
];
// v2 시절 시작 4종. v2 마이그레이션에서만 쓴다 — 새 STARTER_CHOICES를 쓰면
// 기존 v2 사용자에게 야옹이(donut)가 공짜 지급되므로 옛 목록으로 고정한다.
const LEGACY_V2_STARTER_CHOICES: MalangSpeciesId[] = ["potato", "saltBread", "beachBall", "peach"];
const ALL_SPECIES: MalangSpeciesId[] = [...STARTER_CHOICES, ...UNLOCK_ORDER];
// 튜토리얼 4종: 각자 특징 동작이 뚜렷한 친구들 (구름 돌리기·비치볼 튕기기·감자 쭉쭉 늘리기·로켓 발사)
// 감자는 pullLimit이 가장 커서(1.35) 당겨 늘리는 손맛이 제일 잘 산다.
export const TUTORIAL_SPECIES: MalangSpeciesId[] = ["cloud", "beachBall", "potato", "rocket"];
export const TUTORIAL_BONUS_CHOICES: MalangSpeciesId[] = ALL_SPECIES.filter((id) => !TUTORIAL_SPECIES.includes(id));

// UI 투어 단계 수: 닫기 단계 없이 보관함→캐릭터→설정→배경→도감→별 모으기→미션→집중→진행 칩 = 9단계.
export const TUTORIAL_TOUR_STEPS = 9;
export type TutorialState = {
  step: number; // 0~3 진행 중, 4 보너스 선택 대기
  bonusSpeciesId: MalangSpeciesId | null;
  done: boolean;
  guideSeen?: boolean;
  replay?: boolean; // 설정에서 다시 보기 중 (보상 중복 지급 없음)
  tourStep?: number; // UI 투어 진행 단계 (0~TUTORIAL_TOUR_STEPS)
};
const TUTORIAL_KEY = "mallangkong:tutorial-v1";
export function loadTutorialState(owned: MalangSpeciesId[]): TutorialState {
  const stored = readJson<Partial<TutorialState>>(TUTORIAL_KEY);
  if (stored && typeof stored === "object") {
    const step = typeof stored.step === "number" && Number.isFinite(stored.step)
      ? Math.max(0, Math.min(TUTORIAL_SPECIES.length, Math.floor(stored.step)))
      : 0;
    const bonusSpeciesId = isMalangSpeciesId(stored.bonusSpeciesId) && TUTORIAL_BONUS_CHOICES.includes(stored.bonusSpeciesId)
      ? stored.bonusSpeciesId
      : null;
    const tourStep = typeof stored.tourStep === "number" && Number.isFinite(stored.tourStep)
      ? Math.max(0, Math.min(TUTORIAL_TOUR_STEPS, Math.floor(stored.tourStep)))
      : stored.guideSeen === true ? TUTORIAL_TOUR_STEPS : 0;
    return { step, bonusSpeciesId, done: stored.done === true, guideSeen: stored.guideSeen === true, replay: stored.replay === true, tourStep };
  }
  // 기존 사용자(보유 종 있음)는 튜토리얼을 강제하지 않고 소급 보상도 주지 않는다.
  const initial: TutorialState = owned.length > 0
    ? { step: TUTORIAL_SPECIES.length, bonusSpeciesId: null, done: true, guideSeen: true, tourStep: TUTORIAL_TOUR_STEPS }
    : { step: 0, bonusSpeciesId: null, done: false, guideSeen: false, tourStep: 0 };
  saveTutorialState(initial);
  return initial;
}
export function saveTutorialState(state: TutorialState): void { writeJson(TUTORIAL_KEY, state); }

// 밸런스 (출시 후 조정 대상)
// 놀아주기: 활성 터치 10초당 +1% (분당 6%). 순수 놀이만으로는 약 17분.
export const PLAY_MS_PER_PERCENT = 10_000;
// 광고 보상: 1회 = 5분 체험 + 달성도 +50% (2회면 해금, 해금 회차는 체험 없음).
// 종별 하루 최대 2회, 전체 하루 6회 상한으로 광고 과다 반복을 막는다. 체험도 이 상한에 묶인다.
export const AD_BOOST_PERCENT = 50;
export const AD_BOOST_DAILY_LIMIT = 2;
export const AD_BOOST_GLOBAL_DAILY_LIMIT = 6;
// 일일 미션: 오늘 놀아준 시간 기준. 전부 깨면 하루 +60%.
export type MissionDefinition = { id: string; title: string; goalPlayMs: number; rewardPercent: number };
export const DAILY_MISSIONS: MissionDefinition[] = [
  { id: "play-1m", title: "오늘 1분 놀아주기", goalPlayMs: 60_000, rewardPercent: 15 },
  { id: "play-3m", title: "오늘 3분 놀아주기", goalPlayMs: 180_000, rewardPercent: 20 },
  { id: "play-5m", title: "오늘 5분 놀아주기", goalPlayMs: 300_000, rewardPercent: 25 }
];

export type RentalState = { speciesId: MalangSpeciesId; expiresAt: number } | null;
export type ProgressMap = Partial<Record<MalangSpeciesId, number>>;
export type DailyState = {
  date: string; // YYYY-MM-DD (로컬)
  playMs: number;
  claimedMissionIds: string[];
  adBoosts: Partial<Record<MalangSpeciesId, number>>;
  adTrials?: number;
  starPlayClaimed?: number; // 오늘 놀이 미션으로 받은 별사탕 수 (하루 최대 10개)
};

const OWNED_KEY = "mallangkong:owned-species";
const OWNED_BACKUP_KEY = "mallangkong:owned-species-backup";
const DAILY_BACKUP_KEY = "mallangkong:daily-missions-backup";
const PROGRESS_KEY = "mallangkong:species-progress";
const FOCUS_KEY = "mallangkong:focus-species";
const DAILY_KEY = "mallangkong:daily-missions";
const RENTAL_KEY = "mallangkong:rental";
const RENTAL_DURATION_MS = 5 * 60_000;
const OWNED_SCHEMA_KEY = "mallangkong:owned-schema-version";
const OWNED_SCHEMA_VERSION = "3";
// 이전 스키마(v2) 친밀도 키. 달성도 맵으로 마이그레이션할 때만 읽는다.
const LEGACY_AFFECTION_KEY = "mallangkong:affection";
const LEGACY_AFFECTION_TIER_MAX = 50;
// OWNED_KEY는 신규 사용자 첫 실행에서도 빈 목록으로 저장되므로 레거시 판정에
// 넣으면 안 된다. 스키마 키 저장만 실패한 신규 사용자가 다음 실행에서
// 전 종 지급으로 오판되는 것을 막는다.
const LEGACY_USAGE_KEYS = [LEGACY_AFFECTION_KEY]; // RENTAL_KEY는 현행 코드도 써서 레거시 판정에 넣으면 안 된다

function isMalangSpeciesId(value: unknown): value is MalangSpeciesId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MALANG_SPECIES, value);
}
function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const raw = safeStorageGet(key);
  if (!raw) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}
function writeJson(key: string, value: unknown) { safeStorageSet(key, JSON.stringify(value)); }
export function todayKey(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const clampPercent = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

// --- 보유 / 온보딩 ---
export function loadOwnedSpecies(): MalangSpeciesId[] {
  const stored = readJson<MalangSpeciesId[]>(OWNED_KEY);
  let validStored = Array.isArray(stored) ? [...new Set(stored.filter(isMalangSpeciesId))] : [];
  // 본 저장값이 깨졌는데(원본은 있는데 파싱 불가/배열 아님) 백업이 있으면
  // 빈 목록으로 온보딩을 다시 띄우며 전 종을 잃지 않게 백업으로 복구한다.
  if (!Array.isArray(stored) && safeStorageGet(OWNED_KEY) !== null) {
    const backup = readJson<MalangSpeciesId[]>(OWNED_BACKUP_KEY);
    if (Array.isArray(backup)) {
      validStored = [...new Set(backup.filter(isMalangSpeciesId))];
      writeJson(OWNED_KEY, validStored);
    }
  }
  const backupOwned = readJson<MalangSpeciesId[]>(OWNED_BACKUP_KEY);
  if (Array.isArray(backupOwned)) validStored = [...new Set([...validStored, ...backupOwned.filter(isMalangSpeciesId)])];
  const schema = safeStorageGet(OWNED_SCHEMA_KEY);
  if (schema === OWNED_SCHEMA_VERSION) return validStored; // 비어 있으면 온보딩 선택 대기 상태
  if (schema && Number(schema) > Number(OWNED_SCHEMA_VERSION)) return validStored; // 미래 스키마는 덮어쓰지 않는다
  if (schema === "2") {
    // v2 사용자: 보유 목록 그대로 유지 (시작 4종 보장 포함), 온보딩 없음
    const migrated = [...new Set([...LEGACY_V2_STARTER_CHOICES, ...validStored])];
    saveOwnedSpecies(migrated);
    safeStorageSet(OWNED_SCHEMA_KEY, OWNED_SCHEMA_VERSION);
    return migrated;
  }
  // 스키마 키만 사라진 경우 보유 목록을 전 종으로 부풀리면 안 된다.
  // 전부 보유로 인정하는 건 수익화 이전 사용 흔적(친밀도/체험 키)이 있을 때뿐이고,
  // 보유 목록만 있으면 그 목록을 그대로 지킨다. 진짜 신규는 빈 목록이다.
  const isLegacyUser = LEGACY_USAGE_KEYS.some((key) => safeStorageGet(key) !== null);
  const migrated = isLegacyUser ? [...ALL_SPECIES] : validStored;
  saveOwnedSpecies(migrated);
  safeStorageSet(OWNED_SCHEMA_KEY, OWNED_SCHEMA_VERSION);
  return migrated;
}
export function saveOwnedSpecies(list: MalangSpeciesId[]): void {
  writeJson(OWNED_KEY, list);
  writeJson(OWNED_BACKUP_KEY, list);
  safeStorageSet(OWNED_SCHEMA_KEY, OWNED_SCHEMA_VERSION);
}
export function needsStarterChoice(owned: MalangSpeciesId[]): boolean { return owned.length === 0; }
export function chooseStarter(speciesId: MalangSpeciesId): MalangSpeciesId[] {
  const owned = [speciesId];
  saveOwnedSpecies(owned);
  safeStorageSet(OWNED_SCHEMA_KEY, OWNED_SCHEMA_VERSION);
  return owned;
}

// --- 종별 달성도 ---
export function loadProgressMap(owned: MalangSpeciesId[]): ProgressMap {
  const stored = readJson<ProgressMap>(PROGRESS_KEY);
  if (stored && typeof stored === "object") {
    const map: ProgressMap = {};
    for (const [id, value] of Object.entries(stored)) {
      if (isMalangSpeciesId(id) && id !== HIDDEN_SPECIES_ID && typeof value === "number" && Number.isFinite(value) && !owned.includes(id)) {
        map[id] = clampPercent(value);
      }
    }
    return map;
  }
  // v2 친밀도 마이그레이션: 당시 해금 목표 종에 진행률을 그대로 옮긴다
  const legacy = readJson<{ progress?: unknown }>(LEGACY_AFFECTION_KEY);
  const target = getNextUnlockTarget(owned);
  if (target && legacy && typeof legacy.progress === "number") {
    const map: ProgressMap = { [target]: clampPercent((legacy.progress / LEGACY_AFFECTION_TIER_MAX) * 100) };
    saveProgressMap(map);
    try { window.localStorage.removeItem(LEGACY_AFFECTION_KEY); } catch {}
    return map;
  }
  return {};
}
export function saveProgressMap(map: ProgressMap): void { writeJson(PROGRESS_KEY, map); }

// 저장 정합성 복구: 달성도 100%인데 미보유인 종은 해금된 것으로 확정한다.
// (레거시 친밀도 100% 마이그레이션, 해금 저장 도중 종료된 경우)
export function recoverCompletedProgress(
  owned: MalangSpeciesId[],
  map: ProgressMap
): { owned: MalangSpeciesId[]; map: ProgressMap; recovered: MalangSpeciesId[] } {
  const recovered = (Object.entries(map) as [MalangSpeciesId, number][])
    .filter(([id, value]) => id !== HIDDEN_SPECIES_ID && !owned.includes(id) && value >= 100)
    .map(([id]) => id);
  if (recovered.length === 0) return { owned, map, recovered };
  const nextOwned = [...owned, ...recovered];
  const nextMap = { ...map };
  for (const id of recovered) delete nextMap[id];
  // 보유를 먼저 저장한다. 사이에서 종료돼도 loadProgressMap이 보유 종을 걸러낸다.
  saveOwnedSpecies(nextOwned);
  saveProgressMap(nextMap);
  return { owned: nextOwned, map: nextMap, recovered };
}

// 놀이 달성도 1% 미만 누적분(종별). 정수 %만 달성도 맵에 반영하고 나머지는
// 여기에 남겨, 집중 종을 바꾸거나 앱을 껐다 켜도 잃지 않는다.
const PLAY_PERCENT_CARRY_KEY = "mallangkong:play-percent-carry";
export function loadPlayPercentCarry(): Partial<Record<MalangSpeciesId, number>> {
  const stored = readJson<Record<string, unknown>>(PLAY_PERCENT_CARRY_KEY);
  if (!stored || typeof stored !== "object") return {};
  const carry: Partial<Record<MalangSpeciesId, number>> = {};
  for (const [id, value] of Object.entries(stored)) {
    if (isMalangSpeciesId(id) && id !== HIDDEN_SPECIES_ID && typeof value === "number" && Number.isFinite(value) && value > 0) {
      carry[id] = value % 1;
    }
  }
  return carry;
}
export function savePlayPercentCarry(carry: Partial<Record<MalangSpeciesId, number>>): void {
  writeJson(PLAY_PERCENT_CARRY_KEY, carry);
}

// 해금 순서: 고르지 않은 시작 후보 먼저, 그다음 UNLOCK_ORDER
export function getUnlockQueue(owned: MalangSpeciesId[]): MalangSpeciesId[] {
  return ALL_SPECIES.filter((id) => !owned.includes(id));
}
export function getNextUnlockTarget(owned: MalangSpeciesId[]): MalangSpeciesId | null {
  return getUnlockQueue(owned)[0] ?? null;
}
export function loadFocusSpecies(owned: MalangSpeciesId[]): MalangSpeciesId | null {
  const stored = safeStorageGet(FOCUS_KEY);
  // 히든 별말랑이는 달성도 포커스 대상이 아니다 (별사탕 100개로만 해금).
  if (isMalangSpeciesId(stored) && stored !== HIDDEN_SPECIES_ID && !owned.includes(stored)) return stored;
  return getNextUnlockTarget(owned);
}
export function saveFocusSpecies(speciesId: MalangSpeciesId | null): void {
  if (speciesId) safeStorageSet(FOCUS_KEY, speciesId);
}

// 달성도 가산. 100 도달 시 해금 대상을 반환하고 맵에서 제거한다.
export function addProgress(
  owned: MalangSpeciesId[],
  map: ProgressMap,
  speciesId: MalangSpeciesId,
  percent: number
): { map: ProgressMap; unlocked: MalangSpeciesId | null } {
  if (speciesId === HIDDEN_SPECIES_ID || owned.includes(speciesId) || percent <= 0) return { map, unlocked: null };
  const next = clampPercent((map[speciesId] ?? 0) + percent);
  const nextMap = { ...map };
  if (next >= 100) {
    delete nextMap[speciesId];
    return { map: nextMap, unlocked: speciesId };
  }
  nextMap[speciesId] = next;
  return { map: nextMap, unlocked: null };
}

// --- 일일 미션 / 광고 부스트 카운터 ---
export function loadDailyState(now = new Date()): DailyState {
  let stored = readJson<DailyState>(DAILY_KEY);
  const today = todayKey(now);
  // 오늘 저장값이 깨졌으면 백업으로 복구한다. 그냥 초기화하면 광고 상한과
  // 미션 보상이 같은 날 다시 열려 버린다.
  if ((!stored || typeof stored !== "object") && safeStorageGet(DAILY_KEY) !== null) {
    const backup = readJson<DailyState>(DAILY_BACKUP_KEY);
    if (backup && typeof backup === "object" && backup.date === today) stored = backup;
  }
  const dailyBackup = readJson<DailyState>(DAILY_BACKUP_KEY);
  if (stored && stored.date === today && dailyBackup && dailyBackup.date === today) {
    stored = { ...dailyBackup, ...stored,
      playMs: Math.max(stored.playMs ?? 0, dailyBackup.playMs ?? 0),
      claimedMissionIds: [...new Set([...(Array.isArray(dailyBackup.claimedMissionIds) ? dailyBackup.claimedMissionIds : []), ...(Array.isArray(stored.claimedMissionIds) ? stored.claimedMissionIds : [])])],
      adBoosts: Object.fromEntries([...new Set([...Object.keys(dailyBackup.adBoosts ?? {}), ...Object.keys(stored.adBoosts ?? {})])].map((id) => [id, Math.max(dailyBackup.adBoosts?.[id as MalangSpeciesId] ?? 0, stored!.adBoosts?.[id as MalangSpeciesId] ?? 0)])),
      adTrials: Math.max(stored.adTrials ?? 0, dailyBackup.adTrials ?? 0),
      starPlayClaimed: Math.max(stored.starPlayClaimed ?? 0, dailyBackup.starPlayClaimed ?? 0) };
  }
  if (!stored || stored.date !== today) {
    return { date: today, playMs: 0, claimedMissionIds: [], adBoosts: {}, adTrials: 0, starPlayClaimed: 0 };
  }
  return {
    date: today,
    playMs: typeof stored.playMs === "number" && Number.isFinite(stored.playMs) ? Math.max(0, stored.playMs) : 0,
    claimedMissionIds: Array.isArray(stored.claimedMissionIds) ? [...new Set(stored.claimedMissionIds.filter((v) => DAILY_MISSIONS.some((m) => m.id === v)))] : [],
    adBoosts: stored.adBoosts && typeof stored.adBoosts === "object"
      ? Object.fromEntries(Object.entries(stored.adBoosts).filter(([id, v]) => isMalangSpeciesId(id) && typeof v === "number" && Number.isFinite(v) && v >= 0).map(([id, v]) => [id, Math.min(AD_BOOST_DAILY_LIMIT, Math.floor(v as number))]))
      : {},
    adTrials: typeof stored.adTrials === "number" && Number.isFinite(stored.adTrials) ? Math.max(0, Math.min(AD_BOOST_GLOBAL_DAILY_LIMIT, Math.floor(stored.adTrials))) : 0,
    starPlayClaimed: typeof stored.starPlayClaimed === "number" && Number.isFinite(stored.starPlayClaimed) ? Math.max(0, Math.min(10, Math.floor(stored.starPlayClaimed))) : 0
  };
}
export function saveDailyState(state: DailyState): void {
  writeJson(DAILY_KEY, state);
  writeJson(DAILY_BACKUP_KEY, state);
}
export function adBoostsUsedToday(daily: DailyState, speciesId: MalangSpeciesId): number {
  return daily.adBoosts[speciesId] ?? 0;
}
export function canAdBoost(daily: DailyState, speciesId: MalangSpeciesId): boolean {
  const globalUsed = Object.values(daily.adBoosts).reduce((sum, v) => sum + (v ?? 0), 0);
  return adBoostsUsedToday(daily, speciesId) < AD_BOOST_DAILY_LIMIT && globalUsed < AD_BOOST_GLOBAL_DAILY_LIMIT;
}
// --- 광고 5분 미리체험 (광고 보상과 함께 지급, 해금 회차 제외) ---
export function loadRental(): RentalState {
  const stored = readJson<{ speciesId?: unknown; expiresAt?: unknown }>(RENTAL_KEY);
  if (!stored || !isMalangSpeciesId(stored.speciesId) || stored.speciesId === HIDDEN_SPECIES_ID || typeof stored.expiresAt !== "number" || !Number.isFinite(stored.expiresAt)) {
    if (stored) saveRental(null);
    return null;
  }
  return { speciesId: stored.speciesId, expiresAt: Math.min(stored.expiresAt, Date.now() + RENTAL_DURATION_MS) };
}
export function saveRental(state: RentalState): void { writeJson(RENTAL_KEY, state); }
export function startRental(speciesId: MalangSpeciesId, now = Date.now()): RentalState {
  const state: RentalState = { speciesId, expiresAt: now + RENTAL_DURATION_MS };
  saveRental(state);
  return state;
}
export function getActiveRental(now = Date.now()): RentalState {
  const stored = loadRental();
  if (!stored) return null;
  if (stored.expiresAt <= now) { saveRental(null); return null; }
  return stored;
}
