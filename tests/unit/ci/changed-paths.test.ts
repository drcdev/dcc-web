import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { collectFiles, decide, isDocs, isScriptTestsUnaffected, isSkipSafe, toOutput } from "../../../scripts/ci/changed-paths.ts";
import type { ChangeInput } from "../../../scripts/ci/changed-paths.ts";
import { filesUnder } from "../../helpers/files.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

const SAFE = [
  "CLAUDE.md",
  "VOICE.md",
  ".specify/memory/constitution.md",
  ".specify/extensions/.registry",
  ".specify/notes.txt",
  ".claude/settings.json",
  ".claude/agents/x.md",
  ".specify/templates/x.toml",
  ".specify/bugs/x/assessment.md",
  ".specify/extensions/git/git-config.yml",
  ".specify/scripts/bash/common.sh",
  ".specify/x.py",
  ".specify/feature.json",
  "specs/003-standalone-pages/spec.md",
  "specs/001-setup-walkthrough/contracts/check-report.schema.json",
];

const UNSAFE = [
  ".claude/skills/change/SKILL.md",
  ".claude/skills/speckit-plan/SKILL.md",
  ".claude/skills/change/frame.md",
  ".claude/skills/x/notes.txt",
  ".claude/skills/x/run.ts",
  ".specify/x.mjs",
  ".specify/x.astro",
  ".github/CODEOWNERS",
  ".github/dependabot.yml",
  "setup/github-ruleset.json",
  "nested/VOICE.md",
  "docs/operations.md",
  "docs/pages.md",
  "docs/design-source.md",
  "README.md",
  "src/pages/index.astro",
  "src/content/pages/about.mdx",
  "tests/unit/ci/workflows.test.ts",
  "package.json",
  "pnpm-lock.yaml",
  ".github/workflows/ci.yml",
  ".gitignore",
  ".secretlintignore",
  "tsconfig.json",
  ".claude/hooks/check.ts",
  ".claude/x.js",
  "specs/foo/helper.mjs",
  "specs/foo/page.astro",
  "claude.md",
  ".claude",
  "nested/CLAUDE.md",
  "specs/../src/index.ts",
  "/CLAUDE.md",
  ".claude\\skills\\x.md",
];

describe("isSkipSafe()", () => {
  it.each(SAFE)("treats %s as skip-safe", (p) => {
    expect(isSkipSafe(p)).toBe(true);
  });
  it.each(UNSAFE)("treats %s as not skip-safe", (p) => {
    expect(isSkipSafe(p)).toBe(false);
  });
});

// The content files are gone (slice 11), so a path under the old `src/content/` is not recognised and fails closed.
describe("a path under the former src/content/ (fail closed)", () => {
  const path = "src/content/pages/about.mdx";
  it("runs the full gate alone, naming the path", () => {
    const d = decide({ event: "pull_request", files: [path] });
    expect(d.tier).toBe("full");
    expect(d.reason).toContain(path);
  });
  it("runs the full gate beside a docs file", () => {
    expect(decide({ event: "pull_request", files: ["docs/testing.md", path] }).tier).toBe("full");
  });
});

const DOCS_TRUE = [
  "docs/testing.md",
  "docs/design/blog.md",
  "docs/--help.md",
  ".claude/skills/speckit-plan/SKILL.md",
  ".claude/skills/speckit-git-commit/SKILL.md",
  ".claude/skills/speckit-bug-fix/SKILL.md",
  ".claude/skills/change/frame.md",
  ".claude/skills/speckit-tasks/SKILL.md",
  ".claude/skills/speckit-specify/SKILL.md",
  ".claude/skills/other/SKILL.md",
  ".claude/skills/change/SKILL.md",
  ".claude/skills/x/notes.txt",
];
const DOCS_FALSE = [
  "docs/x.png",
  "docs/x.mdx",
  "docs/x.MD",
  "docs/x.markdown",
  "Docs/a.md",
  "README.md",
  "src/docs/a.md",
  "docs",
  "docs/../src/a.md",
  "/docs/a.md",
  "docs\\a.md",
  '"docs/\\303\\251.md"',
  ".claude/skills/x/run.ts",
  ".claude/skills/x/run.js",
  ".claude/agents/x.md",
  ".claude/skills",
  ".claude/skills/../../src/a.md",
];

describe("isDocs()", () => {
  it.each(DOCS_TRUE)("treats %s as documentation", (p) => {
    expect(isDocs(p)).toBe(true);
  });
  it.each(DOCS_FALSE)("treats %s as not documentation", (p) => {
    expect(isDocs(p)).toBe(false);
  });
});

describe("decide() docs tier", () => {
  const pr = (files: string[] | null) => decide({ event: "pull_request", files });
  it("picks docs for docs files only", () => {
    expect(pr(["docs/testing.md", "docs/design/blog.md"]).tier).toBe("docs");
  });
  it("picks docs for docs plus skip-safe files", () => {
    expect(pr(["docs/testing.md", ".specify/feature.json"]).tier).toBe("docs");
  });
  it("keeps skip-safe when no docs file changed", () => {
    expect(pr([".specify/feature.json"]).tier).toBe("skip-safe");
  });
  it("runs full for docs plus a former content path", () => {
    expect(pr(["docs/testing.md", "src/content/career/example-entry.yaml"]).tier).toBe("full");
  });
  it("runs full for docs plus source, naming the file", () => {
    const d = pr(["docs/testing.md", "src/pages/index.astro"]);
    expect(d.tier).toBe("full");
    expect(d.reason).toContain("src/pages/index.astro");
  });
  it("runs full for docs plus a non-markdown docs file", () => {
    const d = pr(["docs/testing.md", "docs/design/x.png"]);
    expect(d.tier).toBe("full");
    expect(d.reason).toContain("docs/design/x.png");
  });
  it.each([".github/workflows/ci.yml", "scripts/ci/changed-paths.ts", "scripts/ci/verify-needs.ts"])(
    "runs full for docs plus %s",
    (file) => {
      const d = pr(["docs/testing.md", file]);
      expect(d.tier).toBe("full");
      expect(d.reason).toContain(file);
    },
  );
  it.each(["src/lib/now.ts", "src/lib/cms/now.ts"])("runs the full tier for a skip-safe file plus %s", (file) => {
    const d = decide({ event: "pull_request", files: [".specify/feature.json", file] });
    expect(d.tier).toBe("full");
    expect(d.reason).toContain(file);
  });
  it.each([[[]], [["", "  "]], [null]] as const)("fails closed for %j", (files) => {
    expect(pr(files as string[] | null).tier).toBe("full");
  });
  it("names the counts in the docs reason", () => {
    expect(pr(["docs/a.md", "docs/b.md"]).reason).toContain("2");
  });
});

describe("decide()", () => {
  it("skips when every changed file is skip-safe on a pull_request", () => {
    const d = decide({ event: "pull_request", files: [".specify/feature.json", ".claude/settings.json"] });
    expect(d.tier).toBe("skip-safe");
  });
  it("runs everything and names the first unsafe file", () => {
    const d = decide({ event: "pull_request", files: [".specify/feature.json", "src/pages/index.astro"] });
    expect(d.tier).toBe("full");
    expect(d.reason).toContain("src/pages/index.astro");
  });
  it.each([[[]], [["", "  "]], [null]] as const)("fails closed for %j", (files) => {
    const d = decide({ event: "pull_request", files: files as string[] | null });
    expect(d.tier).toBe("full");
  });
  it.each(["workflow_dispatch", "pull_request_target"])("always runs everything for %s", (event) => {
    expect(decide({ event, files: [".specify/feature.json"] }).tier).toBe("full");
    expect(decide({ event, files: ["src/content/career/example-entry.yaml"] }).tier).toBe("full");
  });
  it("runs the docs tier when only pipeline skills, shared wording, CLAUDE.md or the constitution change", () => {
    const d = decide({
      event: "pull_request",
      files: [
        ".claude/skills/speckit-plan/SKILL.md",
        ".claude/skills/speckit-git-commit/SKILL.md",
        ".claude/skills/speckit-bug-fix/SKILL.md",
        ".claude/skills/change/frame.md",
        ".claude/skills/speckit-tasks/SKILL.md",
        "CLAUDE.md",
        ".specify/memory/constitution.md",
      ],
    });
    expect(d.tier).toBe("docs");
  });
  it("skips when only CLAUDE.md, VOICE.md, the constitution and Spec Kit files change", () => {
    const d = decide({
      event: "pull_request",
      files: [
        "CLAUDE.md",
        "VOICE.md",
        ".specify/memory/constitution.md",
        ".specify/extensions/.registry",
        ".claude/settings.json",
      ],
    });
    expect(d.tier).toBe("skip-safe");
  });
  it("runs the docs tier when a skill's Markdown changes", () => {
    expect(decide({ event: "pull_request", files: [".claude/skills/change/SKILL.md"] }).tier).toBe("docs");
  });
  it.each([
    ".claude/hooks/check.ts",
    ".claude/skills/x/run.ts",
    ".specify/x.astro",
    ".github/CODEOWNERS",
    ".github/dependabot.yml",
    "setup/github-ruleset.json",
    "nested/CLAUDE.md",
    "nested/VOICE.md",
  ])("runs the full tier for %s alone", (file) => {
    expect(decide({ event: "pull_request", files: [file] }).tier).toBe("full");
  });
  it("always returns one of the known tiers with a reason", () => {
    const inputs: ChangeInput[] = [
      { event: "pull_request", files: ["CLAUDE.md"] },
      { event: "pull_request", files: ["src/content/pages/about.mdx"] },
      { event: "pull_request", files: ["src/content/pages/about.mdx", "package.json"] },
      { event: "pull_request", files: null },
      { event: "pull_request", files: [] },
      { event: "push", files: ["src/content/pages/about.mdx"] },
    ];
    for (const input of inputs) {
      const d = decide(input);
      expect(["skip-safe", "docs", "full"]).toContain(d.tier);
      expect(d.reason.length).toBeGreaterThan(0);
    }
  });
});

describe("toOutput()", () => {
  it.each(["skip-safe", "docs", "full"] as const)("renders tier=%s for GITHUB_OUTPUT", (tier) => {
    expect(toOutput({ tier, reason: "", scriptTests: false })).toBe(`tier=${tier}\nscript_tests=false\n`);
  });
  it("renders script_tests=true for GITHUB_OUTPUT", () => {
    expect(toOutput({ tier: "full", reason: "", scriptTests: true })).toBe("tier=full\nscript_tests=true\n");
  });
});

describe("decide() script_tests", () => {
  const pr = (files: string[] | null) => decide({ event: "pull_request", files });
  it.each(["workflow_dispatch", "pull_request_target"])("runs the script tests for event %s", (event) => {
    expect(decide({ event, files: ["src/pages/index.astro"] }).scriptTests).toBe(true);
  });
  it.each([[null], [[]]] as const)("runs the script tests when the diff is %j", (files) => {
    expect(pr(files as string[] | null).scriptTests).toBe(true);
  });
  it.each([
    "scripts/operations/restore-drill.sh",
    "scripts/run-guarded.sh",
    "scripts/lib/jsonc.ts",
    "tests/scripts/restore-drill.test.ts",
    "package.json",
    "pnpm-lock.yaml",
    ".nvmrc",
    "vitest.config.ts",
    ".github/workflows/ci.yml",
    "setup/github-ruleset.json",
    "wrangler.jsonc",
    "notes.txt",
  ])("runs the script tests for a pull request that changes %s", (file) => {
    const d = pr([file]);
    expect(d.tier).toBe("full");
    expect(d.scriptTests).toBe(true);
    expect(d.reason).toContain("shell-script tests run");
  });
  it("runs the script tests for a mixed change", () => {
    expect(pr(["src/pages/index.astro", "scripts/run-guarded.sh"]).scriptTests).toBe(true);
  });
  it("runs the script tests for a malformed path", () => {
    const d = pr(["src/../scripts/run-guarded.sh"]);
    expect(d.tier).toBe("full");
    expect(d.scriptTests).toBe(true);
  });
  it("runs the script tests on every push to main that reaches the full tier", () => {
    expect(decide({ event: "push", files: ["src/pages/index.astro"] }).scriptTests).toBe(true);
  });
  it.each([
    [["src/pages/index.astro"]],
    [["src/lib/a.ts", "tests/e2e/a.spec.ts", "tests/unit/site/x.test.ts", "worker/src/index.ts"]],
    [["public/robots.txt", "tests/fixtures/x.json", "tests/helpers/content.ts"]],
  ])("skips the script tests for a pull request that changes %j", (files) => {
    const d = pr(files);
    expect(d.tier).toBe("full");
    expect(d.scriptTests).toBe(false);
    expect(d.reason).toContain("shell-script tests skipped");
  });
  it.each([["seed/seed.json"], ["seed/fixtures.json"]])("runs the script tests for a pull request that changes only %s", (file) => {
    const d = pr([file]);
    expect(d.tier).toBe("full");
    expect(d.scriptTests).toBe(true);
  });
  it.each([["docs/testing.md"], ["CLAUDE.md"]])("skips the script tests in the narrow tier for %s", (file) => {
    expect(pr([file]).scriptTests).toBe(false);
    expect(decide({ event: "push", files: [file] }).scriptTests).toBe(false);
  });
  it("skips the script tests for a local branch that changes only src/", () => {
    expect(decide({ event: "local", files: ["src/pages/index.astro"] }).scriptTests).toBe(false);
  });
});

describe("isScriptTestsUnaffected()", () => {
  it.each([
    ["src/pages/index.astro", true],
    ["worker/src/index.ts", true],
    ["tests/unit/site/x.test.ts", true],
    ["tests/helpers/content.ts", true],
    ["docs/testing.md", true],
    ["CLAUDE.md", true],
    ["scripts/run-guarded.sh", false],
    ["tests/scripts/restore-drill.test.ts", false],
    ["package.json", false],
    [".github/workflows/ci.yml", false],
    ["src/../scripts/run-guarded.sh", false],
    ["/src/a.ts", false],
    ["notes.txt", false],
  ])("%s -> %s", (path, expected) => {
    expect(isScriptTestsUnaffected(path)).toBe(expected);
  });
});

function walk(dir: string, anyExt = false): string[] {
  return filesUnder(dir).filter((full) => {
    const segments = relative(dir, full).split(sep);
    if (segments.some((s) => s === "node_modules" || s === "dist" || s === ".astro")) return false;
    return anyExt || /\.(ts|mjs|js|astro|json|md|mdx)$/.test(segments.at(-1)!);
  });
}

const PLACEHOLDER = /\$\{[^}]*\}|%[sd]/g;

/**
 * Expands a literal holding `${...}`, `%s` or `%d` into the repository files it
 * can name. A literal without a placeholder is returned as is. A file matching
 * the pattern counts as read only when every value the placeholders took also
 * appears as a quoted string in the reading file (its list of names), so a
 * check that reads three skills does not deny-list every skill.
 */
function expandPlaceholders(literal: string, text: string): string[] {
  const first = literal.search(PLACEHOLDER);
  if (first === -1) {
    // A literal naming a directory stands for every file under it.
    const dir = join(repoRoot, literal);
    if (existsSync(dir) && statSync(dir).isDirectory()) {
      return walk(dir, true).map((f) => f.slice(repoRoot.length).split(sep).join("/"));
    }
    return [literal];
  }
  const fixedDir = literal.slice(0, first).replace(/[^/]*$/, "");
  let candidates: string[] = [];
  try {
    candidates = walk(join(repoRoot, fixedDir), true).map((f) =>
      f.slice(repoRoot.length).split(sep).join("/"),
    );
  } catch {
    // a missing directory matches nothing
  }
  const source = literal
    .split(PLACEHOLDER)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("([^/]+)");
  const re = new RegExp(`^${source}$`);
  return candidates.filter((c) => {
    const m = re.exec(c);
    if (!m) return false;
    return m.slice(1).every((v) => text.includes(`"${v}"`) || text.includes(`'${v}'`));
  });
}

function isGitIgnored(path: string): boolean {
  try {
    execFileSync("git", ["check-ignore", "-q", "--no-index", path], { cwd: repoRoot });
    return true;
  } catch {
    return false;
  }
}

describe("drift guard", () => {
  it("no check reads a path the allowlist calls skip-safe", () => {
    const files = [
      ...["src", "scripts", "tests"].flatMap((d) => walk(join(repoRoot, d))),
      ...["astro.config.mjs", "vitest.config.ts", "playwright.config.ts", "eslint.config.js"].map((f) =>
        join(repoRoot, f),
      ),
    ].filter((f) => !f.endsWith("changed-paths.test.ts") && !f.endsWith("changed-paths.ts"));
    const pattern = /["'`](?:\.\.\/)*\/?((?:\.claude|\.specify|specs)\/[^"'`\s]+|CLAUDE\.md|VOICE\.md)/g;
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf-8");
      for (const m of text.matchAll(pattern)) {
        const p = m[1]!.replace(/^(\.\.\/)+/, "").replace(/^\//, "");
        // A glob over a gitignored directory (ESLint's ".claude/worktrees/**") never appears in a
        // diff, so it cannot change the tier.
        if (p.endsWith("/**") && isGitIgnored(p.slice(0, -2))) continue;
        const expanded = expandPlaceholders(p, text);
        if (expanded.length === 0) {
          offenders.push(`${file}: ${p} (placeholder path matches no file in the repository)`);
          continue;
        }
        for (const path of expanded) if (isSkipSafe(path)) offenders.push(`${file}: ${path}`);
      }
    }
    expect(offenders, "a check reads these skip-safe paths; make them docs tier (a unit test reads them) or full").toEqual([]);
  });
});

describe("collectFiles()", () => {
  const BEFORE = "a".repeat(40);
  function fake(impl: (args: string[]) => string = () => "") {
    const calls: string[][] = [];
    const git = (args: string[]): string => {
      calls.push(args);
      return impl(args);
    };
    return { git, calls };
  }

  it("diffs HEAD^1 to HEAD for a pull request", () => {
    const { git, calls } = fake(() => "a.md\nb.md\n");
    expect(collectFiles({ event: "pull_request" }, git)).toEqual(["a.md", "b.md", ""]);
    expect(calls).toEqual([["diff", "--name-only", "--no-renames", "HEAD^1", "HEAD"]]);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["short", "abc123"],
    ["non-hex", "g".repeat(40)],
    ["uppercase", "A".repeat(40)],
    ["all zeros", "0".repeat(40)],
    ["too long", "a".repeat(41)],
  ])("returns null without calling git for a %s before on a push", (_name, before) => {
    const { git, calls } = fake();
    expect(collectFiles({ event: "push", before }, git)).toBeNull();
    expect(calls).toEqual([]);
  });

  it("returns null when the fetch throws", () => {
    const { git } = fake((args) => {
      if (args[0] === "cat-file" || args[0] === "fetch") throw new Error("no such commit");
      return "x";
    });
    expect(collectFiles({ event: "push", before: BEFORE }, git)).toBeNull();
  });

  it("returns null when the diff throws", () => {
    const { git } = fake((args) => {
      if (args[0] === "diff") throw new Error("bad object");
      return "";
    });
    expect(collectFiles({ event: "push", before: BEFORE }, git)).toBeNull();
  });

  it("fetches the validated id when it is missing, then diffs it to HEAD with renames split", () => {
    const { git, calls } = fake((args) => {
      if (args[0] === "cat-file") throw new Error("missing");
      return args[0] === "diff" ? "docs/a.md\ndocs/b.md\n" : "";
    });
    const files = collectFiles({ event: "push", before: BEFORE }, git);
    expect(files).toEqual(["docs/a.md", "docs/b.md", ""]);
    expect(calls).toEqual([
      ["cat-file", "-e", `${BEFORE}^{commit}`],
      ["fetch", "--no-tags", "--depth=1", "origin", BEFORE],
      ["diff", "--name-only", "--no-renames", BEFORE, "HEAD"],
    ]);
  });

  // A shallow fetch into a full local clone would make that clone shallow.
  it("does not fetch when the before commit is already present", () => {
    const { git, calls } = fake((args) => (args[0] === "diff" ? "docs/a.md\n" : ""));
    expect(collectFiles({ event: "push", before: BEFORE }, git)).toEqual(["docs/a.md", ""]);
    expect(calls).toEqual([
      ["cat-file", "-e", `${BEFORE}^{commit}`],
      ["diff", "--name-only", "--no-renames", BEFORE, "HEAD"],
    ]);
  });

  it("returns null for any other event", () => {
    const { git, calls } = fake();
    expect(collectFiles({ event: "workflow_dispatch", before: BEFORE }, git)).toBeNull();
    expect(calls).toEqual([]);
  });

  it("diffs the merge base of a local base ref to HEAD and never fetches", () => {
    const { git, calls } = fake(() => "docs/a.md\n");
    expect(collectFiles({ event: "local", base: "origin/main" }, git)).toEqual(["docs/a.md", ""]);
    expect(calls).toEqual([["diff", "--name-only", "--no-renames", "origin/main...HEAD"]]);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["leading dash", "--output=x"],
    ["range", "a..b"],
    ["whitespace", "origin/main HEAD"],
    ["backslash", "origin\\main"],
  ])("returns null without calling git for a %s local base", (_name, base) => {
    const { git, calls } = fake();
    expect(collectFiles({ event: "local", base }, git)).toBeNull();
    expect(calls).toEqual([]);
  });

  it("returns null when the local diff throws", () => {
    const { git } = fake(() => {
      throw new Error("unknown revision");
    });
    expect(collectFiles({ event: "local", base: "origin/main" }, git)).toBeNull();
  });

  it("lets decide() sort a local branch like a pull request", () => {
    expect(decide({ event: "local", files: ["docs/testing.md"] }).tier).toBe("docs");
    expect(decide({ event: "local", files: ["CLAUDE.md"] }).tier).toBe("skip-safe");
    expect(decide({ event: "local", files: ["src/pages/index.astro"] }).tier).toBe("full");
    expect(decide({ event: "local", files: null }).tier).toBe("full");
  });

  it("lets decide() sort a docs-only push and fail closed on unknown files", () => {
    expect(decide({ event: "push", files: ["docs/testing.md"] }).tier).toBe("docs");
    expect(decide({ event: "push", files: null }).tier).toBe("full");
  });
});
