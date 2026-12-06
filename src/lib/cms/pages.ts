// STUB (slice 9, T007): Phase 3 replaces every body. The exports and their shapes are the ones
// specs/055-pages-from-emdash/data-model.md section 3 names; each returns an empty or wrong value so the
// Phase 2 tests fail on their assertions and not on a missing module.
import type { ImageValue } from "emdash";
import type { CmsCacheHint } from "./posts.ts";

export type PageTemplate = "default" | "home" | "about" | "contact";

export interface PageView {
  id: string;
  path: string;
  template: PageTemplate;
  title: string;
  description: string;
  shareImage?: ImageValue;
  featureImage?: ImageValue;
  intro: { photo?: ImageValue; name?: string; tagline?: string; bio?: string; links: Array<{ label: string; href: string }> };
  contactNote: string[];
  content: unknown[];
  contentAfter: unknown[];
  isPreview: boolean;
}

export interface PageRead {
  page: PageView | null;
  cacheHint: CmsCacheHint;
}

/** One `pages` entry as the templates need it, or undefined when it has no usable path or title. */
export function toPageView(entry: unknown, options: { isPreview: boolean }): PageView | undefined {
  void [entry, options];
  return undefined;
}

/** Whether a body holds at least one block with text. */
export function hasBodyText(blocks: readonly unknown[]): boolean {
  void blocks;
  return true;
}

/** Whether the `path` pattern could ever hold this address (FR-006a). */
export function isPossiblePagePath(address: string): boolean {
  void address;
  return true;
}

/** The published page at an address, or null. */
export async function getPageByPath(address: string): Promise<PageRead> {
  void address;
  return { page: null, cacheHint: {} };
}

/** The page entry a signed preview link names, or null unless the token is valid for it. */
export async function getPagePreview(id: string): Promise<PageRead> {
  void id;
  return { page: null, cacheHint: {} };
}

/** Every published page, in one query. */
export async function getPublishedPages(): Promise<{ pages: PageView[]; cacheHint: CmsCacheHint }> {
  return { pages: [], cacheHint: {} };
}
