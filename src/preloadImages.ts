const preloaded = new Set<string>();

/**
 * Decode all small preview images right away, in parallel.
 *
 * The previous version decoded one image per idle callback. While the
 * WebGL scene keeps the main thread busy, idle callbacks can be delayed
 * until their timeout, so warming 17 species + 22 background thumbnails
 * took tens of seconds and locked silhouettes stayed blank when the
 * sheet was opened. These previews are only a few KB each and decode
 * off the main thread, so decoding them all at once is cheap.
 */
export function preloadImagesWhenIdle(sources: string[]) {
  if (typeof window === "undefined") return;
  for (const src of sources) {
    if (!src || preloaded.has(src)) continue;
    preloaded.add(src);
    const image = new Image();
    image.src = src;
    void image.decode?.().catch(() => undefined);
  }
}
