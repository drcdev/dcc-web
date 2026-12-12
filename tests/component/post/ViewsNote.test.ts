// ViewsNote (FR-027): one plain paragraph, its text from src/config/blog.ts.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import ViewsNote from "../../../src/components/post/ViewsNote.astro";
import { blog } from "../../../src/config/blog.ts";
import { byName, classList, tags, textOf } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("ViewsNote", () => {
  it("is a plain <p data-views-note> with the configured text and no role", async () => {
    const html = await container.renderToString(ViewsNote);
    const [p] = tags(html).filter((t) => "data-views-note" in t.attrs);
    expect(p!.name).toBe("p");
    expect(p!.attrs.role).toBeUndefined();
    expect("hidden" in p!.attrs).toBe(false);
    expect(textOf(html, "p")).toBe(blog.viewsNote);
    expect(byName(html, "p")).toHaveLength(1);
  });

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
    for (const name of ["mt-4", "text-sm", "italic", "text-dusk-600", "dark:text-dusk-300"]) expect(classList(note!), name).toContain(name);
    expect(byName(html, "p")).toHaveLength(2);
    expect(html).toContain("Fixture views note, with");
    expect(html).toContain("A second paragraph.");
    expect(byName(html, "a").map((a) => a.attrs.href)).toEqual(["/contact/"]);
    expect(html).not.toContain(blog.viewsNote);
    expect(html).not.toMatch(/<h[1-6]\b/);
  });

  it("without widget text keeps today's italic paragraph", async () => {
    const html = await container.renderToString(ViewsNote);
    const [p] = tags(html).filter((t) => "data-views-note" in t.attrs);
    for (const name of ["m-0", "mt-4", "text-sm", "italic", "text-dusk-600", "dark:text-dusk-300"]) expect(classList(p!), name).toContain(name);
  });
});
