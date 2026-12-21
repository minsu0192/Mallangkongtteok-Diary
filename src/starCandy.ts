import { safeStorageGet, safeStorageSet } from "./safeStorage";
import { todayKey } from "./malangProgress";

// 별 모으기 (2026-12-18 사용자 요청으로 업적·칭호·말랑 기록판 제거)
// 세계관 연결: 콩떡마을에서 셋이 함께 모으는 별사탕 병을 앱에서도 모은다.
// - 별사탕은 화폐가 아니다. 쓰거나 먹지 않고 병에 쌓기만 한다 (세계관 바이블 규칙).
// - 획득 밸런스: 친구 해금 +5개(스타터 포함 16종 = 80개), 일일 미션 +1개씩(3개),
//   출석 도장 +1개, 광고 미리보기 +1개씩(하루 최대 6개),
//   놀이 미션 2분마다 +1개(하루 최대 10개).
//   전부 모으면 하루에도 80+3+1+6+10 = 100개를 채울 수 있다.
// - 별사탕 누적 100개 = 소원이 이뤄지는 날. 시즌1 최종 보상인 히든 별말랑이가
//   찾아온다. 광고만으로는 100개를 채울 수 없고, 별말랑이 자체는 광고 체험·
//   부스트 대상이 아니다.
// - 출석 도장은 끊겨도 사라지지 않는다(힐링 앱이라 벌칙형 스트릭을 만들지 않는다).

export const STAR_PER_MISSION = 1;
export const STAR_PER_UNLOCK = 5;
export const STAR_PER_ATTENDANCE = 1;
export const STAR_PER_AD_PREVIEW = 1;
export const STAR_PLAY_MISSION_INTERVAL_MS = 2 * 60_000;
export const STAR_PLAY_MISSION_DAILY_MAX = 10;
export const STAMP_BOARD_SIZE = 7;
export const SEASON_STAMP_GOAL = 5;
export const STAR_HIDDEN_GOAL = 100;
// 별 밸런스 버전. 2부터 해금 +5개 기준을 소급 적용한다.
const STAR_BALANCE_VERSION = 2;

export type StarCandyState = {
  totalCandies: number; // 누적 총량 (소원 100개 해금 기준)
  totalMissions: number;
  totalUnlocks: number; // 스타터 이후 해금한 종 수
  totalPlayMs: number;
  visitDays: number;
  lastVisitDate: string | null;
  streakDays: number; // 연속 방문일 (끊기면 1부터, 도장은 유지)
  bestStreakDays: number;
  stampsInBoard: number; // 현재 도장판 0~6
  stampBoardsCompleted: number;
  lastStampDate: string | null;
  seasonKey: string | null; // 예: 2026-winter
  seasonStamps: number;
  balanceVersion: number;
};

const STAR_KEY = "mallangkong:star-candy";
const STAR_BACKUP_KEY = "mallangkong:star-candy-backup";
// 마지막 출석 도장 수령일만 따로 보관한다. 데이터 초기화로 별사탕 기록이
// 지워져도 같은 날 도장을 다시 받아 별사탕을 재수령하지 못하게 하기 위함이며,
// 초기화 시 이 키는 유지한다(App의 초기화 keep 목록).
export const LAST_STAMP_DATE_KEY = "mallangkong:last-stamp-date";

function emptyState(): StarCandyState {
  return {
    totalCandies: 0,
    totalMissions: 0,
    totalUnlocks: 0,
    totalPlayMs: 0,
    visitDays: 0,
    lastVisitDate: null,
    streakDays: 0,
    bestStreakDays: 0,
    stampsInBoard: 0,
    stampBoardsCompleted: 0,
    lastStampDate: null,
    seasonKey: null,
    seasonStamps: 0,
    balanceVersion: STAR_BALANCE_VERSION
  };
}

// 첫 로드 시 기존 사용자에게 소급 지급: 이미 함께한 친구 수만큼 해금 보상을 인정한다.
// (히든 별말랑이는 제외하고 보이는 16종까지만 센다.)
export function loadStarCandyState(ownedCount: number): StarCandyState {
  const visibleOwned = Math.min(Math.max(0, ownedCount), 16);
  const raw = safeStorageGet(STAR_KEY);
  if (!raw) {
    const initial: StarCandyState = {
      ...emptyState(),
      totalCandies: visibleOwned * STAR_PER_UNLOCK,
      totalUnlocks: Math.max(0, visibleOwned - 1)
    };
    saveStarCandyState(initial);
    return initial;
  }
  try {
    let parsed = JSON.parse(raw) as Partial<StarCandyState>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.totalCandies !== "number") {
      const backupRaw = safeStorageGet(STAR_BACKUP_KEY);
      const backup = backupRaw ? JSON.parse(backupRaw) as Partial<StarCandyState> : null;
      if (backup && typeof backup === "object" && typeof backup.totalCandies === "number") parsed = backup;
    }
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
    const state: StarCandyState = {
      totalCandies: num(parsed.totalCandies),
      totalMissions: num(parsed.totalMissions),
      totalUnlocks: num(parsed.totalUnlocks),
      totalPlayMs: num(parsed.totalPlayMs),
      visitDays: num(parsed.visitDays),
      lastVisitDate: typeof parsed.lastVisitDate === "string" ? parsed.lastVisitDate : null,
      streakDays: num(parsed.streakDays),
      bestStreakDays: num(parsed.bestStreakDays),
      stampsInBoard: Math.min(STAMP_BOARD_SIZE - 1, num(parsed.stampsInBoard)),
      stampBoardsCompleted: num(parsed.stampBoardsCompleted),
      lastStampDate: typeof parsed.lastStampDate === "string" ? parsed.lastStampDate : null,
      seasonKey: typeof parsed.seasonKey === "string" ? parsed.seasonKey : null,
      seasonStamps: num(parsed.seasonStamps),
      balanceVersion: num(parsed.balanceVersion)
    };
    if (state.balanceVersion < STAR_BALANCE_VERSION) {
      // 옛 밸런스(해금 +2개, 스타터 보상 없음)에서 새 밸런스(해금 +5개,
      // 스타터 포함)로 올린 만큼만 한 번 소급 지급한다.
      const unlocks = Math.min(state.totalUnlocks, 15);
      const delta = unlocks * (STAR_PER_UNLOCK - 2) + (visibleOwned > 0 ? STAR_PER_UNLOCK : 0);
      state.totalCandies += delta;
      state.balanceVersion = STAR_BALANCE_VERSION;
      saveStarCandyState(state);
    }
    // 해금 보상은 누적값에 이미 들어 있어야 한다. 일부 필드만 깨져
    // totalCandies가 0으로 떨어져도 보유 친구 기준 아래로는 내려가지 않게 한다.
    // (옛 밸런스 소급 지급 뒤에 적용해야 이중 지급이 안 된다.)
    if (state.totalCandies < visibleOwned * STAR_PER_UNLOCK) {
      state.totalCandies = visibleOwned * STAR_PER_UNLOCK;
      saveStarCandyState(state);
    }
    return state;
  } catch {
    const backupRaw = safeStorageGet(STAR_BACKUP_KEY);
    if (backupRaw && backupRaw !== raw) {
      try {
        const backup = JSON.parse(backupRaw) as Partial<StarCandyState>;
        if (backup && typeof backup.totalCandies === "number" && Number.isFinite(backup.totalCandies)) {
          safeStorageSet(STAR_KEY, backupRaw);
          return loadStarCandyState(ownedCount);
        }
      } catch { /* 백업도 깨졌으면 아래 소급 복구로 간다 */ }
    }
    // 저장본이 깨졌으면 보유 친구 기준 소급값으로 복구한다 (0으로 리셋 방지).
    const recovered: StarCandyState = {
      ...emptyState(),
      totalCandies: visibleOwned * STAR_PER_UNLOCK,
      totalUnlocks: Math.max(0, visibleOwned - 1)
    };
    saveStarCandyState(recovered);
    return recovered;
  }
}

export function saveStarCandyState(state: StarCandyState): void {
  const serialized = JSON.stringify(state);
  safeStorageSet(STAR_KEY, serialized);
  safeStorageSet(STAR_BACKUP_KEY, serialized);
}

// 방문일·연속 기록: 날짜가 바뀌었을 때만 올린다. 어제 왔으면 연속 +1, 아니면 1부터.
// 연속이 끊겨도 도장판·별사탕은 사라지지 않는다.
export function touchVisitDay(state: StarCandyState, now = new Date()): StarCandyState {
  const today = todayKey(now);
  if (state.lastVisitDate === today) return state;
  const yesterday = todayKey(new Date(now.getTime() - 86_400_000));
  const streakDays = state.lastVisitDate === yesterday ? state.streakDays + 1 : 1;
  return {
    ...state,
    lastVisitDate: today,
    visitDays: state.visitDays + 1,
    streakDays,
    bestStreakDays: Math.max(state.bestStreakDays, streakDays)
  };
}

// --- 출석 도장판 · 계절 도장 ---
export function seasonOf(now = new Date()): { key: string; label: string; stampLabel: string } {
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (month === 12 || month <= 2) return { key: `${month === 12 ? year : year - 1}-winter`, label: "겨울", stampLabel: "눈꽃 도장" };
  if (month <= 5) return { key: `${year}-spring`, label: "봄", stampLabel: "꽃잎 도장" };
  if (month <= 8) return { key: `${year}-summer`, label: "여름", stampLabel: "물방울 도장" };
  return { key: `${year}-autumn`, label: "가을", stampLabel: "단풍 도장" };
}

// 오늘의 행운 친구: 날짜마다 바뀌는 주목 종. 수집 게임의 "오늘은 얘" 후킹.
// 행운 친구와 놀면 달성도가 1.5배로 쌓인다(광고와 무관, 누구나 가능).
export function luckySpeciesIndex(now = new Date(), count = 16): number {
  const key = todayKey(now);
  let hash = 7;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 17 + key.charCodeAt(i)) >>> 0;
  return hash % count;
}
export const LUCKY_PLAY_MULTIPLIER = 1.5;

export type StampClaimResult = { state: StarCandyState; boardCompleted: boolean };

// 오늘 출석 도장 받기. 이미 받았으면 null. 도장을 받을 때마다 별사탕 1개를 넣는다.
// 계절이 바뀌면 계절 도장은 새 계절부터 다시 센다.
export function claimDailyStamp(state: StarCandyState, now = new Date()): StampClaimResult | null {
  const today = todayKey(now);
  if (state.lastStampDate === today || safeStorageGet(LAST_STAMP_DATE_KEY) === today) return null;
  safeStorageSet(LAST_STAMP_DATE_KEY, today);
  const season = seasonOf(now);
  const seasonStamps = (state.seasonKey === season.key ? state.seasonStamps : 0) + 1;
  const stamps = state.stampsInBoard + 1;
  const boardCompleted = stamps >= STAMP_BOARD_SIZE;
  return {
    boardCompleted,
    state: {
      ...state,
      lastStampDate: today,
      stampsInBoard: boardCompleted ? 0 : stamps,
      stampBoardsCompleted: state.stampBoardsCompleted + (boardCompleted ? 1 : 0),
      totalCandies: state.totalCandies + STAR_PER_ATTENDANCE,
      seasonKey: season.key,
      seasonStamps
    }
  };
}

export function canClaimStamp(state: StarCandyState, now = new Date()): boolean {
  const today = todayKey(now);
  return state.lastStampDate !== today && safeStorageGet(LAST_STAMP_DATE_KEY) !== today;
}
