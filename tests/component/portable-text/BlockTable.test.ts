// BlockTable draws EmDash's Portable Text `table` node (slice 6, #219; "Built-in blocks are
// tested as a reader sees them" in docs/testing.md): a focusable, labelled scroll region around a table, reusing the
// classes the site's scrolling tables use, with no `style` attribute (Content Security Policy). Layer: component,
// because the node-to-markup mapping is a pure function of the node; the running page is covered in
// tests/e2e/built-in-blocks.spec.ts.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import BlockTable from "../../../src/components/portable-text/BlockTable.astro";
import { byName, classList, tags } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const cell = (text: string, isHeader = false) => ({
  _type: "tableCell",
  _key: `c-${text}`,
  isHeader,
  markDefs: [],
  content: [{ _type: "span", _key: `s-${text}`, text, marks: [] }],
});
const row = (key: string, ...cells: ReturnType<typeof cell>[]) => ({ _type: "tableRow", _key: key, cells });
const node = {
  _type: "table",
  _key: "t1",
  hasHeaderRow: true,
  rows: [row("r1", cell("A", true), cell("B", true)), row("r2", cell("1"), cell("2")), row("r3", cell("3"), cell("4"))],
};

describe("BlockTable", () => {
  it("wraps the table in a labelled, focusable scroll region", async () => {
    const html = await container.renderToString(BlockTable, { props: { node } });
    const [region] = byName(html, "div");
    expect(classList(region!)).toContain("table-wrapper");
    expect(region!.attrs.role).toBe("region");
    expect(region!.attrs["aria-label"]).toBeTruthy();
    expect(region!.attrs.tabindex).toBe("0");
    expect(html.indexOf("<table")).toBeGreaterThan(html.indexOf("<div"));
    expect(html.indexOf("</table>")).toBeLessThan(html.indexOf("</div>"));
  });

  it("keeps every row and cell, header cells as th", async () => {
    const html = await container.renderToString(BlockTable, { props: { node } });
    expect(byName(html, "tr")).toHaveLength(3);
    expect(byName(html, "th")).toHaveLength(2);
    expect(byName(html, "td")).toHaveLength(4);
    for (const text of ["A", "B", "1", "2", "3", "4"]) expect(html).toContain(`>${text}<`);
  });

  it("writes no style attribute and runs no script", async () => {
    const html = await container.renderToString(BlockTable, { props: { node } });
    expect(tags(html).filter((t) => "style" in t.attrs)).toEqual([]);
    expect(byName(html, "script")).toHaveLength(0);
  });
});
