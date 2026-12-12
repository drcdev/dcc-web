// The site settings reader (spec 066, FR-001 to FR-006, FR-009, FR-012): the pure resolver holds every
// per-setting fallback rule; the reader and the default share image are checked with EmDash and astro:assets
// mocked. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSiteSettingsWithCacheHint = vi.fn();
const getImage = vi.fn();
vi.mock("emdash", () => ({ getSiteSettingsWithCacheHint }));
vi.mock("astro:assets", () => ({ getImage }));

const { resolveSiteSettings, codeSiteSettings, readSiteSettings, defaultShareImage } = await import("../../../src/lib/cms/site-settings.ts");

const ORIGIN = "https://www.doncoleman.ca";
const github = (view: ReturnType<typeof resolveSiteSettings>) => view.social[0]!;
const linkedin = (view: ReturnType<typeof resolveSiteSettings>) => view.social[1]!;
const media = { mediaId: "01M", alt: "Picked alt", url: "/_emdash/api/media/file/key%201.png", width: 2400, height: 1200 };

beforeEach(() => {
  getSiteSettingsWithCacheHint.mockReset();
  getImage.mockReset();
  getImage.mockResolvedValue({ src: "/_image?sized" });
});

describe("resolveSiteSettings", () => {
  it("gives the code values for undefined, an empty record and the exported default", () => {
    expect(resolveSiteSettings(undefined)).toEqual(codeSiteSettings);
    expect(resolveSiteSettings({})).toEqual(codeSiteSettings);
    expect(codeSiteSettings).toMatchObject({ name: "Don Coleman", description: "Writing, projects and consulting from Don Coleman." });
    expect(codeSiteSettings.social).toEqual([
      { label: "GitHub", href: "https://github.com/drcdev", kind: "social" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/drcdev", kind: "social" },
    ]);
    expect(codeSiteSettings.shareImage).toBeUndefined();
  });

  it("takes each setting on its own and trims it", () => {
    expect(resolveSiteSettings({ title: "  Fixture Name  " }).name).toBe("Fixture Name");
    expect(resolveSiteSettings({ title: "Fixture Name" }).description).toBe(codeSiteSettings.description);
    expect(resolveSiteSettings({ tagline: "  A tagline. " }).description).toBe("A tagline.");
    expect(resolveSiteSettings({ tagline: "A tagline." }).name).toBe("Don Coleman");
  });

  it("falls back for an empty or blank value", () => {
    const view = resolveSiteSettings({ title: "  ", tagline: "", social: { github: " ", linkedin: "@" } });
    expect(view).toEqual(codeSiteSettings);
  });

  it("drops one leading @ from a username and builds the network's own address", () => {
    const view = resolveSiteSettings({ social: { github: "@someone", linkedin: "some-one" } });
    expect(github(view)).toEqual({ label: "GitHub", href: "https://github.com/someone", kind: "social" });
    expect(linkedin(view)).toEqual({ label: "LinkedIn", href: "https://www.linkedin.com/in/some-one", kind: "social" });
    expect(github(resolveSiteSettings({ social: { github: "@@x" } })).href).toBe("https://github.com/%40x");
  });

  it("uses an https:// value as given", () => {
    const view = resolveSiteSettings({ social: { github: "https://github.com/org/", linkedin: "https://www.linkedin.com/in/dcc-fixtures-li/" } });
    expect(github(view).href).toBe("https://github.com/org/");
    expect(linkedin(view).href).toBe("https://www.linkedin.com/in/dcc-fixtures-li/");
  });

  it("turns a malformed value into a safe https link on the network's own host", () => {
    for (const bad of ["has space", "a/b", "http://github.com/x", "github.com/x", "javascript:alert(1)"]) {
      const href = github(resolveSiteSettings({ social: { github: bad } })).href;
      expect(href, bad).toMatch(/^https:\/\/github\.com\/[^/\s]+$/);
      const li = linkedin(resolveSiteSettings({ social: { linkedin: bad } })).href;
      expect(li, bad).toMatch(/^https:\/\/www\.linkedin\.com\/in\/[^/\s]+$/);
    }
  });

  it("ignores the other four networks and keeps the fixed labels and order", () => {
    const view = resolveSiteSettings({ social: { twitter: "t", facebook: "f", instagram: "i", youtube: "y" } });
    expect(view.social).toEqual(codeSiteSettings.social);
  });

  it("keeps the default image only with a media url and both sizes", () => {
    const keep = resolveSiteSettings({ seo: { defaultOgImage: media } }).shareImage;
    expect(keep).toEqual({ source: "/_emdash/api/media/file/key%201.png", width: 2400, height: 1200, alt: "Picked alt" });
    for (const bad of [
      { ...media, url: undefined },
      { ...media, url: "https://elsewhere.example/a.png" },
      { ...media, width: undefined },
      { ...media, height: 0 },
    ]) {
      expect(resolveSiteSettings({ seo: { defaultOgImage: bad } }).shareImage).toBeUndefined();
    }
  });

  it("falls back to the resolved site name for the image alt", () => {
    const view = resolveSiteSettings({ title: "Fixture Name", seo: { defaultOgImage: { ...media, alt: "  " } } });
    expect(view.shareImage?.alt).toBe("Fixture Name");
  });
});

describe("readSiteSettings", () => {
  it("returns the resolved view and EmDash's settings tag", async () => {
    getSiteSettingsWithCacheHint.mockResolvedValue({ data: { title: "Read Name" }, cacheHint: { tags: ["emdash:settings"] } });
    const read = await readSiteSettings();
    expect(read.settings.name).toBe("Read Name");
    expect(read.cacheHint.tags).toEqual(["emdash:settings"]);
    expect(getSiteSettingsWithCacheHint).toHaveBeenCalledTimes(1);
  });

  it("rejects when the read fails", async () => {
    getSiteSettingsWithCacheHint.mockRejectedValue(new Error("settings read failed"));
    await expect(readSiteSettings()).rejects.toThrow("settings read failed");
  });
});

describe("defaultShareImage", () => {
  it("sizes the CMS image through getImage with the shared transform and an absolute address", async () => {
    const view = resolveSiteSettings({ seo: { defaultOgImage: media } });
    const result = await defaultShareImage(view, ORIGIN);
    expect(getImage).toHaveBeenCalledWith({ src: `${ORIGIN}/_emdash/api/media/file/key%201.png`, width: 1200, height: 600, format: "jpeg" });
    expect(result).toEqual({ src: "/_image?sized", alt: "Picked alt" });
  });

  it("gives the code pair when there is no usable CMS image", async () => {
    const result = await defaultShareImage(codeSiteSettings, ORIGIN);
    expect(getImage).not.toHaveBeenCalled();
    expect(result).toEqual({ src: "/og-default.png", alt: "Don Coleman" });
  });
});
