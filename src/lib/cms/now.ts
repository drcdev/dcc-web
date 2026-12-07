// The Now entry the home page draws (slice 11, FR-004, FR-005; data-model.md sections 2 and 3). One list query of
// the published `now` entries through EmDash's documented query function; the newest `updated` wins. A failed
// query throws, so the page answers the error page and never a page without the section (SC3, SC6).
import { getEmDashCollection } from "emdash";
import type { CmsCacheHint } from "./posts.ts";

export interface NowView {
  /** `YYYY-MM-DD`, the UTC day of the stored datetime; absent when unreadable. */
  updated?: string;
  topics: { workingOn: string; reading: string; mbaResearch: string; aiExperiments: string };
  /** Present only when both stored fields hold text. */
  openTo?: { sentence: string; label: string };
}

interface RawEntry {
  id: string;
  data: Record<string, unknown>;
}

function time(value: unknown): number | undefined {
  if (value instanceof Date || (typeof value === "string" && value !== "")) {
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? undefined : ms;
  }
  return undefined;
}

/** Plain text on one line (data-model.md section 3, rule 6). */
function line(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s*\r?\n\s*/g, " ").trim() : "";
}

/** Newest first: `updated`, then `publishedAt`, then `updatedAt`, then the later slug (rule 2). */
function newer(a: RawEntry, b: RawEntry): number {
  for (const key of ["updated", "publishedAt", "updatedAt"]) {
    const x = time(a.data[key]) ?? Number.NEGATIVE_INFINITY;
    const y = time(b.data[key]) ?? Number.NEGATIVE_INFINITY;
    if (x !== y) return x < y ? 1 : -1;
  }
  return b.id.localeCompare(a.id);
}

function toView(entry: RawEntry): NowView {
  const { data } = entry;
  const updated = time(data.updated);
  const sentence = line(data.open_to);
  const label = line(data.open_to_link_label);
  return {
    ...(updated === undefined ? {} : { updated: new Date(updated).toISOString().slice(0, 10) }),
    topics: { workingOn: line(data.working_on), reading: line(data.reading), mbaResearch: line(data.mba_research), aiExperiments: line(data.ai_experiments) },
    ...(sentence && label ? { openTo: { sentence, label } } : {}),
  };
}

/** The Now entry to draw, or null when none is published. Throws when the read fails. */
export async function getNow(request: Request): Promise<{ now: NowView | null; cacheHint: CmsCacheHint }> {
  void request;
  const { entries, error, cacheHint } = await getEmDashCollection("now", { status: "published" });
  if (error) throw error;
  const usable = (entries as unknown as RawEntry[]).filter((entry) => ["working_on", "reading", "mba_research", "ai_experiments"].some((key) => line(entry.data[key]) !== ""));
  const [newest] = usable.sort(newer);
  return { now: newest ? toView(newest) : null, cacheHint };
}
