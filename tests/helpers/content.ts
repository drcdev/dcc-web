// The shared reader of src/content/** for tests. Tests that need to know which posts, projects
// and pages exist, which are drafts, and what they are called read them here, so publishing a
// story or rewriting its copy never needs a test change. One module with no Vitest or Playwright
// import, so both runners load it. It loads synchronously because Playwright builds its
// `for` loops of tests when the file loads.
//
// Astro's `getCollection()` is the site's own reader, but `astro:content` exists only inside
// Astro's runtime. This reuses Astro's own front matter parser and the site's path rules, so the
// tests and the site cannot disagree on a slug or an address.
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Assessment } from "../../src/content/collections/assessment-rules.ts";
import { seriesIds } from "../../src/config/topics.ts";
import { filesUnder } from "./files.ts";
import { addressFromPath, idFromPath, postHref, projectHref, slugFromPath, slugFromPostPath } from "../../src/lib/content/addresses.ts";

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

export type Collection = "pages" | "posts" | "projects" | "now";

export interface Entry<D = Record<string, unknown>> {
  collection: Collection;
  /** posts: the file name; projects: the file name; pages: the entry id (`index` for the home page). */
  slug: string;
  /** `/writing/<slug>/`, `/projects/<slug>/`, or the page's own address. */
  address: string;
  /** `draft: true` in the front matter (the schema default is false). */
  draft: boolean;
  /** `visible` in the front matter (the schema default is true). False: not in the production build. */
  visible: boolean;
  title: string;
  /** The parsed front matter; a date is a Date. */
  data: D;
  /** The MDX after the front matter. */
  body: string;
  /** Repository-relative path of the file. */
  file: string;
}

/** Compares two relative paths one segment at a time, so a folder sorts beside its name, not by "/". */
function bySegments(a: string, b: string): number {
  const left = a.split("/");
  const right = b.split("/");
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const order = left[i].localeCompare(right[i]);
    if (order !== 0) return order;
  }
  return left.length - right.length;
}

/** The `.mdx` files below `dir` as paths relative to it: no `_*` file (the template) and no `images/` or `broken/` folder. */
function contentFiles(dir: string): string[] {
  return filesUnder(dir)
    .map((file) => relative(dir, file).split(sep).join("/"))
    .filter((path) => {
      const segments = path.split("/");
      const name = segments.pop()!;
      return /\.mdx?$/.test(name) && !name.startsWith("_") && !segments.some((s) => s === "images" || s === "broken");
    })
    .sort(bySegments);
}

/** Reads one collection. `dir` defaults to src/content/<collection>; pass a fixture folder to read fixtures. */
export function readEntries(collection: Collection, dir = `src/content/${collection}`): Entry[] {
  const base = join(root, dir);
  return contentFiles(base).map((path) => {
    const file = join(base, path);
    const { frontmatter, content } = parseFrontmatter(readFileSync(file, "utf-8"));
    const slug =
      collection === "posts" ? slugFromPostPath(path) : collection === "projects" ? slugFromPath(path) : idFromPath(path);
    const address =
      collection === "posts" ? postHref(slug) : collection === "projects" ? projectHref(slug) : addressFromPath(path);
    return {
      collection,
      slug,
      address,
      draft: frontmatter.draft === true,
      visible: frontmatter.visible !== false,
      title: String(frontmatter.title ?? ""),
      data: frontmatter,
      body: content,
      file: relative(root, file),
    };
  });
}

/** The two landing files in src/content/pages/ (the Writing and Projects menu entries). They are not pages: no route reads them. */
export const landingFileNames = ["writing.mdx", "projects.mdx"] as const;
const isLanding = (entry: Entry): boolean => landingFileNames.some((name) => entry.file === `src/content/pages/${name}`);
const allPageFiles: Entry[] = readEntries("pages");

export const pages: Entry[] = allPageFiles.filter((entry) => !isLanding(entry));
export const landingPages: Entry[] = allPageFiles.filter(isLanding);
export const posts: Entry[] = readEntries("posts");
export const projects: Entry[] = readEntries("projects");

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
    visible: true,
    title: "Now",
    data: frontmatter,
    body: content,
    file: relative(root, file),
  };
}
/** The Now entry, or undefined before the file exists. The home page shows it at `/`. */
export const now: Entry | undefined = readNow();

/** The one kitchen-sink draft the tests own (FR-035). */
export const isSample = (post: Entry): boolean => post.slug.startsWith("sample-");
/** Every post except the sample. */
export const realPosts: Entry[] = posts.filter((post) => !isSample(post));

/**
 * The entries a build contains. A production build leaves out draft posts and projects, and
 * pages with `visible: false`; a draft page is built with a notice and noindex. A non-production
 * build contains every entry.
 */
export function inBuild(entries: readonly Entry[], { production }: { production: boolean }): Entry[] {
  return entries.filter((entry) => {
    if (!production) return true;
    return entry.collection === "pages" ? entry.visible : !entry.draft;
  });
}

/**
 * The addresses in the built sitemap (`sitemap-0.xml`) of a build. The pages that show posts (the home page,
 * About and everything under /writing/) are drawn on request and listed by `sitemap-writing.xml` instead
 * (slice 8, FR-026), so they are not here. A draft or not-visible page is never listed (issue #119, 029). The
 * self-assessment page is built and listed (FR-019).
 */
export function sitemapPaths({ production }: { production: boolean }): string[] {
  return [
    ...inBuild(pages, { production })
      .filter((page) => page.visible && !page.draft && page.address !== "/" && page.address !== "/about/")
      .map((page) => page.address),
    "/projects/",
    "/interactive/wayfinder/",
    ...inBuild(projects, { production }).map((project) => project.address),
  ];
}

export interface MenuLink {
  label: string;
  href: string;
}

/**
 * The header and footer links a build shows, computed from the page files (the pages in the build
 * plus the landing files), each menu ordered by `nav.position`. `extra` adds entries the test copies
 * into the site, such as a fixture page. A page without `nav` is in no menu.
 */
export function menusOf(
  { production }: { production: boolean },
  extra: readonly Entry[] = [],
): { header: MenuLink[]; footer: MenuLink[] } {
  const entries = [...inBuild([...pages, ...extra], { production }), ...landingPages];
  const menu = (location: "header" | "footer"): MenuLink[] =>
    entries
      .map((entry) => ({ entry, nav: entry.data.nav as { location: string; position: number; label?: string } | undefined }))
      .filter(({ nav }) => nav?.location === location)
      .sort((a, b) => a.nav!.position - b.nav!.position)
      .map(({ entry, nav }) => ({ label: nav!.label ?? entry.title, href: entry.address }));
  return { header: menu("header"), footer: menu("footer") };
}

/** A post in the shape src/lib/content/post-order.ts takes. */
export function postSummary(entry: Entry) {
  const data = entry.data as { date: Date; updated?: Date; topics?: string[]; featured?: boolean };
  return {
    slug: entry.slug,
    title: entry.title,
    date: data.date,
    updated: data.updated,
    topics: data.topics ?? [],
    featured: data.featured === true,
    draft: entry.draft,
    href: entry.address,
  };
}

const time = (value: unknown): number => (value instanceof Date ? value.getTime() : 0);

/**
 * The story the template-level checks (layout, focus, progress bar, forced colours, headers, a11y)
 * run on: the newest project with a Build link (`source`, `demo` or `standIn`), else the newest
 * project. The e2e server is a local build, so drafts count.
 */
function pickStory(): Entry {
  const newestFirst = [...projects].sort((a, b) => time(b.data.date) - time(a.data.date));
  const story = newestFirst.find((entry) => entry.data.source || entry.data.demo || entry.data.standIn) ?? newestFirst[0];
  if (!story) throw new Error("tests/helpers/content.ts: src/content/projects has no project to run the story checks on.");
  return story;
}
export const pickedStory: Entry = pickStory();

/** The newest real post whose topics include a series id. */
function pickSeriesPost(): Entry {
  const tagged = realPosts
    .filter((post) => ((post.data.topics as string[] | undefined) ?? []).some((id) => seriesIds.includes(id as never)))
    .sort((a, b) => time(b.data.date) - time(a.data.date));
  const post = tagged[0];
  if (!post) throw new Error("tests/helpers/content.ts: no real post is in a series.");
  return post;
}
export const seriesPost: Entry = pickSeriesPost();

/** The home page's intro call-to-action link address, from `src/content/pages/index.mdx`. */
function pickHomeCtaHref(): string {
  const home = pages.find((page) => page.slug === "index");
  const href = (home?.data.intro as { cta?: { href?: string } } | undefined)?.cta?.href;
  if (!href) throw new Error("tests/helpers/content.ts: the home page has no intro.cta.href.");
  return href;
}
export const homeCtaHref: string = pickHomeCtaHref();

/** A real post that renders the self-assessment block, with the assessment it names (specs/037). */
export interface PostWithAssessment {
  post: Entry;
  /** The assessment id the post's `<SelfAssessment>` names (the data file name). */
  id: string;
  /** The parsed data file, so a spec computes its expectations from the content, not from literals. */
  assessment: Assessment;
}

/**
 * The real posts whose body renders `<SelfAssessment assessment="...">`, each with the parsed YAML of
 * that assessment. Specs for the block loop over this, so they never name the post or its statements.
 */
export function postsWithAssessment(): PostWithAssessment[] {
  const found: PostWithAssessment[] = [];
  for (const post of realPosts) {
    const id = /<SelfAssessment\b[^>]*\bassessment="([^"]+)"/.exec(post.body)?.[1];
    if (!id) continue;
    const file = join(root, "src/content/assessments", `${id}.yaml`);
    found.push({ post, id, assessment: parseYaml(readFileSync(file, "utf-8")) as Assessment });
  }
  return found;
}

/**
 * The assessment data file the self-assessment page draws (src/content/assessments/<id>.yaml), parsed, so a
 * spec computes its expectations from the file and never names its statements (slice 8, FR-019).
 */
export function readAssessment(id: string): Assessment {
  return parseYaml(readFileSync(join(root, "src/content/assessments", `${id}.yaml`), "utf-8")) as Assessment;
}

/** The home page's second intro call-to-action link address, from `src/content/pages/index.mdx`. */
function pickHomeSecondaryCtaHref(): string {
  const home = pages.find((page) => page.slug === "index");
  const href = (home?.data.intro as { secondaryCta?: { href?: string } } | undefined)?.secondaryCta?.href;
  if (!href) throw new Error("tests/helpers/content.ts: the home page has no intro.secondaryCta.href.");
  return href;
}
export const homeSecondaryCtaHref: string = pickHomeSecondaryCtaHref();
