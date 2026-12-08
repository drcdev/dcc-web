// The pure view of the home page's reading paths, on entry inputs (slice 11, FR-006; data-model.md section 3;
// lost rules 26 to 28). Slugs here are made up; no real content is named. Layer: unit.
import { describe, expect, it } from "vitest";
import { resolveReadingPaths } from "../../../src/lib/content/reading-path-view.ts";

/** A reading-path entry as the reader hands it over: the slug as `id`, the stored fields beside it. */
interface PathEntry {
  id: string;
  title: string;
  description: string;
  position?: number | null;
  items: Array<{ kind: string; entry: string }>;
}

const path = (id: string, position: number | null | undefined, items: PathEntry["items"], title = `Path ${id}`): PathEntry => ({
  id,
  title,
  description: "A path.",
  position,
  items,
});

const visible = {
  posts: new Map([
    ["alpha", { title: "Alpha", href: "/writing/alpha/", minutesRead: 3 }],
    ["beta", { title: "Beta", href: "/writing/beta/", minutesRead: 5 }],
    // A renamed post: the old name resolves to the same address as the current one.
    ["alpha-old", { title: "Alpha", href: "/writing/alpha/", minutesRead: 3 }],
  ]),
  projects: new Map([["delta", { title: "Delta", href: "/projects/delta/", minutesRead: 2 }]]),
};

// The new input is an entry; the cast stays until the view takes entries (T023).
const resolve = (entries: PathEntry[]) => resolveReadingPaths(entries as never, visible);
const post = (entry: string) => ({ kind: "post", entry });
const project = (entry: string) => ({ kind: "project", entry });

describe("resolveReadingPaths", () => {
  it("sorts paths by position and keeps item order (HS1)", () => {
    const paths = resolve([path("late", 2, [project("delta"), post("beta")]), path("early", 1, [post("alpha")])]);
    expect(paths.map((p) => p.id)).toEqual(["early", "late"]);
    expect(paths[1]?.items).toEqual([
      { kind: "project", title: "Delta", href: "/projects/delta/", minutesRead: 2 },
      { kind: "post", title: "Beta", href: "/writing/beta/", minutesRead: 5 },
    ]);
    expect(paths[0]).toMatchObject({ title: "Path early", description: "A path." });
  });

  it("orders paths that share a position by title, then by id", () => {
    const paths = resolve([
      path("x", 2, [post("alpha")], "Zebra"),
      path("y", 2, [post("alpha")], "Apple"),
      path("b", 3, [post("alpha")], "Same"),
      path("a", 3, [post("alpha")], "Same"),
    ]);
    expect(paths.map((p) => p.id)).toEqual(["y", "x", "a", "b"]);
  });

  it("puts a path with no usable position last", () => {
    const paths = resolve([path("none", undefined, [post("alpha")]), path("one", 1, [post("alpha")]), path("null", null, [post("alpha")]), path("frac", 1.5, [post("alpha")])]);
    expect(paths[0]?.id).toBe("one");
    expect(paths.slice(1).map((p) => p.id).sort()).toEqual(["frac", "none", "null"]);
  });

  it("leaves out an item that is not visible, and a path left empty (HS2)", () => {
    const paths = resolve([path("a", 1, [post("alpha"), post("hidden")]), path("b", 2, [post("hidden")])]);
    expect(paths.map((p) => p.id)).toEqual(["a"]);
    expect(paths[0]?.items.map((i) => i.title)).toEqual(["Alpha"]);
  });

  it("leaves out an item of a kind that is neither post nor project (HS3)", () => {
    const paths = resolve([path("a", 1, [{ kind: "page", entry: "alpha" }, { kind: "", entry: "alpha" }, post("beta")])]);
    expect(paths[0]?.items.map((i) => i.title)).toEqual(["Beta"]);
  });

  it("looks a post up among posts and a project among projects only", () => {
    const paths = resolve([path("a", 1, [project("alpha"), post("delta"), post("alpha")])]);
    expect(paths[0]?.items.map((i) => i.href)).toEqual(["/writing/alpha/"]);
  });

  it("shows an address once within a path, even when named twice or by a renamed slug (HS4, rule 27)", () => {
    const paths = resolve([path("a", 1, [post("alpha"), post("beta"), post("alpha"), post("alpha-old")])]);
    expect(paths[0]?.items.map((i) => i.href)).toEqual(["/writing/alpha/", "/writing/beta/"]);
  });

  it("allows the same post in two paths", () => {
    const paths = resolve([path("a", 1, [post("alpha")]), path("b", 2, [post("alpha")])]);
    expect(paths.flatMap((p) => p.items.map((i) => i.title))).toEqual(["Alpha", "Alpha"]);
  });

  it("keeps a path of one item", () => {
    expect(resolve([path("a", 1, [post("alpha")])])).toHaveLength(1);
  });

  it("shows the first four paths and cuts the fifth, counting only paths that kept an item (HS5, rule 28)", () => {
    const five = [1, 2, 3, 4, 5].map((n) => path(`p${n}`, n, [post("alpha")]));
    expect(resolve(five).map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
    const withEmpty = [path("empty", 1, [post("hidden")]), ...five];
    expect(resolve(withEmpty).map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("returns none when every path is dropped, or there are no entries", () => {
    expect(resolve([path("a", 1, [post("hidden")])])).toEqual([]);
    expect(resolve([])).toEqual([]);
  });
});
