// The Comparison starter section (specs/065-starter-sections/plan.md, "The Comparison section"): a lead
// paragraph, an empty comparison table and a closing paragraph, with no heading. Both seed files hold the
// same entry, so both tests call this one check.
import { expect } from "vitest";
import type { SeedSection } from "./project-story-section.ts";

type Cell = { content: Array<{ text?: string }>; isHeader?: boolean };
type Table = { _type: "table"; hasHeaderRow?: boolean; rows: Array<{ cells: Cell[] }> };

const cellText = (cell: Cell) => cell.content.map((span) => span.text ?? "").join("");

export function expectComparisonSection(file: object): void {
  const section = ((file as { sections?: unknown }).sections as SeedSection[] | undefined)?.find((entry) => entry.slug === "comparison");
  expect(section, "a comparison section").toBeDefined();
  expect(section!.title).toBe("Comparison");
  expect((section!.description ?? "").length).toBeGreaterThan(0);
  expect(section!.source).toBe("user");
  const blocks = section!.content;
  // No heading, so it fits under any level-2 heading.
  expect(blocks.some((block) => block._type === "block" && /^h\d$/.test(String(block.style)))).toBe(false);
  expect(blocks.map((block) => block._type)).toEqual(["block", "table", "block"]);
  for (const block of [blocks[0]!, blocks[2]!]) {
    const children = block.children as Array<{ text?: string }>;
    expect(children.map((child) => child.text ?? "").join("")).toBe("");
  }
  const table = blocks[1] as unknown as Table;
  expect(table.hasHeaderRow).toBe(true);
  expect(table.rows).toHaveLength(3);
  expect(table.rows[0]!.cells.map(cellText)).toEqual(["Option", "Criterion 1", "Criterion 2", "Criterion 3"]);
  expect(table.rows[0]!.cells.every((cell) => cell.isHeader)).toBe(true);
  for (const row of table.rows.slice(1)) {
    expect(row.cells.map(cellText)).toEqual(["", "", "", ""]);
    expect(row.cells.some((cell) => cell.isHeader)).toBe(false);
  }
}
