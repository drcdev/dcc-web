// Addresses under /writing/ that a code route owns (slice 8, FR-014). A post with one of these slugs is
// unreachable: its post page answers not-found and no list, feed or sitemap names it. Plain data with only
// the settings as an import, so the reader, the feed and the sitemap read the same list.
import { seriesIds } from "../../config/topics.ts";

export const RESERVED_SLUGS: ReadonlySet<string> = new Set(["all", "topics", "rss.xml", ...seriesIds]);

/** Addresses under /projects/ that a code route owns (slice 10). None exists today; the list is here so one reader holds it. */
export const RESERVED_PROJECT_SLUGS: ReadonlySet<string> = new Set<string>();
