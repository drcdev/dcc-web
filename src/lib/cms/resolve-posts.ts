// Turns the post slugs a reading path or career step names into published posts, following a renamed
// slug through EmDash's redirect record (FR-003b, L4). Pure: the rows come from a reader passed in,
// which is called at most once and only when a named post is missing.
import type { RedirectRow } from "./redirects.ts";

/** The most redirects followed for one slug; a longer chain leaves the link out. */
export const MAX_REDIRECT_HOPS = 3;

const WRITING = "/writing/";

/** The slug a /writing/ address names, or undefined for any other address. */
function slugOf(address: string): string | undefined {
  const path = address.replace(/\/+$/, "") + "/";
  if (!path.startsWith(WRITING)) return undefined;
  const slug = path.slice(WRITING.length, -1);
  return slug && !slug.includes("/") ? slug : undefined;
}

/**
 * The published posts for `slugs`, in the order named, each at most once. A slug that is not published
 * is followed through the redirects for at most {@link MAX_REDIRECT_HOPS} hops; a loop, a longer chain
 * and a chain that ends at an unpublished or missing post leave the link out.
 */
export async function resolveNamedPosts<T extends { slug: string }>(
  slugs: readonly string[],
  published: readonly T[],
  readRows: () => Promise<readonly RedirectRow[]>,
): Promise<T[]> {
  const bySlug = new Map(published.map((post) => [post.slug, post]));
  let map: Map<string, string> | undefined;
  const destinationOf = async (slug: string): Promise<string | undefined> => {
    if (!map) {
      map = new Map();
      for (const row of await readRows()) {
        const from = slugOf(row.source);
        const to = slugOf(row.destination);
        if (from && to && !map.has(from)) map.set(from, to);
      }
    }
    return map.get(slug);
  };

  const result: T[] = [];
  const seen = new Set<string>();
  for (const named of slugs) {
    let slug = named;
    let hops = 0;
    while (!bySlug.has(slug) && hops < MAX_REDIRECT_HOPS) {
      const next = await destinationOf(slug);
      if (next === undefined) break;
      slug = next;
      hops += 1;
    }
    const post = bySlug.get(slug);
    if (post && !seen.has(post.slug)) {
      seen.add(post.slug);
      result.push(post);
    }
  }
  return result;
}
