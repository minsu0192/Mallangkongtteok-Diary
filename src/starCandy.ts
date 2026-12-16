import { safeStorageGet, safeStorageSet } from "./safeStorage";
import { todayKey } from "./malangProgress";

// 별사탕 수집 · 업적 칭호 · 말랑 기록판 (2026-12-16 사용자 요청)
// 세계관 연결: 인스타 콩떡마을에서 셋이 함께 모으는 별사탕 병을 앱에서도 모은다.
// - 별사탕은 화폐가 아니다. 쓰거나 먹지 않고 병에 쌓기만 한다 (세계관 바이블 규칙).
// - 획득: 일일 미션 완료 1개씩(하루 최대 3개), 새 콩떡이 해금 +2개.
// - 광고로는 별사탕을 주지 않는다. 기록판 위치가 광고 시청으로 오르면
//   보상형 광고 정책(추가 혜택)과 기록판 공정성이 함께 깨지기 때문이다.
// - 병 30개가 차면 "소원 병 완성" 후 새 병을 시작하되 누적 총량은 유지한다.
//   누적 총량이 칭호 등급과 로컬 기록판 위치의 기준이다.

export const STAR_JAR_CAPACITY = 30;
export const STAR_PER_MISSION = 1;
export const STAR_PER_UNLOCK = 2;

export type StarCandyState = {
  totalCandies: number; // 누적 총량 (칭호·로컬 기록판 기준)
  totalMissions: number;
  totalUnlocks: number;
  totalPlayMs: number;
  visitDays: number;
  lastVisitDate: string | null;
  equippedTitleId: string | null;
  seenAchievementIds: string[]; // 토스트를 이미 보여준 업적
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
    seenAchievementIds: []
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
        : []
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
  { id: "visit-30", title: "콩떡마을 주민", description: "서로 다른 날 30일 방문하기", goal: 30, unit: "일", current: (s) => s.visitDays }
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

export function myRecordRank(totalCandies: number): { rank: number; total: number; next: RecordBoardEntry | null } {
  const sorted = [...VILLAGE_RECORDS].sort((a, b) => b.candies - a.candies);
  const above = sorted.filter((entry) => entry.candies > totalCandies);
  return {
    rank: above.length + 1,
    total: sorted.length + 1,
    next: above[above.length - 1] ?? null
  };
}

// 방문일 기록: 날짜가 바뀌었을 때만 visitDays를 올린다.
export function touchVisitDay(state: StarCandyState, now = new Date()): StarCandyState {
  const today = todayKey(now);
  if (state.lastVisitDate === today) return state;
  return { ...state, lastVisitDate: today, visitDays: state.visitDays + 1 };
}
