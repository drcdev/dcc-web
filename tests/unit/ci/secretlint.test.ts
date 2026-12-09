import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

// Directories are written as segments so the drift guard in changed-paths.test.ts does not read them as
// paths this test depends on: the samples are planted in a temporary directory, not read from the repository.
const dirs = (...list: string[][]) => list.map((segments) => segments.join("/"));
const LIVE = dirs(
  ["src"],
  ["docs"],
  [".claude", "skills"],
  [".specify", "memory"],
  ["scripts"],
  // A nested directory named specs must stay scanned: the ignore entry is anchored to the top level.
  ["src", "specs"],
);
const RECORDS = dirs(["specs", "001-example"], [".specify", "chores", "example"], [".specify", "bugs", "example"]);

/** An obviously fake GitHub-token shape, assembled at run time so this file holds no string the scan matches. */
function fakeToken(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let tail = "";
  for (let i = 0; i < 36; i++) tail += chars[(i * 7 + 3) % chars.length];
  return "gh" + "p_" + tail;
}

type Report = { filePath: string; messages: { ruleId: string }[] }[];

describe("secretlint with the repository config", () => {
  let dir = "";
  let status: number | null = null;
  let report: Report = [];

  beforeAll(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "secretlint-")));
    for (const f of [".secretlintrc.json", ".secretlintignore"]) {
      copyFileSync(join(repoRoot, f), join(dir, f));
    }
    for (const d of [...LIVE, ...RECORDS]) {
      const file = join(dir, d, "planted.md");
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `token=${fakeToken()}\n`);
    }
    const result = spawnSync(join(repoRoot, "node_modules/.bin/secretlint"), ["--format", "json", "**/*"], {
      cwd: dir,
      encoding: "utf8",
    });
    status = result.status;
    report = JSON.parse(result.stdout) as Report;
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const messagesFor = (rel: string) =>
    report.find((r) => relative(dir, r.filePath) === rel)?.messages.map((m) => m.ruleId) ?? [];

  it("reports a planted secret on every live path", () => {
    expect(status).toBe(1);
    for (const d of LIVE) {
      expect(messagesFor(join(d, "planted.md")), `rules for ${d}`).toContain(
        "@secretlint/secretlint-rule-github",
      );
    }
  });

  it("skips the old records", () => {
    for (const d of RECORDS) {
      expect(messagesFor(join(d, "planted.md")), `rules for ${d}`).toEqual([]);
    }
  });
});
