// The reusable section a project story starts from, as specs/056-projects-from-emdash/data-model.md
// section 4 describes it. Both seed files hold the same entry, so both tests call this one check.
import { expect } from "vitest";

export interface SeedSection {
  slug: string;
  title?: string;
  description?: string;
  keywords?: string[];
  source?: string;
  content: Array<Record<string, unknown>>;
}

export const findProjectStory = (seed: object): SeedSection | undefined =>
  ((seed as { sections?: unknown }).sections as SeedSection[] | undefined)?.find((section) => section.slug === "project-story");

const textOf = (block: Record<string, unknown>) =>
  ((block.children as Array<{ text?: string }> | undefined) ?? []).map((child) => child.text ?? "").join("");

export function expectProjectStorySection(seed: object): void {
  const section = findProjectStory(seed);
  expect(section, "a project-story section").toBeDefined();
  expect(section!.title).toBe("Project story");
  const blocks = section!.content;
  const headings = blocks.filter((block) => block._type === "block" && block.style === "h2").map(textOf);
  expect(headings).toEqual(["Problem", "Options", "Build", "Lessons"]);
  // An empty table with a header row, between Options and Build.
  const tables = blocks.filter((block) => block._type === "table") as Array<{ hasHeaderRow?: boolean; rows: Array<{ cells: Array<{ content: Array<{ text?: string }>; isHeader?: boolean }> }> }>;
  expect(tables).toHaveLength(1);
  expect(tables[0]!.hasHeaderRow).toBe(true);
  expect(tables[0]!.rows.length).toBeGreaterThanOrEqual(2);
  expect(tables[0]!.rows[0]!.cells.every((cell) => cell.isHeader)).toBe(true);
  for (const row of tables[0]!.rows.slice(1)) for (const cell of row.cells) expect(cell.content.map((span) => span.text ?? "").join("")).toBe("");
  const order = blocks.map((block) => (block._type === "table" ? "table" : block.style === "h2" ? textOf(block) : ""));
  expect(order.filter(Boolean)).toEqual(["Problem", "Options", "table", "Build", "Lessons"]);
}
