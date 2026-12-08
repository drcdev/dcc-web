// The career timeline the About page draws (slice 11, FR-007 to FR-009; data-model.md sections 2 and 3). One list
// query of the published `career_steps` entries, one query of the link table for all their related posts
// (career-links.ts), and the posts the draw already read, matched by translation group. A failed read throws,
// so the page answers the error page (SC3, SC6).
import { getEmDashCollection } from "emdash";
import { buildTimeline, type StepEntry, type Timeline } from "../content/career-view.ts";
import { readCareerLinks } from "./career-links.ts";
import type { CmsCacheHint } from "./posts.ts";
import { postsForRequest } from "./request-posts.ts";

interface RawEntry {
  id: string;
  data: Record<string, unknown>;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const optionalText = (value: unknown): string | undefined => (typeof value === "string" && value.trim() !== "" ? value : undefined);
const rows = <T>(value: unknown, pick: (row: Record<string, unknown>) => T | undefined): T[] =>
  Array.isArray(value) ? value.flatMap((row) => (row && typeof row === "object" ? (pick(row as Record<string, unknown>) ?? []) : [])) : [];

function toStep(entry: RawEntry, posts: StepEntry["posts"]): StepEntry {
  const { data } = entry;
  const items = (value: unknown) => rows(value, (row) => (typeof row.item === "string" && row.item.trim() !== "" ? { item: row.item } : undefined));
  const step: StepEntry = {
    id: entry.id,
    role: text(data.role),
    organization: text(data.organization),
    start: text(data.start),
    end: text(data.end),
    achievements: items(data.achievements),
    leadership: items(data.leadership),
    awards: rows(data.awards, (row) =>
      typeof row.name === "string" && typeof row.year === "number" ? { name: row.name, year: row.year, ...(typeof row.link === "string" && row.link !== "" ? { link: row.link } : {}) } : undefined,
    ),
    volunteer: data.volunteer === true,
    posts,
  };
  for (const [key, stored] of [["scope", "scope"], ["decision", "decision"], ["changed", "changed"], ["wish", "wish"], ["next_move", "next_move"]] as const) {
    const value = optionalText(data[stored]);
    if (value) step[key] = value;
  }
  return step;
}

/** The career timeline to draw. Throws when a read fails. */
export async function getCareerTimeline(request: Request): Promise<{ timeline: Timeline; cacheHint: CmsCacheHint }> {
  const { entries, error, cacheHint } = await getEmDashCollection("career_steps", { status: "published" });
  if (error) throw error;
  const raw = entries as unknown as RawEntry[];
  if (raw.length === 0) return { timeline: { steps: [], categories: [] }, cacheHint };
  const groups = raw.map((entry) => text(entry.data.translationGroup)).filter((group) => group !== "");
  const [{ posts }, links] = await Promise.all([postsForRequest(request), readCareerLinks(groups)]);
  const byGroup = new Map(posts.flatMap((post) => (post.group ? [[post.group, post] as const] : [])));
  const steps = raw.map((entry) => {
    const shown = new Set<string>();
    const related = (links.get(text(entry.data.translationGroup)) ?? []).flatMap((group) => {
      const post = byGroup.get(group);
      if (!post || shown.has(post.slug)) return [];
      shown.add(post.slug);
      return [{ title: post.title, href: post.href }];
    });
    return toStep(entry, related);
  });
  return { timeline: buildTimeline(steps), cacheHint };
}
