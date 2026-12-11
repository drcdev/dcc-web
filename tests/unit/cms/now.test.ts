// The Now reader (slice 11, FR-004, FR-005; data-model.md sections 2 and 3; lost rules 29 to 31): which entry is
// shown, how its date and open-to line are shaped, and what a read costs. EmDash is replaced by a counting
// fake of its query function. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEmDashCollection = vi.fn();
vi.mock("emdash", () => ({ getEmDashCollection, getEmDashEntry: vi.fn() }));

const { getNow } = await import("../../../src/lib/cms/now.ts");

const request = () => new Request("https://example.test/");

function entry(slug: string, over: Record<string, unknown> = {}) {
  return {
    id: slug,
    data: {
      publishedAt: "2026-01-16T10:00:00.000Z",
      updatedAt: "2026-01-16T10:00:00.000Z",
      working_on: `Working on ${slug}.`,
      reading: `Reading ${slug}.`,
      mba_research: `Research ${slug}.`,
      ai_experiments: `Experiments ${slug}.`,
      open_to: "Open to a chat",
      open_to_link_label: "conversation",
      ...over,
    },
  };
}

const answer = (entries: unknown[], cacheHint: unknown = { tags: ["now"] }) => ({ entries, error: undefined, cacheHint });

beforeEach(() => {
  getEmDashCollection.mockReset();
});

describe("getNow", () => {
  it("reads published entries with one list query, and returns the cache hint (SC6)", async () => {
    getEmDashCollection.mockResolvedValue(answer([entry("now")]));
    const { now, cacheHint } = await getNow(request());
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("now", expect.objectContaining({ status: "published" }));
    expect(cacheHint).toEqual({ tags: ["now"] });
    expect(now?.topics).toEqual({
      workingOn: "Working on now.",
      reading: "Reading now.",
      mbaResearch: "Research now.",
      aiExperiments: "Experiments now.",
    });
  });

  it("picks the entry with the newest `publishedAt` among several published (HN3)", async () => {
    getEmDashCollection.mockResolvedValue(
      answer([
        entry("older", { publishedAt: "2025-06-01T00:00:00.000Z" }),
        entry("newest", { publishedAt: "2026-03-01T00:00:00.000Z" }),
        entry("middle", { publishedAt: "2026-01-01T00:00:00.000Z" }),
      ]),
    );
    expect((await getNow(request())).now?.topics.workingOn).toBe("Working on newest.");
  });

  it("ignores a stored `updated` field when ordering (FR-003)", async () => {
    getEmDashCollection.mockResolvedValue(
      answer([entry("a", { updated: "2030-01-01T00:00:00.000Z", publishedAt: "2026-01-01T00:00:00.000Z" }), entry("b", { updated: "2020-01-01T00:00:00.000Z", publishedAt: "2026-02-01T00:00:00.000Z" })]),
    );
    expect((await getNow(request())).now?.topics.workingOn).toBe("Working on b.");
  });

  it("breaks a tie on `publishedAt` by the newest `updatedAt`, then the later slug (HN3)", async () => {
    const same = { publishedAt: "2026-02-02T00:00:00.000Z" };
    getEmDashCollection.mockResolvedValue(
      answer([entry("a", { ...same, updatedAt: "2026-02-05T00:00:00.000Z" }), entry("b", { ...same, updatedAt: "2026-02-03T00:00:00.000Z" })]),
    );
    expect((await getNow(request())).now?.topics.workingOn).toBe("Working on a.");

    getEmDashCollection.mockResolvedValue(answer([entry("a", same), entry("b", same)]));
    expect((await getNow(request())).now?.topics.workingOn).toBe("Working on b.");
  });

  it("gives null when no entry is published (HN4)", async () => {
    getEmDashCollection.mockResolvedValue(answer([]));
    expect((await getNow(request())).now).toBeNull();
  });

  it("skips an entry with no usable topic text and uses the next (data-model.md section 3, rule 1)", async () => {
    getEmDashCollection.mockResolvedValue(
      answer([entry("blank", { publishedAt: "2026-05-01T00:00:00.000Z", working_on: "  ", reading: "", mba_research: "", ai_experiments: "" }), entry("ok")]),
    );
    expect((await getNow(request())).now?.topics.workingOn).toBe("Working on ok.");
  });

  it("gives `date` as the UTC day of `updatedAt` (HN5)", async () => {
    getEmDashCollection.mockResolvedValue(answer([entry("now", { updatedAt: "2026-01-15T23:30:00.000Z" })]));
    expect((await getNow(request())).now?.date).toBe("2026-01-15");
    getEmDashCollection.mockResolvedValue(answer([entry("now", { updatedAt: "2026-01-16T00:00:00.000Z" })]));
    expect((await getNow(request())).now?.date).toBe("2026-01-16");
  });

  it("draws a date in the future as written (rule 30)", async () => {
    getEmDashCollection.mockResolvedValue(answer([entry("now", { updatedAt: "2999-12-31T00:00:00.000Z" })]));
    expect((await getNow(request())).now?.date).toBe("2999-12-31");
  });

  it("leaves `date` out of the view when `updatedAt` is unreadable, and keeps the rest (HN5)", async () => {
    for (const updatedAt of ["nonsense", "", undefined, null]) {
      getEmDashCollection.mockResolvedValue(answer([entry("now", { updatedAt })]));
      const { now } = await getNow(request());
      expect(now, String(updatedAt)).not.toBeNull();
      expect(now).not.toHaveProperty("date");
      expect(now?.topics.reading).toBe("Reading now.");
    }
  });

  it("gives the open-to line only when both fields hold text after trimming (HN6, rule 31)", async () => {
    getEmDashCollection.mockResolvedValue(answer([entry("now", { open_to: "  Open to a chat ", open_to_link_label: " conversation " })]));
    expect((await getNow(request())).now?.openTo).toEqual({ sentence: "Open to a chat", label: "conversation" });

    for (const over of [{ open_to: "" }, { open_to: "   " }, { open_to: undefined }, { open_to_link_label: "" }, { open_to_link_label: " " }, { open_to_link_label: null }]) {
      getEmDashCollection.mockResolvedValue(answer([entry("now", over)]));
      const { now } = await getNow(request());
      expect(now, JSON.stringify(over)).not.toBeNull();
      expect(now).not.toHaveProperty("openTo");
    }
  });

  it("throws when the query fails, so the page answers the error page and never a short page (SC3, SC6)", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [], error: new Error("database unavailable"), cacheHint: {} });
    await expect(getNow(request())).rejects.toThrow("database unavailable");
  });
});
