// Mapping EmDash `pages` entries to `PageView` and the readers (FR-002, FR-006a, FR-007a, FR-014; data-model.md
// sections 1 and 3; contracts/page-rendering.md T5, T6, T14; contracts/public-routes.md G7). EmDash's two query
// functions are replaced by counting fakes. Layer: unit (the mapping and the not-found bound are pure; what a
// visitor sees is proved by the seeded specs).
import { beforeEach, describe, expect, it, vi } from "vitest";

const getEmDashCollection = vi.fn();
const getEmDashEntry = vi.fn();
vi.mock("emdash", () => ({
  getEmDashCollection,
  getEmDashEntry,
  getContentSeo: (item: { data?: { seo?: unknown } }) => item.data?.seo,
}));

const { toPageView, hasBodyText, getPageByPath, getPagePreview, getPublishedPages } = await import("../../../src/lib/cms/pages.ts");

interface Fake {
  id: string;
  data: Record<string, unknown>;
}

const block = (text: string) => ({ _type: "block", _key: "a", children: [{ _type: "span", _key: "b", text }] });
const picture = (over: Record<string, unknown> = {}) => ({ id: "m1", src: "/media/a.jpg", width: 800, height: 600, alt: "A picture", ...over });

function entry(slug: string, over: Record<string, unknown> = {}): Fake {
  return {
    id: slug,
    data: {
      id: `db-${slug}`,
      title: `Title ${slug}`,
      description: `Description ${slug}`,
      path: `/${slug}/`,
      template: "default",
      status: "published",
      content: [block("Some words here")],
      ...over,
    },
  };
}

beforeEach(() => {
  getEmDashCollection.mockReset();
  getEmDashEntry.mockReset();
});

describe("toPageView", () => {
  it("fills every PageView field from a default-template entry", () => {
    const view = toPageView(entry("about-me", { share_image: picture({ id: "s" }), feature_image: picture() }), { isPreview: false });
    expect(view).toMatchObject({
      id: "db-about-me",
      path: "/about-me/",
      template: "default",
      title: "Title about-me",
      description: "Description about-me",
      isPreview: false,
      contactNote: [],
      contentAfter: [],
      intro: { links: [] },
    });
    expect(view?.content).toHaveLength(1);
    expect(view?.featureImage).toMatchObject({ id: "m1", src: "/media/a.jpg" });
    expect(view?.shareImage).toMatchObject({ id: "s" });
  });

  it("T14: an unknown or missing template draws the default template", () => {
    expect(toPageView(entry("a", { template: "sections" }), { isPreview: false })?.template).toBe("default");
    expect(toPageView(entry("a", { template: undefined }), { isPreview: false })?.template).toBe("default");
    for (const template of ["home", "about", "contact"] as const) {
      expect(toPageView(entry("a", { template }), { isPreview: false })?.template).toBe(template);
    }
  });

  it("keeps an intro link only as a complete label-plus-address pair, 0 to 2, in order (lost rule 7)", () => {
    const links = (over: Record<string, unknown>) => toPageView(entry("home", { template: "home", ...over }), { isPreview: false })?.intro.links;
    expect(links({})).toEqual([]);
    expect(links({ intro_link_label: "Read", intro_link_url: "/writing/", intro_second_link_label: "Hire", intro_second_link_url: "https://example.org/x" })).toEqual([
      { label: "Read", href: "/writing/" },
      { label: "Hire", href: "https://example.org/x" },
    ]);
    // A label with no address, or an address with no label, draws no button; the other one still does.
    expect(links({ intro_link_label: "Read", intro_second_link_label: "Hire", intro_second_link_url: "/contact/" })).toEqual([{ label: "Hire", href: "/contact/" }]);
    expect(links({ intro_link_url: "/writing/", intro_second_link_label: "Hire", intro_second_link_url: "/contact/" })).toEqual([{ label: "Hire", href: "/contact/" }]);
    expect(links({ intro_link_label: "  ", intro_link_url: "/writing/" })).toEqual([]);
  });

  it("carries each filled intro field and leaves an empty one out (lost rule 7)", () => {
    const full = toPageView(
      entry("home", { template: "home", intro_name: "A Name", intro_tagline: "A tagline", intro_bio: "A bio.", intro_photo: picture({ id: "p" }) }),
      { isPreview: false },
    );
    expect(full?.intro).toMatchObject({ name: "A Name", tagline: "A tagline", bio: "A bio.", photo: { id: "p" } });
    const sparse = toPageView(entry("home", { template: "home", intro_name: "A Name", intro_tagline: "" }), { isPreview: false });
    expect(sparse?.intro.name).toBe("A Name");
    expect(sparse?.intro).not.toHaveProperty("tagline");
    expect(sparse?.intro).not.toHaveProperty("bio");
    expect(sparse?.intro).not.toHaveProperty("photo");
  });

  it("splits contact_note on blank lines into plain-text paragraphs; markup stays text (T13)", () => {
    const note = (value: unknown) => toPageView(entry("c", { template: "contact", contact_note: value }), { isPreview: false })?.contactNote;
    expect(note("First paragraph.\n\nSecond <b>paragraph</b>.")).toEqual(["First paragraph.", "Second <b>paragraph</b>."]);
    expect(note("One\nstill one\n\n\n  \n\nTwo")).toEqual(["One\nstill one", "Two"]);
    expect(note("")).toEqual([]);
    expect(note(undefined)).toEqual([]);
  });

  it("T5: a picture with no alt text is decorative (alt is the empty string)", () => {
    const view = toPageView(entry("p", { feature_image: picture({ alt: undefined }) }), { isPreview: false });
    expect(view?.featureImage?.alt).toBe("");
    expect(toPageView(entry("p", { feature_image: picture({ alt: "Kept" }) }), { isPreview: false })?.featureImage?.alt).toBe("Kept");
  });

  it("T6: a picture whose media record is gone is left out and the page still maps", () => {
    const view = toPageView(entry("p", { feature_image: { id: "missing-media-id" } }), { isPreview: false });
    expect(view).toBeDefined();
    expect(view).not.toHaveProperty("featureImage");
    expect(view?.title).toBe("Title p");
  });

  it("marks isPreview only when told", () => {
    expect(toPageView(entry("p"), { isPreview: true })?.isPreview).toBe(true);
    expect(toPageView(entry("p"), { isPreview: false })?.isPreview).toBe(false);
  });

  it("leaves out an entry with no title or no path", () => {
    expect(toPageView(entry("p", { title: "" }), { isPreview: false })).toBeUndefined();
    expect(toPageView(entry("p", { path: "" }), { isPreview: false })).toBeUndefined();
  });
});

describe("hasBodyText", () => {
  it("is true for a body with a block that holds text, false for none or only empty blocks", () => {
    expect(hasBodyText([block("Words")])).toBe(true);
    expect(hasBodyText([])).toBe(false);
    expect(hasBodyText([block("   "), block("")])).toBe(false);
    expect(hasBodyText([{ _type: "image", _key: "i" }])).toBe(false);
  });
});

describe("getPageByPath", () => {
  it("normalises the address to a trailing slash and makes one query for the page", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("about")], cacheHint: { tags: ["pages", "id1"] } });
    getEmDashEntry.mockResolvedValue({ entry: entry("about"), cacheHint: { tags: ["pages", "id2"] } });
    const read = await getPageByPath("/about");
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("pages", expect.objectContaining({ status: "published", where: { path: "/about/" } }));
    expect(read.page?.path).toBe("/about/");
    expect(read.page?.isPreview).toBe(false);
    expect(read.cacheHint.tags).toEqual(["pages", "id1", "id2"]);
  });

  it("FR-007: after the list read it reads the entry by content id and carries the panel and content id", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("about")], cacheHint: { tags: ["pages"] } });
    getEmDashEntry.mockResolvedValue({
      entry: entry("about", { seo: { title: "Panel title", noIndex: true } }),
      cacheHint: { tags: ["db-about"] },
    });
    const read = await getPageByPath("/about/");
    expect(getEmDashEntry).toHaveBeenCalledTimes(1);
    expect(getEmDashEntry).toHaveBeenCalledWith("pages", "db-about");
    expect(read.page?.contentId).toBe("db-about");
    expect(read.page?.seo).toEqual({ title: "Panel title", noIndex: true });
    expect(read.cacheHint.tags).toEqual(["pages", "db-about"]);
  });

  it("FR-007: a page whose entry has no panel row has an empty panel", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("about")], cacheHint: {} });
    getEmDashEntry.mockResolvedValue({ entry: entry("about"), cacheHint: {} });
    expect((await getPageByPath("/about/")).page?.seo).toEqual({ noIndex: false });
  });

  it("FR-007: a null second read answers not-found", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("about")], cacheHint: {} });
    getEmDashEntry.mockResolvedValue({ entry: null, cacheHint: {} });
    expect((await getPageByPath("/about/")).page).toBeNull();
  });

  it("FR-007: a second read that returns a draft preview revision answers not-found, as a public read never shows a draft", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("about")], cacheHint: {} });
    getEmDashEntry.mockResolvedValue({ entry: entry("about"), isPreview: true, cacheHint: {} });
    expect((await getPageByPath("/about/")).page).toBeNull();
  });

  it("FR-007: a failed second read throws, never a page without the panel", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("about")], cacheHint: {} });
    getEmDashEntry.mockResolvedValue({ entry: null, error: new Error("second read failed"), cacheHint: {} });
    await expect(getPageByPath("/about/")).rejects.toThrow("second read failed");
  });

  it("looks the home page up as /", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("home", { path: "/" })], cacheHint: {} });
    getEmDashEntry.mockResolvedValue({ entry: entry("home", { path: "/" }), cacheHint: {} });
    await getPageByPath("/");
    expect(getEmDashCollection).toHaveBeenCalledWith("pages", expect.objectContaining({ where: { path: "/" } }));
  });

  it("returns no page when none matches", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [], cacheHint: {} });
    expect((await getPageByPath("/nothing/")).page).toBeNull();
  });

  it("G7: throws when the read fails, never an empty page", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [], error: new Error("D1 is unavailable"), cacheHint: {} });
    await expect(getPageByPath("/about/")).rejects.toThrow("D1 is unavailable");
  });

  // FR-006a: an address the path pattern could never hold is not-found without a lookup.
  it.each(["/wp-login.php", "/.env", "/a//b/", "/Upper/", "/under_score/", "/sitemap.xml", "/writing/x/", "/pages/abc/", "/500/"])(
    "answers not-found for %s without calling the page query",
    async (address) => {
      const read = await getPageByPath(address);
      expect(read.page).toBeNull();
      expect(getEmDashCollection).not.toHaveBeenCalled();
      expect(getEmDashEntry).not.toHaveBeenCalled();
    },
  );

  it.each(["/", "/about/", "/privacy/fixture-app/", "/privacy/fixture-app", "/a-b-1/c/"])("calls the page query once for %s, which the pattern can hold", async (address) => {
    getEmDashCollection.mockResolvedValue({ entries: [], cacheHint: {} });
    await getPageByPath(address);
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
  });
});

describe("getPagePreview", () => {
  it("reads the entry by id and reports a preview only for a valid token (G4)", async () => {
    getEmDashEntry.mockResolvedValue({ entry: entry("draft", { status: "draft" }), isPreview: true, cacheHint: {} });
    const read = await getPagePreview("draft");
    expect(getEmDashEntry).toHaveBeenCalledWith("pages", "draft");
    expect(read.page?.isPreview).toBe(true);
    expect(read.page?.path).toBe("/draft/");
  });

  it("returns no page without a valid token, even for a draft, and for an unknown id", async () => {
    getEmDashEntry.mockResolvedValue({ entry: entry("draft", { status: "draft" }), isPreview: false, cacheHint: {} });
    expect((await getPagePreview("draft")).page).toBeNull();
    getEmDashEntry.mockResolvedValue({ entry: null, isPreview: false, cacheHint: {} });
    expect((await getPagePreview("nope")).page).toBeNull();
  });

  it("throws when the read fails", async () => {
    getEmDashEntry.mockResolvedValue({ entry: null, error: new Error("boom"), isPreview: false, cacheHint: {} });
    await expect(getPagePreview("x")).rejects.toThrow("boom");
  });
});

describe("getPublishedPages", () => {
  it("reads every published page in one query and skips an entry that cannot map", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [entry("a"), entry("b"), entry("c", { title: "" })], cacheHint: { tags: ["pages"] } });
    const { pages, cacheHint } = await getPublishedPages();
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("pages", expect.objectContaining({ status: "published" }));
    expect(pages.map((page) => page.path)).toEqual(["/a/", "/b/"]);
    expect(cacheHint.tags).toEqual(["pages"]);
  });

  it("throws when the read fails", async () => {
    getEmDashCollection.mockResolvedValue({ entries: [], error: new Error("down"), cacheHint: {} });
    await expect(getPublishedPages()).rejects.toThrow("down");
  });
});
