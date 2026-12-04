// Prepares one post for the questions API (specs/022 research R3 and R4, data-model section 1).
// Pure: the build writes the result to `/writing/<slug>/question-source.json` and renders the same
// hash on the post page. The Worker reads that file and never accepts text from a caller.
import { createHash } from "node:crypto";
// The one place the input cap lives, imported as ContactForm.astro imports the contact rules.
import { MAX_INPUT_CHARS } from "../../../worker/src/questions/config.ts";

export interface QuestionSource {
  slug: string;
  title: string;
  summary: string;
  /** The body as plain text, at most MAX_INPUT_CHARS characters, cut at a paragraph boundary. */
  text: string;
  /** SHA-256 of JSON.stringify([title, summary, raw body]), 64 lowercase hex characters. */
  hash: string;
}

/** Turns the raw MDX body into plain text (research R4). */
function plainText(body: string): string {
  const withoutCode = body.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, "[code example]");
  return withoutCode
    .split("\n")
    .filter((line) => !/^\s*(import|export)\s/.test(line))
    .join("\n")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

/** Cuts at the last paragraph boundary at or before `limit`; one oversized paragraph is cut hard. */
function capAtParagraph(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const boundary = text.lastIndexOf("\n\n", limit);
  return boundary > 0 ? text.slice(0, boundary) : text.slice(0, limit);
}

export function prepareQuestionSource({
  slug,
  title,
  summary,
  body,
}: {
  slug: string;
  title: string;
  summary: string;
  body: string;
}): QuestionSource {
  const hash = createHash("sha256").update(JSON.stringify([title, summary, body])).digest("hex");
  return { slug, title, summary, text: capAtParagraph(plainText(body), MAX_INPUT_CHARS), hash };
}

// ---- From an EmDash post (slice 8, FR-017, FR-018) -------------------------------------------------
// The same record, built from the post's Portable Text body. EmDash's own `extractPlainText` is not
// used: it keeps code and image text, and the questions read a code block as `[code example]` and no
// image text at all. This file must stay import-free of `emdash` (src/lib/cms/ is the only place that
// reads the CMS; the entry is passed in), like `reading-time.ts`.

/** A post entry as the questions need it: its slug and the three fields that make the hash. */
export interface QuestionEntry {
  id: string;
  data: { title?: unknown; summary?: unknown; content?: unknown };
}

/** The text of a Portable Text body: one paragraph per text block, code as a placeholder, images dropped. */
function portableText(content: unknown): string {
  if (!Array.isArray(content)) return "";
  const paragraphs: string[] = [];
  for (const block of content as unknown[]) {
    if (typeof block !== "object" || block === null) continue;
    const { _type, children } = block as { _type?: unknown; children?: unknown };
    if (_type === "code") {
      paragraphs.push("[code example]");
    } else if (_type === "block" && Array.isArray(children)) {
      const line = (children as unknown[])
        .map((child) => (typeof (child as { text?: unknown } | null)?.text === "string" ? (child as { text: string }).text : ""))
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (line) paragraphs.push(line);
    }
  }
  return paragraphs.join("\n\n");
}

/** The question source of a published post entry. The hash covers title, summary and the whole body. */
export function buildQuestionSource(entry: QuestionEntry): QuestionSource {
  const title = typeof entry.data.title === "string" ? entry.data.title : "";
  const summary = typeof entry.data.summary === "string" ? entry.data.summary : "";
  const content = entry.data.content ?? [];
  const hash = createHash("sha256").update(JSON.stringify([title, summary, JSON.stringify(content)])).digest("hex");
  return { slug: entry.id, title, summary, text: capAtParagraph(portableText(content), MAX_INPUT_CHARS), hash };
}
