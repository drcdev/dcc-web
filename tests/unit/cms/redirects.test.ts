// Following a renamed post named by a reading path or a career step (FR-003b, L4; data-model.md 3).
// The redirect rows are given to the function, so no database is involved. Layer: unit.
import { describe, expect, it, vi } from "vitest";

const getDb = vi.fn();
vi.mock("emdash/runtime", () => ({ getDb }));

const { resolveNamedPosts, resolveNamedPostMap } = await import("../../../src/lib/cms/resolve-posts.ts");
const { readPostRedirects } = await import("../../../src/lib/cms/redirects.ts");

const post = (slug: string, title = `Title ${slug}`) => ({ slug, title });
const row = (from: string, to: string) => ({ source: `/writing/${from}/`, destination: `/writing/${to}/` });
const published = [post("a"), post("b"), post("c"), post("d")];

function rows(list: Array<{ source: string; destination: string }>) {
  return vi.fn(async () => list);
}

describe("resolveNamedPosts", () => {
  it("keeps a published slug and reads no rows", async () => {
    const read = rows([]);
    expect(await resolveNamedPosts(["a", "b"], published, read)).toEqual([post("a"), post("b")]);
    expect(read).not.toHaveBeenCalled();
  });

  it("follows a renamed slug to the new post with its current title", async () => {
    const result = await resolveNamedPosts(["old"], [post("new", "The new title")], rows([row("old", "new")]));
    expect(result).toEqual([post("new", "The new title")]);
  });

  it("reads the rows once however many slugs are missing", async () => {
    const read = rows([row("x", "a"), row("y", "b")]);
    expect(await resolveNamedPosts(["x", "y", "gone"], published, read)).toEqual([post("a"), post("b")]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("follows at most 3 hops", async () => {
    const three = rows([row("o1", "o2"), row("o2", "o3"), row("o3", "a")]);
    expect(await resolveNamedPosts(["o1"], published, three)).toEqual([post("a")]);
    const four = rows([row("o1", "o2"), row("o2", "o3"), row("o3", "o4"), row("o4", "a")]);
    expect(await resolveNamedPosts(["o1"], published, four)).toEqual([]);
  });

  it("leaves out a loop", async () => {
    expect(await resolveNamedPosts(["la"], published, rows([row("la", "lb"), row("lb", "la")]))).toEqual([]);
  });

  it("leaves out a chain that ends at an unpublished or missing post", async () => {
    expect(await resolveNamedPosts(["old"], published, rows([row("old", "draft-post")]))).toEqual([]);
    expect(await resolveNamedPosts(["old"], published, rows([row("old", "mid"), row("mid", "nowhere")]))).toEqual([]);
  });

  it("leaves out a slug with no redirect, and a destination outside /writing/", async () => {
    expect(await resolveNamedPosts(["nothing"], published, rows([]))).toEqual([]);
    expect(await resolveNamedPosts(["old"], published, rows([{ source: "/writing/old/", destination: "/about/" }]))).toEqual([]);
  });

  it("matches a source with or without the trailing slash", async () => {
    const result = await resolveNamedPosts(["old"], published, rows([{ source: "/writing/old", destination: "/writing/a" }]));
    expect(result).toEqual([post("a")]);
  });

  it("lists a post once when two slugs resolve to it", async () => {
    expect(await resolveNamedPosts(["a", "old"], published, rows([row("old", "a")]))).toEqual([post("a")]);
  });

  it("keeps the order of the named slugs", async () => {
    const result = await resolveNamedPosts(["c", "old", "a"], published, rows([row("old", "b")]));
    expect(result.map((p) => p.slug)).toEqual(["c", "b", "a"]);
  });
});

describe("readPostRedirects", () => {
  it("reads only enabled rows, source and destination, in one query", async () => {
    const calls: unknown[][] = [];
    const chain = {
      selectFrom: (...a: unknown[]) => (calls.push(["selectFrom", ...a]), chain),
      select: (...a: unknown[]) => (calls.push(["select", ...a]), chain),
      where: (...a: unknown[]) => (calls.push(["where", ...a]), chain),
      execute: async () => [{ source: "/writing/old/", destination: "/writing/a/" }],
    };
    getDb.mockResolvedValue(chain);
    expect(await readPostRedirects()).toEqual([{ source: "/writing/old/", destination: "/writing/a/" }]);
    expect(calls).toContainEqual(["selectFrom", "_emdash_redirects"]);
    expect(calls).toContainEqual(["where", "enabled", "=", 1]);
    expect(calls.filter((c) => c[0] === "selectFrom")).toHaveLength(1);
  });
});

describe("resolveNamedPostMap", () => {
  it("maps each named slug to its post, the old slug to the renamed post, and leaves unresolved slugs out", async () => {
    const read = rows([row("old", "b"), row("l1", "l2"), row("l2", "l3"), row("l3", "l4"), row("l4", "a")]);
    const map = await resolveNamedPostMap(["a", "old", "missing", "l1"], published, read);
    expect([...map.keys()]).toEqual(["a", "old"]);
    expect(map.get("old")).toEqual(post("b"));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("reads no rows when every named slug is published", async () => {
    const read = rows([]);
    expect((await resolveNamedPostMap(["a", "b"], published, read)).size).toBe(2);
    expect(read).not.toHaveBeenCalled();
  });
});

describe("resolveNamedPostMap with an address prefix (slice 10, research R5)", () => {
  const projects = [{ slug: "a", title: "A" }, { slug: "b", title: "B" }];
  const projectRow = (from: string, to: string) => ({ source: `/projects/${from}/`, destination: `/projects/${to}/` });

  it("follows a renamed project under /projects/ and ignores /writing/ rows", async () => {
    const read = rows([projectRow("old", "b"), row("old", "a")]);
    const map = await resolveNamedPostMap(["old", "a"], projects, read, "/projects/");
    expect(map.get("old")).toEqual({ slug: "b", title: "B" });
    expect(map.get("a")).toEqual({ slug: "a", title: "A" });
  });

  it("leaves out a loop after 3 steps, a missing target, and a destination under another prefix", async () => {
    const loop = rows([projectRow("l1", "l2"), projectRow("l2", "l3"), projectRow("l3", "l4"), projectRow("l4", "a")]);
    expect((await resolveNamedPostMap(["l1"], projects, loop, "/projects/")).size).toBe(0);
    expect((await resolveNamedPostMap(["x"], projects, rows([projectRow("x", "gone")]), "/projects/")).size).toBe(0);
    expect((await resolveNamedPostMap(["x"], projects, rows([{ source: "/projects/x/", destination: "/writing/a/" }]), "/projects/")).size).toBe(0);
  });

  it("lets a published entry at the address win over a redirect from it (the rename-back edge case)", async () => {
    const read = rows([projectRow("a", "b")]);
    const map = await resolveNamedPostMap(["a"], projects, read, "/projects/");
    expect(map.get("a")).toEqual({ slug: "a", title: "A" });
    expect(read).not.toHaveBeenCalled();
  });

  it("still defaults to /writing/", async () => {
    expect((await resolveNamedPostMap(["old"], [post("a")], rows([row("old", "a")]))).get("old")).toEqual(post("a"));
  });
});
