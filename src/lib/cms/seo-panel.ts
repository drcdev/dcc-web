// EmDash's SEO panel, read for the head metadata of posts, pages and projects (spec 058, FR-001 to FR-006).
// The panel rides on the entry EmDash already returns (`entry.data.seo`); `toSeoPanel()` turns it into plain
// values the layouts can use. Everything here is pure: the site origin is passed in. It lives in src/lib/cms/
// because that is the one place that may import EmDash.
import { getContentSeo } from "emdash";
import { getDb } from "emdash/runtime";

/** The panel as the site uses it: a field is present only when it holds text; `noIndex` only when it was `true`. */
export interface SeoPanel {
  title?: string;
  description?: string;
  image?: string;
  canonical?: string;
  noIndex: boolean;
}

type PanelSource = { seo?: unknown; data?: { seo?: unknown } };

function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** The entry's panel, trimmed, with empty meaning unset. An entry with no panel row gives an empty panel. */
export function toSeoPanel(entry: PanelSource): SeoPanel {
  const raw = (getContentSeo(entry as Parameters<typeof getContentSeo>[0]) ?? {}) as Record<string, unknown>;
  const panel: SeoPanel = { noIndex: raw.noIndex === true };
  for (const key of ["title", "description", "image", "canonical"] as const) {
    const value = text(raw[key]);
    if (value) panel[key] = value;
  }
  return panel;
}

/** A panel canonical as a full http(s) address (absolute, root-relative or bare path), or undefined. */
export function resolveCanonical(value: string | undefined, origin: string): string | undefined {
  const trimmed = text(value);
  if (!trimmed) return undefined;
  try {
    const base = new URL(origin);
    const url = new URL(trimmed.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `/${trimmed}`, base);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function withSlash(path: string): string {
  return path.endsWith("/") ? path : `${path}/`;
}

/**
 * Whether a resolved canonical names the entry's own address: full URLs compared, the trailing slash added to
 * the path, query and fragment kept. The apex host is another address.
 */
export function isOwnAddress(resolvedCanonical: string, ownPath: string, origin: string): boolean {
  try {
    const canonical = new URL(resolvedCanonical);
    const own = new URL(ownPath, origin);
    canonical.pathname = withSlash(canonical.pathname);
    own.pathname = withSlash(own.pathname);
    return canonical.href === own.href;
  } catch {
    return false;
  }
}

export interface HeadInput {
  collection: "posts" | "pages" | "projects";
  panel: SeoPanel;
  origin: string;
  /** The address the page is served at; the canonical when the panel names none. */
  requestedPath: string;
  /** The entry's own title (the visible heading always uses it). */
  title: string;
  /** The entry's own fields the description falls back to: `summary` (post), `description` (page, project), `problem` (project). */
  fields: { summary?: string; description?: string; problem?: string };
}

export interface HeadMetadata {
  title: string;
  /** Undefined means Seo.astro's site default. */
  description?: string;
  canonicalPath: string;
  /** Only ever `true`: the panel never removes the site's own noindex. */
  noindex?: true;
}

/** The head values for one entry, panel first and today's source after it (plan, "Head metadata rules"). */
export function resolveHeadMetadata(input: HeadInput): HeadMetadata {
  const { collection, panel, origin, requestedPath, title, fields } = input;
  const own =
    collection === "posts" ? [fields.summary] : collection === "pages" ? [fields.description] : [fields.description, fields.problem];
  const description = panel.description ?? own.map(text).find((value) => value !== undefined);
  return {
    title: panel.title ?? title,
    ...(description ? { description } : {}),
    canonicalPath: resolveCanonical(panel.canonical, origin) ?? requestedPath,
    ...(panel.noIndex ? { noindex: true as const } : {}),
  };
}

/** One row of EmDash's SEO table, as the sitemap needs it. */
export interface SitemapExclusionRow {
  collection: string;
  contentId: string;
  canonical: string | undefined;
  noIndex: boolean;
}

/**
 * The panel's canonical and noindex for every page, post and project, in one query on `_emdash_seo`. The public
 * readers expose no list read of the table (spec 058, F5: the fourth private-table read, beside redirects, career
 * links and media sizes), and one query keeps a sitemap render at a single extra round trip. A failed read throws.
 */
export async function readSitemapExclusions(): Promise<SitemapExclusionRow[]> {
  const db = await getDb();
  const rows = await db
    .selectFrom("_emdash_seo")
    .select(["collection", "content_id", "seo_canonical", "seo_no_index"])
    .where("collection", "in", ["pages", "posts", "projects"])
    .execute();
  return rows.map((row) => ({
    collection: row.collection,
    contentId: row.content_id,
    canonical: text(row.seo_canonical),
    noIndex: row.seo_no_index === 1,
  }));
}
