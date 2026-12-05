// Reads one media record's size for a post's body pictures (issue #244). It goes straight to EmDash's media
// repository on the request's own database connection, not through a media provider: EmDash gives an anonymous
// public request a partial `Astro.locals.emdash` with no `getMediaProvider`, and the module-level provider
// loader throws for the local provider when it has no database. `getDb()` works on every request, anonymous
// included. It lives in src/lib/cms/ because that is the one place that may import EmDash.
import { MediaRepository } from "emdash";
import { getDb } from "emdash/runtime";

/** The width and height stored for a media id, or nothing when the record or a size is missing. */
export async function readMediaSize(id: string): Promise<{ width?: number; height?: number } | undefined> {
  const item = await new MediaRepository(await getDb()).findById(id);
  if (!item) return undefined;
  return { width: item.width ?? undefined, height: item.height ?? undefined };
}
