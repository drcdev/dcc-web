import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

function read(path: string): string {
  return readFileSync(new URL(path, `file://${repoRoot}`), "utf-8");
}

const USES_PATTERN = /uses:\s*([^\s@]+)@([^\s#]+)/g;

/** The text of one job: from `\n  <id>:` to the next two-space-indented job key, or the end of the file. */
function job(contents: string, id: string): string {
  const start = contents.indexOf(`\n  ${id}:`);
  expect(start, `expected ci.yml to define job ${id}`).toBeGreaterThan(-1);
  const rest = contents.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[A-Za-z0-9_-]+:/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

/** The step of a job that contains `needle`: from its `- ` marker to the next step. */
function stepBlock(jobText: string, needle: string): string {
  const i = jobText.indexOf(needle);
  expect(i, `expected the job to contain ${needle}`).toBeGreaterThan(-1);
  const start = jobText.lastIndexOf("\n      - ", i);
  const next = jobText.indexOf("\n      - ", i);
  return jobText.slice(start, next === -1 ? undefined : next);
}

/** Occurrences of `run: <command>` as a whole line, so `lint` does not match `lint:secrets`. */
function runCount(contents: string, command: string): number {
  return contents.split("\n").filter((l) => l.trim() === `run: ${command}`).length;
}

describe(".github/workflows/ci.yml", () => {
  const contents = read(".github/workflows/ci.yml");

  it("sets permissions: contents: read", () => {
    expect(contents).toMatch(/permissions:\s*\n\s*contents:\s*read/);
  });

  it("runs every verify member exactly once, in the job that owns it", () => {
    const owners: Record<string, string[]> = {
      static: ["pnpm run lint:secrets", "pnpm run lint", "pnpm run typecheck", "pnpm run test:unit", "pnpm run test:scripts", "pnpm run test:worker"],
      "build-tests": ["pnpm run build", "pnpm run test:build"],
      e2e: ["pnpm run test:e2e --project=${{ matrix.project }}"],
    };
    for (const [id, commands] of Object.entries(owners)) {
      const text = job(contents, id);
      for (const command of commands) {
        expect(runCount(contents, command), `${command} must appear exactly once in ci.yml`).toBe(1);
        expect(runCount(text, command), `${command} must run in ${id}`).toBe(1);
      }
    }
    expect(contents).not.toMatch(/pnpm run verify/);
    expect(runCount(contents, "pnpm run test:e2e")).toBe(0);
    expect(contents).not.toMatch(/--shard/);
    for (const retired of ["pnpm run test:e2e:parallel", "pnpm run test:budget"]) {
      expect(runCount(contents, retired), `${retired} is gone from ci.yml`).toBe(0);
    }
  });

  it("splits e2e across two runners by project, never by shard", () => {
    const text = job(contents, "e2e");
    expect(text).toContain("        project: [e2e, budget]");
    expect(text).toContain("      fail-fast: false");
    expect(text).toContain('E2E_SPLIT: "1"');
    expect(contents.split("E2E_SPLIT").length - 1).toBe(1);
    expect(text).not.toContain("--project=budget");
    expect(text).not.toContain("--project=e2e");
    expect(text).toContain("name: e2e (${{ matrix.project }})");
    expect(text).toContain("name: playwright-output-${{ matrix.project }}");
  });

  it("runs e2e in Playwright's image, pinned to the installed Playwright version", () => {
    const pkg = JSON.parse(read("package.json")) as { devDependencies: Record<string, string> };
    const installed = pkg.devDependencies["@playwright/test"];
    expect(installed, "@playwright/test must be an exact version").toMatch(/^\d+\.\d+\.\d+$/);
    const text = job(contents, "e2e");
    const image = text.match(
      /^ {6}image: mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-noble@sha256:[0-9a-f]{64}$/m,
    );
    expect(image, "e2e must use the Playwright image, pinned by digest").not.toBeNull();
    expect(image![1]).toBe(installed);
    expect(text).toContain("      options: --user 1001");
    expect(contents).not.toMatch(/playwright install/);
  });

  it("installs with --frozen-lockfile", () => {
    expect(contents).toMatch(/--frozen-lockfile/);
  });

  it("pins every third-party action to a 40-character SHA", () => {
    const uses = [...contents.matchAll(USES_PATTERN)];
    expect(uses.length).toBeGreaterThan(0);
    for (const [, action, ref] of uses) {
      expect(ref, `${action} must be pinned to a 40-character commit SHA`).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it("has no continue-on-error, no always-false if:, and no secrets other than GITHUB_TOKEN and the Access service token", () => {
    expect(contents).not.toMatch(/continue-on-error/);
    expect(contents).not.toMatch(/if:\s*false/);
    const secretRefs = [...contents.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]);
    for (const name of secretRefs) {
      expect(["GITHUB_TOKEN", "CF_ACCESS_CLIENT_ID", "CF_ACCESS_CLIENT_SECRET"]).toContain(name);
    }
  });

});

describe(".github/workflows/ci.yml job rules", () => {
  const contents = read(".github/workflows/ci.yml");
  it("exposes exactly the tier and script_tests outputs, and no leftover boolean outputs", () => {
    const changes = job(contents, "changes");
    const outputs = changes.slice(changes.indexOf("    outputs:"), changes.indexOf("    steps:"));
    expect([...outputs.matchAll(/^\s{6}([a-z_]+):/gm)].map((m) => m[1])).toEqual(["tier", "script_tests"]);
    expect(contents).not.toContain("outputs.full");
    expect(contents).not.toContain("outputs.content_only");
  });

  it("builds the site, then runs the build tests, in build-tests with no step condition; e2e does not build", () => {
    const buildTests = job(contents, "build-tests");
    expect(stepBlock(buildTests, "run: pnpm run build\n")).not.toMatch(/\bif:/);
    expect(stepBlock(buildTests, "run: pnpm run test:build\n")).not.toMatch(/\bif:/);
    expect(buildTests.indexOf("run: pnpm run build\n")).toBeLessThan(buildTests.indexOf("run: pnpm run test:build\n"));
    expect(runCount(contents, "pnpm run test:build:content")).toBe(0);
    expect(runCount(job(contents, "e2e"), "pnpm run build")).toBe(0);
    expect(contents).not.toContain("content-only");
  });

  it("gates each static step and the heavy jobs on the tier, failing closed to the heavier side", () => {
    const NARROW = "needs.changes.outputs.tier != 'skip-safe' && needs.changes.outputs.tier != 'docs'";
    const staticJob = job(contents, "static");
    expect(stepBlock(staticJob, "run: pnpm run lint\n")).toContain(`if: ${NARROW}`);
    expect(stepBlock(staticJob, "run: pnpm run typecheck")).toContain(`if: ${NARROW}`);
    expect(stepBlock(staticJob, "run: pnpm run test:worker")).toContain(`if: ${NARROW}`);
    expect(stepBlock(staticJob, "run: pnpm run test:unit")).toContain("if: needs.changes.outputs.tier != 'skip-safe'\n");
    // `!= 'false'` is deliberate: an unset or unknown output runs the shell-script tests.
    const scriptTests = stepBlock(staticJob, "run: pnpm run test:scripts");
    expect(scriptTests).toContain("if: needs.changes.outputs.script_tests != 'false'\n");
    expect(scriptTests).not.toContain("tier");
    expect(staticJob.indexOf("run: pnpm run test:scripts")).toBeGreaterThan(staticJob.indexOf("pnpm install --frozen-lockfile"));
    for (const id of ["build-tests", "e2e"]) {
      expect(job(contents, id)).toMatch(new RegExp(`^ {4}if: ${NARROW.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
    }
  });

  it("runs secretlint in static on every path, after install", () => {
    const staticJob = job(contents, "static");
    expect(stepBlock(staticJob, "pnpm run lint:secrets")).not.toMatch(/\bif:/);
    expect(staticJob.indexOf("pnpm run lint:secrets")).toBeGreaterThan(staticJob.indexOf("pnpm install --frozen-lockfile"));
  });

  it("makes verify the aggregate: always runs, needs exactly the four jobs, feeds toJSON(needs) to the script", () => {
    const verify = job(contents, "verify");
    expect(verify).toMatch(/^\s{4}if:\s*always\(\)\s*$/m);
    const needs = verify.match(/^\s{4}needs:\s*\[([^\]]*)\]\s*$/m);
    expect(needs, "expected an inline needs list").toBeTruthy();
    expect(needs![1]!.split(",").map((s) => s.trim()).sort()).toEqual(["build-tests", "changes", "e2e", "static"]);
    const step = stepBlock(verify, "node scripts/ci/verify-needs.ts");
    expect(step).toMatch(/NEEDS:\s*\$\{\{\s*toJSON\(needs\)\s*\}\}/);
    expect(verify).not.toContain("pnpm install");
  });

  it("grants no job a write permission", () => {
    expect(contents).not.toMatch(/:\s*write(-all)?\s*$/m);
  });

  it("does not use paths or paths-ignore filters", () => {
    expect(contents).not.toMatch(/^\s*paths(-ignore)?:/m);
  });
});

describe(".github/workflows/ci.yml preview crawl", () => {
  const contents = read(".github/workflows/ci.yml");
  const e2e = job(contents, "e2e");
  const step = stepBlock(e2e, "node scripts/site-check/preview.ts");

  it("exposes only GITHUB_TOKEN and the Access service token as secrets, plus public refs", () => {
    const secrets = step.match(/secrets\.[A-Za-z_]+/g) ?? [];
    expect(new Set(secrets)).toEqual(
      new Set(["secrets.GITHUB_TOKEN", "secrets.CF_ACCESS_CLIENT_ID", "secrets.CF_ACCESS_CLIENT_SECRET"]),
    );
    expect(step).not.toMatch(/CLOUDFLARE/);
    expect(step.match(/CF_[A-Z_]+/g)?.every((n) => n.startsWith("CF_ACCESS_CLIENT_"))).toBe(true);
  });

  it("references each Access secret exactly once in ci.yml, inside the crawl step", () => {
    expect(step).toContain("Check the preview's sitemap and links");
    expect(step).toContain("if: github.event_name == 'pull_request' && matrix.project == 'e2e'");
    for (const name of ["secrets.CF_ACCESS_CLIENT_ID", "secrets.CF_ACCESS_CLIENT_SECRET"]) {
      expect(contents.split(name).length - 1).toBe(1);
      expect(step.split(name).length - 1).toBe(1);
    }
  });
});

describe(".github/workflows/ci.yml push sorting and concurrency (031 FR-014, FR-018)", () => {
  const contents = read(".github/workflows/ci.yml");

  it("passes github.event.before only through env as BEFORE_SHA", () => {
    const step = stepBlock(job(contents, "changes"), "node scripts/ci/changed-paths.ts");
    expect(step).toContain("BEFORE_SHA: ${{ github.event.before }}");
    for (const line of contents.split("\n")) {
      if (line.trim().startsWith("run:")) expect(line).not.toContain("github.event.before");
    }
    expect(contents.match(/github\.event\.before/g)).toHaveLength(1);
  });

  it("groups pushes by sha and cancels only pull request runs", () => {
    expect(contents).toContain(
      "group: ci-${{ github.workflow }}-${{ github.event_name == 'pull_request' && github.ref || github.sha }}",
    );
    expect(contents).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}");
    expect(contents).not.toMatch(/cancel-in-progress: true/);
  });
});
