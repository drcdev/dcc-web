// Guard: tests read the real content files (the career steps, the reading paths, the Now file) through
// tests/helpers/content.ts and never name their copy, so rewriting one never needs a test edit. Pages, posts
// and projects are in EmDash, and their tests use fixtures from the seed (slice 9, FR-026). Unit layer: it reads files and
// builds nothing. The needles come from the content, so the guard needs no upkeep.
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { careerSteps, now, readingPaths } from "../../helpers/content.ts";
import { filesUnder } from "../../helpers/files.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const thisFile = fileURLToPath(import.meta.url);

/**
 * Content copy that a test must not restate: each external link a career step or the Now body names (as a plain
 * substring), and each multi-word career role and reading-path title (as a quoted string literal). Addresses,
 * file names and single-word labels are not needles: they are routes and navigation labels that shell tests use
 * as site configuration, and comments reuse the same words.
 */
export function contentNeedles(): string[] {
  const needles: string[] = [];
  const links = (text: string) => [...text.matchAll(/(?:\]\(|href:\s*"?)(https?:\/\/[^)\s"]+)/g)].map((match) => match[1]);
  for (const step of careerSteps) needles.push(...links(readFileSync(join(root, step.file), "utf-8")));
  if (now) needles.push(...links(now.body));
  const phrases = [...careerSteps.map((step) => step.data.role), ...readingPaths.map((path) => path.data.title)];
  for (const phrase of phrases) {
    if (typeof phrase !== "string" || phrase.split(/\s+/).length < 2) continue;
    for (const quote of ['"', "'", "`"]) needles.push(`${quote}${phrase}${quote}`);
  }
  return [...new Set(needles)];
}

/** The needles that appear in `text`. */
export function findNeedles(text: string, needles: readonly string[]): string[] {
  return needles.filter((needle) => needle.length > 0 && text.includes(needle));
}

function sourceFiles(dir: string): string[] {
  return filesUnder(dir).filter((path) => /\.(ts|tsx|mts|js|mjs)$/.test(path));
}

describe("no real content named in tests", () => {
  const needles = contentNeedles();

  it("flags a snippet that quotes a real title or names a real link", () => {
    const heading = contentNeedles().find((needle) => needle.startsWith('"'));
    const link = contentNeedles().find((needle) => needle.startsWith("http"));
    expect(heading, "a real content file has a multi-word title").toBeDefined();
    expect(link, "a real content file has an external link").toBeDefined();
    expect(findNeedles(`getByText(${heading})`, needles)).toContain(heading);
    expect(findNeedles(`href="${link}"`, needles)).toContain(link);
    expect(findNeedles('getByText("An example heading")', needles)).toEqual([]);
  });

  const files = ["tests/e2e", "tests/build", "tests/unit/content"]
    .flatMap((dir) => sourceFiles(join(root, dir)))
    .filter((file) => file !== thisFile);

  it("scans test files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((file) => relative(root, file)))("%s names no real content", (file) => {
    const found = findNeedles(readFileSync(join(root, file), "utf8"), needles);
    expect(
      found,
      `${file} names real content (${found.join(", ")}); read it through tests/helpers/content.ts instead`,
    ).toEqual([]);
  });
});
