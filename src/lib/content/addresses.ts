// The address helpers for posts and project stories. Nothing here reads the file system, so the pages the
// Worker draws on request (`ProjectRow`, `StoryNav`) and the feed (`feed.ts`) can import them.

/** The address of a post: `/writing/{slug}/`. */
export function postHref(slug: string): string {
  return `/writing/${slug}/`;
}

/** The address of a project's story: `/projects/{slug}/`. */
export function projectHref(slug: string): string {
  return `/projects/${slug}/`;
}
