import { loadFullScreenAd, showFullScreenAd } from "@apps-in-toss/web-framework";
import { soundEngine } from "./soundEngine";

// 앱인토스 콘솔에서 생성한 말랑말랑콩떡이 "보상형" 광고 그룹 ID.
// 개발 중에는 앱인토스가 제공하는 테스트 ID를 그대로 써도 된다.
export const AD_GROUP_ID = import.meta.env.DEV ? "ait-ad-test-rewarded-id" : "ait.v2.live.11d62a5df12b41d2";

export type RewardAdResult = "earned" | "no-reward" | "failed" | "unsupported";

// 실제 광고 그룹 ID가 아직 플레이스홀더면 광고를 시도하지 않고 미지원으로 처리한다.
// (검수/사용자에게 아무 반응 없는 버튼처럼 보이는 것을 막기 위함)
export const IS_AD_GROUP_CONFIGURED = !AD_GROUP_ID.startsWith("REPLACE_WITH_");

const LOAD_TIMEOUT_MS = 60_000;
// 보상형 광고 시청 시간(보통 15~30초)보다 넉넉하게 잡는다.
const SHOW_TIMEOUT_MS = 120_000;

// 광고 요청이 진행 중인지 여부. 중복 요청을 막는다.
let adRequestInFlight = false;
// 앱인토스 규정: 인앱 광고는 미리 로드해 둬야 한다(보여주는 시점에 실시간 로드 금지).
let adPreloaded = false;
let adPreloading = false;
// 자연 유입 500명 미달 등으로 광고가 제한되면 에러 1005가 온다.
// 앱인토스 정책: 1005 제한 상태에서는 광고 버튼을 숨겨야 한다.
const RESTRICTED_DATE_KEY = "mallangkong:ad-restricted-date";
function localDateKey(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
let adRestricted = (() => { try { return window.localStorage.getItem(RESTRICTED_DATE_KEY) === localDateKey(); } catch { return false; } })();
const restrictedListeners = new Set<(restricted: boolean) => void>();
const readyListeners = new Set<(ready: boolean) => void>();
let preloadRetryCount = 0;
// preload 세대 토큰: 타임아웃 뒤 늦게 도착한 이전 로드의 콜백이
// 재시도 상태를 덮어써 준비 안 된 광고가 "준비됨"으로 표시되는 것을 막는다.
let preloadGeneration = 0;
let preloadRetryTimer: number | undefined;
function notifyReady(){ readyListeners.forEach((l)=>l(isRewardAdReady())); }

export function subscribeRewardAdRestricted(listener: (restricted: boolean) => void) {
  restrictedListeners.add(listener);
  return () => { restrictedListeners.delete(listener); };
}

export function isRewardAdInFlight() {
  return adRequestInFlight;
}

export function isRewardAdRestricted() {
  return adRestricted;
}
export function isRewardAdReady() {
  if (adRestricted) return false;
  if (import.meta.env.DEV) return true; // 개발 시뮬레이션은 항상 준비됨
  return adPreloaded;
}
// 실제 광고를 볼 수 있는 환경인지(토스 앱 안). 개발 빌드는 시뮬레이션으로 대체된다.
export function isRewardAdEnvironmentSupported() {
  return isRealAdSupported() || import.meta.env.DEV;
}
export function subscribeRewardAdReady(listener: (ready: boolean) => void) {
  readyListeners.add(listener);
  return () => { readyListeners.delete(listener); };
}

function noteAdError(error: unknown) {
  // 문서 기준 감지: error.code === 1005. 코드가 문자열로 오는 경우와
  // 메시지에만 담긴 경우도 함께 본다.
  const code = (error as { code?: unknown } | null)?.code;
  if ((code === 1005 || code === "1005") && !adRestricted) {
    adRestricted = true;
    try { window.localStorage.setItem(RESTRICTED_DATE_KEY, localDateKey()); } catch {}
    restrictedListeners.forEach((listener) => listener(true));
    notifyReady();
  }
}

export function preloadRewardedAd(force = false) {
  if (force) {
    preloadRetryCount = 0;
    if (preloadRetryTimer !== undefined) { window.clearTimeout(preloadRetryTimer); preloadRetryTimer = undefined; }
  }
  if (adPreloaded || adPreloading || adRequestInFlight || adRestricted) return;
  if (!IS_AD_GROUP_CONFIGURED && !import.meta.env.DEV) return;
  if (!isRealAdSupported()) return;
  adPreloading = true;
  const generation = ++preloadGeneration;
  const isCurrent = () => generation === preloadGeneration;
  const timer = window.setTimeout(() => {
    if (!isCurrent()) return;
    // 이 세대의 늦은 콜백은 무효화하고 재시도로 넘어간다.
    preloadGeneration += 1;
    adPreloading = false;
    schedulePreloadRetry();
  }, LOAD_TIMEOUT_MS);
  try {
    loadFullScreenAd({
      options: { adGroupId: AD_GROUP_ID },
      onEvent: (event) => {
        if (!isCurrent()) return;
        if (event.type === "loaded") {
          window.clearTimeout(timer);
          adPreloading = false;
          adPreloaded = true;
          preloadRetryCount = 0;
          notifyReady();
        }
      },
      onError: (error) => {
        if (!isCurrent()) return;
        window.clearTimeout(timer);
        adPreloading = false;
        noteAdError(error);
        if (!adRestricted) schedulePreloadRetry();
      }
    });
  } catch {
    if (!isCurrent()) return;
    window.clearTimeout(timer);
    adPreloading = false;
    schedulePreloadRetry();
  }
}
function schedulePreloadRetry() {
  if (adRestricted || preloadRetryTimer !== undefined) return;
  if (preloadRetryCount >= 3) { preloadRetryTimer = window.setTimeout(() => { preloadRetryTimer = undefined; preloadRetryCount = 0; preloadRewardedAd(); }, 60_000); return; }
  preloadRetryCount += 1;
  preloadRetryTimer = window.setTimeout(() => {
    preloadRetryTimer = undefined;
    preloadRewardedAd();
  }, 5_000 * preloadRetryCount);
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
  let shown = false;
  let settled = false;
  let showTimer: number | undefined;
  let dismissTimer: number | undefined;

  const settle = (result: RewardAdResult) => {
    if (settled) return;
    settled = true;
    if (showTimer !== undefined) window.clearTimeout(showTimer);
    if (dismissTimer !== undefined) window.clearTimeout(dismissTimer);
    adRequestInFlight = false;
    adPreloaded = false;
    notifyReady();
    // 규정: 광고가 끝나면 앱 음악을 다시 재생한다.
    soundEngine.resumeAfterAd();
    onResult(result);
    preloadRewardedAd();
  };

  const show = () => {
    // 광고가 화면에 뜬 뒤에는 타임아웃으로 확정하지 않는다. UI가 떠 있는
    // 상태에서 보상 확정·음악 재개·다음 preload를 하면 광고 위에 앱이 겹치고
    // 두 번째 요청까지 가능해진다. 확정은 dismissed/failedToShow/onError에서만.
    // 표시 이벤트 자체가 오지 않은 경우에만 실패로 정리한다.
    showTimer = window.setTimeout(() => { if (!shown) settle("failed"); }, SHOW_TIMEOUT_MS);
    // dismissed가 끝내 오지 않으면 흐름이 영구히 잠긴다. 광고 최대 길이를
    // 한참 넘긴 뒤에야 정리해 정상 시청은 건드리지 않는다. show/impression
    // 없이 userEarnedReward만 와도 같은 타이머가 걸려야 잠기지 않는다.
    const armDismissTimer = () => {
      if (dismissTimer === undefined) {
        dismissTimer = window.setTimeout(() => settle(earned ? "earned" : "failed"), 180_000);
      }
    };
    // 규정: 광고 재생 중에는 앱 음악을 일시 정지한다.
    soundEngine.suspendForAd();
    try {
      showFullScreenAd({
        options: { adGroupId: AD_GROUP_ID },
        onEvent: (showEvent) => {
          if (showEvent.type === "show" || showEvent.type === "impression") {
            shown = true;
            armDismissTimer();
          } else if (showEvent.type === "userEarnedReward") {
            shown = true;
            earned = true;
            armDismissTimer();
          } else if (showEvent.type === "dismissed") {
            if (earned) settle("earned");
            else window.setTimeout(() => settle(earned ? "earned" : "no-reward"), 1500);
          } else if (showEvent.type === "failedToShow") {
            // 보상을 이미 확정받은 뒤의 표시 실패로 보상을 빼앗지 않는다.
            settle(earned ? "earned" : "failed");
          }
        },
        onError: (error) => { noteAdError(error); settle(earned ? "earned" : "failed"); }
      });
    } catch {
      settle("failed");
    }
  };

  if (adPreloaded) {
    show();
    return;
  }
  // 규정: 보여주는 시점에 실시간 로드하지 않는다. 준비 안 됐으면 실패로 안내하고 preload를 재시도한다.
  settle("failed");
}

function requestDevSimulatedRewardedAd(onResult: (result: RewardAdResult) => void) {
  window.setTimeout(() => {
    adRequestInFlight = false;
    onResult("earned");
  }, 1200);
}

export const adsBridge = {
  isSupported: isRewardAdEnvironmentSupported,
  isInFlight: isRewardAdInFlight,
  isRestricted: isRewardAdRestricted,
  isReady: isRewardAdReady,
  subscribeReady: subscribeRewardAdReady,
  subscribeRestricted: subscribeRewardAdRestricted,
  preload: preloadRewardedAd,
  requestRewardedAd(onResult: (result: RewardAdResult) => void) {
    if (adRequestInFlight) {
      onResult("failed");
      return;
    }
    if (adRestricted) {
      onResult("unsupported");
      return;
    }
    if (!IS_AD_GROUP_CONFIGURED && !import.meta.env.DEV) {
      onResult("unsupported");
      return;
    }
    adRequestInFlight = true;
    // 개발 빌드에서는 실제 광고 SDK가 "지원됨"으로 답해도 브라우저에서는
    // 보상 없이 닫혀 버려 시뮬레이션에 도달하지 못한다. 개발 중에는
    // 시뮬레이션으로 보상 흐름 전체를 테스트할 수 있게 한다.
    if (import.meta.env.DEV) {
      requestDevSimulatedRewardedAd(onResult);
      return;
    }
    if (isRealAdSupported()) {
      requestRealRewardedAd(onResult);
      return;
    }
    adRequestInFlight = false;
    onResult("unsupported");
  }
};
