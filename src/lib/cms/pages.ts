// Where pages are read from EmDash (slice 9; data-model.md sections 1 and 3; research R1, R4, R5; contracts/
// page-rendering.md T5, T6, T14; contracts/public-routes.md G4, G7). Three readers serve the templates:
// `getPageByPath()` for the catch-all, `getPagePreview()` for a signed preview link and `getPublishedPages()` for
// the menus and the sitemap. Reads go through EmDash's query functions, which work for an anonymous visitor
// (slice 10 research R2): no `locals.emdash` is read. A failed query throws, so the route answers the error page
// and never an empty page (G7). An entry is mapped on its own: a missing or unusable value is left out and the
// rest is kept (Principle V).
import { getEmDashCollection, getEmDashEntry } from "emdash";
import type { ImageValue } from "emdash";
import { PAGE_PATH } from "../content-model.ts";
import type { CmsCacheHint } from "./posts.ts";
import { toSeoPanel, type SeoPanel } from "./seo-panel.ts";

export type PageTemplate = "default" | "home" | "about" | "contact";

export interface PageView {
  /** EmDash's own id for the entry. */
  id: string;
  /** EmDash's id for the entry, the key the SEO panel table is matched on (spec 058). */
  contentId: string;
  path: string;
  template: PageTemplate;
  title: string;
  description: string;
  shareImage?: ImageValue;
  featureImage?: ImageValue;
  intro: { photo?: ImageValue; name?: string; tagline?: string; bio?: string; links: Array<{ label: string; href: string }> };
  /** The contact note's paragraphs: plain text, empty when unset. */
  contactNote: string[];
  /** Portable Text blocks. */
  content: unknown[];
  contentAfter: unknown[];
  isPreview: boolean;
  /** The entry's SEO panel, normalised (spec 058). */
  seo: SeoPanel;
}

export interface PageRead {
  page: PageView | null;
  cacheHint: CmsCacheHint;
}

interface RawEntry {
  id: string;
  data: Record<string, unknown>;
}

const TEMPLATES: readonly PageTemplate[] = ["default", "home", "about", "contact"];

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * A picture the page can draw, or undefined. EmDash fills a local picture's storage key from the media record
 * when it reads the entry, so a value with neither an address nor a storage key names a record that is gone and is
 * left out (T6). A picture with no alt text is decorative: `alt` is the empty string (T5, lost rule 9).
 */
function toImage(value: unknown): ImageValue | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const image = value as Record<string, unknown>;
  const storageKey = (image.meta as { storageKey?: unknown } | undefined)?.storageKey;
  const usable = (typeof image.src === "string" && image.src !== "") || (typeof storageKey === "string" && storageKey !== "");
  return usable ? ({ ...image, alt: text(image.alt) } as unknown as ImageValue) : undefined;
}

/** `{ label, href }` only when both halves hold text. */
function toLink(label: unknown, href: unknown): { label: string; href: string } | undefined {
  const name = text(label).trim();
  const address = text(href).trim();
  return name !== "" && address !== "" ? { label: name, href: address } : undefined;
}

/** Plain-text paragraphs, split on blank lines; markup stays text. */
function paragraphs(value: unknown): string[] {
  return text(value)
    .split(/\n[^\S\n]*\n(?:[^\S\n]*\n)*/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

const blocks = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);

/** One `pages` entry as the templates need it, or undefined when it has no usable path or title. */
export function toPageView(entry: unknown, options: { isPreview: boolean }): PageView | undefined {
  const { id: slug, data } = entry as RawEntry;
  if (typeof data !== "object" || data === null) return undefined;
  const path = text(data.path);
  const title = text(data.title);
  if (path === "" || title === "") return undefined;
  const template = TEMPLATES.find((value) => value === data.template) ?? "default";
  const shareImage = toImage(data.share_image);
  const featureImage = toImage(data.feature_image);
  const photo = toImage(data.intro_photo);
  const name = text(data.intro_name);
  const tagline = text(data.intro_tagline);
  const bio = text(data.intro_bio);
  const links = [toLink(data.intro_link_label, data.intro_link_url), toLink(data.intro_second_link_label, data.intro_second_link_url)].flatMap((link) => link ?? []);
  return {
    id: text(data.id) || slug,
    contentId: text(data.id) || slug,
    path,
    template,
    title,
    description: text(data.description),
    ...(shareImage ? { shareImage } : {}),
    ...(featureImage ? { featureImage } : {}),
    intro: {
      ...(photo ? { photo } : {}),
      ...(name.trim() ? { name } : {}),
      ...(tagline.trim() ? { tagline } : {}),
      ...(bio.trim() ? { bio } : {}),
      links,
    },
    contactNote: paragraphs(data.contact_note),
    content: blocks(data.content),
    contentAfter: blocks(data.content_after),
    isPreview: options.isPreview,
    seo: toSeoPanel(entry as Parameters<typeof toSeoPanel>[0]),
  };
}

/** Whether a body holds at least one block with text (the home template draws its body only then). */
export function hasBodyText(body: readonly unknown[]): boolean {
  return body.some((block) => {
    const { _type: type, children } = (block ?? {}) as { _type?: unknown; children?: unknown };
    return type === "block" && Array.isArray(children) && children.some((child) => text((child as { text?: unknown })?.text).trim() !== "");
  });
}

/** The address with the trailing slash `path` always has. */
function withTrailingSlash(address: string): string {
  return address.endsWith("/") ? address : `${address}/`;
}

/** Whether the `path` pattern could ever hold this address (FR-006a). */
export function isPossiblePagePath(address: string): boolean {
  return PAGE_PATH.test(withTrailingSlash(address));
}

/** The published page at an address, or null. An address no page could hold is answered without a query. */
export async function getPageByPath(address: string): Promise<PageRead> {
  const path = withTrailingSlash(address);
  if (!isPossiblePagePath(path)) return { page: null, cacheHint: {} };
  const { entries, error, cacheHint } = await getEmDashCollection("pages", { status: "published", where: { path }, limit: 1 });
  if (error) throw error;
  const found = entries[0] ? toPageView(entries[0], { isPreview: false }) : undefined;
  if (!found) return { page: null, cacheHint };
  // The list read does not carry the SEO panel; the single-entry read does (spec 058, FR-007).
  const second = await getEmDashEntry("pages", found.contentId);
  if (second.error) throw second.error;
  const tags = [...new Set([...(cacheHint.tags ?? []), ...(second.cacheHint?.tags ?? [])])];
  // A valid preview token or edit mode makes the second read return the draft revision; this reader serves the published
  // page only (as getPostBySlug does without a preview), so a draft answers not-found.
  const page = second.entry && !second.isPreview ? (toPageView(second.entry, { isPreview: false }) ?? null) : null;
  return { page, cacheHint: { ...cacheHint, ...second.cacheHint, tags } };
}

/** The page entry a signed preview link names, or null unless the token is valid for it (G4). */
export async function getPagePreview(id: string): Promise<PageRead> {
  const { entry, error, isPreview, cacheHint } = await getEmDashEntry("pages", id);
  if (error) throw error;
  if (!entry || !isPreview) return { page: null, cacheHint };
  return { page: toPageView(entry, { isPreview: true }) ?? null, cacheHint };
}

/** Every published page, in one query however many there are. */
export async function getPublishedPages(): Promise<{ pages: PageView[]; cacheHint: CmsCacheHint }> {
  const { entries, error, cacheHint } = await getEmDashCollection("pages", { status: "published" });
  if (error) throw error;
  return { pages: entries.flatMap((entry) => toPageView(entry, { isPreview: false }) ?? []), cacheHint };
}
