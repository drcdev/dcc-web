// Build helper for the tests that need the real `astro build` (specs/057-last-content-from-emdash research R10,
// replacing the old fixture-site build helper for the build tests that stay). It copies this repository's site entries
// into a temporary folder under .cache/build-tests/, runs Astro's programmatic build() or sync() in a child
// process (tests/build/run-astro.ts) with the environment the test gives, and returns the built paths. It adds no
// content: pages, posts, projects, career steps, reading paths and Now are entries in the content database and are
// drawn on request, so a build holds none of them.
//
// Memory: the copy holds no `node_modules` (no copy, no link). Packages resolve by walking up to the repository's
// own, and the Astro and Vite caches sit beside the copy, not in it, because a build scans its root for class names
// and a `node_modules` or cache folder inside it made a build read EmDash's sources: about 10 GB and 30 s a build
// (specs/053-emdash-install research R16; `fixtureCaches` in scripts/build-fixture-site.ts).
// The programmatic API is experimental; only tests use it.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fixtureCaches } from "../../scripts/build-fixture-site.ts";
import { filesUnder } from "../helpers/files.ts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

export interface SiteBuildOptions {
  /** `build` runs a full build; `sync` only syncs types. Default `build`. */
  mode?: "build" | "sync";
  /**
   * Environment variables for the build, such as `WORKERS_CI` and `WORKERS_CI_BRANCH`. The runner's own two are
   * never passed on, so a build depends only on what the test sets.
   */
  env?: Record<string, string>;
  /**
   * Whole files written into the copied site after the repository files, keyed by path relative to the site
   * root. A function receives the copied file's current text (or "" when there is none) and returns the new text.
   */
  overrides?: Record<string, string | ((current: string) => string)>;
}

export interface SiteBuildResult {
  ok: boolean;
  /** The error text (message, hint and file) when the run failed; empty when it succeeded. */
  message: string;
  /** The temporary site's root directory. */
  root: string;
  /** The built static files (`dist/client`). */
  dist: string;
  /** The built server code (`dist/server`). */
  server: string;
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
      // A Workers Builds build (WORKERS_CI=1) must be given the Turnstile site key (astro.config.mjs;
      // specs/007-contact-form/research.md R6), so the helper supplies Cloudflare's always-pass test key.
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

export async function buildSite(options: SiteBuildOptions = {}): Promise<SiteBuildResult> {
  const root = resolve(repoRoot, ".cache/build-tests", randomUUID());
  mkdirSync(root, { recursive: true });
  for (const entry of siteEntries) cpSync(resolve(repoRoot, entry), resolve(root, entry), { recursive: true });
  // The contact form imports its shared limits from the Worker package.
  mkdirSync(resolve(root, "worker/src/contact"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/contact/rules.ts"), resolve(root, "worker/src/contact/rules.ts"));
  // The question source builder imports the input cap from the questions config.
  mkdirSync(resolve(root, "worker/src/questions"), { recursive: true });
  cpSync(resolve(repoRoot, "worker/src/questions/config.ts"), resolve(root, "worker/src/questions/config.ts"));

  for (const [path, value] of Object.entries(options.overrides ?? {})) {
    const target = resolve(root, path);
    mkdirSync(dirname(target), { recursive: true });
    const next = typeof value === "function" ? value(existsSync(target) ? readFileSync(target, "utf-8") : "") : value;
    writeFileSync(target, next);
  }

  const message = await runAstro(root, options.mode === "sync" ? "sync" : "build", options.env);
  return {
    ok: message === "",
    message,
    root,
    // The Cloudflare adapter writes the static files to dist/client and the server bundle to dist/server.
    dist: resolve(root, "dist/client"),
    server: resolve(root, "dist/server"),
    cleanup: () => {
      rmSync(root, { recursive: true, force: true });
      rmSync(fixtureCaches(root).base, { recursive: true, force: true });
    },
  };
}

/** Every file under `dir` whose name ends with one of `extensions` (absolute paths); empty when `dir` is missing. */
export function builtFiles(dir: string, extensions: readonly string[]): string[] {
  if (!existsSync(dir)) return [];
  return filesUnder(dir).filter((path) => extensions.some((extension) => path.endsWith(extension)));
}
