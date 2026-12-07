// The shared reader of src/content/** for tests. Tests that need to know what the Now file, the reading
// paths, the career steps and the assessment hold read them here, so rewriting their copy never needs a
// test change. Pages, posts and projects are in EmDash and read from the seed, not here. One module with no Vitest or Playwright
// import, so both runners load it. It loads synchronously because Playwright builds its
// `for` loops of tests when the file loads.
//
// Astro's `getCollection()` is the site's own reader, but `astro:content` exists only inside
// Astro's runtime. This reuses Astro's own front matter parser and the site's path rules, so the
// tests and the site cannot disagree on a slug or an address.
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { Assessment } from "../../src/content/collections/assessment-rules.ts";

// `parseFrontmatter` is an ES module without top-level await, which Node 24 can `require()`
// (nodejs.org/api/modules.html#loading-ecmascript-modules-using-require). It is resolved
// through Astro's package, which depends on it.
const fromAstro = createRequire(createRequire(import.meta.url).resolve("astro/package.json"));
const { parseFrontmatter } = fromAstro("@astrojs/internal-helpers/frontmatter") as {
  parseFrontmatter: (code: string) => { frontmatter: Record<string, unknown>; content: string };
};

// Reading paths and assessments are YAML; the glob loader reads them with js-yaml, which is Astro's own dependency.
const { load: parseYaml } = fromAstro("js-yaml") as { load: (text: string) => unknown };

const root = fileURLToPath(new URL("../../", import.meta.url));

export type Collection = "now";

export interface Entry<D = Record<string, unknown>> {
  collection: Collection;
  /** The entry id. */
  slug: string;
  /** The address the entry is shown at. */
  address: string;
  /** `draft: true` in the front matter (the schema default is false). */
  draft: boolean;
  title: string;
  /** The parsed front matter; a date is a Date. */
  data: D;
  /** The MDX after the front matter. */
  body: string;
  /** Repository-relative path of the file. */
  file: string;
}

/** One reading path file in src/content/reading-paths/ (YAML, one path per file). */
export interface ReadingPathFile {
  /** The file name without extension, the path's id. */
  id: string;
  file: string;
  data: { title?: string; description?: string; position?: number; items?: { post?: string; project?: string }[] };
}

/** The reading paths in src/content/reading-paths/, read as the site reads them. Empty when there are none. */
function readReadingPaths(): ReadingPathFile[] {
  const dir = join(root, "src/content/reading-paths");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => ({
      id: name.replace(/\.ya?ml$/, ""),
      file: `src/content/reading-paths/${name}`,
      data: (parseYaml(readFileSync(join(dir, name), "utf-8")) ?? {}) as ReadingPathFile["data"],
    }));
}
export const readingPaths: ReadingPathFile[] = readReadingPaths();

/** One career step file in src/content/career/ (YAML, one step per file). */
export interface CareerStepFile {
  /** The file name without extension, the step's id. */
  id: string;
  file: string;
  data: { role?: string; organization?: string; start?: string; end?: string; nextMove?: string; posts?: string[]; [key: string]: unknown };
}

/** The career steps in src/content/career/, in file-name order. Empty when there are none. */
function readCareerSteps(): CareerStepFile[] {
  const dir = join(root, "src/content/career");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => ({
      id: name.replace(/\.ya?ml$/, ""),
      file: `src/content/career/${name}`,
      data: (parseYaml(readFileSync(join(dir, name), "utf-8")) ?? {}) as CareerStepFile["data"],
    }));
}
export const careerSteps: CareerStepFile[] = readCareerSteps();

/** The current role by rule C1 (data-model.md): the step with the latest start, ties by id. */
export function currentCareerStep(steps: readonly CareerStepFile[]): CareerStepFile {
  const sorted = [...steps].sort(
    (a, b) => String(a.data.start).localeCompare(String(b.data.start)) || a.id.localeCompare(b.id),
  );
  return sorted[sorted.length - 1]!;
}

/** The Now file (src/content/now/now.mdx): its parsed front matter and its body (the "open to" line). */
function readNow(): Entry | undefined {
  const file = join(root, "src/content/now/now.mdx");
  if (!existsSync(file)) return undefined;
  const { frontmatter, content } = parseFrontmatter(readFileSync(file, "utf-8"));
  return {
    collection: "now",
    slug: "now",
    address: "/",
    draft: false,
    title: "Now",
    data: frontmatter,
    body: content,
    file: relative(root, file),
  };
}
/** The Now entry, or undefined before the file exists. The home page shows it at `/`. */
export const now: Entry | undefined = readNow();

/**
 * The assessment data file the self-assessment page draws (src/content/assessments/<id>.yaml), parsed, so a
 * spec computes its expectations from the file and never names its statements (slice 8, FR-019).
 */
export function readAssessment(id: string): Assessment {
  return parseYaml(readFileSync(join(root, "src/content/assessments", `${id}.yaml`), "utf-8")) as Assessment;
}
