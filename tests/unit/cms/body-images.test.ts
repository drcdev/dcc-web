import { describe, expect, it } from "vitest";
import { capWideImages, fillImageSizes } from "../../../src/lib/cms/body-images.ts";

// P4 (contracts/post-rendering.md, FR-009): a body picture wider than the 1280 px post column is given a
// display width of 1280, so EmDash's image block names the column in `sizes`, not the picture's own width.
describe("P4 capWideImages", () => {
  it("gives an image whose own width is over 1280 a display width of 1280", () => {
    const out = capWideImages([{ _type: "image", width: 3000, asset: { _ref: "a" } }]);
    expect(out[0]).toMatchObject({ _type: "image", width: 3000, displayWidth: 1280 });
  });

  it("reads the width from the asset when the node has none", () => {
    const out = capWideImages([{ _type: "image", asset: { _ref: "a", width: 2000 } }]);
    expect(out[0]).toMatchObject({ displayWidth: 1280 });
  });

  it("leaves an image at or under 1280, without a stored width, or with a display width unchanged", () => {
    const blocks = [
      { _type: "image", width: 1280, asset: { _ref: "a" } },
      { _type: "image", width: 800, asset: { _ref: "b" } },
      { _type: "image", asset: { _ref: "c" } },
      { _type: "image", width: 3000, displayWidth: 600, asset: { _ref: "d" } },
    ];
    expect(capWideImages(blocks)).toEqual(blocks);
  });

  it("leaves every other node unchanged", () => {
    const blocks = [{ _type: "block", children: [] }, { _type: "table", width: 5000 }, "text", null];
    expect(capWideImages(blocks)).toEqual(blocks);
  });

  it("does not change its input", () => {
    const blocks = [{ _type: "image", width: 3000, asset: { _ref: "a" } }];
    const copy = structuredClone(blocks);
    const out = capWideImages(blocks);
    expect(blocks).toEqual(copy);
    expect(out).not.toBe(blocks);
  });
});

// A body picture the migration stored without a size is given its width and height from EmDash's media record,
// so EmDash's image block takes the resizing path (issue #244).
describe("fillImageSizes", () => {
  const record = (width?: number, height?: number) => ({ width, height, blurhash: "LKO2", dominantColor: "rgb(1,2,3)" });

  it("copies only the record's width and height onto a picture that has no size", async () => {
    const out = await fillImageSizes([{ _type: "image", asset: { _ref: "a" } }], async () => record(1000, 500));
    expect(out[0]).toEqual({ _type: "image", asset: { _ref: "a" }, width: 1000, height: 500 });
  });

  it("looks each distinct media id up once", async () => {
    const seen: string[] = [];
    const lookup = async (id: string) => (seen.push(id), record(10, 20));
    await fillImageSizes(
      [
        { _type: "image", asset: { _ref: "a" } },
        { _type: "image", asset: { _ref: "a" } },
        { _type: "image", asset: { _ref: "b" } },
      ],
      lookup,
    );
    expect(seen.sort()).toEqual(["a", "b"]);
  });

  it("leaves a sized picture, one with no media id, a missing record and a throwing lookup unchanged, without a lookup for the first two", async () => {
    const seen: string[] = [];
    const blocks = [
      { _type: "image", width: 800, height: 400, asset: { _ref: "sized" } },
      { _type: "image", asset: { url: "/fixture-media/x.png" } },
      { _type: "image", asset: { _ref: "gone" } },
      { _type: "image", asset: { _ref: "boom" } },
      { _type: "image", asset: { _ref: "nosize" } },
      { _type: "block", children: [] },
    ];
    const lookup = async (id: string) => {
      seen.push(id);
      if (id === "boom") throw new Error("down");
      if (id === "nosize") return record();
      return undefined;
    };
    expect(await fillImageSizes(blocks, lookup)).toEqual(blocks);
    expect(seen.sort()).toEqual(["boom", "gone", "nosize"]);
  });

  it("returns the content unchanged without a lookup", async () => {
    const blocks = [{ _type: "image", asset: { _ref: "a" } }];
    expect(await fillImageSizes(blocks, undefined)).toEqual(blocks);
  });

  it("does not change its input", async () => {
    const blocks = [{ _type: "image", asset: { _ref: "a" } }];
    const copy = structuredClone(blocks);
    await fillImageSizes(blocks, async () => record(1, 2));
    expect(blocks).toEqual(copy);
  });
});
