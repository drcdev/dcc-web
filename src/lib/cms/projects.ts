// Where project stories are read from EmDash (slice 10; data-model.md 1 and 2; research R1). Two readers
// serve the pages, as posts do: `getPublishedProjects()` for lists and `getProjectBySlug()` for one story.
// Reads go through EmDash's query functions, which work for an anonymous visitor (research R2). A failed
// query throws so the route answers the error page and never a short list (FR-024e). An entry is mapped
// on its own: a missing or unusable value is left out and the rest is kept (FR-013).
import { getEmDashCollection, getEmDashEntry } from "emdash";
import type { ImageValue } from "emdash";
import { projectStatuses } from "../content-model.ts";
import { readingMinutes } from "../reading-time.ts";
import { RESERVED_PROJECT_SLUGS } from "./reserved.ts";
import { toSeoPanel, type SeoPanel } from "./seo-panel.ts";
import type { CmsCacheHint } from "./posts.ts";
import type { TermLike } from "./topics.ts";

export type ProjectStatus = (typeof projectStatuses)[number];

export interface ProjectTheme {
  key: string;
  label: string;
}

export interface ProjectSummary {
  slug: string;
  href: string;
  title: string;
  problem: string;
  status?: ProjectStatus;
  /** Undefined when the stored date does not parse; such a project sorts last. */
  date?: Date;
  themes: ProjectTheme[];
  listImage?: { value: ImageValue; alt: string };
  minutesRead: number;
  /** EmDash's id for the entry (`data.id`), the key the sitemap matches the SEO panel table on (spec 058). */
  contentId?: string;
}

export interface ProjectView extends ProjectSummary {
  /** EmDash's own id for the entry. */
  id: string;
  description: string;
  shareImage?: ImageValue;
  buildLinks: {
    demo?: { href: string; title?: string };
    standIn?: { href: string; label?: string };
    source?: string;
  };
  invitation?: string;
  replacement?: { name: string; href?: string };
  /** Portable Text blocks. */
  content: unknown[];
  isPreview: boolean;
  /** The entry's SEO panel, normalised (spec 058). */
  seo: SeoPanel;
  previous?: { slug: string; title: string };
  next?: { slug: string; title: string };
}

interface RawEntry {
  id: string;
  data: Record<string, unknown>;
  references?: Record<string, { entries?: RawEntry[] } | undefined>;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function toDate(value: unknown): Date | undefined {
  if (value instanceof Date || typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  return undefined;
}

/** An absolute https address, or undefined (FR-005, FR-014). */
function httpsAddress(value: unknown): string | undefined {
  const raw = text(value).trim();
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname !== "" ? raw : undefined;
  } catch {
    return undefined;
  }
}

// EmDash fills `meta.storageKey` from the media record when it saves a local picture (`normalizeFieldValues`), so a
// value with neither an address nor a storage key names a record that is gone and is left out, as for pages.
function toImage(value: unknown): ImageValue | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const image = value as Record<string, unknown>;
  const storageKey = (image.meta as { storageKey?: unknown } | undefined)?.storageKey;
  const usable = (typeof image.src === "string" && image.src !== "") || (typeof storageKey === "string" && storageKey !== "");
  return usable ? (image as unknown as ImageValue) : undefined;
}

/** Tags only; Categories are ignored (FR-004). Each key once, in term order. */
function themesOf(terms: unknown): ProjectTheme[] {
  const tags = (terms as { tag?: readonly TermLike[] } | undefined)?.tag ?? [];
  const seen = new Set<string>();
  const themes: ProjectTheme[] = [];
  for (const term of tags) {
    if (!term || typeof term.slug !== "string" || term.slug === "" || seen.has(term.slug)) continue;
    seen.add(term.slug);
    themes.push({ key: term.slug, label: typeof term.label === "string" && term.label !== "" ? term.label : term.slug });
  }
  return themes;
}

/** One entry as a row or list item, or undefined when it has no slug, no title or a slug a code route owns. */
export function toProjectSummary(entry: RawEntry, reserved: ReadonlySet<string> = RESERVED_PROJECT_SLUGS): ProjectSummary | undefined {
  const slug = entry.id;
  if (typeof slug !== "string" || slug === "" || reserved.has(slug)) return undefined;
  const { data } = entry;
  const title = text(data.title);
  if (title === "") return undefined;
  const status = projectStatuses.find((value) => value === data.project_status);
  const date = toDate(data.date);
  const image = toImage(data.list_image);
  const alt = text((data.list_image as { alt?: unknown } | null | undefined)?.alt) || text(data.list_image_description);
  return {
    slug,
    href: `/projects/${slug}/`,
    title,
    problem: text(data.problem),
    ...(status ? { status } : {}),
    ...(date ? { date } : {}),
    themes: themesOf(data.terms),
    ...(image ? { listImage: { value: image, alt } } : {}),
    minutesRead: readingMinutes(data.content as unknown[]),
    ...(text(data.id) ? { contentId: text(data.id) } : {}),
  };
}

function replacementOf(entry: RawEntry, summary: ProjectSummary): ProjectView["replacement"] {
  if (summary.status !== "retired") return undefined;
  const { references } = entry;
  const picked = references?.replaced_by?.entries?.[0];
  if (picked && picked.id !== summary.slug && picked.data?.status !== "draft") {
    const name = text(picked.data?.title);
    if (name) return { name, href: `/projects/${picked.id}/` };
  }
  const name = text(entry.data.replaced_by_name).trim();
  if (!name) return undefined;
  const href = httpsAddress(entry.data.replaced_by_url);
  return { name, ...(href ? { href } : {}) };
}

/** One entry as the story page needs it: the summary, the body, the build links and the neighbours. */
export function toProjectView(
  entry: RawEntry,
  published: readonly ProjectSummary[],
  { isPreview }: { isPreview: boolean },
): ProjectView | undefined {
  const summary = toProjectSummary(entry);
  if (!summary) return undefined;
  const { data } = entry;
  const demo = httpsAddress(data.demo_url);
  const standIn = demo ? undefined : httpsAddress(data.stand_in_url);
  const source = httpsAddress(data.source_url);
  const demoTitle = text(data.demo_title);
  const standInLabel = text(data.stand_in_label);
  const shareImage = toImage(data.share_image);
  const replacement = replacementOf(entry, summary);
  const index = published.findIndex((item) => item.slug === summary.slug);
  const previous = index > 0 ? published[index - 1] : undefined;
  const next = index >= 0 ? published[index + 1] : undefined;
  return {
    ...summary,
    id: text(data.id) || summary.slug,
    description: text(data.description),
    ...(shareImage ? { shareImage } : {}),
    buildLinks: {
      ...(demo ? { demo: { href: demo, ...(demoTitle ? { title: demoTitle } : {}) } } : {}),
      ...(standIn ? { standIn: { href: standIn, ...(standInLabel ? { label: standInLabel } : {}) } } : {}),
      ...(source ? { source } : {}),
    },
    ...(text(data.invitation).trim() ? { invitation: text(data.invitation).trim() } : {}),
    ...(replacement ? { replacement } : {}),
    content: Array.isArray(data.content) ? (data.content as unknown[]) : [],
    isPreview,
    seo: toSeoPanel(entry),
    ...(previous ? { previous: { slug: previous.slug, title: previous.title } } : {}),
    ...(next ? { next: { slug: next.slug, title: next.title } } : {}),
  };
}

/** Newest first; a project with no date last; ties by title, then slug (today's order). */
function compare(a: ProjectSummary, b: ProjectSummary): number {
  const byDate = (b.date?.getTime() ?? Number.NEGATIVE_INFINITY) - (a.date?.getTime() ?? Number.NEGATIVE_INFINITY);
  if (byDate !== 0 && !Number.isNaN(byDate)) return byDate;
  if (a.date === undefined && b.date !== undefined) return 1;
  if (b.date === undefined && a.date !== undefined) return -1;
  return a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug);
}

/** Every published project, newest first, in one query however many there are (FR-002b). */
export async function getPublishedProjects(): Promise<{ projects: ProjectSummary[]; cacheHint: CmsCacheHint }> {
  const { entries, error, cacheHint } = await getEmDashCollection("projects", { status: "published" });
  if (error) throw error;
  const projects = entries.flatMap((entry) => toProjectSummary(entry as unknown as RawEntry) ?? []).sort(compare);
  return { projects, cacheHint };
}

/**
 * One project by slug, with its replacement and neighbours. `project` is null for an unknown slug and a
 * draft outside a preview (the route answers the same not-found page for both, FR-017).
 */
export async function getProjectBySlug(
  slug: string,
  { preview }: { preview: boolean },
): Promise<{ project: ProjectView | null; isPreview: boolean; cacheHint: CmsCacheHint }> {
  const none = { project: null, isPreview: false, cacheHint: {} };
  if (RESERVED_PROJECT_SLUGS.has(slug)) return none;
  const { entry, error, isPreview, cacheHint } = await getEmDashEntry("projects", slug, { references: { replaced_by: true } });
  if (error) throw error;
  const previewing = preview && isPreview;
  if (!entry || (!previewing && entry.data.status !== "published")) return { ...none, cacheHint };
  const list = await getPublishedProjects();
  const project = toProjectView(entry as unknown as RawEntry, list.projects, { isPreview: previewing }) ?? null;
  // The neighbours come from the list, but the story is tagged with the collection tag and its own id only, not
  // the ids of every project the list read: a publish of any project purges the `projects` tag, which covers a
  // changed neighbour, and a change to another project's body need not purge this story (PC2, PC3). A retired
  // story also carries the id of the project that replaced it.
  const collectionTags = (list.cacheHint.tags ?? []).filter((tag) => tag === "projects");
  const { references } = entry as unknown as RawEntry;
  const replacedBy = references?.replaced_by?.entries?.[0];
  const replacementId = project?.replacement?.href?.startsWith("/projects/") ? text(replacedBy?.data?.id) : "";
  return {
    project,
    isPreview: previewing,
    cacheHint: {
      ...list.cacheHint,
      ...cacheHint,
      tags: [...new Set([...(cacheHint.tags ?? []), ...collectionTags, ...(replacementId ? [replacementId] : [])])],
    },
  };
}
