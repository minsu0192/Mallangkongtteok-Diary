import { loadFullScreenAd, showFullScreenAd } from "@apps-in-toss/web-framework";

// 토스 콘솔에서 사업자/정산 정보 등록 후 만든 "보상형" 광고 그룹의 ID로 교체해야 함.
// 개발 중에는 앱인토스가 제공하는 테스트 ID를 그대로 써도 된다.
export const AD_GROUP_ID = import.meta.env.DEV ? "ait-ad-test-rewarded-id" : "REPLACE_WITH_TOSS_CONSOLE_AD_GROUP_ID";

export type RewardAdResult = "earned" | "no-reward" | "failed" | "unsupported";

// 실제 광고 그룹 ID가 아직 플레이스홀더면 광고를 시도하지 않고 미지원으로 처리한다.
// (검수/사용자에게 아무 반응 없는 버튼처럼 보이는 것을 막기 위함)
export const IS_AD_GROUP_CONFIGURED = !AD_GROUP_ID.startsWith("REPLACE_WITH_");

const LOAD_TIMEOUT_MS = 15_000;
// 보상형 광고 시청 시간(보통 15~30초)보다 넉넉하게 잡는다.
const SHOW_TIMEOUT_MS = 120_000;

// 광고 요청이 진행 중인지 여부. 중복 요청을 막는다.
let adRequestInFlight = false;

export function isRewardAdInFlight() {
  return adRequestInFlight;
}

function isRealAdSupported() {
  try {
    return loadFullScreenAd.isSupported() && showFullScreenAd.isSupported();
  } catch {
    return false;
  }
}

function requestRealRewardedAd(onResult: (result: RewardAdResult) => void) {
  let earned = false;
  let settled = false;
  let loadTimer: number | undefined;
  let showTimer: number | undefined;

  const settle = (result: RewardAdResult) => {
    if (settled) return;
    settled = true;
    if (loadTimer !== undefined) window.clearTimeout(loadTimer);
    if (showTimer !== undefined) window.clearTimeout(showTimer);
    adRequestInFlight = false;
    onResult(result);
  };

  loadTimer = window.setTimeout(() => settle("failed"), LOAD_TIMEOUT_MS);

  try {
    loadFullScreenAd({
      options: { adGroupId: AD_GROUP_ID },
      onEvent: (event) => {
        if (settled) return;
        if (event.type === "loaded") {
          if (loadTimer !== undefined) window.clearTimeout(loadTimer);
          showTimer = window.setTimeout(() => settle(earned ? "earned" : "failed"), SHOW_TIMEOUT_MS);
          try {
            showFullScreenAd({
              options: { adGroupId: AD_GROUP_ID },
              onEvent: (showEvent) => {
                if (showEvent.type === "userEarnedReward") {
                  earned = true;
                } else if (showEvent.type === "dismissed") {
                  settle(earned ? "earned" : "no-reward");
                } else if (showEvent.type === "failedToShow") {
                  settle("failed");
                }
              },
              onError: () => settle("failed")
            });
          } catch {
            settle("failed");
          }
        }
      },
      onError: () => settle("failed")
    });
  } catch {
    settle("failed");
  }
}

function requestDevSimulatedRewardedAd(onResult: (result: RewardAdResult) => void) {
  window.setTimeout(() => {
    adRequestInFlight = false;
    onResult("earned");
  }, 1200);
}

export const adsBridge = {
  isSupported: isRealAdSupported,
  isInFlight: isRewardAdInFlight,
  requestRewardedAd(onResult: (result: RewardAdResult) => void) {
    if (adRequestInFlight) {
      onResult("failed");
      return;
    }
    if (!IS_AD_GROUP_CONFIGURED && !import.meta.env.DEV) {
      onResult("unsupported");
      return;
    }
    adRequestInFlight = true;
    if (isRealAdSupported()) {
      requestRealRewardedAd(onResult);
      return;
    }
    if (import.meta.env.DEV) {
      requestDevSimulatedRewardedAd(onResult);
      return;
    }
    adRequestInFlight = false;
    onResult("unsupported");
  }
};
