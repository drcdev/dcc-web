import { describe, expect, it } from "vitest";
import { capWideImages } from "../../../src/lib/cms/body-images.ts";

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
