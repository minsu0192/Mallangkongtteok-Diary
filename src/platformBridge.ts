export interface PlatformBridge {
  readonly platform: "web" | "toss" | "capacitor";
  shareImage?: (dataUrl: string) => Promise<void>;
  haptic?: (style: "light" | "soft") => void;
}

export const platformBridge: PlatformBridge = {
  platform: "web",
  haptic: () => {
    if ("vibrate" in navigator) {
      navigator.vibrate(12);
    }
  }
};
