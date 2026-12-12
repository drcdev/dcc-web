// ViewsNote (FR-027, spec 067): the widget text in a small italic caption, nothing without it.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import ViewsNote from "../../../src/components/post/ViewsNote.astro";
import { byName, classList, tags } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("ViewsNote", () => {
  const TEXT = [
    {
      _type: "block" as const,
      _key: "v1",
      style: "normal" as const,
      markDefs: [{ _type: "link", _key: "l1", href: "/contact/" }],
      children: [
        { _type: "span" as const, _key: "v1a", text: "Fixture views note, with ", marks: [] as string[] },
        { _type: "span" as const, _key: "v1b", text: "a link", marks: ["l1"] },
      ],
    },
    {
      _type: "block" as const,
      _key: "v2",
      style: "normal" as const,
      markDefs: [],
      children: [{ _type: "span" as const, _key: "v2a", text: "A second paragraph.", marks: [] as string[] }],
    },
  ];

  it("with widget text draws a div[data-views-note] with the caption classes, the paragraphs and the link, and no heading (FR-005)", async () => {
    const html = await container.renderToString(ViewsNote, { props: { text: TEXT } });
    const [note] = tags(html).filter((t) => "data-views-note" in t.attrs);
    expect(note!.name).toBe("div");
    expect(note!.attrs.role).toBeUndefined();
    expect("hidden" in note!.attrs).toBe(false);
    for (const name of ["mt-4", "text-sm", "italic", "text-dusk-600", "dark:text-dusk-300"]) expect(classList(note!), name).toContain(name);
    expect(byName(html, "p")).toHaveLength(2);
    expect(html).toContain("Fixture views note, with");
    expect(html).toContain("A second paragraph.");
    expect(byName(html, "a").map((a) => a.attrs.href)).toEqual(["/contact/"]);
    expect(html).not.toMatch(/<h[1-6]\b/);
  });

  it("without widget text draws nothing", async () => {
    const html = await container.renderToString(ViewsNote);
    expect(html.trim()).toBe("");
  });
});
