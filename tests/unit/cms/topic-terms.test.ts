// Reading the Category terms the topic wording comes from (FR-001, FR-002, FR-005, FR-009). EmDash's function is a
// fake. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getTaxonomyTermsWithCacheHint = vi.fn();
vi.mock("emdash", () => ({ getTaxonomyTermsWithCacheHint }));

const { readTopicTerms, useTopicTerms } = await import("../../../src/lib/cms/topic-terms.ts");

beforeEach(() => {
  getTaxonomyTermsWithCacheHint.mockReset();
});

describe("readTopicTerms", () => {
  it("reads the category taxonomy without counts, flattens children and returns the hint tags", async () => {
    getTaxonomyTermsWithCacheHint.mockResolvedValue({
      data: [
        { id: "1", name: "a", slug: "a", label: "A", description: "About a", children: [{ id: "2", name: "b", slug: "b", label: "B", children: [] }] },
        { id: "3", name: "c", slug: "c", label: "C", children: [] },
      ],
      cacheHint: { tags: ["emdash:taxonomy:category"] },
    });
    const read = await readTopicTerms();
    expect(getTaxonomyTermsWithCacheHint).toHaveBeenCalledWith("category", { includeCounts: false });
    expect(read.terms).toEqual([{ slug: "a", label: "A", description: "About a" }, { slug: "b", label: "B" }, { slug: "c", label: "C" }]);
    expect(read.cacheHint).toEqual({ tags: ["emdash:taxonomy:category"] });
  });

  it("rejects when the read rejects", async () => {
    getTaxonomyTermsWithCacheHint.mockRejectedValue(new Error("down"));
    await expect(readTopicTerms()).rejects.toThrow("down");
  });
});

describe("useTopicTerms", () => {
  it("stores the terms on locals", () => {
    const locals: { topicTerms?: unknown } = {};
    const terms = [{ slug: "a", label: "A" }];
    useTopicTerms(locals as never, { terms, cacheHint: { tags: [] } });
    expect(locals.topicTerms).toBe(terms);
  });
});
