import { safeStorageGet, safeStorageSet } from "./safeStorage";
import { todayKey } from "./malangProgress";

// 별사탕 수집 · 업적 칭호 · 말랑 기록판 (2026-12-16 사용자 요청)
// 세계관 연결: 인스타 콩떡마을에서 셋이 함께 모으는 별사탕 병을 앱에서도 모은다.
// - 별사탕은 화폐가 아니다. 쓰거나 먹지 않고 병에 쌓기만 한다 (세계관 바이블 규칙).
// - 획득: 일일 미션 완료 1개씩(하루 최대 3개), 새 콩떡이 해금 +2개, 출석 도장판(7개) 완성 +2개.
// - 계속할 이유(2026-12-16): 출석 도장판·연속 방문 기록·소원 병 완성 카드·계절 도장.
//   끊겨도 도장은 사라지지 않는다(힐링 앱이라 벌칙형 스트릭을 만들지 않는다).
// - 광고 체험 5분 자체로는 별사탕·달성도가 오르지 않는다. 체험 중 놀아준 시간은
//   그 친구의 달성도와 일일 미션에 그대로 쌓인다(광고 보상은 체험 접근권뿐).
// - 광고로는 별사탕을 주지 않는다. 기록판 위치가 광고 시청으로 오르면
//   보상형 광고 정책(추가 혜택)과 기록판 공정성이 함께 깨지기 때문이다.
// - 병 30개가 차면 "소원 병 완성" 후 새 병을 시작하되 누적 총량은 유지한다.
//   누적 총량이 칭호 등급과 로컬 기록판 위치의 기준이다.

export const STAR_JAR_CAPACITY = 30;
export const STAR_PER_MISSION = 1;
export const STAR_PER_UNLOCK = 2;
export const STAMP_BOARD_SIZE = 7;
export const STAR_PER_STAMP_BOARD = 2;
export const SEASON_STAMP_GOAL = 5;

export type StarCandyState = {
  totalCandies: number; // 누적 총량 (칭호·로컬 기록판 기준)
  totalMissions: number;
  totalUnlocks: number;
  totalPlayMs: number;
  visitDays: number;
  lastVisitDate: string | null;
  equippedTitleId: string | null;
  seenAchievementIds: string[]; // 토스트를 이미 보여준 업적
  streakDays: number; // 연속 방문일 (끊기면 1부터, 도장은 유지)
  bestStreakDays: number;
  stampsInBoard: number; // 현재 도장판 0~6
  stampBoardsCompleted: number;
  lastStampDate: string | null;
  seasonKey: string | null; // 예: 2026-winter
  seasonStamps: number;
};

const STAR_KEY = "mallangkong:star-candy";

function emptyState(): StarCandyState {
  return {
    totalCandies: 0,
    totalMissions: 0,
    totalUnlocks: 0,
    totalPlayMs: 0,
    visitDays: 0,
    lastVisitDate: null,
    equippedTitleId: null,
    seenAchievementIds: [],
    streakDays: 0,
    bestStreakDays: 0,
    stampsInBoard: 0,
    stampBoardsCompleted: 0,
    lastStampDate: null,
    seasonKey: null,
    seasonStamps: 0
  };
}

// 첫 로드 시 기존 사용자에게 소급 지급: 이미 해금한 종 수만큼 해금 보상을 인정한다.
export function loadStarCandyState(ownedCount: number): StarCandyState {
  const raw = safeStorageGet(STAR_KEY);
  if (!raw) {
    const retroUnlocks = Math.max(0, ownedCount - 1);
    const initial: StarCandyState = {
      ...emptyState(),
      totalCandies: retroUnlocks * STAR_PER_UNLOCK,
      totalUnlocks: retroUnlocks
    };
    // 소급으로 이미 달성한 업적은 토스트 없이 본 것으로 처리한다
    initial.seenAchievementIds = unlockedAchievements(initial, ownedCount).map((a) => a.id);
    saveStarCandyState(initial);
    return initial;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<StarCandyState>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
    return {
      totalCandies: num(parsed.totalCandies),
      totalMissions: num(parsed.totalMissions),
      totalUnlocks: num(parsed.totalUnlocks),
      totalPlayMs: num(parsed.totalPlayMs),
      visitDays: num(parsed.visitDays),
      lastVisitDate: typeof parsed.lastVisitDate === "string" ? parsed.lastVisitDate : null,
      equippedTitleId: typeof parsed.equippedTitleId === "string" ? parsed.equippedTitleId : null,
      seenAchievementIds: Array.isArray(parsed.seenAchievementIds)
        ? parsed.seenAchievementIds.filter((v): v is string => typeof v === "string")
        : [],
      streakDays: num(parsed.streakDays),
      bestStreakDays: num(parsed.bestStreakDays),
      stampsInBoard: Math.min(STAMP_BOARD_SIZE - 1, num(parsed.stampsInBoard)),
      stampBoardsCompleted: num(parsed.stampBoardsCompleted),
      lastStampDate: typeof parsed.lastStampDate === "string" ? parsed.lastStampDate : null,
      seasonKey: typeof parsed.seasonKey === "string" ? parsed.seasonKey : null,
      seasonStamps: num(parsed.seasonStamps)
    };
  } catch {
    return emptyState();
  }
}

export function saveStarCandyState(state: StarCandyState): void {
  safeStorageSet(STAR_KEY, JSON.stringify(state));
}

export function jarProgress(totalCandies: number): { jarNumber: number; inJar: number; capacity: number } {
  const jarNumber = Math.floor(totalCandies / STAR_JAR_CAPACITY) + 1;
  const inJar = totalCandies % STAR_JAR_CAPACITY;
  // 정확히 30의 배수면 방금 병이 가득 찬 상태로 보여준다 (다음 별사탕부터 새 병)
  if (totalCandies > 0 && inJar === 0) {
    return { jarNumber: jarNumber - 1, inJar: STAR_JAR_CAPACITY, capacity: STAR_JAR_CAPACITY };
  }
  return { jarNumber, inJar, capacity: STAR_JAR_CAPACITY };
}

// --- 업적과 칭호 ---
export type Achievement = {
  id: string;
  title: string; // 획득 칭호
  description: string;
  goal: number;
  current: (state: StarCandyState, ownedCount: number) => number;
  unit: string;
};

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-candy", title: "새싹 심부름꾼", description: "별사탕 첫 개를 병에 넣기", goal: 1, unit: "개", current: (s) => s.totalCandies },
  { id: "candy-10", title: "별사탕 수집가", description: "별사탕 10개 모으기", goal: 10, unit: "개", current: (s) => s.totalCandies },
  { id: "candy-30", title: "소원 병지기", description: "별사탕 병 하나 가득 채우기 (30개)", goal: 30, unit: "개", current: (s) => s.totalCandies },
  { id: "candy-60", title: "두 병째 소원지기", description: "별사탕 60개 모으기", goal: 60, unit: "개", current: (s) => s.totalCandies },
  { id: "candy-100", title: "콩떡마을 별지기", description: "별사탕 100개 모으기", goal: 100, unit: "개", current: (s) => s.totalCandies },
  { id: "mission-3", title: "하루 심부름 완주", description: "일일 미션 누적 3개 완료", goal: 3, unit: "개", current: (s) => s.totalMissions },
  { id: "mission-30", title: "심부름 단골", description: "일일 미션 누적 30개 완료", goal: 30, unit: "개", current: (s) => s.totalMissions },
  { id: "mission-100", title: "마을 심부름 대장", description: "일일 미션 누적 100개 완료", goal: 100, unit: "개", current: (s) => s.totalMissions },
  { id: "unlock-4", title: "친구 넷과 함께", description: "콩떡이 4종과 함께하기", goal: 4, unit: "종", current: (_s, owned) => owned },
  { id: "unlock-8", title: "콩떡마을 반상회", description: "콩떡이 8종과 함께하기", goal: 8, unit: "종", current: (_s, owned) => owned },
  { id: "unlock-16", title: "전원 집합 완료", description: "콩떡이 16종 모두와 함께하기", goal: 16, unit: "종", current: (_s, owned) => owned },
  { id: "play-30m", title: "말랑 손맛 입문", description: "누적 30분 놀아주기", goal: 30, unit: "분", current: (s) => Math.floor(s.totalPlayMs / 60_000) },
  { id: "play-300m", title: "말랑 장인", description: "누적 300분 놀아주기", goal: 300, unit: "분", current: (s) => Math.floor(s.totalPlayMs / 60_000) },
  { id: "visit-7", title: "일주일 단골", description: "서로 다른 날 7일 방문하기", goal: 7, unit: "일", current: (s) => s.visitDays },
  { id: "visit-30", title: "콩떡마을 주민", description: "서로 다른 날 30일 방문하기", goal: 30, unit: "일", current: (s) => s.visitDays },
  { id: "streak-3", title: "사흘 연속 단골", description: "3일 연속 방문하기", goal: 3, unit: "일", current: (s) => s.bestStreakDays },
  { id: "streak-7", title: "일주일 연속 출석", description: "7일 연속 방문하기", goal: 7, unit: "일", current: (s) => s.bestStreakDays },
  { id: "stamp-board-1", title: "도장판 첫 완성", description: "출석 도장 7개 모아 도장판 완성하기", goal: 1, unit: "판", current: (s) => s.stampBoardsCompleted },
  { id: "season-stamp-5", title: "계절 도장 수집가", description: "한 계절에 계절 도장 5개 모으기", goal: SEASON_STAMP_GOAL, unit: "개", current: (s) => s.seasonStamps }
];

export function unlockedAchievements(state: StarCandyState, ownedCount: number): Achievement[] {
  return ACHIEVEMENTS.filter((a) => a.current(state, ownedCount) >= a.goal);
}

// 장착 칭호가 없으면 달성한 업적 중 가장 뒤(어려운) 칭호를 자동 표시한다.
export function displayTitle(state: StarCandyState, ownedCount: number): string {
  const unlocked = unlockedAchievements(state, ownedCount);
  const equipped = unlocked.find((a) => a.id === state.equippedTitleId);
  if (equipped) return equipped.title;
  return unlocked[unlocked.length - 1]?.title ?? "콩떡마을 새내기";
}

// --- 말랑 기록판 (로컬) ---
// 실제 사용자 순위를 흉내 내지 않는다. 마을 캐릭터들의 기록을 기준점으로 두고
// 내 위치를 보여주는 방식이라, 서버 없이 정직하게 동작한다. 전체 랭킹(게임센터 리더보드)은 비게임 유지 결정으로 넣지 않는다.
// 세계관 규칙: 순위는 자랑거리이지 서열이 아니다. 꼴찌도 "끝까지 완주"로 남는다.
export type RecordBoardEntry = { name: string; candies: number; note: string };
export const VILLAGE_RECORDS: RecordBoardEntry[] = [
  { name: "꿀호떡 아줌마", candies: 100, note: "가게 어른의 병" },
  { name: "달토끼", candies: 60, note: "밤 배달의 기록" },
  { name: "곰돌이", candies: 45, note: "든든한 형의 병" },
  { name: "야옹이", candies: 30, note: "셋의 병 첫 완성" },
  { name: "메론빵", candies: 15, note: "사고 치고 수습한 기록" },
  { name: "감자", candies: 6, note: "인스타 시즌1 현재" }
];

// 기록판 단계: 말랑말랑이 → 말랑마스터 → 말랑킹
export const RECORD_TIERS = [
  { name: "말랑말랑이", min: 0, note: "병을 채우기 시작한 단계" },
  { name: "말랑마스터", min: 30, note: "병 하나를 가득 채운 단계" },
  { name: "말랑킹", min: 100, note: "마을 기록판 맨 위 단계" }
] as const;
export function myRecordTier(totalCandies: number) {
  let index = 0;
  RECORD_TIERS.forEach((tier, i) => { if (totalCandies >= tier.min) index = i; });
  const current = RECORD_TIERS[index];
  const next = RECORD_TIERS[index + 1] ?? null;
  return { index, current, next, remaining: next ? next.min - totalCandies : 0 };
}

export function myRecordRank(totalCandies: number): { rank: number; total: number; next: RecordBoardEntry | null } {
  const sorted = [...VILLAGE_RECORDS].sort((a, b) => b.candies - a.candies);
  const above = sorted.filter((entry) => entry.candies > totalCandies);
  return {
    rank: above.length + 1,
    total: sorted.length + 1,
    next: above[above.length - 1] ?? null
  };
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

export type StampClaimResult = { state: StarCandyState; boardCompleted: boolean; sparkle: boolean };

// 반짝 도장: 날짜 해시로 결정되는 가끔의 추가 보상(약 1/5). 비용이 없어 도박이 아니고,
// 같은 날 다시 눌러도 바뀌지 않는다. 매일 같은 보상이면 습관이 식는 것을 막는 장치다.
export function isSparkleDay(now = new Date()): boolean {
  const key = todayKey(now);
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return hash % 5 === 0;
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

// 오늘 도장 받기. 이미 받았으면 null. 7개째면 도장판 완성 + 별사탕 보상.
// 계절이 바뀌면 계절 도장은 새 계절부터 다시 센다.
export function claimDailyStamp(state: StarCandyState, now = new Date()): StampClaimResult | null {
  const today = todayKey(now);
  if (state.lastStampDate === today) return null;
  const season = seasonOf(now);
  const seasonStamps = (state.seasonKey === season.key ? state.seasonStamps : 0) + 1;
  const stamps = state.stampsInBoard + 1;
  const boardCompleted = stamps >= STAMP_BOARD_SIZE;
  const sparkle = isSparkleDay(now);
  return {
    boardCompleted,
    sparkle,
    state: {
      ...state,
      lastStampDate: today,
      stampsInBoard: boardCompleted ? 0 : stamps,
      stampBoardsCompleted: state.stampBoardsCompleted + (boardCompleted ? 1 : 0),
      totalCandies: state.totalCandies + (boardCompleted ? STAR_PER_STAMP_BOARD : 0) + (sparkle ? 1 : 0),
      seasonKey: season.key,
      seasonStamps
    }
  };
}

export function canClaimStamp(state: StarCandyState, now = new Date()): boolean {
  return state.lastStampDate !== todayKey(now);
}

// 소원 병 완성 횟수 = 소원 카드 수집 수. 병이 찰 때마다 카드가 한 장 쌓인다.
export function wishCards(totalCandies: number): number {
  return Math.floor(totalCandies / STAR_JAR_CAPACITY);
}
