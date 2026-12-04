// Reading time arithmetic (research R6; FR-005, FR-021): words are runs of characters between
// whitespace, 225 a minute, rounded up, at least 1. The module holds only this arithmetic, so it
// loads in the Worker: no Sätteri and no `node:fs` (slice 8, research R10).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countWords, minutesForWords, readingMinutes } from "../../src/lib/reading-time.ts";

const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");

describe("readingMinutes", () => {
  it.each([
    ["", 1],
    ["   \n\t ", 1],
    ["one", 1],
    [words(225), 1],
    [words(226), 2],
    [words(450), 2],
    [words(451), 3],
    [words(2250), 10],
  ])("counts %#: %s words give %i minutes", (text, minutes) => {
    expect(readingMinutes(text)).toBe(minutes);
  });

  it("splits on any run of whitespace, including newlines and tabs", () => {
    expect(readingMinutes(`${words(200)}\n\n\n${words(25)}`)).toBe(1);
    expect(readingMinutes(`${words(200)}\n\n\n${words(26)}`)).toBe(2);
    expect(readingMinutes(`a\t\tb    c\n`.repeat(100))).toBe(2); // 300 words
  });

  it("treats punctuation and hyphens as part of a word", () => {
    expect(readingMinutes("well-known, e.g. it's")).toBe(1);
    expect(readingMinutes(`${words(224)} well-known`)).toBe(1);
    expect(readingMinutes(`${words(224)} well - known`)).toBe(2);
  });
});

describe("countWords and minutesForWords", () => {
  it("counts runs between whitespace", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("  a  b\nc ")).toBe(3);
  });

  it("is at least one minute, then rounds up at 225 a minute", () => {
    expect(minutesForWords(0)).toBe(1);
    expect(minutesForWords(225)).toBe(1);
    expect(minutesForWords(226)).toBe(2);
  });
});

describe("module", () => {
  it("imports no Sätteri and no node:fs (FR-005)", () => {
    const source = readFileSync(new URL("../../src/lib/reading-time.ts", import.meta.url), "utf-8");
    expect(source).not.toMatch(/satteri|node:fs|from "fs"/);
  });
});
