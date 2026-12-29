import files from "./images.json" with { type: "json" };
import type { Entry } from "./model.ts";

// The source URL stays available to “Source image” and identifies both sizes.
const manifest: Record<string, string[]> = files;
export function localImage(source: string, large = false) {
  const sizes = manifest[source];
  if (!sizes) return source;
  return "./images/" + (large && sizes[1] ? sizes[1] : sizes[0]) + ".webp";
}

export function cover(entry: Entry, english: boolean) {
  return english && entry.altImage ? entry.altImage : entry.image;
}

export function thumbnails(entries: Entry[], english: boolean) {
  const sources = [
    ...entries.map((entry) => cover(entry, english)),
    ...entries.map((entry) => entry.avatar),
  ];
  return [
    ...new Set(
      sources.filter((src) => manifest[src]).map((src) => localImage(src)),
    ),
  ];
}

export function warmThumbnails(entries: Entry[], english: boolean) {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? ""))
    return;

  // Warm only one award, one file at a time, after the active page has loaded.
  const queue = thumbnails(entries, english);
  let cancelled = false;
  let timer: number | undefined;
  let idle: number | undefined;
  function next() {
    if (cancelled || !queue.length) return;
    if (document.hidden) {
      document.addEventListener("visibilitychange", next, { once: true });
      return;
    }
    const src = queue.shift();
    if (!src) return;
    const image = new Image();
    image.fetchPriority = "low";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.onload = image.onerror = next;
    image.src = src;
  }
  function schedule() {
    timer = window.setTimeout(() => {
      if ("requestIdleCallback" in window)
        idle = window.requestIdleCallback(next, { timeout: 1500 });
      else next();
    }, 650);
  }
  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
  return () => {
    cancelled = true;
    document.removeEventListener("visibilitychange", next);
    window.removeEventListener("load", schedule);
    window.clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback(idle);
  };
}
