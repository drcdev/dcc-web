// TopicPage and SeriesPage heads: the title and meta description read the Category term's wording (spec 062).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));

import SeriesPage from "../../../src/components/post/SeriesPage.astro";
import TopicPage from "../../../src/components/post/TopicPage.astro";
import { byName, textOf } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: "https://example.test" } });
});

const page = { items: [], page: 1, totalPages: 1, total: 0, pageSize: 12 } as never;
const navigation = { header: [], footer: [] } as never;
const request = new Request("https://example.test/writing/");
const description = (html: string) => byName(html, "meta").find((m) => m.attrs.name === "description")?.attrs.content;
const draw = (component: unknown, props: Record<string, unknown>, terms?: unknown[]) =>
  container.renderToString(component as never, {
    props: { page, navigation, ...props },
    request,
    ...(terms ? { locals: { topicTerms: terms } as unknown as App.Locals } : {}),
  });

describe("TopicPage head (spec 062)", () => {
  it("uses the term's label and description", async () => {
    const html = await draw(TopicPage, { topic: "agentic-ai" }, [{ slug: "agentic-ai", label: "Agents", description: "Notes on agents." }]);
    expect(textOf(html, "title")).toContain("Agents");
    expect(description(html)).toBe("Notes on agents.");
  });

  it("says 'Posts on <label lowercased>.' for a free-form topic with no description", async () => {
    const html = await draw(TopicPage, { topic: "cloud-cost" }, [{ slug: "cloud-cost", label: "Cloud Spend" }]);
    expect(description(html)).toBe("Posts on cloud spend.");
  });

  it("escapes an ampersand in the label", async () => {
    const html = await draw(TopicPage, { topic: "compliant-data" }, [{ slug: "compliant-data", label: "Data & integration" }]);
    expect(description(html)).toBe("Posts on data & integration.");
    expect(html).toContain("Data &amp; integration");
  });

  it("throws with no term", async () => {
    await expect(draw(TopicPage, { topic: "cloud-cost" })).rejects.toThrow(/cloud-cost/);
  });
});

describe("SeriesPage head (spec 062)", () => {
  it("uses the term's label and description", async () => {
    const html = await draw(SeriesPage, { series: "drift" }, [{ slug: "drift", label: "Wander", description: "Following curiosity." }]);
    expect(textOf(html, "title")).toContain("Wander");
    expect(description(html)).toBe("Following curiosity.");
  });

  it("has an empty description, plus the page suffix, when the term has none", async () => {
    const terms = [{ slug: "drift", label: "Wander" }];
    expect(description(await draw(SeriesPage, { series: "drift" }, terms))).toBe("");
    const second = await draw(SeriesPage, { series: "drift", page: { items: [], page: 2, totalPages: 2, total: 0, pageSize: 12 } }, terms);
    expect(description(second)).toBe(" (page 2)");
  });

  it("throws with no term", async () => {
    await expect(draw(SeriesPage, { series: "drift" })).rejects.toThrow(/drift/);
  });
});
