import { Notification } from "@apps-in-toss/web-framework";
import { safeStorageGet, safeStorageSet } from "./safeStorage";

// 앱인토스 푸시알림(스마트 발송)은 콘솔에서 알림동의문과 기능성 캠페인을 만들고
// 문구 검수를 통과해야 templateCode가 발급된다. 발급 전에는 동의 화면을 띄울 수 없으므로
// 코드만 준비해 두고, 콘솔에서 받은 코드를 아래 상수에 넣으면 바로 켜진다.
// 기능성 알림은 서비스 이용에 필요한 내용만 보낼 수 있고, 광고·혜택 안내는 보낼 수 없다.
export const NOTIFICATION_TEMPLATE_CODE = "";

const CONSENT_KEY = "mallangkong:notification-consent";

export type NotificationConsentResult = "agreed" | "already" | "rejected" | "unsupported" | "not-configured";

export function isNotificationConfigured() {
  return NOTIFICATION_TEMPLATE_CODE.length > 0;
}

export function getNotificationConsent() {
  return safeStorageGet(CONSENT_KEY) === "agreed";
}

export function requestNotificationConsent(onResult: (result: NotificationConsentResult) => void) {
  if (!isNotificationConfigured()) {
    onResult("not-configured");
    return;
  }
  try {
    if (!Notification.requestAgreement.isSupported()) {
      onResult("unsupported");
      return;
    }
    const cleanup = Notification.requestAgreement({
      options: { templateCode: NOTIFICATION_TEMPLATE_CODE },
      onEvent: ({ type }) => {
        cleanup();
        if (type === "newAgreement" || type === "alreadyAgreed") {
          safeStorageSet(CONSENT_KEY, "agreed");
          onResult(type === "newAgreement" ? "agreed" : "already");
        } else {
          safeStorageSet(CONSENT_KEY, "rejected");
          onResult("rejected");
        }
      },
      onError: () => {
        cleanup();
        onResult("unsupported");
      },
    });
  } catch {
    onResult("unsupported");
  }
}
