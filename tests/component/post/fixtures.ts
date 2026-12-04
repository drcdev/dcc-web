// Post summaries for the post component tests (data-model.md "PostSummary").
import sample from "../../fixtures/assets/sample.png";
import type { PostSummary } from "../../../src/lib/content/post-summary.ts";

export function summary(slug: string, extra: Partial<PostSummary> = {}): PostSummary {
  return {
    slug,
    href: `/writing/${slug}/`,
    title: `Title of ${slug}`,
    summary: `Summary of ${slug}.`,
    date: new Date("2026-08-27"),
    topics: ["agentic-ai"],
    featured: false,
    draft: false,
    minutesRead: 4,
    ...extra,
  };
}

export const withImage = (slug: string, extra: Partial<PostSummary> = {}) =>
  summary(slug, { featureImage: { src: sample, alt: `Picture for ${slug}` }, ...extra });

// The same posts in the shape the EmDash reader returns (`src/lib/cms/posts.ts`, slice 8): the feature
// picture is an EmDash image value, `{ id, src, alt, width, height }`, not an imported `ImageMetadata`.
// Phase 7 (T043) makes this shape the one `PostSummary`; until then the cards still read `src`, so tests
// that use these fixtures fail at run time, not at type-check time.
import type { CmsPostSummary, CmsPostView } from "../../../src/lib/cms/posts.ts";

export const MEDIA_ORIGIN = "https://example.test";

export function imageValue(slug: string, extra: Record<string, unknown> = {}) {
  return {
    id: `media-${slug}`,
    src: `${MEDIA_ORIGIN}/_emdash/api/media/file/${slug}.png`,
    alt: `Picture for ${slug}`,
    width: 1600,
    height: 900,
    ...extra,
  } as unknown as NonNullable<CmsPostSummary["featureImage"]>["value"];
}

export function cmsSummary(slug: string, extra: Partial<CmsPostSummary> = {}): CmsPostSummary {
  const topics = extra.topics ?? ["agentic-ai"];
  return {
    slug,
    href: `/writing/${slug}/`,
    title: `Title of ${slug}`,
    summary: `Summary of ${slug}.`,
    date: new Date("2026-08-27"),
    topics,
    topicRefs: topics.map((id) => ({ id, label: id })) as unknown as CmsPostSummary["topicRefs"],
    featured: false,
    draft: false,
    minutesRead: 4,
    ...extra,
  };
}

export const cmsWithImage = (slug: string, extra: Partial<CmsPostSummary> = {}) =>
  cmsSummary(slug, { featureImage: { value: imageValue(slug), alt: `Picture for ${slug}` }, ...extra });

/** A paragraph in Portable Text. */
export const paragraph = (text: string, key = text) => ({
  _type: "block",
  _key: key,
  style: "normal",
  markDefs: [],
  children: [{ _type: "span", _key: `${key}-s`, text, marks: [] }],
});
export const heading = (text: string, style = "h2") => ({ ...paragraph(text), style });

const tableCell = (text: string, isHeader = false) => ({
  _type: "tableCell",
  _key: `c-${text}`,
  isHeader,
  markDefs: [],
  content: [{ _type: "span", _key: `s-${text}`, text, marks: [] }],
});
/** A two-by-two table node as EmDash's built-in table block stores it. */
export const tableNode = (key: string) => ({
  _type: "table",
  _key: key,
  hasHeaderRow: true,
  rows: [
    { _type: "tableRow", _key: `${key}-r1`, cells: [tableCell(`${key}A`, true), tableCell(`${key}B`, true)] },
    { _type: "tableRow", _key: `${key}-r2`, cells: [tableCell(`${key}1`), tableCell(`${key}2`)] },
  ],
});

export function cmsView(slug: string, extra: Partial<CmsPostView> = {}): CmsPostView {
  return {
    ...cmsSummary(slug),
    content: [paragraph("Body text."), heading("Section")],
    isPreview: false,
    relatedPosts: [],
    ...extra,
  };
}
