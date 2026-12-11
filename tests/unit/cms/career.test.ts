// The career reader (slice 11, FR-007 to FR-009; data-model.md sections 2 and 3; research R2): the
// timeline's steps from published `career_steps` entries, their related posts by translation group, and
// what a read costs. EmDash's query function and database handle are replaced by counting fakes. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEmDashCollection = vi.fn();
const readCareerLinks = vi.fn();
vi.mock("emdash", () => ({ getEmDashCollection, getEmDashEntry: vi.fn() }));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/redirects.ts", () => ({ readPostRedirects: vi.fn().mockResolvedValue([]) }));
vi.mock("../../../src/lib/cms/career-links.ts", () => ({ readCareerLinks }));

const { getCareerTimeline } = await import("../../../src/lib/cms/career.ts");

const request = () => new Request("https://example.test/");
const body = [{ _type: "block", _key: "a", children: [{ _type: "span", _key: "b", text: "Some words here" }] }];

const post = (slug: string, group: string, over: Record<string, unknown> = {}) => ({
  id: slug,
  data: { title: `Post ${slug}`, summary: "S", date: "2026-03-01T00:00:00.000Z", status: "published", content: body, translationGroup: group, ...over },
});
const step = (slug: string, start: string, end: string, over: Record<string, unknown> = {}) => ({
  id: slug,
  data: { role: `Role ${slug}`, organization: "Org", start, end, scope: "Scope.", translationGroup: `group-${slug}`, ...over },
});

let collections: Record<string, unknown[]>;
let queried: string[];

beforeEach(() => {
  queried = [];
  collections = { posts: [], career_steps: [] };
  getEmDashCollection.mockReset().mockImplementation(async (name: string) => {
    queried.push(name);
    return { entries: collections[name] ?? [], error: undefined, cacheHint: { tags: [name] } };
  });
  readCareerLinks.mockReset().mockResolvedValue(new Map());
});

describe("getCareerTimeline", () => {
  it("returns the steps newest first, each with its scope only (HC1)", async () => {
    collections.career_steps = [step("a", "2010-03", "2013-08"), step("c", "2024-02", "2025-11"), step("b", "2013-09", "2017-12")];
    const { timeline } = await getCareerTimeline(request());
    expect(timeline.steps.map((s) => s.id)).toEqual(["c", "b", "a"]);
    expect(timeline.steps[0]!.period).toBe("Feb 2024 – Nov 2025");
    expect(timeline.steps.map((s) => s.parts.map((p) => p.label))).toEqual([["Scope"], ["Scope"], ["Scope"]]);
  });

  it("draws no reflection even when the stored entry still holds decision, changed, wish and next_move (FR-004)", async () => {
    collections.career_steps = [
      step("a", "2010-03", "2013-08", { decision: "D.", changed: "C.", wish: "W.", next_move: "N." }),
      step("b", "2013-09", "present", { decision: "D.", changed: "C.", wish: "W.", next_move: "N." }),
    ];
    const { timeline } = await getCareerTimeline(request());
    for (const s of timeline.steps) {
      expect(s.parts).toEqual([{ label: "Scope", text: "Scope." }]);
      expect(JSON.stringify(s)).not.toMatch(/D\.|C\.|W\.|N\./);
    }
  });

  it("derives the categories from the steps (HC5)", async () => {
    collections.career_steps = [step("a", "2010-03", "2013-08", { volunteer: true, awards: [{ name: "Prize", year: 2012 }] }), step("b", "2014-01", "present")];
    expect((await getCareerTimeline(request())).timeline.categories).toEqual(["awards", "volunteer"]);
  });

  it("shows an award link only when it is https (HC4)", async () => {
    collections.career_steps = [step("a", "2010-03", "present", { awards: [{ name: "A", year: 2012, link: "http://example.test/" }, { name: "B", year: 2013, link: "https://example.test/" }] })];
    const awards = (await getCareerTimeline(request())).timeline.steps[0]!.awards;
    expect(awards.map((a) => a.href)).toEqual([undefined, "https://example.test/"]);
  });

  it("matches related posts by translation group, in the picked order, with the post's current title and address (HC3)", async () => {
    collections.posts = [post("first", "pg-1"), post("renamed", "pg-2", { title: "Current title" }), post("third", "pg-3")];
    collections.career_steps = [step("a", "2010-03", "present")];
    readCareerLinks.mockResolvedValue(new Map([["group-a", ["pg-2", "pg-1"]]]));
    const { timeline } = await getCareerTimeline(request());
    expect(timeline.steps[0]!.posts).toEqual([
      { title: "Current title", href: "/writing/renamed/" },
      { title: "Post first", href: "/writing/first/" },
    ]);
  });

  it("leaves out a link to a draft or missing post, and shows a repeated post once at its first place (HC3, rule 24)", async () => {
    collections.posts = [post("live", "pg-1"), post("also", "pg-2")];
    collections.career_steps = [step("a", "2010-03", "present")];
    readCareerLinks.mockResolvedValue(new Map([["group-a", ["pg-draft", "pg-1", "pg-2", "pg-1", "pg-gone"]]]));
    const { timeline } = await getCareerTimeline(request());
    expect(timeline.steps[0]!.posts.map((p) => p.href)).toEqual(["/writing/live/", "/writing/also/"]);
  });

  it("makes one list query and one link query for 50 steps, and reads posts once (SC6, R2)", async () => {
    collections.posts = [post("live", "pg-1")];
    collections.career_steps = Array.from({ length: 50 }, (_, i) => step(`s${String(i).padStart(2, "0")}`, `20${String(10 + (i % 15)).padStart(2, "0")}-01`, "2030-01"));
    await getCareerTimeline(request());
    expect(queried.filter((name) => name === "career_steps")).toHaveLength(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("career_steps", expect.objectContaining({ status: "published" }));
    expect(queried.filter((name) => name === "posts")).toHaveLength(1);
    expect(readCareerLinks).toHaveBeenCalledTimes(1);
    expect(readCareerLinks.mock.calls[0]![0]).toHaveLength(50);
  });

  it("returns an empty timeline when no step is published", async () => {
    expect((await getCareerTimeline(request())).timeline).toEqual({ steps: [], categories: [] });
  });

  it("returns the cache hint of the steps read", async () => {
    expect((await getCareerTimeline(request())).cacheHint).toMatchObject({ tags: expect.arrayContaining(["career_steps"]) });
  });

  it("throws when a query fails, so the page answers the error page (SC3, SC6)", async () => {
    getEmDashCollection.mockImplementation(async (name: string) => ({ entries: [], error: name === "career_steps" ? new Error("steps unavailable") : undefined, cacheHint: {} }));
    await expect(getCareerTimeline(request())).rejects.toThrow("steps unavailable");
    getEmDashCollection.mockReset().mockResolvedValue({ entries: [], error: undefined, cacheHint: {} });
    readCareerLinks.mockRejectedValue(new Error("links unavailable"));
    collections.career_steps = [step("a", "2010-03", "present")];
    getEmDashCollection.mockImplementation(async (name: string) => ({ entries: collections[name] ?? [], error: undefined, cacheHint: {} }));
    await expect(getCareerTimeline(request())).rejects.toThrow("links unavailable");
  });
});
