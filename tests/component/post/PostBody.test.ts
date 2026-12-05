// P4 (contracts/post-rendering.md, FR-009) at the component layer: EmDash's image block draws a picture wider than
// the 1280 px column at the column's width, and a narrower one at its own. The block derives `sizes` from that
// width, but only on the image-service path, which the Container API does not have (preview check T130 sees
// it). The seeded server's pictures have no stored width, so no seeded page can show this either.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import PostBody from "../../../src/lib/cms/PostBody.astro";
import { byName } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const image = (width: number) => ({
  _type: "image",
  _key: `i${width}`,
  alt: "A picture",
  width,
  height: Math.round(width / 2),
  asset: { _ref: `m${width}`, url: `https://example.test/${width}.webp` },
});

describe("PostBody pictures", () => {
  it("draws a picture wider than 1280 at the column width", async () => {
    const html = await container.renderToString(PostBody, { props: { content: [image(3000)] } });
    const [img] = byName(html, "img");
    expect(img!.attrs.width).toBe("1280");
    expect(img!.attrs.height).toBe("640");
  });

  it("draws a narrower picture at its own width", async () => {
    const html = await container.renderToString(PostBody, { props: { content: [image(800)] } });
    const [img] = byName(html, "img");
    expect(img!.attrs.width).toBe("800");
  });

  it("gives a picture stored without a size the width and height of its media record", async () => {
    const bare = { _type: "image", _key: "bare", alt: "A picture", asset: { _ref: "m1", url: "https://example.test/m1.webp" } };
    const getMediaProvider = () => ({ get: async () => ({ width: 3000, height: 1500, blurhash: "x" }) });
    const html = await container.renderToString(PostBody, {
      props: { content: [bare] },
      locals: { emdash: { getMediaProvider } } as never,
    });
    const [img] = byName(html, "img");
    expect(img!.attrs.width).toBe("1280");
    expect(img!.attrs.height).toBe("640");
    expect(img!.attrs.style).toBeUndefined();
  });
});
