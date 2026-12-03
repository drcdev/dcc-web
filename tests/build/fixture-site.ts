// Fixture-site harness for build-level tests (specs/003-standalone-pages/
// research.md R14). Copies this repository's site source into a temporary
// directory under .cache/, adds chosen fixture page files from
// tests/fixtures/pages/ to its src/content/pages/ (and, with the `posts` option,
// post files from tests/fixtures/posts/ to its src/content/posts/, and with the `projects`
// option, project files from tests/fixtures/projects/ to its src/content/projects/), and runs Astro's programmatic
// build() or sync() (docs.astro.build/en/reference/programmatic-reference/).
// The repository's real (non-`sample-*`) posts are left out of the copy unless a test sets
// `realPosts`, so a fixture build holds only the sample post and the fixtures it adds (and does
// not spend time resizing the real posts' photos). Fixture pictures live in
// tests/fixtures/<collection>/images/<entry>/; only the ones a copied file references are copied
// (scripts/fixture-images.ts), so no build meets an unused image.
// The programmatic API is experimental; only tests use it.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fixtureCaches } from "../../scripts/build-fixture-site.ts";
import { copyReferencedImages } from "../../scripts/fixture-images.ts";
import { filesUnder } from "../helpers/files.ts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const fixturesRoot = resolve(repoRoot, "tests/fixtures/pages");
const postFixturesRoot = resolve(repoRoot, "tests/fixtures/posts");
const projectFixturesRoot = resolve(repoRoot, "tests/fixtures/projects");
const assessmentFixturesRoot = resolve(repoRoot, "tests/fixtures/assessments");
const readingPathFixturesRoot = resolve(repoRoot, "tests/fixtures/reading-paths");
const nowFixturesRoot = resolve(repoRoot, "tests/fixtures/now");
const careerFixturesRoot = resolve(repoRoot, "tests/fixtures/career");

/**
 * A fixture file: `from` is relative to tests/fixtures/pages/ (for the `posts` option, to
 * tests/fixtures/posts/), `to` (default: the base name) to src/content/pages/ (or src/content/posts/).
 */
export interface FixtureFile {
  from: string;
  to?: string;
  /** Replace the first occurrence of `[search, replacement]` in the copied file (to test an edit). */
  replace?: readonly [string, string] | readonly (readonly [string, string])[];
}

export interface FixtureSiteOptions {
  /** `build` runs a full build; `sync` only loads and validates the content collections. Default `build`. */
  mode?: "build" | "sync";
  /**
   * Files written into the copied site after the repository files, keyed by path relative to the
   * site root. A function receives the copied file's current text (or "" when there is none) and
   * returns the new text, so a test can patch a file such as astro.config.mjs.
   */
  overrides?: Record<string, string | ((current: string) => string)>;
  /**
   * Post fixture files, relative to tests/fixtures/posts/ (for example `valid/minimal.mdx` or
   * `broken/P01-no-title.mdx`), copied into the site's src/content/posts/ together with the
   * pictures they reference in tests/fixtures/posts/images/.
   */
  posts?: readonly (string | FixtureFile)[];
  /**
   * Environment variables for the build, such as `WORKERS_CI`. The runner's own `WORKERS_CI` and
   * `WORKERS_CI_BRANCH` are never passed on, so a build depends only on what the test sets.
   */
  env?: Record<string, string>;
  /** Fixture assessment data files from tests/fixtures/assessments/, copied to src/content/assessments/. */
  assessments?: readonly (string | FixtureFile)[];
  /** Fixture project files from tests/fixtures/projects/, copied to src/content/projects/ with the images they reference. */
  projects?: readonly (string | FixtureFile)[];
  /**
   * Keep the repository's real posts (every src/content/posts/*.mdx not named `sample-*`) in the
   * copied site. Default false: they are removed, so the only posts are the sample and fixtures.
   */
  realPosts?: boolean;
  /**
   * Leave out the repository's real projects (every src/content/projects/*.md and *.mdx not starting
   * with `_`) from the copied site, so a build holds only the fixtures in `projects`. Their image folders go too
   * (the `_template` folder stays with its file). Default false.
   */
  withoutRealProjects?: boolean;
  /**
   * Reading-path fixture files, relative to tests/fixtures/reading-paths/ (for example
   * `harness/minimal-path.yaml`), copied into src/content/reading-paths/. The repository's real
   * reading-path files are left out of the copy unless real posts are kept (`realPosts`) and real
   * projects are not removed, because they point at real posts and projects.
   */
  readingPaths?: readonly (string | FixtureFile)[];
  /**
   * Career step fixture files, relative to tests/fixtures/career/ (for example `valid/01-first-role.yaml`
   * or `broken/missing-scope.yaml`), copied into src/content/career/. The repository's real step files
   * are left out of the copy unless real posts are kept (`realPosts`), because they name real posts.
   */
  career?: readonly (string | FixtureFile)[];
  /** A Now fixture file, relative to tests/fixtures/now/, installed as src/content/now/now.mdx in place of the default; `false` leaves the site with no Now file. */
  now?: string | false;
  /** Page files to delete from the copied site, relative to src/content/pages/ (for example a landing file). */
  removePages?: readonly string[];
  /** Extra files to write into the site, keyed by path relative to the site root (for example an oversized clip). */
  write?: Readonly<Record<string, string | Uint8Array>>;
}

export interface FixtureSiteResult {
  ok: boolean;
  /** The error text (message, hint and file) when the run failed; empty when it succeeded. */
  message: string;
  /** The temporary site's root directory. */
  root: string;
  /** The built site's directory (exists after a successful build). */
  dist: string;
  /** Read a built file relative to `dist`. */
  read: (path: string) => string;
  /** Every built HTML file under `dist`, keyed by its path relative to `dist`. */
  htmlFiles: () => Map<string, string>;
  /** Delete the temporary site and its caches. */
  cleanup: () => void;
}

const siteEntries = ["src", "public", "setup", "astro.config.mjs", "tsconfig.json", "package.json"];

const run = promisify(execFile);
const runner = fileURLToPath(new URL("./run-astro.ts", import.meta.url));

/** Runs Astro in a child process; resolves to the error text, or "" when it succeeded. */
async function runAstro(root: string, mode: "build" | "sync", env: Record<string, string> = {}): Promise<string> {
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name !== "WORKERS_CI" && name !== "WORKERS_CI_BRANCH"),
  );
  try {
    await run(process.execPath, [runner, root, mode], {
      cwd: repoRoot,
      maxBuffer: 16 * 1024 * 1024,
      // A Workers Builds build (WORKERS_CI=1) must be given the Turnstile site key
      // (astro.config.mjs; specs/007-contact-form/research.md R6), so the harness
      // supplies Cloudflare's always-pass test key unless a test sets its own.
      env: { PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA", ...inherited, ...env },
    });
    return "";
  } catch (error) {
    const { stdout = "", stderr = "" } = error as { stdout?: string; stderr?: string };
    const line = stdout.trim().split("\n").at(-1) ?? "";
    try {
      return (JSON.parse(line) as { error: string }).error;
    } catch {
      return `Astro exited without a readable error.\n${stdout}\n${stderr}`.trim();
    }
  }
}

/** The fixture images folder of a content collection: where its files' pictures come from and go to. */
interface ImageFolders {
  from: string;
  to: string;
}

/**
 * Copies fixture files from `fromRoot` into `into`, applying each file's `to` name and `replace`
 * edit. With `images`, the pictures a copied file references go along (after the edit, so a test's
 * replacement path decides what is copied) and its own image folder follows a `to` rename.
 */
function copyFixtures(
  files: readonly (string | FixtureFile)[],
  fromRoot: string,
  into: string,
  images?: ImageFolders,
): void {
  for (const file of files) {
    const { from, to, replace } = typeof file === "string" ? ({ from: file } as FixtureFile) : file;
    const target = resolve(into, to ?? from.split("/").at(-1) ?? from);
    mkdirSync(dirname(target), { recursive: true });
    if (images) {
      let text = readFileSync(resolve(fromRoot, from), "utf-8");
      if (replace) {
        // One pair or a list of pairs; each replaces its first occurrence, in order.
        const pairs = (typeof replace[0] === "string" ? [replace] : replace) as readonly (readonly [string, string])[];
        for (const [search, replacement] of pairs) text = text.replace(search, replacement);
      }
      const sourceId = basename(from, extname(from));
      const targetId = (to ?? from.split("/").at(-1) ?? from).replace(/\.mdx?$/, "");
      text = copyReferencedImages({ text, sourceId, targetId, fromImages: images.from, toImages: images.to });
      writeFileSync(target, text);
    } else if (replace) {
      // One pair or a list of pairs; each replaces its first occurrence, in order.
      const pairs = (typeof replace[0] === "string" ? [replace] : replace) as readonly (readonly [string, string])[];
      let text = readFileSync(resolve(fromRoot, from), "utf-8");
      for (const [search, replacement] of pairs) text = text.replace(search, replacement);
      writeFileSync(target, text);
    } else {
      cpSync(resolve(fromRoot, from), target);
    }
  }
}

export async function buildFixtureSite(
  files: readonly (string | FixtureFile)[],
  options: FixtureSiteOptions = {},
): Promise<FixtureSiteResult> {
  const root = resolve(repoRoot, ".cache/fixture-tests", randomUUID());
  mkdirSync(root, { recursive: true });
  for (const entry of siteEntries) cpSync(resolve(repoRoot, entry), resolve(root, entry), { recursive: true });
  // The contact form imports its shared limits from the Worker package.
  mkdirSync(resolve(root, "worker/src/contact"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/contact/rules.ts"), resolve(root, "worker/src/contact/rules.ts"));
  // The question source preparer imports the input cap from the questions config.
  mkdirSync(resolve(root, "worker/src/questions"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/questions/config.ts"), resolve(root, "worker/src/questions/config.ts"));
  // No node_modules link: packages resolve by walking up to the repository's own (fixtureCaches).

  if (!options.realPosts) {
    // Leave out the real posts and their image folders.
    const copiedPosts = resolve(root, "src/content/posts");
    if (existsSync(copiedPosts)) {
      for (const name of readdirSync(copiedPosts)) {
        if (/\.mdx?$/.test(name) && !name.startsWith("sample-")) {
          rmSync(resolve(copiedPosts, name));
          rmSync(resolve(copiedPosts, "images", basename(name, extname(name))), { recursive: true, force: true });
        }
      }
    }
  }

  if (options.withoutRealProjects) {
    const copiedProjects = resolve(root, "src/content/projects");
    if (existsSync(copiedProjects)) {
      for (const name of readdirSync(copiedProjects)) {
        if (/\.mdx?$/.test(name) && !name.startsWith("_")) {
          rmSync(resolve(copiedProjects, name));
          rmSync(resolve(copiedProjects, "images", basename(name, extname(name))), { recursive: true, force: true });
        }
      }
    }
  }

  // The real reading paths name real posts and projects, so they follow them out of the copy.
  const copiedPaths = resolve(root, "src/content/reading-paths");
  if ((!options.realPosts || options.withoutRealProjects) && existsSync(copiedPaths)) {
    for (const name of readdirSync(copiedPaths)) {
      if (/\.ya?ml$/.test(name)) rmSync(resolve(copiedPaths, name));
    }
  }
  if (options.readingPaths) {
    mkdirSync(copiedPaths, { recursive: true });
    copyFixtures(options.readingPaths, readingPathFixturesRoot, copiedPaths);
  }
  // The real career steps name real posts, so they follow them out of the copy too.
  const copiedCareer = resolve(root, "src/content/career");
  if (!options.realPosts && existsSync(copiedCareer)) {
    for (const name of readdirSync(copiedCareer)) {
      if (/\.ya?ml$/.test(name)) rmSync(resolve(copiedCareer, name));
    }
  }
  if (options.career) {
    mkdirSync(copiedCareer, { recursive: true });
    copyFixtures(options.career, careerFixturesRoot, copiedCareer);
  }
  if (options.now === false) rmSync(resolve(root, "src/content/now/now.mdx"), { force: true });
  else if (options.now) {
    mkdirSync(resolve(root, "src/content/now"), { recursive: true });
    copyFixtures([{ from: options.now, to: "now.mdx" }], nowFixturesRoot, resolve(root, "src/content/now"));
  }

  const pagesDir = resolve(root, "src/content/pages");
  mkdirSync(pagesDir, { recursive: true });
  for (const name of options.removePages ?? []) {
    rmSync(resolve(pagesDir, name), { force: true });
    // A page's image folder is named after its id: the path without the extension, minus a trailing /index.
    const id = name.replace(/\.mdx?$/, "").replace(/(^|\/)index$/, "");
    if (id) rmSync(resolve(pagesDir, "images", id), { recursive: true, force: true });
  }
  copyFixtures(files, fixturesRoot, pagesDir, { from: resolve(fixturesRoot, "images"), to: resolve(pagesDir, "images") });

  if (options.posts) {
    const postsDir = resolve(root, "src/content/posts");
    mkdirSync(postsDir, { recursive: true });
    copyFixtures(options.posts, postFixturesRoot, postsDir, {
      from: resolve(postFixturesRoot, "images"),
      to: resolve(postsDir, "images"),
    });
  }

  if (options.assessments) {
    const assessmentsDir = resolve(root, "src/content/assessments");
    mkdirSync(assessmentsDir, { recursive: true });
    copyFixtures(options.assessments, assessmentFixturesRoot, assessmentsDir);
  }

  if (options.projects) {
    const projectsDir = resolve(root, "src/content/projects");
    mkdirSync(projectsDir, { recursive: true });
    copyFixtures(options.projects, projectFixturesRoot, projectsDir, {
      from: resolve(projectFixturesRoot, "images"),
      to: resolve(projectsDir, "images"),
    });
  }

  for (const [path, value] of Object.entries(options.overrides ?? {})) {
    const target = resolve(root, path);
    mkdirSync(dirname(target), { recursive: true });
    const next = typeof value === "function" ? value(existsSync(target) ? readFileSync(target, "utf-8") : "") : value;
    writeFileSync(target, next);
  }

  for (const [path, content] of Object.entries(options.write ?? {})) {
    mkdirSync(dirname(resolve(root, path)), { recursive: true });
    writeFileSync(resolve(root, path), content);
  }

  // The Cloudflare adapter writes the static files to dist/client and the server bundle to dist/server.
  const dist = resolve(root, "dist/client");
  const message = await runAstro(root, options.mode === "sync" ? "sync" : "build", options.env);
  const ok = message === "";

  return {
    ok,
    message,
    root,
    dist,
    read: (path) => readFileSync(resolve(dist, path), "utf-8"),
    htmlFiles: () => {
      const map = new Map<string, string>();
      if (!existsSync(dist)) return map;
      for (const path of filesUnder(dist)) {
        if (path.endsWith(".html")) map.set(path.slice(dist.length + 1), readFileSync(path, "utf-8"));
      }
      return map;
    },
    cleanup: () => {
      rmSync(root, { recursive: true, force: true });
      rmSync(fixtureCaches(root).base, { recursive: true, force: true });
    },
  };
}
