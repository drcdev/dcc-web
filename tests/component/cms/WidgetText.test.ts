// WidgetText (spec 067): draws the paragraphs `widgetTextOf` already filtered, with plain Astro markup and no
// EmDash renderer (the production-build guard keeps `fs` out of every page's chunk). Layer: component.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import WidgetText from "../../../src/lib/cms/WidgetText.astro";
import type { WidgetText as Text } from "../../../src/lib/cms/widget-text.ts";
import { byName, tags } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const span = (text: string, marks: string[] = []) => ({ _type: "span" as const, _key: `s-${text}`, text, marks });
const block = (children: ReturnType<typeof span>[], hrefs: Record<string, string> = {}) => ({
  _type: "block" as const,
  _key: "b",
  style: "normal" as const,
  markDefs: Object.entries(hrefs).map(([key, href]) => ({ _type: "link" as const, _key: key, href })),
  children,
});
const render = (text: Text) => container.renderToString(WidgetText, { props: { text } });

describe("WidgetText", () => {
  it("draws one <p> per paragraph", async () => {
    const html = await render([block([span("One")]), block([span("Two")])]);
    expect(byName(html, "p")).toHaveLength(2);
    expect(html).toContain("One");
    expect(html).toContain("Two");
  });

  it("escapes text and never draws raw HTML", async () => {
    const html = await render([block([span('<script>alert(1)</script><img src=x onerror="y">')])]);
    expect(byName(html, "script")).toHaveLength(0);
    expect(byName(html, "img")).toHaveLength(0);
    expect(html).toContain("&lt;script&gt;");
  });

  it("draws bold and italic, together in a fixed order", async () => {
    const html = await render([block([span("a", ["strong"]), span("b", ["em"]), span("c", ["strong", "em"])])]);
    expect(html).toContain("<strong>a</strong>");
    expect(html).toContain("<em>b</em>");
    expect(html).toMatch(/<(strong|em)><(strong|em)>c<\/\2><\/\1>/);
  });

  it("draws a link as a plain <a href> in the same tab, with bold inside it", async () => {
    const html = await render([block([span("go", ["L", "strong"])], { L: "https://example.com/a?x=1&y=2" })]);
    const a = byName(html, "a");
    expect(a).toHaveLength(1);
    expect(a[0]!.attrs).toEqual({ href: "https://example.com/a?x=1&y=2" });
    expect(html).toMatch(/<a [^>]*><strong>go<\/strong><\/a>/);
  });

  it("joins adjacent spans that share a link into one anchor per span without extra attributes", async () => {
    const html = await render([block([span("x", ["L"]), span(" y")], { L: "/about/" })]);
    expect(tags(html).filter((t) => t.name === "a").every((t) => Object.keys(t.attrs).join() === "href")).toBe(true);
  });
});
