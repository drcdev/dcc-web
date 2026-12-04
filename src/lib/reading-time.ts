// Reading time arithmetic (research R6; FR-005, FR-021). Words are runs of characters between
// whitespace, and a reading time is 225 words a minute, rounded up, at least 1. This module imports
// nothing, so the Worker can use it: the Sätteri plugin that counts a file's words is in
// src/lib/markdown/markdown-reading-time.ts (slice 8, research R10).

const WORDS_PER_MINUTE = 225;

/** Words: runs of characters between whitespace. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Whole minutes for a number of words: 225 a minute, rounded up, at least 1. */
export function minutesForWords(words: number): number {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** The words a Portable Text body shows: text blocks, code, and captions. Never throws (FR-013). */
function portableTextToText(blocks: unknown): string {
  if (!Array.isArray(blocks)) return "";
  const parts: string[] = [];
  for (const block of blocks as unknown[]) {
    if (typeof block !== "object" || block === null) continue;
    const { _type, children, code, caption } = block as Record<string, unknown>;
    if (Array.isArray(children)) {
      for (const child of children as unknown[]) {
        const text = (child as { text?: unknown } | null)?.text;
        if (typeof text === "string") parts.push(text);
      }
    }
    if (_type === "code" && typeof code === "string") parts.push(code);
    if (typeof caption === "string") parts.push(caption);
  }
  return parts.join(" ");
}

/**
 * Whole minutes to read this text, or this Portable Text body (an EmDash post's `content`). An empty
 * or unusable body is 1 minute. The module imports nothing, so the Worker can use it.
 */
export function readingMinutes(content: string | readonly unknown[] | null | undefined): number {
  return minutesForWords(countWords(typeof content === "string" ? content : portableTextToText(content)));
}
