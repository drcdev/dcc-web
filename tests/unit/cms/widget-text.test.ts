// The widget text reader (spec 067, FR-001, FR-002, FR-008, FR-009): the pure filter holds every rule; the reader is
// checked with EmDash mocked. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getWidgetAreaWithCacheHint = vi.fn();
vi.mock("emdash", () => ({ getWidgetAreaWithCacheHint }));

const { widgetAreas, widgetTextOf, readWidgetText } = await import("../../../src/lib/cms/widget-text.ts");

type Area = NonNullable<Parameters<typeof widgetTextOf>[0]>;

const span = (text: string, marks: string[] = []) => ({ _type: "span", _key: `s-${text}`, text, marks });
const para = (children: unknown[], extra: Record<string, unknown> = {}) => ({
  _type: "block",
  _key: "b1",
  style: "normal",
  markDefs: [],
  children,
  ...extra,
});
const content = (...blocks: unknown[]) => ({ id: "w1", type: "content", title: "A label", content: blocks });
const area = (...widgets: unknown[]): Area => ({ id: "a", name: "n", label: "N", widgets }) as unknown as Area;
const textOf = (...blocks: unknown[]) => widgetTextOf(area(content(...blocks)));

beforeEach(() => {
  getWidgetAreaWithCacheHint.mockReset();
});

describe("widgetAreas", () => {
  it("names the three areas", () => {
    expect(widgetAreas).toEqual({ footerNote: "footer-note", viewsNote: "views-note", recentWritingIntro: "recent-writing-intro" });
  });
});

describe("widgetTextOf: the filter", () => {
  it("keeps a normal paragraph rebuilt without extra keys", () => {
    expect(textOf(para([span("Hello")], { textAlign: "center", extra: 1 }))).toEqual([
      { _type: "block", _key: "b1", style: "normal", markDefs: [], children: [{ _type: "span", _key: "s-Hello", text: "Hello", marks: [] }] },
    ]);
  });

  it("keeps a block with no style as normal", () => {
    const { style, ...bare } = para([span("Hi")]);
    expect(style).toBe("normal");
    expect(textOf(bare)?.[0]?.style).toBe("normal");
  });

  it("drops headings, quotes, list items and non-block types", () => {
    const kept = para([span("Kept")], { _key: "k" });
    const text = textOf(
      para([span("h")], { style: "h2", _key: "h" }),
      para([span("q")], { style: "blockquote", _key: "q" }),
      para([span("l")], { listItem: "bullet", level: 1, _key: "l" }),
      { _type: "image", _key: "i" },
      { _type: "table", _key: "t" },
      { _type: "code", _key: "c", code: "x" },
      { _type: "mystery", _key: "m" },
      kept,
    );
    expect(text?.map((block) => block._key)).toEqual(["k"]);
  });

  it("keeps only span children", () => {
    const text = textOf(para([span("A"), { _type: "inlineThing", _key: "x", text: "no" }, { _type: "span", _key: "n", text: 5 }, span("B")]));
    expect(text?.[0]?.children.map((child) => child.text)).toEqual(["A", "B"]);
  });

  it("keeps strong and em and reduces other marks to plain text", () => {
    const text = textOf(para([span("a", ["strong", "em"]), span("b", ["underline", "strike-through", "code", "superscript", "subscript"]), span("c", ["strong", "code"])]));
    expect(text?.[0]?.children.map((child) => child.marks)).toEqual([["strong", "em"], [], ["strong"]]);
    expect(text?.[0]?.children.map((child) => child.text)).toEqual(["a", "b", "c"]);
  });

  it("drops the empty block and a whitespace-only block", () => {
    expect(textOf(para([]), para([span("  \n ")]))).toBeUndefined();
    expect(textOf(para([span("  ")], { _key: "e" }), para([span("x")], { _key: "k" }))?.map((block) => block._key)).toEqual(["k"]);
  });

  it("never keeps the Title", () => {
    expect(JSON.stringify(textOf(para([span("Body")])))).not.toContain("A label");
  });
});

describe("widgetTextOf: the link check", () => {
  const linked = (href: unknown, extra: Record<string, unknown> = {}) =>
    textOf(para([span("go", ["L"])], { markDefs: [{ _type: "link", _key: "L", href, ...extra }] }));
  const link = (href: unknown, extra?: Record<string, unknown>) => linked(href, extra)?.[0]?.markDefs;

  it.each(["https://example.com/a", "http://example.com", "mailto:don@example.com", "/about/", "  https://example.com  ", "HTTPS://EXAMPLE.COM"])(
    "keeps %s",
    (href) => {
      expect(link(href)).toEqual([{ _type: "link", _key: "L", href: href.trim() }]);
      expect(linked(href)?.[0]?.children[0]?.marks).toEqual(["L"]);
    },
  );

  it.each(["javascript:alert(1)", "data:text/html,x", "#top", "tel:+1555", "page/one", "//evil.example", "/\\evil.example", "", "   ", 5, undefined, "/\t/evil.example", "/\n/evil.example", "java\nscript:alert(1)", "\u0001javascript:alert(1)", "https://exa\tmple.com", "https://example.com/a b", "/\u2028/evil.example", "\u0000/about/"])(
    "refuses %s and keeps the text",
    (href) => {
      expect(link(href)).toEqual([]);
      expect(linked(href)?.[0]?.children).toEqual([{ _type: "span", _key: "s-go", text: "go", marks: [] }]);
    },
  );

  it("drops blank and title from a kept link", () => {
    expect(link("https://example.com", { blank: true, title: "T" })).toEqual([{ _type: "link", _key: "L", href: "https://example.com" }]);
  });

  it("drops a mark whose markDef is missing or not a link", () => {
    const text = textOf(para([span("x", ["Z", "M"])], { markDefs: [{ _type: "other", _key: "M", href: "https://example.com" }] }));
    expect(text?.[0]?.children[0]?.marks).toEqual([]);
    expect(text?.[0]?.markDefs).toEqual([]);
  });
});

describe("widgetTextOf: empty rules", () => {
  it("gives undefined with no area", () => {
    expect(widgetTextOf(null)).toBeUndefined();
    expect(widgetTextOf(undefined)).toBeUndefined();
  });

  it("gives undefined for no widgets and for menu or component widgets only", () => {
    expect(widgetTextOf(area())).toBeUndefined();
    expect(widgetTextOf(area({ id: "m", type: "menu", menuName: "x" }, { id: "c", type: "component", componentId: "y" }))).toBeUndefined();
  });

  it("gives undefined for no content, non-array content, all blocks dropped and whitespace only", () => {
    expect(widgetTextOf(area({ id: "w", type: "content" }))).toBeUndefined();
    expect(widgetTextOf(area({ id: "w", type: "content", content: "text" }))).toBeUndefined();
    expect(widgetTextOf(area({ id: "w", type: "content", content: null }))).toBeUndefined();
    expect(textOf(para([span("h")], { style: "h1" }))).toBeUndefined();
    expect(textOf(para([span("   ")]))).toBeUndefined();
    expect(textOf()).toBeUndefined();
  });

  it("draws the first content widget that has drawable text, in order", () => {
    const first = { id: "1", type: "content", content: [para([span("")])] };
    const second = { id: "2", type: "content", content: [para([span("Second")], { _key: "two" })] };
    const third = { id: "3", type: "content", content: [para([span("Third")], { _key: "three" })] };
    const text = widgetTextOf(area({ id: "m", type: "menu" }, first, second, third));
    expect(text?.map((block) => block._key)).toEqual(["two"]);
  });
});

describe("readWidgetText", () => {
  it("reads the named area and returns its text and tag", async () => {
    const data = area(content(para([span("Hello")])));
    getWidgetAreaWithCacheHint.mockResolvedValue({ data, cacheHint: { tags: ["emdash:widget-area:footer-note"] } });
    const result = await readWidgetText("footer-note");
    expect(getWidgetAreaWithCacheHint).toHaveBeenCalledWith("footer-note");
    expect(result.text?.[0]?.children[0]?.text).toBe("Hello");
    expect(result.cacheHint).toEqual({ tags: ["emdash:widget-area:footer-note"] });
  });

  it("returns the tag with no text when the area is missing", async () => {
    getWidgetAreaWithCacheHint.mockResolvedValue({ data: null, cacheHint: { tags: ["emdash:widget-area:views-note"] } });
    const result = await readWidgetText("views-note");
    expect(result.text).toBeUndefined();
    expect(result.cacheHint.tags).toEqual(["emdash:widget-area:views-note"]);
  });

  it("falls back to the area tag when the hint has none", async () => {
    getWidgetAreaWithCacheHint.mockResolvedValue({ data: null, cacheHint: {} });
    expect((await readWidgetText("x")).cacheHint.tags).toEqual(["emdash:widget-area:x"]);
  });

  it("rethrows a failed read", async () => {
    getWidgetAreaWithCacheHint.mockImplementation(async () => {
      throw new Error("db down");
    });
    await expect(readWidgetText("footer-note")).rejects.toThrow("db down");
  });
});
