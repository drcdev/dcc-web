// The view of the career timeline (specs/041-career-timeline; slice 11, data-model.md section 3): sorts and
// formats, and holds no query. src/lib/cms/career.ts reads the entries and resolves each step's related posts,
// and passes the steps in, so these functions need no EmDash runtime and the CareerTimeline client bundle
// never reaches it.
import { categoryIds, type CategoryId } from "./career-filter.ts";
import { MONTH } from "../content-model.ts";

export interface Award {
  name: string;
  year: number;
  /** An https address; any other stored link is left out. */
  href?: string;
}

/** A career step as the reader hands it over: the slug as `id`, the stored fields (snake case) beside it, related posts resolved. */
export interface StepEntry {
  id: string;
  role: string;
  organization: string;
  start: string;
  end: string;
  scope?: string;
  decision?: string;
  changed?: string;
  wish?: string;
  next_move?: string;
  achievements?: ReadonlyArray<{ item: string }>;
  leadership?: ReadonlyArray<{ item: string }>;
  awards?: ReadonlyArray<{ name: string; year: number; link?: string }>;
  volunteer?: boolean;
  posts?: ReadonlyArray<{ title: string; href: string }>;
}

export interface Part {
  label: string;
  text: string;
}

export interface TimelineStep {
  id: string;
  role: string;
  organization: string;
  start: string;
  /** `YYYY-MM` or `present`. */
  end: string;
  /** Display period, for example "Oct 2014 – Sep 2016". */
  period: string;
  parts: Part[];
  achievements: string[];
  leadership: string[];
  awards: Award[];
  /** A volunteer role (FR-004a): the Volunteer category. */
  volunteer: boolean;
  /** Related posts resolved to title and address; filled from User Story 2. */
  posts: { title: string; href: string }[];
}

export interface Timeline {
  steps: TimelineStep[];
  categories: CategoryId[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2016-09` becomes "Sep 2016". */
export function formatMonth(month: string): string {
  const [year, number] = month.split("-");
  return `${MONTHS[Number(number) - 1]} ${year}`;
}

/** "Oct 2014 – Sep 2016", or "Jun 2026 – present". */
export function formatPeriod(start: string, end: string): string {
  return `${formatMonth(start)} – ${end === "present" ? "present" : formatMonth(end)}`;
}

/** Plain text on one line: a line break inside a field is not kept (FR-003b). */
const oneLine = (text: string): string => text.replace(/\s*\r?\n\s*/g, " ").trim();

const partFields = [
  ["scope", "Scope"],
  ["decision", "Key decision"],
  ["changed", "What changed in how I worked"],
  ["wish", "What I wish I'd known"],
  ["next_move", "The skill that led to the next move"],
] as const;

/** The steps newest first by start month, ties by slug descending (data-model.md section 3, rule 1). */
const newestFirst = (a: StepEntry, b: StepEntry) => b.start.localeCompare(a.start) || b.id.localeCompare(a.id);

/** The view the component renders: steps in order with only the parts present, and the used categories. The newest step is the current role, so its next move is left out (rule 25). */
export function buildTimeline(entries: readonly StepEntry[]): Timeline {
  const steps = entries
    .filter((entry) => MONTH.test(entry.start))
    .sort(newestFirst)
    .map((entry, index): TimelineStep => ({
      id: entry.id,
      role: oneLine(entry.role),
      organization: oneLine(entry.organization),
      start: entry.start,
      end: entry.end,
      period: formatPeriod(entry.start, entry.end),
      parts: partFields.flatMap(([key, label]) => {
        const value = entry[key];
        return value && !(index === 0 && key === "next_move") ? [{ label, text: oneLine(value) }] : [];
      }),
      achievements: (entry.achievements ?? []).map((row) => oneLine(row.item)),
      leadership: (entry.leadership ?? []).map((row) => oneLine(row.item)),
      awards: (entry.awards ?? []).map((award) => ({
        name: oneLine(award.name),
        year: award.year,
        ...(award.link?.startsWith("https://") ? { href: award.link } : {}),
      })),
      volunteer: entry.volunteer ?? false,
      posts: (entry.posts ?? []).map((post) => ({ title: oneLine(post.title), href: post.href })),
    }));
  const categories = categoryIds.filter((id) => steps.some((step) => stepHas(step, id)));
  return { steps, categories };
}

/** Whether a step uses a category: an item in its list, or for Volunteer the step's own flag (FR-009). */
export function stepHas(step: TimelineStep, id: CategoryId): boolean {
  return id === "volunteer" ? step.volunteer : step[id].length > 0;
}
