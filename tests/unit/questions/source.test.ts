// buildQuestionSource(): the text and hash the questions API reads for one published post, from the
// post's Portable Text body (FR-017, FR-018; specs/022 data-model section 1, Q1 to Q3). Layer: unit.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildQuestionSource } from "../../../src/lib/questions/source.ts";
import { MAX_INPUT_CHARS } from "../../../worker/src/questions/config.ts";

const para = (text: string, style = "normal") => ({
  _type: "block",
  _key: `k${text.length}`,
  style,
  children: [{ _type: "span", _key: "s", text, marks: [] }],
});
const entry = (content: unknown[], over: Record<string, unknown> = {}) => ({
  id: "a-post",
  data: { title: "A title", summary: "A summary.", content, ...over },
});
const base = entry([para("First paragraph."), para("Second paragraph.")]);
const textOf = (content: unknown[]) => buildQuestionSource(entry(content)).text;

describe("buildQuestionSource: hash", () => {
  it("is the SHA-256 of JSON.stringify([title, summary, JSON.stringify(content)]) in lowercase hex", () => {
    const expected = createHash("sha256")
      .update(JSON.stringify(["A title", "A summary.", JSON.stringify(base.data.content)]))
      .digest("hex");
    const { hash } = buildQuestionSource(base);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(expected);
  });

  it("changes when the title, the summary or the body changes", () => {
    const original = buildQuestionSource(base).hash;
    expect(buildQuestionSource(entry(base.data.content, { title: "Other" })).hash).not.toBe(original);
    expect(buildQuestionSource(entry(base.data.content, { summary: "Other." })).hash).not.toBe(original);
    expect(buildQuestionSource(entry([...(base.data.content as unknown[]), para("More.")])).hash).not.toBe(original);
  });

  it("ignores fields that are not inputs, and a preview flag", () => {
    const extra = entry(base.data.content, { date: "2026-01-01", status: "draft", _preview: true });
    expect(buildQuestionSource({ ...extra, _preview: true } as typeof extra).hash).toBe(buildQuestionSource(base).hash);
  });

  it("hashes the whole body, not the cut text", () => {
    const content = Array.from({ length: 40 }, (_, i) => para(`P${i} ${"word ".repeat(200)}`));
    expect(buildQuestionSource(entry(content)).hash).toBe(
      createHash("sha256").update(JSON.stringify(["A title", "A summary.", JSON.stringify(content)])).digest("hex"),
    );
  });
});

describe("buildQuestionSource: text", () => {
  it("keeps the slug, title and summary", () => {
    expect(buildQuestionSource(base)).toMatchObject({ slug: "a-post", title: "A title", summary: "A summary." });
  });

  it("gives paragraphs and headings as text, separated by a blank line", () => {
    expect(textOf([para("Heading", "h2"), para("Body   text\nhere.")])).toBe("Heading\n\nBody text here.");
  });

  it("joins the spans of one block", () => {
    const block = { _type: "block", style: "normal", children: [{ _type: "span", text: "One " }, { _type: "span", text: "two." }] };
    expect(textOf([block])).toBe("One two.");
  });

  it("gives a code block as [code example]", () => {
    expect(textOf([para("Intro."), { _type: "code", code: "const a = 1;" }, para("Outro.")])).toBe("Intro.\n\n[code example]\n\nOutro.");
  });

  it("drops images, and blocks it does not know", () => {
    expect(textOf([para("Before."), { _type: "image", alt: "pic", caption: "cap" }, { _type: "mystery" }, para("After.")])).toBe(
      "Before.\n\nAfter.",
    );
  });

  it("never throws on an empty, missing or odd body", () => {
    expect(textOf([])).toBe("");
    expect(buildQuestionSource({ id: "x", data: { title: "T", summary: "S" } }).text).toBe("");
    expect(textOf([null, 4, { _type: "block" }, { _type: "block", children: [null] }])).toBe("");
  });

  it("cuts at the last paragraph boundary before the cap", () => {
    const paragraph = "word ".repeat(200).trim();
    const result = textOf(Array.from({ length: 40 }, () => para(paragraph)));
    expect(result.length).toBeLessThanOrEqual(MAX_INPUT_CHARS);
    expect(result.length).toBeGreaterThan(MAX_INPUT_CHARS - paragraph.length - 2);
    expect(result.endsWith(paragraph)).toBe(true);
  });
});
