// Full-size background images for the scene. Settings previews must use
// BACKGROUND_THUMBNAILS below, never these originals: decoding every full
// background when settings opens caused locked previews to pop in late.
import amusementPark from "./assets/amusement-park-background-painted.webp";
import bakery from "./assets/bakery-background-painted.webp";
import sea from "./assets/beach-background-painted.webp";
import bearAurora from "./assets/bear-aurora-background-v1.webp";
import clockWorkshop from "./assets/clock-workshop-background-painted.webp";
import donutShop from "./assets/donut-shop-background-v2.webp";
import fishBreadStall from "./assets/fish-bread-stall-background-painted.webp";
import fryingPanKitchen from "./assets/frying-pan-kitchen-background-v1.webp";
import gyozaKitchen from "./assets/gyoza-kitchen-background-v1.webp";
import hotteokStall from "./assets/honey-hotteok-stall-background-v2.webp";
import japan from "./assets/japan-background-painted.webp";
import kittyRoom from "./assets/kitty-cat-tower-background-v2.webp";
import launchPad from "./assets/launch-pad-background-v2.webp";
import meadow from "./assets/melon-field-painted.webp";
import moonNight from "./assets/moon-night-background-painted.webp";
import outdoorPool from "./assets/outdoor-pool-background-painted.webp";
import peachOrchard from "./assets/peach-orchard-background-v1.webp";
import potatoField from "./assets/potato-field-painted.webp";
import sauna from "./assets/sauna-background-painted.webp";
import sky from "./assets/sky-background-painted.webp";
import crystalSanctum from "./assets/toast-kitchen-background-painted.webp";
import { WISH_STAR_BACKGROUND as wishStar } from "./wishStarBackground";
import { BACKGROUND_IMAGES_V2 } from "./backgroundImagesV2";
import { BACKGROUND_THUMBNAIL_IMAGES } from "./backgroundThumbnailImages";
import { BACKGROUND_LOCKED_THUMBNAIL_IMAGES } from "./backgroundLockedThumbnailImages";
import { preloadImagesWhenIdle } from "./preloadImages";

const LEGACY_BACKGROUND_IMAGES: Record<string, string> = {
  amusementPark,
  bakery,
  sea,
  bearAurora,
  clockWorkshop,
  donutShop,
  fishBreadStall,
  fryingPanKitchen,
  gyozaKitchen,
  hotteokStall,
  japan,
  kittyRoom,
  launchPad,
  meadow,
  moonNight,
  outdoorPool,
  peachOrchard,
  potatoField,
  sauna,
  sky,
  crystalSanctum,
  wishStar,
};

// 콩떡마을 세계관 v2 배경이 캐릭터별 추천 배경(16종)과 기본 배경을 덮는다.
// 나머지 선택 배경(도넛가게·놀이동산 등)은 기존 페인팅 자산을 유지한다.
export const BACKGROUND_IMAGES: Record<string, string> = {
  ...LEGACY_BACKGROUND_IMAGES,
  ...BACKGROUND_IMAGES_V2,
};

export const BACKGROUND_THUMBNAILS: Record<string, string> = BACKGROUND_THUMBNAIL_IMAGES;
export const BACKGROUND_LOCKED_THUMBNAILS: Record<string, string> = BACKGROUND_LOCKED_THUMBNAIL_IMAGES;

export function preloadBackgroundThumbnailsWhenIdle() {
  preloadImagesWhenIdle([
    ...Object.values(BACKGROUND_THUMBNAILS),
    ...Object.values(BACKGROUND_LOCKED_THUMBNAILS),
  ]);
}

// Retain decoded full backgrounds: dropping the reference lets iOS
// WebView evict the bitmap, so switching back re-decodes and the scene
// background pops in late.
const preloaded = new Map<string, HTMLImageElement>();

export function preloadBackground(id: string) {
  const src = BACKGROUND_IMAGES[id];
  if (!src || preloaded.has(id) || typeof window === "undefined") return;
  const image = new Image();
  preloaded.set(id, image);
  image.decoding = "async";
  image.src = src;
  // Decode off the critical path so the first switch paints immediately.
  void image.decode?.().catch(() => undefined);
}

export function preloadBackgroundsWhenIdle(ids: string[]) {
  if (typeof window === "undefined") return;
  // Decode right away, not on idle: while WebGL keeps the main thread
  // busy, idle callbacks can wait for their full timeout, leaving the
  // current/recommended background undecoded when the user switches.
  ids.forEach(preloadBackground);
}
