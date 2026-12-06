// Turns the post or project slugs a reading path or career step names into published entries, following a renamed
// slug (the address prefix is /writing/ or /projects/) through EmDash's redirect record (FR-003b, L4). Pure: the rows come from a reader passed in,
// which is called at most once and only when a named post is missing.
import type { RedirectRow } from "./redirects.ts";

/** The most redirects followed for one slug; a longer chain leaves the link out. */
export const MAX_REDIRECT_HOPS = 3;

const WRITING = "/writing/";

/** The slug an address under `prefix` names, or undefined for any other address. */
function slugOf(address: string, prefix: string): string | undefined {
  const path = address.replace(/\/+$/, "") + "/";
  if (!path.startsWith(prefix)) return undefined;
  const slug = path.slice(prefix.length, -1);
  return slug && !slug.includes("/") ? slug : undefined;
}

/**
 * Each named slug mapped to its published post, in the order named. A slug that is not published is
 * followed through the redirects for at most {@link MAX_REDIRECT_HOPS} hops; a loop, a longer chain and
 * a chain that ends at an unpublished or missing post leave the slug out of the map. `readRows` is
 * called at most once, and only when a named post is missing.
 */
export async function resolveNamedPostMap<T extends { slug: string }>(
  slugs: readonly string[],
  published: readonly T[],
  readRows: () => Promise<readonly RedirectRow[]>,
  prefix: string = WRITING,
): Promise<Map<string, T>> {
  const bySlug = new Map(published.map((post) => [post.slug, post]));
  let map: Map<string, string> | undefined;
  const destinationOf = async (slug: string): Promise<string | undefined> => {
    if (!map) {
      map = new Map();
      for (const row of await readRows()) {
        const from = slugOf(row.source, prefix);
        const to = slugOf(row.destination, prefix);
        if (from && to && !map.has(from)) map.set(from, to);
      }
    }
    return map.get(slug);
  };

  const result = new Map<string, T>();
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
    if (post) result.set(named, post);
  }
  return result;
}

/** The published posts for `slugs`, in the order named, each at most once (see {@link resolveNamedPostMap}). */
export async function resolveNamedPosts<T extends { slug: string }>(
  slugs: readonly string[],
  published: readonly T[],
  readRows: () => Promise<readonly RedirectRow[]>,
  prefix: string = WRITING,
): Promise<T[]> {
  const seen = new Set<string>();
  return [...(await resolveNamedPostMap(slugs, published, readRows, prefix)).values()].filter((post) => !seen.has(post.slug) && seen.add(post.slug));
}
