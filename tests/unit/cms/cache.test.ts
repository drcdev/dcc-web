// The shell tags a page adds beside its own (slice 9, GC2; data-model.md section 3). Layer: unit.
import { describe, expect, it, vi } from "vitest";
import { cacheWithShell } from "../../../src/lib/cms/cache.ts";

describe("cacheWithShell", () => {
  it("tags the response with the page's own collections, its entry ids and the shell's tags, each once", () => {
    const set = vi.fn();
    cacheWithShell({ set }, { tags: ["pages", "entry-1"] }, ["pages"], { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] });
    expect(set).toHaveBeenCalledTimes(1);
    const { tags } = set.mock.calls[0]![0] as { tags: string[] };
    expect([...tags].sort()).toEqual(["emdash:menu:footer", "emdash:menu:header", "entry-1", "pages"]);
  });

  it("keeps the last-modified time and tolerates no cache", () => {
    const set = vi.fn();
    const lastModified = new Date("2026-01-01");
    cacheWithShell({ set }, { lastModified }, ["posts"], { tags: ["pages"] });
    expect(set.mock.calls[0]![0]).toMatchObject({ lastModified });
    expect(() => cacheWithShell(undefined, {}, [], { tags: [] })).not.toThrow();
  });
});
