export type HapticStyle = "soft" | "light" | "tick" | "medium" | "heavy" | "warning" | "rumble";

export interface PlatformBridge {
  readonly platform: "web" | "toss" | "capacitor";
  shareImage?: (dataUrl: string) => Promise<void>;
  haptic?: (style: HapticStyle) => void;
}

const WEB_HAPTIC_PATTERNS: Record<HapticStyle, number | number[]> = {
  soft: 8,
  light: 12,
  tick: 6,
  medium: 22,
  heavy: [30, 18, 16],
  warning: [12, 18, 34],
  rumble: [28, 16, 28]
};

export const platformBridge: PlatformBridge = {
  platform: "web",
  haptic: (style = "light") => {
    if ("vibrate" in navigator) {
      navigator.vibrate(WEB_HAPTIC_PATTERNS[style]);
    }
  }
};
