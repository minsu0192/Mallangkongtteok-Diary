import { loadFullScreenAd, showFullScreenAd } from "@apps-in-toss/web-framework";

// 토스 콘솔에서 사업자/정산 정보 등록 후 만든 "보상형" 광고 그룹의 ID로 교체해야 함.
// 개발 중에는 앱인토스가 제공하는 테스트 ID를 그대로 써도 된다.
export const AD_GROUP_ID = import.meta.env.DEV ? "ait-ad-test-rewarded-id" : "REPLACE_WITH_TOSS_CONSOLE_AD_GROUP_ID";

export type RewardAdResult = "earned" | "no-reward" | "failed" | "unsupported";

function isRealAdSupported() {
  try {
    return loadFullScreenAd.isSupported() && showFullScreenAd.isSupported();
  } catch {
    return false;
  }
}

function requestRealRewardedAd(onResult: (result: RewardAdResult) => void) {
  let earned = false;
  loadFullScreenAd({
    options: { adGroupId: AD_GROUP_ID },
    onEvent: (event) => {
      if (event.type === "loaded") {
        showFullScreenAd({
          options: { adGroupId: AD_GROUP_ID },
          onEvent: (showEvent) => {
            if (showEvent.type === "userEarnedReward") {
              earned = true;
            } else if (showEvent.type === "dismissed") {
              onResult(earned ? "earned" : "no-reward");
            } else if (showEvent.type === "failedToShow") {
              onResult("failed");
            }
          },
          onError: () => onResult("failed")
        });
      }
    },
    onError: () => onResult("failed")
  });
}

function requestDevSimulatedRewardedAd(onResult: (result: RewardAdResult) => void) {
  window.setTimeout(() => onResult("earned"), 1200);
}

export const adsBridge = {
  isSupported: isRealAdSupported,
  requestRewardedAd(onResult: (result: RewardAdResult) => void) {
    if (isRealAdSupported()) {
      requestRealRewardedAd(onResult);
      return;
    }
    if (import.meta.env.DEV) {
      requestDevSimulatedRewardedAd(onResult);
      return;
    }
    onResult("unsupported");
  }
};
