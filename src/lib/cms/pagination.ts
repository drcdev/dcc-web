// Listing pages of `blog.pageSize` posts, newest first (FR-001, L1). `paginate()` from Astro only
// runs inside getStaticPaths(), which an on-request route does not have, so pages are cut here.
import { blog } from "../../config/blog.ts";

export interface Page<T> {
  items: T[];
  page: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/** One page of `items` (already ordered), or undefined for a page that does not exist (the route answers 404). */
export function paginate<T>(items: readonly T[], page: number, pageSize: number = blog.pageSize): Page<T> | undefined {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  if (!Number.isInteger(page) || page < 1 || page > totalPages) return undefined;
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page,
    totalPages,
    hasPrev: page > 1,
    hasNext: page < totalPages,
  };
}

/** The address of a page of a listing: page 1 is the base address, with no `/1/`. */
export function pageHref(base: string, page: number): string {
  return page <= 1 ? base : `${base}${page}/`;
}
