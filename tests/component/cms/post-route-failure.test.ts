// The post route when the views-note read fails (spec 067, FR-005, FR-007, FR-011). The seeded server cannot make
// its database fail, so the failure answer is checked here through the Container API with the readers stubbed.
// A failed read answers the site's error page (500), never cached and never tagged; a good read tags the area.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ServerError from "../../../src/pages/500.astro";
import { cmsView } from "../post/fixtures.ts";

const { readWidgetText, getPostBySlug, readTopicTerms, cacheWithShell } = vi.hoisted(() => ({
  cacheWithShell: vi.fn(),
  readWidgetText: vi.fn(),
  getPostBySlug: vi.fn(),
  readTopicTerms: vi.fn(),
}));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/widget-text.ts", async (importOriginal) => ({ ...(await importOriginal<object>()), readWidgetText }));
// The container has no route cache, so the tags the route hands to it are read from the stub.
vi.mock("../../../src/lib/cms/cache.ts", () => ({ cacheWithShell }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPostBySlug }));
vi.mock("../../../src/lib/cms/topic-terms.ts", async (importOriginal) => ({ ...(await importOriginal<object>()), readTopicTerms }));
vi.mock("../../../src/lib/cms/share-image.ts", () => ({ readPanelImage: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../../../src/lib/cms/navigation.ts", () => ({
  getSiteNavigation: async () => ({
    navigation: { header: [{ label: "Home", href: "/", external: false }], footer: [] },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  }),
}));

import PostRoute from "../../../src/pages/writing/[slug].astro";

const ORIGIN = "https://www.doncoleman.ca";
const NOTE = [
  { _type: "block", _key: "v1", style: "normal", markDefs: [], children: [{ _type: "span", _key: "v1a", text: "Widget views note text.", marks: [] }] },
];

async function draw() {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  container.insertPageRoute("/500", ServerError);
  const response = await container
    .renderToResponse(PostRoute, { request: new Request(`${ORIGIN}/writing/one/`), params: { slug: "one" } })
    .catch((error: unknown) => new Response(String(error), { status: 599 }));
  return { response, body: await response.text() };
}

beforeEach(() => {
  getPostBySlug.mockReset().mockResolvedValue({ post: { ...cmsView("one"), isPreview: false }, isPreview: false, cacheHint: { tags: ["posts", "01POST"] } });
  readTopicTerms.mockReset().mockResolvedValue({ terms: [], cacheHint: { tags: [] } });
  readWidgetText.mockReset();
  cacheWithShell.mockReset();
});

describe("the post route and the views note widget", () => {
  it("answers the error page with status 500, never cached, when the read fails", async () => {
    readWidgetText.mockRejectedValue(new Error("database unavailable: secret detail"));
    const { response, body } = await draw();
    expect(response.status).toBe(500);
    expect(body).toContain("<h1");
    expect(body).not.toContain("data-post-footer");
    expect(response.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(response.headers.get("Cache-Tag")).toBeNull();
    expect(cacheWithShell).not.toHaveBeenCalled();
    expect(body + [...response.headers.values()].join("\n")).not.toContain("secret detail");
  });

  it("tags the post with the views-note area and draws the widget text on a good read", async () => {
    readWidgetText.mockResolvedValue({ text: NOTE, cacheHint: { tags: ["emdash:widget-area:views-note"] } });
    const { response, body } = await draw();
    expect(response.status).toBe(200);
    expect(body).toContain("Widget views note text.");
    expect(cacheWithShell).toHaveBeenCalledOnce();
    expect(cacheWithShell.mock.calls[0]![3].tags).toContain("emdash:widget-area:views-note");
  });
});
