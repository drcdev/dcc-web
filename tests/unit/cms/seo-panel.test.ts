// The panel helpers (spec 058, FR-001 to FR-006): normalising EmDash's SEO panel, resolving a panel canonical,
// comparing it with the entry's own address and the per-collection fallback order. Pure, so no mocks beyond
// EmDash's own accessor. Layer: unit.
import { describe, expect, it, vi } from "vitest";

const getDb = vi.fn();
vi.mock("emdash/runtime", () => ({ getDb }));

const {
  isOwnAddress,
  readSitemapExclusions,
  resolveCanonical,
  resolveHeadMetadata,
  toSeoPanel,
} = await import("../../../src/lib/cms/seo-panel.ts");

const ORIGIN = "https://www.doncoleman.ca";

describe("toSeoPanel", () => {
  it("trims strings and treats empty or whitespace as unset", () => {
    const panel = toSeoPanel({ data: { seo: { title: "  Hello ", description: "   ", image: "", canonical: null, noIndex: false } } });
    expect(panel).toEqual({ title: "Hello", noIndex: false });
  });

  it("is noIndex only when the value is true", () => {
    expect(toSeoPanel({ data: { seo: { noIndex: true } } }).noIndex).toBe(true);
    expect(toSeoPanel({ data: { seo: { noIndex: "true" as unknown as boolean } } }).noIndex).toBe(false);
  });

  it("reads the panel from entry.seo too", () => {
    expect(toSeoPanel({ seo: { title: "A", description: null, image: null, canonical: null, noIndex: false }, data: {} }).title).toBe("A");
  });

  it("gives an empty panel when there is no row", () => {
    expect(toSeoPanel({ data: {} })).toEqual({ noIndex: false });
    expect(toSeoPanel({ data: { seo: undefined } })).toEqual({ noIndex: false });
  });
});

describe("resolveCanonical", () => {
  it("keeps an absolute http(s) address", () => {
    expect(resolveCanonical("https://example.com/a/", ORIGIN)).toBe("https://example.com/a/");
  });
  it("resolves a root-relative and a bare path against the origin", () => {
    expect(resolveCanonical("/about/", ORIGIN)).toBe(`${ORIGIN}/about/`);
    expect(resolveCanonical("about/", ORIGIN)).toBe(`${ORIGIN}/about/`);
  });
  it("treats unparseable, non-http(s) and empty values as unset", () => {
    expect(resolveCanonical("http://[bad", ORIGIN)).toBeUndefined();
    expect(resolveCanonical("javascript:alert(1)", ORIGIN)).toBeUndefined();
    expect(resolveCanonical("mailto:a@b.c", ORIGIN)).toBeUndefined();
    expect(resolveCanonical(undefined, ORIGIN)).toBeUndefined();
    expect(resolveCanonical("", ORIGIN)).toBeUndefined();
  });
});

describe("isOwnAddress", () => {
  it("matches the entry's own path, with or without the trailing slash", () => {
    expect(isOwnAddress(`${ORIGIN}/writing/a/`, "/writing/a/", ORIGIN)).toBe(true);
    expect(isOwnAddress(`${ORIGIN}/writing/a`, "/writing/a/", ORIGIN)).toBe(true);
    expect(isOwnAddress(`${ORIGIN}/about`, "/about", ORIGIN)).toBe(true);
  });
  it("keeps query and fragment, so they name another address", () => {
    expect(isOwnAddress(`${ORIGIN}/writing/a/?x=1`, "/writing/a/", ORIGIN)).toBe(false);
    expect(isOwnAddress(`${ORIGIN}/writing/a/#top`, "/writing/a/", ORIGIN)).toBe(false);
  });
  it("treats the apex host and other paths or hosts as other addresses", () => {
    expect(isOwnAddress("https://doncoleman.ca/writing/a/", "/writing/a/", ORIGIN)).toBe(false);
    expect(isOwnAddress(`${ORIGIN}/writing/b/`, "/writing/a/", ORIGIN)).toBe(false);
    expect(isOwnAddress("https://example.com/writing/a/", "/writing/a/", ORIGIN)).toBe(false);
  });
});

describe("resolveHeadMetadata", () => {
  const empty = { noIndex: false };
  const base = { origin: ORIGIN, requestedPath: "/x/", title: "Entry" };

  it("posts: panel description, then summary, then nothing (site default)", () => {
    const post = { ...base, collection: "posts" as const, fields: { summary: "Sum" } };
    expect(resolveHeadMetadata({ ...post, panel: { ...empty, description: "Panel" } }).description).toBe("Panel");
    expect(resolveHeadMetadata({ ...post, panel: empty }).description).toBe("Sum");
    expect(resolveHeadMetadata({ ...post, fields: {}, panel: empty }).description).toBeUndefined();
  });

  it("pages: panel, then the description field", () => {
    const page = { ...base, collection: "pages" as const, fields: { description: "Field" } };
    expect(resolveHeadMetadata({ ...page, panel: empty }).description).toBe("Field");
    expect(resolveHeadMetadata({ ...page, panel: { ...empty, description: "P" } }).description).toBe("P");
  });

  it("projects: panel, then description, then problem", () => {
    const project = { ...base, collection: "projects" as const, fields: { description: "D", problem: "Prob" } };
    expect(resolveHeadMetadata({ ...project, panel: empty }).description).toBe("D");
    expect(resolveHeadMetadata({ ...project, fields: { problem: "Prob" }, panel: empty }).description).toBe("Prob");
    expect(resolveHeadMetadata({ ...project, panel: { ...empty, description: "P" } }).description).toBe("P");
  });

  it("title: panel title replaces the document and share title, else the entry's own is used", () => {
    const post = { ...base, collection: "posts" as const, fields: {} };
    expect(resolveHeadMetadata({ ...post, panel: { ...empty, title: "Panel" } }).title).toBe("Panel");
    expect(resolveHeadMetadata({ ...post, panel: empty }).title).toBe("Entry");
  });

  it("canonical: a resolved panel canonical, else the requested address", () => {
    const post = { ...base, collection: "posts" as const, fields: {} };
    expect(resolveHeadMetadata({ ...post, panel: { ...empty, canonical: "https://example.com/z/" } }).canonicalPath).toBe(
      "https://example.com/z/",
    );
    expect(resolveHeadMetadata({ ...post, panel: { ...empty, canonical: "/q/" } }).canonicalPath).toBe(`${ORIGIN}/q/`);
    expect(resolveHeadMetadata({ ...post, panel: { ...empty, canonical: "javascript:1" } }).canonicalPath).toBe("/x/");
    expect(resolveHeadMetadata({ ...post, panel: empty }).canonicalPath).toBe("/x/");
  });

  it("noindex: only ever true; the panel cannot remove the site's own noindex", () => {
    const post = { ...base, collection: "posts" as const, fields: {} };
    expect(resolveHeadMetadata({ ...post, panel: { noIndex: true } }).noindex).toBe(true);
    expect(resolveHeadMetadata({ ...post, panel: empty }).noindex).toBeUndefined();
  });
});

// Spec 058, FR-009 to FR-011, FR-022: one read of the SEO table for the sitemap.
describe("readSitemapExclusions", () => {
  function fakeDb(rows: unknown[] | Error) {
    const calls: { table: string; columns: string[]; where: unknown[] }[] = [];
    const call = { table: "", columns: [] as string[], where: [] as unknown[] };
    const builder = {
      select(columns: string[]) {
        call.columns = columns;
        return builder;
      },
      where(...args: unknown[]) {
        call.where = args;
        return builder;
      },
      async execute() {
        calls.push(call);
        if (rows instanceof Error) throw rows;
        return rows;
      },
    };
    getDb.mockResolvedValue({
      selectFrom(table: string) {
        call.table = table;
        return builder;
      },
    });
    return calls;
  }

  it("makes one query on _emdash_seo for the three collections and maps the rows", async () => {
    const calls = fakeDb([
      { collection: "posts", content_id: "p1", seo_canonical: "/writing/other/", seo_no_index: 0 },
      { collection: "pages", content_id: "g1", seo_canonical: null, seo_no_index: 1 },
    ]);
    const result = await readSitemapExclusions();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.table).toBe("_emdash_seo");
    expect(calls[0]!.columns).toEqual(["collection", "content_id", "seo_canonical", "seo_no_index"]);
    expect(JSON.stringify(calls[0]!.where)).toContain("pages");
    expect(JSON.stringify(calls[0]!.where)).toContain("posts");
    expect(JSON.stringify(calls[0]!.where)).toContain("projects");
    expect(result).toEqual([
      { collection: "posts", contentId: "p1", canonical: "/writing/other/", noIndex: false },
      { collection: "pages", contentId: "g1", canonical: undefined, noIndex: true },
    ]);
  });

  it("lets a failed read propagate", async () => {
    fakeDb(new Error("D1 is unavailable"));
    await expect(readSitemapExclusions()).rejects.toThrow("D1 is unavailable");
  });
});
