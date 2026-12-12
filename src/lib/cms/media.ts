// The address of a picture stored in EmDash, for Astro's image endpoint (slice 8, FR-009). The endpoint
// resizes only absolute addresses on a host `image.remotePatterns` allows, so a relative media address is
// made absolute against the host that is serving the page.
// Pure: the origin is passed in, so this runs without Astro.
import type { ImageValue } from "emdash";

/** EmDash's image value, re-exported so components and types import it from here, not from EmDash. */
export type PostImageValue = ImageValue;

/** Where EmDash serves its uploaded media from. */
const MEDIA_ROUTE = "/_emdash/api/media/file/";

/** The address of a media value: its own `src`, else the media route for its storage key or id. */
export function mediaSource(value: PostImageValue, origin: string): string {
  const { src, id, meta } = value as ImageValue & { meta?: { storageKey?: unknown } };
  const key = typeof meta?.storageKey === "string" && meta.storageKey !== "" ? meta.storageKey : id;
  const path = typeof src === "string" && src !== "" ? src : `${MEDIA_ROUTE}${encodeURIComponent(key)}`;
  try {
    return new URL(path, origin).href;
  } catch {
    return path;
  }
}

/** A positive whole size in pixels, or undefined. */
export function pixels(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined;
}

/**
 * The candidate widths for a picture whose stored width is known: none wider than the source, and the
 * source's own width in place of the ones dropped, so a narrow source is never enlarged. Astro drops
 * widths above a local image's size itself; for a remote address it does not know the size.
 */
export function cappedWidths(widths: readonly number[], sourceWidth: number): number[] {
  const kept = widths.filter((width) => width <= sourceWidth);
  return widths.some((width) => width > sourceWidth) && !kept.includes(sourceWidth) ? [...kept, sourceWidth] : kept;
}

/** The `getImage` options for a share image: a 1200 px wide JPEG, the height from the stored ratio (spec 066, plan Decision 5). */
export function shareImageTransform(source: string, width: number, height: number) {
  return { src: source, width: 1200, height: Math.round((1200 * height) / width), format: "jpeg" as const };
}
