// The reading-paths reader (slice 11, FR-006; data-model.md sections 2 and 3; lost rules 26 to 28): the
// slice 8 resolver follows a renamed post or project, and a draw costs one query per collection. EmDash is
// replaced by a counting fake of its query function and the redirect record by a list. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEmDashCollection = vi.fn();
const readPostRedirects = vi.fn();
vi.mock("emdash", () => ({ getEmDashCollection, getEmDashEntry: vi.fn() }));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/redirects.ts", () => ({ readPostRedirects }));

const { getReadingPaths } = await import("../../../src/lib/cms/reading-paths.ts");

const request = () => new Request("https://example.test/");
const body = [{ _type: "block", _key: "a", children: [{ _type: "span", _key: "b", text: "Some words here" }] }];

const post = (slug: string) => ({
  id: slug,
  data: { title: `Post ${slug}`, summary: "S", date: "2026-03-01T00:00:00.000Z", status: "published", content: body },
});
const project = (slug: string) => ({
  id: slug,
  data: { title: `Project ${slug}`, problem: "P.", description: "D", date: "2026-03-01T00:00:00.000Z", status: "published", project_status: "shipped", content: body },
});
const path = (slug: string, position: number | undefined, items: Array<{ kind: string; entry: string }>, over: Record<string, unknown> = {}) => ({
  id: slug,
  data: { title: `Path ${slug}`, description: `About ${slug}.`, position, items, ...over },
});

let collections: Record<string, unknown[]>;
let queried: string[];

beforeEach(() => {
  queried = [];
  collections = { posts: [], projects: [], reading_paths: [] };
  getEmDashCollection.mockReset().mockImplementation(async (name: string) => {
    queried.push(name);
    return { entries: collections[name] ?? [], error: undefined, cacheHint: { tags: [name] } };
  });
  readPostRedirects.mockReset().mockResolvedValue([]);
});

describe("getReadingPaths", () => {
  it("returns the paths in position order with the items resolved to title, address and reading time (HS1)", async () => {
    collections.posts = [post("alpha"), post("beta")];
    collections.projects = [project("delta")];
    collections.reading_paths = [
      path("second", 2, [{ kind: "project", entry: "delta" }, { kind: "post", entry: "beta" }]),
      path("first", 1, [{ kind: "post", entry: "alpha" }]),
    ];
    const { paths } = await getReadingPaths(request());
    expect(paths.map((p) => p.id)).toEqual(["first", "second"]);
    expect(paths[1]?.items.map((i) => [i.kind, i.title, i.href])).toEqual([
      ["project", "Project delta", "/projects/delta/"],
      ["post", "Post beta", "/writing/beta/"],
    ]);
    expect(paths[0]?.items[0]?.minutesRead).toBeGreaterThanOrEqual(1);
    expect(paths[0]).toMatchObject({ title: "Path first", description: "About first." });
  });

  it("follows a renamed post and a renamed project through the slice 8 resolver (HS2)", async () => {
    collections.posts = [post("new-post")];
    collections.projects = [project("new-project")];
    collections.reading_paths = [path("p", 1, [{ kind: "post", entry: "old-post" }, { kind: "project", entry: "old-project" }])];
    readPostRedirects.mockResolvedValue([
      { source: "/writing/old-post/", destination: "/writing/new-post/" },
      { source: "/projects/old-project/", destination: "/projects/new-project/" },
    ]);
    const { paths } = await getReadingPaths(request());
    expect(paths[0]?.items.map((i) => i.href)).toEqual(["/writing/new-post/", "/projects/new-project/"]);
  });

  it("leaves out a missing item, a draft item and a looping rename, and drops a path left empty (HS3)", async () => {
    collections.posts = [post("alpha")];
    collections.reading_paths = [
      path("kept", 1, [{ kind: "post", entry: "missing" }, { kind: "post", entry: "looping" }, { kind: "post", entry: "alpha" }]),
      path("empty", 2, [{ kind: "post", entry: "missing" }]),
    ];
    readPostRedirects.mockResolvedValue([
      { source: "/writing/looping/", destination: "/writing/looping-two/" },
      { source: "/writing/looping-two/", destination: "/writing/looping/" },
    ]);
    const { paths } = await getReadingPaths(request());
    expect(paths.map((p) => p.id)).toEqual(["kept"]);
    expect(paths[0]?.items.map((i) => i.title)).toEqual(["Post alpha"]);
  });

  it("shows a post once in a path when it is named twice, one of them by its old name (HS4)", async () => {
    collections.posts = [post("alpha")];
    collections.reading_paths = [path("p", 1, [{ kind: "post", entry: "alpha" }, { kind: "post", entry: "old" }, { kind: "post", entry: "alpha" }])];
    readPostRedirects.mockResolvedValue([{ source: "/writing/old/", destination: "/writing/alpha/" }]);
    expect((await getReadingPaths(request())).paths[0]?.items).toHaveLength(1);
  });

  it("shows four paths at most, empty ones not counted (HS5)", async () => {
    collections.posts = [post("alpha")];
    collections.reading_paths = [
      path("empty", 1, [{ kind: "post", entry: "missing" }]),
      ...[1, 2, 3, 4, 5].map((n) => path(`p${n}`, n, [{ kind: "post", entry: "alpha" }])),
    ];
    expect((await getReadingPaths(request())).paths.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("leaves out an item of an unknown kind", async () => {
    collections.posts = [post("alpha")];
    collections.reading_paths = [path("p", 1, [{ kind: "page", entry: "alpha" }, { kind: "post", entry: "alpha" }])];
    expect((await getReadingPaths(request())).paths[0]?.items).toHaveLength(1);
  });

  it("asks for published paths with one list query, and reads each other collection once (SC6)", async () => {
    collections.posts = [post("alpha")];
    collections.projects = [project("delta")];
    collections.reading_paths = [path("a", 1, [{ kind: "post", entry: "alpha" }]), path("b", 2, [{ kind: "project", entry: "delta" }])];
    const req = request();
    await getReadingPaths(req);
    expect(queried.filter((name) => name === "reading_paths")).toHaveLength(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("reading_paths", expect.objectContaining({ status: "published" }));
    expect(queried.filter((name) => name === "posts")).toHaveLength(1);
    expect(queried.filter((name) => name === "projects")).toHaveLength(1);
  });

  it("returns the cache hint of the paths read", async () => {
    expect((await getReadingPaths(request())).cacheHint).toMatchObject({ tags: expect.arrayContaining(["reading_paths"]) });
  });

  it("throws when a query fails, so the page answers the error page (SC3, SC6)", async () => {
    getEmDashCollection.mockImplementation(async (name: string) => ({ entries: [], error: name === "reading_paths" ? new Error("paths unavailable") : undefined, cacheHint: {} }));
    await expect(getReadingPaths(request())).rejects.toThrow("paths unavailable");
  });
});
