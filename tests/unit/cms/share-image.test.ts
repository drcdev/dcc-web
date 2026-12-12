// The panel image lookup (spec 058, FR-003, FR-004; plan Decision 3): the stored media record gives the size
// and alt text, getImage sizes it to a 1200 px JPEG. EmDash and astro:assets are mocked. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const findIdsByStorageKeys = vi.fn();
const findById = vi.fn();
const getImage = vi.fn();

vi.mock("emdash", () => ({ MediaRepository: class { findIdsByStorageKeys = findIdsByStorageKeys; findById = findById; } }));
vi.mock("emdash/runtime", () => ({ getDb: async () => ({}) }));
vi.mock("astro:assets", () => ({ getImage }));

const { readPanelImage } = await import("../../../src/lib/cms/share-image.ts");
const { shareImageTransform } = await import("../../../src/lib/cms/media.ts");

const ORIGIN = "https://www.doncoleman.ca";
const record = { id: "01ABC", storageKey: "k1.png", width: 2400, height: 1200, alt: "A record alt" };

beforeEach(() => {
  findIdsByStorageKeys.mockReset();
  findById.mockReset();
  getImage.mockReset();
  getImage.mockResolvedValue({ src: "/_image?sized" });
});

describe("readPanelImage", () => {
  it("looks up a media file path by storage key and sizes it to a 1200 px JPEG", async () => {
    findIdsByStorageKeys.mockResolvedValue(new Map([["k1.png", "01ABC"]]));
    findById.mockResolvedValue(record);
    const result = await readPanelImage("/_emdash/api/media/file/k1.png", { origin: ORIGIN, title: "Entry" });
    expect(findIdsByStorageKeys).toHaveBeenCalledWith(["k1.png"]);
    expect(findById).toHaveBeenCalledWith("01ABC");
    expect(getImage).toHaveBeenCalledWith({
      src: `${ORIGIN}/_emdash/api/media/file/k1.png`,
      width: 1200,
      height: 600,
      format: "jpeg",
    });
    expect(result).toEqual({ src: "/_image?sized", alt: "A record alt" });
  });

  it("accepts a bare media id", async () => {
    findById.mockResolvedValue(record);
    const result = await readPanelImage("01ABC", { origin: ORIGIN, title: "Entry" });
    expect(findIdsByStorageKeys).not.toHaveBeenCalled();
    expect(findById).toHaveBeenCalledWith("01ABC");
    expect(result?.src).toBe("/_image?sized");
  });

  it("uses the entry title when the record has no alt text", async () => {
    findById.mockResolvedValue({ ...record, alt: null });
    expect((await readPanelImage("01ABC", { origin: ORIGIN, title: "Entry" }))?.alt).toBe("Entry");
    findById.mockResolvedValue({ ...record, alt: "  " });
    expect((await readPanelImage("01ABC", { origin: ORIGIN, title: "Entry" }))?.alt).toBe("Entry");
  });

  it("falls back as if empty for no value, a missing record, no stored size or an external address", async () => {
    expect(await readPanelImage(undefined, { origin: ORIGIN, title: "E" })).toBeUndefined();
    findById.mockResolvedValue(undefined);
    expect(await readPanelImage("01GONE", { origin: ORIGIN, title: "E" })).toBeUndefined();
    findIdsByStorageKeys.mockResolvedValue(new Map());
    expect(await readPanelImage("/_emdash/api/media/file/gone.png", { origin: ORIGIN, title: "E" })).toBeUndefined();
    findById.mockResolvedValue({ ...record, width: null });
    expect(await readPanelImage("01ABC", { origin: ORIGIN, title: "E" })).toBeUndefined();
    findById.mockClear();
    expect(await readPanelImage("https://example.com/a.png", { origin: ORIGIN, title: "E" })).toBeUndefined();
    expect(await readPanelImage("/other/a.png", { origin: ORIGIN, title: "E" })).toBeUndefined();
    expect(findById).not.toHaveBeenCalled();
  });

  it("throws on a read error", async () => {
    findById.mockRejectedValue(new Error("db down"));
    await expect(readPanelImage("01ABC", { origin: ORIGIN, title: "E" })).rejects.toThrow("db down");
  });
});

describe("shareImageTransform", () => {
  it("gives a 1200 px wide JPEG with the height at the stored ratio", () => {
    expect(shareImageTransform("https://x.test/a.png", 2400, 1200)).toEqual({ src: "https://x.test/a.png", width: 1200, height: 600, format: "jpeg" });
    expect(shareImageTransform("https://x.test/a.png", 1000, 333).height).toBe(Math.round((1200 * 333) / 1000));
  });
});
