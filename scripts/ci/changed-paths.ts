import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";

/**
 * Decides which tier of the verify gate a pull request or a push to `main` runs. There are three:
 * skip-safe only (secretlint only), docs (secretlint and the unit tests, for Markdown files under
 * `docs/` and non-code files under `.claude/skills/`, which unit tests read) and full. A path is
 * skip-safe only when no check reads it. Anything not positively recognised runs the full gate (fail closed).
 *
 * Under `.claude/` and `.specify/` every file is skip-safe (only the local Claude Code harness and
 * Spec Kit read them) except code files, which `eslint .` and `astro check`/`tsc` read, and
 * `.claude/skills/`, which is docs tier. CODE_EXTENSIONS follows ESLint's flat-config default
 * patterns plus the typescript-eslint and Astro plugin patterns; update it when `eslint.config.js`
 * lints a new extension.
 *
 * It writes two outputs. `tier` is above. `script_tests` says whether the shell-script tests in
 * `tests/scripts/` run: they run copies of files under `scripts/` in a sandbox, so they run unless every
 * changed path is one they cannot read (see SCRIPT_TESTS_UNAFFECTED_PREFIXES). Every full-tier push to `main` runs
 * them, and so does anything not positively recognised (fail closed).
 */

export const SKIP_SAFE_FILES: readonly string[] = ["CLAUDE.md", "VOICE.md"];
/** Every file under these prefixes is skip-safe unless it is code or under SKILLS_PREFIX. */
export const AGENT_PREFIXES: readonly string[] = [".claude/", ".specify/"];
/** Under `specs/` only these extensions are skip-safe. */
export const SKIP_SAFE_EXTENSIONS: readonly string[] = [
  ".md",
  ".yml",
  ".yaml",
  ".json",
  ".sh",
  ".py",
  ".ps1",
];
export const CODE_EXTENSIONS: readonly string[] = [
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".mts",
  ".cts",
  ".tsx",
  ".astro",
];
/** Skill files: a unit test reads them, so they are docs tier, not skip-safe. */
export const SKILLS_PREFIX = ".claude/skills/";

function isMalformed(path: string): boolean {
  return path.includes("..") || path.startsWith("/") || path.includes("\\");
}

function isCode(path: string): boolean {
  return CODE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

export function isSkipSafe(path: string): boolean {
  if (isMalformed(path)) return false;
  if (SKIP_SAFE_FILES.includes(path)) return true;
  if (AGENT_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return !path.startsWith(SKILLS_PREFIX) && !isCode(path);
  }
  if (path.startsWith("specs/")) return SKIP_SAFE_EXTENSIONS.some((ext) => path.endsWith(ext));
  return false;
}

// The content files are gone (slice 11), so a path under the old `src/content/` is not recognised and runs the
// full gate (fail closed).

/**
 * A Markdown file under `docs/`, or a non-code file under `.claude/skills/`. Only unit tests read
 * these files, so only unit tests run.
 */
export function isDocs(path: string): boolean {
  if (isMalformed(path)) return false;
  if (path.startsWith("docs/")) return path.endsWith(".md");
  return path.startsWith(SKILLS_PREFIX) && !isCode(path);
}

/**
 * The shell-script tests in `tests/scripts/` run copies of files under `scripts/` in a sandbox. None of them
 * reads these directories (`seed/` is not one: the model-change tests read `seed/seed.json` and `seed/fixtures.json`), so a change confined to them cannot change their result. Anything not listed (root
 * config files, `package.json`, `pnpm-lock.yaml`, `.nvmrc`, `vitest.config.ts`, `.github/`, `setup/`,
 * `scripts/`, `tests/scripts/`, unknown paths) runs them (fail closed).
 */
export const SCRIPT_TESTS_UNAFFECTED_PREFIXES: readonly string[] = [
  "src/",
  "worker/",
  "public/",
  "migrations/",
  "tests/unit/",
  "tests/component/",
  "tests/build/",
  "tests/e2e/",
  "tests/fixtures/",
  "tests/helpers/",
];

export function isScriptTestsUnaffected(path: string): boolean {
  if (isMalformed(path)) return false;
  return isSkipSafe(path) || isDocs(path) || SCRIPT_TESTS_UNAFFECTED_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export interface ChangeInput {
  /** GITHUB_EVENT_NAME */
  event: string;
  /** null means the diff could not be computed */
  files: string[] | null;
}

export type Tier = "skip-safe" | "docs" | "full";

export interface ChangeDecision {
  tier: Tier;
  reason: string;
  /** Whether the shell-script tests in `tests/scripts/` run. */
  scriptTests: boolean;
}

export function decide(input: ChangeInput): ChangeDecision {
  if (input.event !== "pull_request" && input.event !== "push" && input.event !== "local") {
    return { tier: "full", reason: `event "${input.event}" always runs the full gate`, scriptTests: true };
  }
  if (input.files === null) {
    return { tier: "full", reason: "could not compute the changed files, running the full gate", scriptTests: true };
  }
  const files = input.files.map((f) => f.trim()).filter((f) => f.length > 0);
  if (files.length === 0) {
    return { tier: "full", reason: "empty diff, running the full gate", scriptTests: true };
  }
  if (files.every((f) => isSkipSafe(f))) {
    return {
      tier: "skip-safe",
      reason: `all ${files.length} changed file(s) are skip-safe, running secretlint only`,
      scriptTests: false,
    };
  }
  if (files.every((f) => isSkipSafe(f) || isDocs(f))) {
    const docs = files.filter((f) => isDocs(f)).length;
    return {
      tier: "docs",
      reason: `${docs} documentation file(s) and ${files.length - docs} skip-safe file(s), running secretlint and the unit tests`,
      scriptTests: false,
    };
  }
  const other = files.find((f) => !isSkipSafe(f) && !isDocs(f));
  if (other === undefined) throw new Error("unreachable: every file is skip-safe or docs");
  const scriptTests = input.event === "push" || !files.every((f) => isScriptTestsUnaffected(f));
  const scriptNote = scriptTests ? "shell-script tests run" : "shell-script tests skipped (no changed path can reach them)";
  return {
    tier: "full",
    reason: `${other} is not skip-safe or documentation, running the full gate; ${scriptNote}`,
    scriptTests,
  };
}

export function toOutput(decision: ChangeDecision): string {
  return `tier=${decision.tier}\nscript_tests=${decision.scriptTests}\n`;
}

export type GitRunner = (args: string[]) => string;

const FULL_SHA = /^[0-9a-f]{40}$/;
const ZERO_SHA = /^0{40}$/;

function hasCommit(git: GitRunner, sha: string): boolean {
  try {
    git(["cat-file", "-e", `${sha}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

/**
 * The files a run changed, or null when they cannot be determined (which `decide` maps to the
 * full gate). A pull request diffs the merge commit against its first parent. A push diffs the
 * `before` commit against HEAD; `before` must be 40 lowercase hex characters and not all zeros,
 * and is fetched by id first unless it is already present (a shallow fetch into a full local
 * clone would make that clone shallow). Paths are only read from git output, never passed back
 * to git. The `local` event (`--base <ref>`) diffs the merge base of a plain ref against HEAD,
 * without fetching, so an agent can run only its tier's checks before opening a pull request.
 */
export function collectFiles(
  input: { event: string; before?: string | undefined; base?: string | undefined },
  git: GitRunner,
): string[] | null {
  try {
    if (input.event === "local") {
      const base = input.base;
      if (base === undefined || base === "" || base.startsWith("-") || /\.\.|\s|\\/.test(base)) {
        console.error("local base is not a plain ref, running the full gate");
        return null;
      }
      return git(["diff", "--name-only", "--no-renames", `${base}...HEAD`]).split("\n");
    }
    if (input.event === "pull_request") {
      return git(["diff", "--name-only", "--no-renames", "HEAD^1", "HEAD"]).split("\n");
    }
    if (input.event === "push") {
      const before = input.before;
      if (before === undefined || !FULL_SHA.test(before) || ZERO_SHA.test(before)) {
        console.error("push has no usable before commit, running the full gate");
        return null;
      }
      if (!hasCommit(git, before)) git(["fetch", "--no-tags", "--depth=1", "origin", before]);
      return git(["diff", "--name-only", "--no-renames", before, "HEAD"]).split("\n");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
  }
  return null;
}

function main(): void {
  const { values } = parseArgs({ options: { base: { type: "string" } }, strict: false });
  const base = typeof values.base === "string" ? values.base : undefined;
  const event = base !== undefined ? "local" : (process.env.GITHUB_EVENT_NAME ?? "");
  const files = collectFiles({ event, before: process.env.BEFORE_SHA, base }, (args) =>
    execFileSync("git", args, { encoding: "utf-8" }),
  );
  const decision = decide({ event, files });
  console.log(`tier=${decision.tier}: ${decision.reason}`);
  if (files) console.log(`Changed files:\n${files.filter(Boolean).join("\n")}`);
  const outputFile = process.env.GITHUB_OUTPUT;
  if (outputFile) appendFileSync(outputFile, toOutput(decision));
}

const isMainModule = process.argv[1] && import.meta.url === `file://${process.argv[1]}`;
if (isMainModule) {
  try {
    main();
  } catch (error) {
    // Never fail the job over a detection problem: an unset output runs every check, and the
    // verify aggregate fails closed on the missing tier output.
    console.error(error instanceof Error ? error.message : String(error));
  }
}
