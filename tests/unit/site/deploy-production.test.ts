// Unit tests for scripts/deploy/production.ts (specs/007-contact-form/contracts/worker-config.md).
import { describe, expect, it, vi } from "vitest";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { deployThenWarm, productionDeploySteps } from "../../../scripts/deploy/production.ts";

describe("productionDeploySteps", () => {
  it("applies production migrations first, then deploys", () => {
    expect(productionDeploySteps({ WORKERS_CI_BRANCH: "main" })).toEqual([
      ["d1", "migrations", "apply", "DB", "--remote"],
      ["deploy"],
    ]);
  });

  it("never selects the preview environment", () => {
    const flat = productionDeploySteps({ WORKERS_CI_BRANCH: "main" }).flat();
    expect(flat).not.toContain("--env");
    expect(flat).not.toContain("dcc-web-preview");
  });

  it("accepts WRANGLER_CI_OVERRIDE_NAME when it is dcc-web", () => {
    expect(() =>
      productionDeploySteps({ WORKERS_CI_BRANCH: "main", WRANGLER_CI_OVERRIDE_NAME: "dcc-web" }),
    ).not.toThrow();
  });

  it("refuses when WRANGLER_CI_OVERRIDE_NAME names another Worker", () => {
    expect(() =>
      productionDeploySteps({
        WORKERS_CI_BRANCH: "main",
        WRANGLER_CI_OVERRIDE_NAME: "other-worker",
      }),
    ).toThrow(/WRANGLER_CI_OVERRIDE_NAME/);
  });

  it("refuses unless the branch is main", () => {
    expect(() => productionDeploySteps({ WORKERS_CI_BRANCH: "feature-x" })).toThrow(/main/);
    expect(() => productionDeploySteps({})).toThrow(/main/);
  });
});

describe("scripts/deploy/production.ts run as a child process", () => {
  const scriptPath = fileURLToPath(new URL("../../../scripts/deploy/production.ts", import.meta.url));

  it("exits non-zero before running anything and prints no environment values", () => {
    const secretLikeValue = "should-never-be-printed-zzq9";
    const result = spawnSync(process.execPath, [scriptPath], {
      env: {
        ...process.env,
        WORKERS_CI_BRANCH: "feature-x",
        WRANGLER_CI_OVERRIDE_NAME: secretLikeValue,
      },
      encoding: "utf-8",
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stdout ?? ""}${result.stderr ?? ""}`).not.toContain(secretLikeValue);
  });
});

describe("deployThenWarm", () => {
  const steps = [["deploy"]];
  const counts = { total: 42, ok: 40, failed: 2, sitemapOk: true };
  function deps(over: Record<string, unknown> = {}) {
    return {
      runSteps: vi.fn(() => 0),
      warm: vi.fn(async () => counts),
      wait: vi.fn(async () => {}),
      log: vi.fn(),
      ...over,
    } as never as Parameters<typeof deployThenWarm>[1] & {
      runSteps: ReturnType<typeof vi.fn>;
      warm: ReturnType<typeof vi.fn>;
      wait: ReturnType<typeof vi.fn>;
      log: ReturnType<typeof vi.fn>;
    };
  }

  it("returns a failed step's code and never warms", async () => {
    const d = deps({ runSteps: vi.fn(() => 3) });
    expect(await deployThenWarm(steps, d)).toBe(3);
    expect(d.wait).not.toHaveBeenCalled();
    expect(d.warm).not.toHaveBeenCalled();
  });

  it("waits, warms once and logs the counts after a successful deploy", async () => {
    const d = deps();
    expect(await deployThenWarm(steps, d)).toBe(0);
    expect(d.runSteps).toHaveBeenCalledWith(steps);
    expect(d.wait).toHaveBeenCalledTimes(1);
    expect(d.warm).toHaveBeenCalledTimes(1);
    expect(d.wait.mock.invocationCallOrder[0]).toBeLessThan(d.warm.mock.invocationCallOrder[0]);
    const lines = d.log.mock.calls.map((c: unknown[]) => String(c[0])).filter((l: string) => l.includes("Cache warm-up"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("Cache warm-up: 42 addresses, 40 stored, 2 failed.");
  });

  it("logs a skip line when the sitemap did not load, and returns 0", async () => {
    const d = deps({ warm: vi.fn(async () => ({ total: 0, ok: 0, failed: 0, sitemapOk: false })) });
    expect(await deployThenWarm(steps, d)).toBe(0);
    expect(String(d.log.mock.calls[0][0])).toContain("Cache warm-up skipped: the sitemap did not load.");
  });

  it("returns 0 and logs one plain line when warm rejects or throws", async () => {
    for (const warm of [
      vi.fn(async () => {
        throw new Error("boom");
      }),
      vi.fn(() => {
        throw new Error("boom");
      }),
    ]) {
      const d = deps({ warm });
      expect(await deployThenWarm(steps, d)).toBe(0);
      expect(d.log).toHaveBeenCalledTimes(1);
      const line = String(d.log.mock.calls[0][0]);
      expect(line).toContain("Cache warm-up");
      expect(line).not.toContain("\n    at ");
    }
  });
});
