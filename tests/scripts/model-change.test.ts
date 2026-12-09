// The content model baseline (seed/seed.json) is EmDash's own export of the model, so EmDash's export of
// a database seeded from it reproduces it byte for byte (docs/operations.md, "Changing the content model
// on production"; .specify/chores/model-change-routine/plan.md, W1). Layer: scripts, because it runs the
// EmDash CLI as a child process. It needs no network, no token and no deployed site.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const emdash = join(repoRoot, "node_modules", ".bin", "emdash");

const run = (args: string[]) => {
  const result = spawnSync(emdash, args, { cwd: repoRoot, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`emdash ${args[0]} failed with status ${result.status}`);
  return result.stdout;
};

describe("seed/seed.json", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "model-change-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("is what EmDash's export-seed writes for a database seeded from it, byte for byte", () => {
    const database = join(dir, "m.db");
    run(["seed", "seed/seed.json", "--no-content", "--database", database]);
    const exported = run(["export-seed", "--database", database]);
    expect(exported).toBe(readFileSync(join(repoRoot, "seed", "seed.json"), "utf-8"));
  }, 120_000);
});
