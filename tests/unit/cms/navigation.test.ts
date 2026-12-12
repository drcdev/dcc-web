// Mapping EmDash's `header` and `footer` menus to links the shell draws (FR-006, FR-007a, FR-009, FR-010, FR-014;
// data-model.md sections 2 and 3; contracts/public-routes.md GM1 to GM6; research R1, R2). EmDash's two
// functions are replaced by fakes. Layer: unit; the `/pages/<slug>` shape EmDash really produces is also crossed
// in the seeded spec because only a real EmDash shows it.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getMenuWithCacheHint = vi.fn();
const getEmDashCollection = vi.fn();
const getSiteSettingsWithCacheHint = vi.fn();
const getWidgetAreaWithCacheHint = vi.fn();
vi.mock("emdash", () => ({ getMenuWithCacheHint, getEmDashCollection, getEmDashEntry: vi.fn(), getSiteSettingsWithCacheHint, getWidgetAreaWithCacheHint }));

const { getSiteNavigation } = await import("../../../src/lib/cms/navigation.ts");

interface Item {
  id: string;
  label: string;
  url: string;
  target?: string;
  titleAttr?: string;
  cssClasses?: string;
  children: Item[];
}
const item = (label: string, url: string, over: Partial<Item> = {}): Item => ({ id: `i-${label}`, label, url, children: [], ...over });
const menu = (name: string, items: Item[]) => ({ data: { id: name, name, label: name, items, locale: "en", translationGroup: null }, cacheHint: { tags: [`emdash:menu:${name}`] } });
const page = (slug: string, path: string) => ({ id: slug, data: { id: `db-${slug}`, title: slug, description: "d", path, template: "default", status: "published", content: [] } });

function menus(header: Item[], footer: Item[]) {
  getMenuWithCacheHint.mockImplementation(async (name: string) => menu(name, name === "header" ? header : footer));
}

beforeEach(() => {
  getMenuWithCacheHint.mockReset();
  getEmDashCollection.mockReset();
  getSiteSettingsWithCacheHint.mockReset();
  getWidgetAreaWithCacheHint.mockReset();
  getWidgetAreaWithCacheHint.mockResolvedValue({ data: null, cacheHint: { tags: ["emdash:widget-area:footer-note"] } });
  getSiteSettingsWithCacheHint.mockResolvedValue({ data: { title: "Nav Name" }, cacheHint: { tags: ["emdash:settings"] } });
  getEmDashCollection.mockResolvedValue({
    entries: [page("home", "/"), page("about", "/about/"), page("privacy-policy", "/privacy-policy/"), page("privacy-tempo", "/privacy/tempo/")],
    cacheHint: { tags: ["pages"] },
  });
});

describe("getSiteNavigation", () => {
  it("maps /pages/<slug>, with or without a trailing slash, to the published page's path (R2)", async () => {
    menus(
      [item("Home", "/pages/home"), item("About", "/pages/about/"), item("Tempo privacy", "/pages/privacy-tempo")],
      [item("Privacy policy", "/pages/privacy-policy/")],
    );
    const { navigation } = await getSiteNavigation();
    expect(navigation.header).toEqual([
      { label: "Home", href: "/", external: false },
      { label: "About", href: "/about/", external: false },
      { label: "Tempo privacy", href: "/privacy/tempo/", external: false },
    ]);
    expect(navigation.footer).toEqual([{ label: "Privacy policy", href: "/privacy-policy/", external: false }]);
  });

  it("GM2: leaves out an item with no published page (draft, trashed or missing)", async () => {
    menus([item("About", "/pages/about"), item("Draft", "/pages/fixture-draft-page")], []);
    const { navigation } = await getSiteNavigation();
    expect(navigation.header.map((link) => link.label)).toEqual(["About"]);
  });

  it("GM3: keeps a custom link and an outside https link as written, the outside one external", async () => {
    menus([item("Writing", "/writing/"), item("Projects", "/projects/"), item("Elsewhere", "https://example.org/x")], []);
    const { navigation } = await getSiteNavigation();
    expect(navigation.header).toEqual([
      { label: "Writing", href: "/writing/", external: false },
      { label: "Projects", href: "/projects/", external: false },
      { label: "Elsewhere", href: "https://example.org/x", external: true },
    ]);
  });

  it("keeps EmDash's order and labels", async () => {
    menus([item("Zed", "/writing/"), item("Alpha", "/projects/"), item("Home page", "/pages/home")], []);
    const { navigation } = await getSiteNavigation();
    expect(navigation.header.map((link) => link.label)).toEqual(["Zed", "Alpha", "Home page"]);
  });

  it("GM6: ignores target, title and class settings", async () => {
    menus([item("Writing", "/writing/", { target: "_blank", titleAttr: "Go", cssClasses: "big" })], []);
    const { navigation } = await getSiteNavigation();
    expect(navigation.header).toEqual([{ label: "Writing", href: "/writing/", external: false }]);
  });

  it("draws a child item flat after its parent", async () => {
    menus([item("Writing", "/writing/", { children: [item("Drift", "/writing/drift/")] }), item("Projects", "/projects/")], []);
    const { navigation } = await getSiteNavigation();
    expect(navigation.header.map((link) => link.label)).toEqual(["Writing", "Drift", "Projects"]);
  });

  it("GM4: an empty or missing menu is an empty list", async () => {
    getMenuWithCacheHint.mockImplementation(async (name: string) => (name === "header" ? menu(name, []) : { data: null, cacheHint: { tags: ["emdash:menu:footer"] } }));
    const { navigation } = await getSiteNavigation();
    expect({ header: navigation.header, footer: navigation.footer }).toEqual({ header: [], footer: [] });
  });

  it("returns the cache hint with both menu tags and the pages tag (GC2)", async () => {
    menus([], []);
    const { cacheHint } = await getSiteNavigation();
    expect([...cacheHint.tags].sort()).toEqual(["emdash:menu:footer", "emdash:menu:header", "emdash:settings", "emdash:widget-area:footer-note", "pages"]);
  });

  it("FR-001, FR-008, FR-014: returns navigation.site, tags emdash:settings and reads the settings once", async () => {
    menus([], []);
    const { navigation, cacheHint } = await getSiteNavigation();
    expect(navigation.site?.name).toBe("Nav Name");
    expect(cacheHint.tags).toContain("emdash:settings");
    expect(getSiteSettingsWithCacheHint).toHaveBeenCalledTimes(1);
  });

  it("FR-009: throws when the settings read fails", async () => {
    menus([], []);
    getSiteSettingsWithCacheHint.mockRejectedValue(new Error("settings read failed"));
    await expect(getSiteNavigation()).rejects.toThrow("settings read failed");
  });

  it("FR-006: makes one page-list read whatever the number of links", async () => {
    menus(
      Array.from({ length: 12 }, (_, index) => item(`L${index}`, "/pages/about")),
      Array.from({ length: 12 }, (_, index) => item(`F${index}`, "/pages/home")),
    );
    await getSiteNavigation();
    expect(getEmDashCollection).toHaveBeenCalledTimes(1);
    expect(getEmDashCollection).toHaveBeenCalledWith("pages", expect.objectContaining({ status: "published" }));
    expect(getMenuWithCacheHint.mock.calls.map((call) => call[0]).sort()).toEqual(["footer", "header"]);
  });

  describe("footerNote option (spec 067)", () => {
    const area = {
      name: "footer-note",
      widgets: [{ type: "content", content: [{ _type: "block", _key: "b1", style: "normal", markDefs: [], children: [{ _type: "span", _key: "s1", text: "A note", marks: [] }] }] }],
    };

    it("returns the footer note and tags its area", async () => {
      menus([], []);
      getWidgetAreaWithCacheHint.mockResolvedValue({ data: area, cacheHint: { tags: ["emdash:widget-area:footer-note"] } });
      const { navigation, cacheHint } = await getSiteNavigation();
      expect(getWidgetAreaWithCacheHint).toHaveBeenCalledWith("footer-note");
      expect(navigation.footerNote?.[0]?.children[0]?.text).toBe("A note");
      expect(cacheHint.tags).toContain("emdash:widget-area:footer-note");
    });

    it("leaves the note out when the area is missing, and still tags it", async () => {
      menus([], []);
      const { navigation, cacheHint } = await getSiteNavigation();
      expect(navigation.footerNote).toBeUndefined();
      expect(cacheHint.tags).toContain("emdash:widget-area:footer-note");
    });

    it("makes no widget read and adds no tag with { footerNote: false }", async () => {
      menus([], []);
      const { navigation, cacheHint } = await getSiteNavigation({ footerNote: false });
      expect(getWidgetAreaWithCacheHint).not.toHaveBeenCalled();
      expect(navigation.footerNote).toBeUndefined();
      expect(cacheHint.tags).not.toContain("emdash:widget-area:footer-note");
    });

    it("throws when the widget read fails", async () => {
      menus([], []);
      getWidgetAreaWithCacheHint.mockRejectedValue(new Error("widget read failed"));
      await expect(getSiteNavigation()).rejects.toThrow("widget read failed");
    });
  });

  it("GM5: throws when a menu read fails", async () => {
    getMenuWithCacheHint.mockRejectedValue(new Error("menu read failed"));
    await expect(getSiteNavigation()).rejects.toThrow("menu read failed");
  });

  it("GM5: throws when the page-list read fails", async () => {
    menus([item("About", "/pages/about")], []);
    getEmDashCollection.mockResolvedValue({ entries: [], error: new Error("page list failed"), cacheHint: {} });
    await expect(getSiteNavigation()).rejects.toThrow("page list failed");
  });

  describe("homeButtons option", () => {
    function withHome(home: Item[] | null) {
      getMenuWithCacheHint.mockImplementation(async (name: string) => {
        if (name === "home-buttons") return home === null ? { data: null, cacheHint: { tags: ["emdash:menu:home-buttons"] } } : menu(name, home);
        return menu(name, []);
      });
    }

    it("a default call reads no home-buttons and tags exactly the three", async () => {
      withHome([item("X", "/x/")]);
      const { navigation, cacheHint } = await getSiteNavigation();
      expect(getMenuWithCacheHint.mock.calls.map((call) => call[0]).sort()).toEqual(["footer", "header"]);
      expect(navigation.homeButtons).toBeUndefined();
      expect([...cacheHint.tags].sort()).toEqual(["emdash:menu:footer", "emdash:menu:header", "emdash:settings", "emdash:widget-area:footer-note", "pages"]);
    });

    it("returns resolved links and adds the tag", async () => {
      withHome([
        item("Work", "/pages/about"),
        item("Draft", "/pages/fixture-draft-page"),
        item("Custom", "/projects/", { children: [item("Child", "https://example.org/")] }),
      ]);
      const { navigation, cacheHint } = await getSiteNavigation({ homeButtons: true });
      expect(navigation.homeButtons).toEqual([
        { label: "Work", href: "/about/", external: false },
        { label: "Custom", href: "/projects/", external: false },
        { label: "Child", href: "https://example.org/", external: true },
      ]);
      expect(cacheHint.tags).toContain("emdash:menu:home-buttons");
    });

    it("a missing menu is an empty list with the tag", async () => {
      withHome(null);
      const { navigation, cacheHint } = await getSiteNavigation({ homeButtons: true });
      expect(navigation.homeButtons).toEqual([]);
      expect(cacheHint.tags).toContain("emdash:menu:home-buttons");
    });

    it("throws when the home-buttons read rejects", async () => {
      getMenuWithCacheHint.mockImplementation(async (name: string) => {
        if (name === "home-buttons") throw new Error("home read failed");
        return menu(name, []);
      });
      await expect(getSiteNavigation({ homeButtons: true })).rejects.toThrow("home read failed");
    });
  });
});
