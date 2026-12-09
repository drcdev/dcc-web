import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  UsageError,
  main,
  parseArgs,
  runChecks,
} from "../../../scripts/setup-check/cli.ts";
import { checkReportSchema } from "../../../scripts/setup-check/schemas.ts";
import type { CheckResult, ProviderContext, SetupItem } from "../../../scripts/setup-check/types.ts";

function fakeCtx(overrides: Partial<ProviderContext> = {}): ProviderContext {
  return {
    github: { api: vi.fn() } as never,
    cloudflare: {
      listZones: vi.fn(),
      getWorkerScript: vi.fn(),
    } as never,
    http: { get: vi.fn(), head: vi.fn() } as never,
    env: { get: vi.fn(() => undefined), has: vi.fn(() => false) },
    fs: { readText: vi.fn(() => null), readJson: vi.fn(() => null), exists: vi.fn(() => false), listFiles: vi.fn(() => []) },
    now: () => new Date("2026-09-28T12:00:00.000Z"),
    ...overrides,
  };
}

function fakeItem(id: string, order: number, check: SetupItem["check"]): SetupItem {
  return {
    id,
    order,
    title: `Title ${id}`,
    purpose: "purpose",
    where: "where",
    confirmedBy: "confirmedBy",
    needsDon: true,
    principles: ["II"],
    secrets: [],
    check,
  };
}

function completeResult(id: string, order: number): CheckResult {
  return {
    id,
    status: "complete",
    summary: `${id} is complete.`,
    details: [],
    nextAction: null,
    step: `Step ${order} of 8`,
    docs: `docs/operations.md#live-check`,
    reason: null,
  };
}

function missingResult(id: string, order: number): CheckResult {
  return {
    id,
    status: "missing",
    summary: `${id} is missing.`,
    details: [],
    nextAction: `Do something for ${id}.`,
    step: `Step ${order} of 8`,
    docs: `docs/operations.md#live-check`,
    reason: null,
  };
}

describe("setup-check/cli parseArgs", () => {
  it("defaults to no flags", () => {
    expect(parseArgs([])).toEqual({ json: false, items: null });
  });

  it("parses --json", () => {
    expect(parseArgs(["--json"])).toEqual({ json: true, items: null });
  });

  it("collects repeated --item flags", () => {
    expect(parseArgs(["--item", "local-tools", "--item", "cloudflare-zone"])).toEqual({
      json: false,
      items: ["local-tools", "cloudflare-zone"],
    });
  });

  it("throws UsageError on an unknown flag", () => {
    expect(() => parseArgs(["--bogus"])).toThrow(UsageError);
  });

  it("throws UsageError when --item has no value", () => {
    expect(() => parseArgs(["--item"])).toThrow(UsageError);
  });
});

describe("setup-check/cli runChecks", () => {
  it("runs every item when --item is not given", async () => {
    const items = [
      fakeItem("a", 1, async () => completeResult("a", 1)),
      fakeItem("b", 2, async () => completeResult("b", 2)),
    ];
    const { results } = await runChecks({ items, parsed: { json: false, items: null }, ctx: fakeCtx() });

    expect(results.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("filters to the named items with --item", async () => {
    const items = [
      fakeItem("a", 1, async () => completeResult("a", 1)),
      fakeItem("b", 2, async () => completeResult("b", 2)),
    ];
    const { results } = await runChecks({
      items,
      parsed: { json: false, items: ["b"] },
      ctx: fakeCtx(),
    });

    expect(results.map((r) => r.id)).toEqual(["b"]);
  });

  it("reports a usage error for an unknown --item id", async () => {
    const items = [fakeItem("a", 1, async () => completeResult("a", 1))];
    const { results, usageError } = await runChecks({
      items,
      parsed: { json: false, items: ["nope"] },
      ctx: fakeCtx(),
    });

    expect(usageError).toBe("unknown item: nope");
    expect(results).toEqual([]);
  });
});

describe("setup-check/cli main", () => {
  let stdout: string[];
  let stderr: string[];

  beforeEach(() => {
    stdout = [];
    stderr = [];
  });

  function options(items: SetupItem[], ctx: ProviderContext) {
    return {
      items,
      ctx,
      stdout: (text: string) => stdout.push(text),
      stderr: (text: string) => stderr.push(text),
    };
  }

  it("exits 0 when every item is complete", async () => {
    const items = [fakeItem("a", 1, async () => completeResult("a", 1))];
    const code = await main([], options(items, fakeCtx()));

    expect(code).toBe(0);
  });

  it("exits 1 when any item is not complete", async () => {
    const items = [fakeItem("a", 1, async () => missingResult("a", 1))];
    const code = await main([], options(items, fakeCtx()));

    expect(code).toBe(1);
  });

  it("exits 2 on an unknown flag", async () => {
    const items = [fakeItem("a", 1, async () => completeResult("a", 1))];
    const code = await main(["--bogus"], options(items, fakeCtx()));

    expect(code).toBe(2);
    expect(stderr.join("")).toMatch(/unknown flag/);
  });

  it("exits 2 on an unknown --item id", async () => {
    const items = [fakeItem("a", 1, async () => completeResult("a", 1))];
    const code = await main(["--item", "nope"], options(items, fakeCtx()));

    expect(code).toBe(2);
  });

  it("exits 2 when a committed setup/*.json file is invalid", async () => {
    const items = [fakeItem("a", 1, async () => completeResult("a", 1))];
    const ctx = fakeCtx({
      fs: {
        readText: vi.fn(() => null),
        readJson: vi.fn((path: string) => (path === "setup/config.json" ? { owner: "" } : null)) as never,
        exists: vi.fn(() => false),
        listFiles: vi.fn(() => []),
      },
    });
    const code = await main([], options(items, ctx));

    expect(code).toBe(2);
    expect(stderr.join("")).toMatch(/setup\/config\.json is invalid/);
  });

  it("--json output validates against the report schema", async () => {
    const items = [fakeItem("a", 1, async () => completeResult("a", 1))];
    const code = await main(["--json"], options(items, fakeCtx()));

    expect(code).toBe(0);
    const parsed = JSON.parse(stdout.join(""));
    expect(checkReportSchema.safeParse(parsed).success).toBe(true);
  });
});

describe("setup-check/cli main redacts a secret leaked through a thrown error (FR-005, FR-030, partial)", () => {
  it("never prints a CLOUDFLARE_API_TOKEN value that a check's thrown Error message contains, in --json or human output", async () => {
    const canary = `canary-secret-${Math.random().toString(36).slice(2)}-value`;
    const items = [
      fakeItem("cloudflare-zone", 3, async () => {
        throw new Error(`Cloudflare rejected token ${canary}`);
      }),
    ];
    const ctx = fakeCtx({ env: { get: vi.fn((name: string) => (name === "CLOUDFLARE_API_TOKEN" ? canary : undefined)), has: vi.fn(() => true) } });

    let stdout: string[] = [];
    let stderr: string[] = [];
    const jsonCode = await main(["--json"], {
      items,
      ctx,
      stdout: (text) => stdout.push(text),
      stderr: (text) => stderr.push(text),
    });
    expect(jsonCode).toBe(1);
    expect(stdout.join("")).not.toContain(canary);
    expect(stderr.join("")).not.toContain(canary);
    expect(stdout.join("")).toContain("[redacted]");

    stdout = [];
    stderr = [];
    const humanCode = await main([], {
      items,
      ctx,
      stdout: (text) => stdout.push(text),
      stderr: (text) => stderr.push(text),
    });
    expect(humanCode).toBe(1);
    expect(stdout.join("")).not.toContain(canary);
    expect(stderr.join("")).not.toContain(canary);
    expect(stdout.join("")).toContain("[redacted]");
  });
});

describe("setup-check/cli per-call timeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reports could-not-check when a check does not resolve within 10 seconds", async () => {
    const items = [fakeItem("slow", 1, () => new Promise<CheckResult>(() => {}))];

    const runPromise = runChecks({ items, parsed: { json: false, items: null }, ctx: fakeCtx() });
    await vi.advanceTimersByTimeAsync(10_000);
    const { results } = await runPromise;

    expect(results[0]!.status).toBe("could-not-check");
    expect(results[0]!.reason).toMatch(/timed out/);
  });
});

describe("setup-check/cli exit code", () => {
  it("exits 1 when an item is missing", async () => {
    const items = [fakeItem("one", 1, async () => missingResult("one", 1))];
    const code = await main(["--json"], { items, ctx: fakeCtx(), stdout: () => {}, stderr: () => {} });
    expect(code).toBe(1);
  });
});
