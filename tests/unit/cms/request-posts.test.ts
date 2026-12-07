// The posts a page draw reads once and shares between the page and its sections (slice 8, T057; FR-002c,
// FR-024e). Layer: unit, with a counting fake of the readers.
import { describe, expect, it, vi } from "vitest";

const getPublishedPosts = vi.fn();
const readPostRedirects = vi.fn();
const getPublishedProjects = vi.fn();
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/projects.ts", () => ({ getPublishedProjects }));
vi.mock("../../../src/lib/cms/redirects.ts", () => ({ readPostRedirects }));
// Slice 11 (T012, T025; FR-002a): the three readers are counted and replaced here; what each does is covered in now.test.ts,
// reading-paths.test.ts and career.test.ts.
const getNow = vi.fn();
const getReadingPaths = vi.fn();
const getCareerTimeline = vi.fn();
vi.mock("../../../src/lib/cms/now.ts", () => ({ getNow }));
vi.mock("../../../src/lib/cms/reading-paths.ts", () => ({ getReadingPaths }));
vi.mock("../../../src/lib/cms/career.ts", () => ({ getCareerTimeline }));

const { postsForRequest, projectsForRequest, namedPostsForRequest, namedProjectsForRequest, nowForRequest, readingPathsForRequest, careerForRequest } = await import("../../../src/lib/cms/request-posts.ts");

const post = (slug: string) => ({ slug, title: `Title ${slug}` });
const request = () => new Request("https://example.test/");

describe("postsForRequest", () => {
  it("reads the published posts once for one request, however many sections ask", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [post("a")], cacheHint: { tags: ["posts"] } });
    const req = request();
    const first = await postsForRequest(req);
    const second = await postsForRequest(req);
    expect(second).toBe(first);
    expect(getPublishedPosts).toHaveBeenCalledTimes(1);
  });

  it("reads again for another request", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: {} });
    await postsForRequest(request());
    await postsForRequest(request());
    expect(getPublishedPosts).toHaveBeenCalledTimes(2);
  });

  it("throws when the read fails, for every asker, so the page answers the error page (FR-024e)", async () => {
    getPublishedPosts.mockReset().mockRejectedValue(new Error("database unavailable"));
    const req = request();
    await expect(postsForRequest(req)).rejects.toThrow("database unavailable");
    await expect(postsForRequest(req)).rejects.toThrow("database unavailable");
  });
});

describe("namedPostsForRequest", () => {
  it("resolves named slugs, reading the redirect record once and only when a slug is missing", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [post("new")], cacheHint: {} });
    readPostRedirects.mockReset().mockResolvedValue([{ source: "/writing/old/", destination: "/writing/new/" }]);
    const req = request();
    expect((await namedPostsForRequest(req, ["new"])).size).toBe(1);
    expect(readPostRedirects).not.toHaveBeenCalled();
    expect((await namedPostsForRequest(req, ["old"])).get("old")).toEqual(post("new"));
    expect((await namedPostsForRequest(req, ["old", "gone"])).has("gone")).toBe(false);
    expect(readPostRedirects).toHaveBeenCalledTimes(1);
  });
});

describe("namedProjectsForRequest (slice 10, research R5)", () => {
  it("resolves named project slugs, following a rename under /projects/ and leaving out a missing or unpublished one", async () => {
    getPublishedProjects.mockReset().mockResolvedValue({ projects: [post("new")], cacheHint: {} });
    readPostRedirects.mockReset().mockResolvedValue([
      { source: "/projects/old/", destination: "/projects/new/" },
      { source: "/writing/other/", destination: "/writing/new/" },
    ]);
    const req = request();
    const map = await namedProjectsForRequest(req, ["new", "old", "other", "gone"]);
    expect([...map.keys()]).toEqual(["new", "old"]);
    expect(map.get("old")).toEqual(post("new"));
  });

  it("reads the projects once and the redirect record once for one request, shared with the posts", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [post("a")], cacheHint: {} });
    getPublishedProjects.mockReset().mockResolvedValue({ projects: [post("b")], cacheHint: {} });
    readPostRedirects.mockReset().mockResolvedValue([]);
    const req = request();
    await namedProjectsForRequest(req, ["x"]);
    await namedProjectsForRequest(req, ["y"]);
    await namedPostsForRequest(req, ["z"]);
    expect(getPublishedProjects).toHaveBeenCalledTimes(1);
    expect(readPostRedirects).toHaveBeenCalledTimes(1);
  });

  it("throws when the projects read fails", async () => {
    getPublishedProjects.mockReset().mockRejectedValue(new Error("database unavailable"));
    await expect(namedProjectsForRequest(request(), ["a"])).rejects.toThrow("database unavailable");
  });
});

describe("projectsForRequest (slice 10, T080, FR-002a)", () => {
  it("is the one project read for the request, the same one namedProjectsForRequest reuses", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: {} });
    getPublishedProjects.mockReset().mockResolvedValue({ projects: [post("b")], cacheHint: { tags: ["projects"] } });
    readPostRedirects.mockReset().mockResolvedValue([]);
    const req = request();
    const first = await projectsForRequest(req);
    expect(first.projects).toEqual([post("b")]);
    expect(await projectsForRequest(req)).toBe(first);
    expect((await namedProjectsForRequest(req, ["b"])).get("b")).toEqual(post("b"));
    expect(getPublishedProjects).toHaveBeenCalledTimes(1);
  });

  it("rejects when the read fails, for every asker", async () => {
    getPublishedPosts.mockReset().mockResolvedValue({ posts: [], cacheHint: {} });
    getPublishedProjects.mockReset().mockRejectedValue(new Error("database unavailable"));
    const req = request();
    await expect(projectsForRequest(req)).rejects.toThrow("database unavailable");
    await expect(namedProjectsForRequest(req, ["a"])).rejects.toThrow("database unavailable");
  });
});

// Slice 11 (T012 second layer, T025; spec FR-002a, SC3): the home and About draws read Now, the reading paths and the career
// steps once each however many sections ask, and a failed read rejects for every asker so the page answers the error page.
describe.each([
  ["nowForRequest", () => nowForRequest, getNow, { now: null, cacheHint: { tags: ["now"] } }],
  ["readingPathsForRequest", () => readingPathsForRequest, getReadingPaths, { paths: [], cacheHint: { tags: ["reading_paths"] } }],
  ["careerForRequest", () => careerForRequest, getCareerTimeline, { timeline: { steps: [], categories: [] }, cacheHint: { tags: ["career_steps"] } }],
] as const)("%s (slice 11)", (_name, pick, reader, result) => {
  it("reads once for one request, however many sections ask, and hands every asker the same answer", async () => {
    reader.mockReset().mockResolvedValue(result);
    const req = request();
    const first = await pick()(req);
    expect(await pick()(req)).toEqual(first);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(reader).toHaveBeenCalledWith(req);
  });

  it("reads again for another request", async () => {
    reader.mockReset().mockResolvedValue(result);
    await pick()(request());
    await pick()(request());
    expect(reader).toHaveBeenCalledTimes(2);
  });

  it("rejects when the read fails, for every asker, and leaves no unhandled rejection", async () => {
    reader.mockReset().mockRejectedValue(new Error("database unavailable"));
    const req = request();
    await expect(pick()(req)).rejects.toThrow("database unavailable");
    await expect(pick()(req)).rejects.toThrow("database unavailable");
    expect(reader).toHaveBeenCalledTimes(1);
  });
});
