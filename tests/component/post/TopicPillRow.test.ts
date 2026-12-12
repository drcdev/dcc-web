// TopicPillRow: the plain topics that have a published post as pills (most posts first), then a plain
// "All posts" link (contracts/blog-pages.md "Topic pill row"; spec 064 FR-004 to FR-007).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import TopicPillRow from "../../../src/components/post/TopicPillRow.astro";
import { seriesIds, topicHref } from "../../../src/config/topics.ts";
import { topicLocals, topicLocalsWithout } from "../../helpers/topic-terms.ts";
import { byName } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const post = (...categories: string[]) => ({ topics: categories, categories });
// agentic-ai x3, technology-teams x2, compliant-data x1; a post in a series and one with no term; healthtech-leadership has none.
const POSTS = [post("agentic-ai"), post("agentic-ai", "drift"), post("agentic-ai"), post("technology-teams"), post("technology-teams"), post("compliant-data"), post("no-term")];
const ORDER = ["agentic-ai", "technology-teams", "compliant-data"];
const render = (props: { posts: unknown[] }, locals: App.Locals = topicLocals as unknown as App.Locals) =>
  container.renderToString(TopicPillRow, { props, locals });
const pillsOf = (html: string) => byName(html, "a").filter((a) => "data-topic-pill" in a.attrs);

describe("TopicPillRow", () => {
  it('is one <nav aria-label="Topics">', async () => {
    const navs = byName(await render({ posts: POSTS }), "nav");
    expect(navs).toHaveLength(1);
    expect(navs[0]!.attrs["aria-label"]).toBe("Topics");
  });

  it("has one pill per plain topic with a published post, in pillRowIds order, each named by its label", async () => {
    const html = await render({ posts: POSTS });
    const pills = pillsOf(html);
    expect(pills.map((a) => a.attrs.href)).toEqual(ORDER.map(topicHref));
    expect(pills).toHaveLength(3);
    expect(html).toContain("Agentic AI in legacy environments");
    expect(html).toContain("High-performing technology teams");
    expect(html).toContain("High-compliance data and integration");
  });

  it('ends with a plain "All posts" link to /writing/all/ that is not a pill', async () => {
    const html = await render({ posts: POSTS });
    const links = byName(html, "a");
    const last = links.at(-1)!;
    expect(last.attrs.href).toBe("/writing/all/");
    expect("data-topic-pill" in last.attrs).toBe(false);
    expect(html.slice(last.index)).toMatch(/^<a[^>]*>\s*All posts\s*<\/a>/);
    expect(links).toHaveLength(ORDER.length + 1);
  });

  it("holds no series marker and no pill for a series", async () => {
    const links = byName(await render({ posts: POSTS }), "a");
    expect(links.some((a) => "data-series-marker" in a.attrs)).toBe(false);
    for (const id of seriesIds) expect(links.map((a) => a.attrs.href)).not.toContain(topicHref(id));
  });

  it("leaves out a plain topic with no published post", async () => {
    const hrefs = pillsOf(await render({ posts: POSTS })).map((a) => a.attrs.href);
    expect(hrefs).not.toContain("/writing/topics/healthtech-leadership/");
  });
});

describe("TopicPillRow with no Category term (spec 063)", () => {
  it("leaves out the pill of a topic with no term, and its list item", async () => {
    const html = await render({ posts: POSTS }, topicLocalsWithout("technology-teams"));
    expect(pillsOf(html).map((a) => a.attrs.href)).toEqual(["agentic-ai", "compliant-data"].map(topicHref));
    expect(byName(html, "li")).toHaveLength(3);
  });

  it("keeps only the 'All posts' link when no topic has a term", async () => {
    const html = await container.renderToString(TopicPillRow, { props: { posts: POSTS } });
    expect(byName(html, "a").map((a) => a.attrs.href)).toEqual(["/writing/all/"]);
    expect(byName(html, "li")).toHaveLength(1);
  });

  it("keeps only the 'All posts' link when there are no posts", async () => {
    const html = await render({ posts: [] });
    expect(byName(html, "a").map((a) => a.attrs.href)).toEqual(["/writing/all/"]);
  });
});
