// The posts one page draw reads, shared between the page and the sections on it (slice 8, T057; FR-002c,
// FR-024e). Home and About draw their text from page files, and the sections inside that text (Recent
// writing, Start here, the career timeline) need posts. The page calls `postsForRequest()` first, so a
// failed read reaches its error path before anything is drawn; the sections call it with the same request
// and get the same answer, so a draw makes one posts query however many sections ask. The redirect record
// is read at most once per draw, and only when a named post is missing.
import { getPublishedPosts, type CmsCacheHint, type CmsPostSummary } from "./posts.ts";
import { readPostRedirects, type RedirectRow } from "./redirects.ts";
import { resolveNamedPostMap } from "./resolve-posts.ts";

interface Draw {
  read: Promise<{ posts: CmsPostSummary[]; cacheHint: CmsCacheHint }>;
  rows?: Promise<readonly RedirectRow[]>;
}

const draws = new WeakMap<Request, Draw>();

function drawFor(request: Request): Draw {
  let draw = draws.get(request);
  if (!draw) {
    draw = { read: getPublishedPosts() };
    // A failed read is handled by whoever awaits it; this keeps an early rejection from going unhandled.
    draw.read.catch(() => undefined);
    draws.set(request, draw);
  }
  return draw;
}

/** The published posts for this request, newest first, with the cache hint. Throws when the read fails. */
export function postsForRequest(request: Request): Promise<{ posts: CmsPostSummary[]; cacheHint: CmsCacheHint }> {
  return drawFor(request).read;
}

/** Each named slug mapped to its current published post: a rename is followed, a missing or unpublished post is left out. */
export async function namedPostsForRequest(request: Request, slugs: readonly string[]): Promise<Map<string, CmsPostSummary>> {
  const draw = drawFor(request);
  const { posts } = await draw.read;
  return resolveNamedPostMap(slugs, posts, () => (draw.rows ??= readPostRedirects()));
}
