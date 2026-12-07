// SC-008 (specs/054-posts-from-emdash, FR-027): the repository holds no post file, post collection,
// post validator, post body component or code highlighter. The repository's own files are the
// observable, so this is a unit guard and needs no running site.
//
// It scans the code and configuration: src, worker, scripts, tests, public and the root config files.
// Prose is outside it: docs/ is corrected by the documentation phase, and specs/, .specify/ and the
// roadmap's history say what used to be here.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const SELF = "tests/unit/site/no-post-files.test.ts";
const SCANNED_DIRS = ["src", "worker", "scripts", "tests", "public", ".github"];
const SCANNED_FILES = ["astro.config.mjs", "package.json", "eslint.config.js", "vitest.config.ts", "playwright.config.ts"];
/** Not text, or generated, or the migration's own source files (see POST_FILES below). */
const SKIPPED = [/(^|\/)node_modules\//, /(^|\/)\.astro\//, /\.(png|jpe?g|webp|avif|gif|svg|woff2?|ico)$/i, /-snapshots\//];
/** Where the post files used to be; the case at the end of this file says they are gone. */
const POST_FILES = "src/content/posts/";
/**
 * The migration script reads post files, so it names the components they use and has its own sample
 * posts. It is deleted in slice 12, with these folders.
 */
/** Tests that assert the highlighter is absent, so they name it. */
const ABSENCE_TESTS = ["tests/unit/site/astro-config.test.ts"];
const MIGRATION = ["scripts/migrate-content/", "tests/unit/migrate-content/", "tests/fixtures/migrate-content/"];

/** What must not appear anywhere in scanned text. */
const BANNED: [string, RegExp][] = [
  ["the posts content collection", /getCollection\(\s*["']posts["']/],
  ["a reference to the posts collection", /reference\(\s*["']posts["']/],
  ["docs/posts.md", /docs\/posts\.md/],
  ["the CodeBlock component", /\bCodeBlock\b/],
  ["the ScrollTable component", /\bScrollTable\b/],
  ["the PostImage component", /\bPostImage\b/],
  ["the Figure component", /<Figure[\s>/]|\bFigure\.astro\b|import\s+Figure\b/],
  ["the PracticalApplication component", /\bPracticalApplication\b/],
  ["the AssessmentLink component", /\bAssessmentLink\b/],
  ["shiki", /shiki/i],
];

function files(dir: string): string[] {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir)).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(join(root, path)).isDirectory() ? files(path) : [path];
  });
}

function scanned(): string[] {
  return [...SCANNED_DIRS.flatMap(files), ...SCANNED_FILES.filter((f) => existsSync(join(root, f)))]
    .filter((path) => path !== SELF && !ABSENCE_TESTS.includes(path))
    .filter((path) => !SKIPPED.some((skip) => skip.test(path)))
    // The migration's source files are content, not code; their body text may use any of these words.
    .filter((path) => !path.startsWith(POST_FILES))
    .filter((path) => !MIGRATION.some((folder) => path.startsWith(folder)));
}

function violations(text: string): string[] {
  return BANNED.filter(([, pattern]) => pattern.test(text)).map(([what]) => what);
}

describe("no post files, validators or body components remain (SC-008)", () => {
  it("catches each banned form (the guard can fail)", () => {
    expect(violations('await getCollection("posts")')).toHaveLength(1);
    expect(violations("reference('posts')")).toHaveLength(1);
    expect(violations("see docs/posts.md")).toHaveLength(1);
    expect(violations("<CodeBlock>")).toHaveLength(1);
    expect(violations("import ScrollTable from")).toHaveLength(1);
    expect(violations("<PostImage />")).toHaveLength(1);
    expect(violations("<Figure src={a}>")).toHaveLength(1);
    expect(violations("<PracticalApplication>")).toHaveLength(1);
    expect(violations("<AssessmentLink />")).toHaveLength(1);
    expect(violations("shikiConfig: {}")).toHaveLength(1);
    expect(violations("a figure of speech, PostPicture, getCollection('pages')")).toEqual([]);
  });

  it("finds none of them in the code or configuration", () => {
    const found = scanned().flatMap((path) => {
      const text = readFileSync(join(root, path), "utf-8");
      return violations(text).map((what) => `${path}: ${what}`);
    });
    expect(found).toEqual([]);
  });

  it("holds no post validator, post helper or post fixture file", () => {
    const gone = [
      "src/content/collections/post-rules.ts",
      "src/lib/posts.ts",
      "src/lib/markdown/reading-time.ts",
      "src/lib/markdown/shiki-theme.ts",
      "src/lib/markdown/shiki-classes.ts",
      "src/components/post/CodeBlock.astro",
      "src/components/post/ScrollTable.astro",
      "src/components/post/PostImage.astro",
      "src/components/assessment/AssessmentLink.astro",
      "src/components/assessment/PracticalApplication.astro",
      "tests/fixtures/posts",
      "docs/posts.md",
    ];
    expect(gone.filter((path) => existsSync(join(root, path)))).toEqual([]);
  });

  // An absence check: Phase 11 of slice 11 deletes src/content.config.ts, so a file already gone passes.
  it("does not register a posts collection in the content config, when the file is still present", () => {
    if (!existsSync(join(root, "src/content.config.ts"))) return;
    const config = readFileSync(join(root, "src/content.config.ts"), "utf-8");
    expect(config).not.toMatch(/\bposts\b\s*[:=]|collections\s*=\s*\{[^}]*\bposts\b/);
  });

  // The migration reads the post files as they stand on `main` in git (scripts/operations/migrate-posts.sh),
  // so this branch holds none.
  it("holds no post file under src/content/posts", () => {
    expect(existsSync(join(root, "src/content/posts"))).toBe(false);
  });
});
