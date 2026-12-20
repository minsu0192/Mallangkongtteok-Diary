// Keep the decoded Image objects alive. Dropping the only reference lets
// iOS WebView evict the decoded bitmap under WebGL memory pressure, so the
// sheet re-decodes every thumbnail on open despite the warm-up.
const preloaded = new Map<string, HTMLImageElement>();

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
    const image = new Image();
    preloaded.set(src, image);
    image.src = src;
    void image.decode?.().catch(() => undefined);
  }
}
