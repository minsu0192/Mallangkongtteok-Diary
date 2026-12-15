// localStorage 접근은 일부 웹뷰/사생활 보호 모드/용량 제한에서 예외를 던질 수 있다.
// 저장에 실패해도 앱은 기본값으로 계속 동작해야 하므로 모든 접근을 감싼다.
export function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    // 저장 실패는 무시한다. 다음 실행에서 기본값으로 시작할 뿐 앱이 멈추면 안 된다.
  }
}
