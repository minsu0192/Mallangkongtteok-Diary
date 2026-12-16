import { generateHapticFeedback, type HapticFeedbackType } from "@apps-in-toss/web-framework";
import { safeStorageGet, safeStorageSet } from "./safeStorage";

export type HapticStyle = "soft" | "light" | "tick" | "medium" | "heavy" | "warning" | "rumble";

export interface PlatformBridge {
  readonly platform: "web" | "toss" | "capacitor";
  shareImage?: (dataUrl: string) => Promise<void>;
  haptic?: (style: HapticStyle) => void;
}

const HAPTIC_ENABLED_KEY = "mallangkong:haptic-enabled";

const WEB_HAPTIC_PATTERNS: Record<HapticStyle, number | number[]> = {
  soft: 8,
  light: 12,
  tick: 6,
  medium: 22,
  heavy: [30, 18, 16],
  warning: [12, 18, 34],
  rumble: [28, 16, 28]
};

const TOSS_HAPTIC_TYPES: Record<HapticStyle, HapticFeedbackType> = {
  soft: "softMedium",
  light: "basicWeak",
  tick: "tickWeak",
  medium: "tickMedium",
  heavy: "basicMedium",
  warning: "error",
  rumble: "wiggle"
};

export function getHapticsEnabled() {
  if (typeof window === "undefined") return true;
  return safeStorageGet(HAPTIC_ENABLED_KEY) !== "false";
}

export function setHapticsEnabled(enabled: boolean) {
safeStorageSet(HAPTIC_ENABLED_KEY, enabled ? "true" : "false");
}

function webHaptic(style: HapticStyle) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(WEB_HAPTIC_PATTERNS[style]);
  }
}

export const platformBridge: PlatformBridge = {
  platform: "web",
  haptic: (style = "light") => {
    if (!getHapticsEnabled()) return;
    try {
      generateHapticFeedback({ type: TOSS_HAPTIC_TYPES[style] }).catch(() => {
        webHaptic(style);
      });
    } catch {
      webHaptic(style);
    }
  }
};
