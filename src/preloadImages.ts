const preloaded = new Set<string>();

/**
 * Decode small preview images one at a time while the app is idle.
 * Staggering avoids turning the warm-up itself into a long task, and the
 * decoded data URIs are then ready when a sheet opens.
 */
export function preloadImagesWhenIdle(sources: string[]) {
  if (typeof window === "undefined") return;
  const queue = sources.filter((src) => src && !preloaded.has(src));
  queue.forEach((src) => preloaded.add(src));
  if (queue.length === 0) return;

  const idleWindow = window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  };
  const schedule = (callback: () => void) => {
    if (idleWindow.requestIdleCallback) {
      idleWindow.requestIdleCallback(callback, { timeout: 1500 });
    } else {
      window.setTimeout(callback, 50);
    }
  };

  const next = () => {
    const src = queue.shift();
    if (!src) return;
    const image = new Image();
    image.decoding = "async";
    image.src = src;
    const done = () => schedule(next);
    if (image.decode) {
      void image.decode().then(done, done);
    } else {
      image.onload = done;
      image.onerror = done;
    }
  };

  // Let the first scene and character settle before warming previews.
  window.setTimeout(() => schedule(next), 800);
}
