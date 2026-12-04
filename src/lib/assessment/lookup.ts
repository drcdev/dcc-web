// Loads assessments for the post components and the post route. The finders and their rules
// (contracts/assessment-data.md rows A4 and A5) live in content/collections/assessment-rules.ts;
// `loadAssessments()` is the only part that needs Astro's content runtime, so it is imported lazily.
import { findAssessment, type Assessment, type Assessments } from "../../content/collections/assessment-rules.ts";

/** Every assessment in the collection, keyed by id (the file name). */
export async function loadAssessments(): Promise<Assessments> {
  const { getCollection } = await import("astro:content");
  const entries = await getCollection("assessments");
  return Object.fromEntries(entries.map((entry) => [entry.id, entry.data]));
}

/** The assessment a component names: from its `data` prop when given (tests), otherwise the collection. */
export async function resolveAssessment(file: string, id: string, data?: Assessment): Promise<Assessment> {
  return data ?? findAssessment(file, id, await loadAssessments());
}

/**
 * The id of the block's own level-2 heading, made from the title (lower-case, punctuation dropped, spaces
 * to hyphens). The section's aria-labelledby names it.
 */
export function headingId(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/**
 * The id of the block's content inside its collapsed `<details>` (FR-001a). Following a link to something
 * inside a closed `<details>` opens it, with JavaScript off too.
 */
export function assessmentContentId(title: string): string {
  return `${headingId(title)}-content`;
}
