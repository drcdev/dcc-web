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

/**
 * The page a route's `[...page]` parameter names: no parameter is page 1, a plain whole number from 2 up is
 * that page, and anything else (`1`, `0`, `x`, a sign, a fraction, a deeper address) is undefined, so the
 * route answers 404. Page 1 has no number in its address (L1).
 */
export function pageNumber(param: string | undefined): number | undefined {
  if (param === undefined) return 1;
  return /^[2-9]$|^[1-9]\d+$/.test(param) ? Number(param) : undefined;
}

/** How many pages `count` items fill: at least one, so an empty listing is still one page. */
export function pageCount(count: number, pageSize: number = blog.pageSize): number {
  return Math.max(1, Math.ceil(count / pageSize));
}
