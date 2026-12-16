import { Game } from "@apps-in-toss/web-framework";
// 앱인토스 게임센터 리더보드 연동 (선택 기능)
// - SDK: Game.setLeaderboardScore / Game.openLeaderboard (@apps-in-toss/web-framework 3.x)
// - 전제: 콘솔에서 게임 카테고리 승인 + 리더보드 생성이 끝나 있어야 한다.
//   현재 앱은 비게임으로 출시돼 있어, 그 전에는 LEADERBOARD_NOT_FOUND가 돌아올 수 있다.
//   그 경우에도 앱 동작에는 영향이 없도록 모든 실패를 조용히 흡수한다.
// - 점수는 누적 별사탕 총량(단조 증가)만 제출한다. 광고로는 별사탕을 주지 않으므로
//   점수가 광고 시청으로 오르지 않는다.
// - 주의: 점수는 기기 저장소 기준이라 조작 가능성이 있다. 서버 검증이 없는
//   캐주얼 기록판으로만 쓰고, 보상 지급 근거로 쓰지 않는다.

export type LeaderboardSubmitResult =
  | "submitted"
  | "leaderboard-not-found"
  | "profile-not-found"
  | "unsupported"
  | "failed";


let lastSubmittedScore = -1;

export async function submitStarCandyScore(totalCandies: number): Promise<LeaderboardSubmitResult> {
  if (totalCandies <= lastSubmittedScore) return "submitted";
  if (!Game.setLeaderboardScore.isSupported()) return "unsupported";
  try {
    const result = await Game.setLeaderboardScore({ score: String(totalCandies) });
    if (!result) return "unsupported";
    if (result.statusCode === "SUCCESS") {
      lastSubmittedScore = totalCandies;
      return "submitted";
    }
    if (result.statusCode === "LEADERBOARD_NOT_FOUND") return "leaderboard-not-found";
    if (result.statusCode === "PROFILE_NOT_FOUND") return "profile-not-found";
    return "failed";
  } catch {
    return "failed";
  }
}

export async function openStarCandyLeaderboard(): Promise<boolean> {
  if (!Game.openLeaderboard.isSupported()) return false;
  try {
    await Game.openLeaderboard();
    return true;
  } catch {
    return false;
  }
}
