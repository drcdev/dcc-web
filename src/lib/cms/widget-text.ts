// The widget text the pages draw (spec 067, E5 part 3 stage 1; plan Decisions 1 and 2): one short note per EmDash
// widget area, read through EmDash's own reader. `widgetTextOf` is pure and holds every filter rule; `readWidgetText`
// is the one read. With no usable widget the place draws its code text. A failed read throws, as `readSiteSettings`
// does. It lives in src/lib/cms/ because that is the one place that may import EmDash.
import { getWidgetAreaWithCacheHint, type WidgetArea } from "emdash";

/** The three areas the site reads; the names are what Don types in the admin. */
export const widgetAreas = {
  footerNote: "footer-note",
  viewsNote: "views-note",
  recentWritingIntro: "recent-writing-intro",
} as const;

export interface WidgetSpan {
  _type: "span";
  _key: string;
  text: string;
  marks: string[];
}
export interface WidgetLink {
  _type: "link";
  _key: string;
  href: string;
}
export interface WidgetParagraph {
  _type: "block";
  _key: string;
  style: "normal";
  markDefs: WidgetLink[];
  children: WidgetSpan[];
}
/** Drawable paragraphs: at least one block, already filtered. */
export type WidgetText = readonly WidgetParagraph[];

const SAFE_ABSOLUTE = /^(https:\/\/|http:\/\/|mailto:)/i;
const SAFE_PATH = /^\/(?![/\\])/;
const UNSAFE_CHARACTER = /[\s\u0000-\u001f\u007f-\u009f]/;
const KEPT_MARKS = new Set(["strong", "em"]);

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

function safeHref(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const href = value.trim();
  // Browsers drop tabs and newlines inside an address, so `/\t/evil` would read as `//evil`: refuse any control
  // character or whitespace anywhere in it (EmDash's own link component did the same check).
  if (UNSAFE_CHARACTER.test(href)) return undefined;
  return SAFE_ABSOLUTE.test(href) || SAFE_PATH.test(href) ? href : undefined;
}

function paragraphOf(block: unknown): WidgetParagraph | undefined {
  if (!record(block) || block._type !== "block") return undefined;
  if (block.style !== undefined && block.style !== "normal") return undefined;
  if (block.listItem !== undefined && block.listItem !== null) return undefined;
  const defs = new Map<string, WidgetLink>();
  for (const def of Array.isArray(block.markDefs) ? block.markDefs : []) {
    if (!record(def) || def._type !== "link" || typeof def._key !== "string") continue;
    const href = safeHref(def.href);
    if (href) defs.set(def._key, { _type: "link", _key: def._key, href });
  }
  const used = new Set<string>();
  const children: WidgetSpan[] = [];
  for (const child of Array.isArray(block.children) ? block.children : []) {
    if (!record(child) || child._type !== "span" || typeof child.text !== "string") continue;
    const marks = (Array.isArray(child.marks) ? child.marks : []).filter(
      (mark): mark is string => typeof mark === "string" && (KEPT_MARKS.has(mark) || defs.has(mark)),
    );
    for (const mark of marks) if (defs.has(mark)) used.add(mark);
    children.push({ _type: "span", _key: typeof child._key === "string" ? child._key : `s${children.length}`, text: child.text, marks });
  }
  if (children.map((child) => child.text).join("").trim() === "") return undefined;
  return {
    _type: "block",
    _key: typeof block._key === "string" ? block._key : "b",
    style: "normal",
    markDefs: [...defs.values()].filter((def) => used.has(def._key)),
    children,
  };
}

/** Pure. The first content widget, in the area's order, with drawable text after the filter; else undefined. */
export function widgetTextOf(area: WidgetArea | null | undefined): WidgetText | undefined {
  for (const widget of area?.widgets ?? []) {
    if (widget.type !== "content" || !Array.isArray(widget.content)) continue;
    const paragraphs = widget.content.map(paragraphOf).filter((paragraph): paragraph is WidgetParagraph => paragraph !== undefined);
    if (paragraphs.length > 0) return paragraphs;
  }
  return undefined;
}

/** The one read. Throws when the read fails. The tag is returned even when the area is missing. */
export async function readWidgetText(name: string): Promise<{ text?: WidgetText; cacheHint: { tags: string[] } }> {
  const { data, cacheHint } = await getWidgetAreaWithCacheHint(name);
  const tags = [...(cacheHint?.tags ?? [])];
  return { text: widgetTextOf(data), cacheHint: { tags: tags.length > 0 ? tags : [`emdash:widget-area:${name}`] } };
}
