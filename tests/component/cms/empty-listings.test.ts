// The empty listing states, checked on the markup the routes draw (slice 11, T052 gap from Phase 9; spec FR-001a,
// FR-027). The browser scan of these pages needed a second server with an empty content database, which is
// retired, and the seed holds posts for every configured topic and both series, so no seeded address draws
// them. Here the readers are stubbed with no posts (or with posts that miss one topic), the real routes are
// rendered through the Container API, and the structure axe would check by rule is asserted directly: one `main`
// landmark, one `h1` that names the page, no skipped heading level, a message paragraph, and a link with a text
// alternative back to all posts. What this does not cover is what only a browser measures (colour contrast, target
// size, focus visibility): those are covered for the same classes on the populated pages by blog.a11y.spec.ts.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";

const { getPublishedPosts } = vi.hoisted(() => ({ getPublishedPosts: vi.fn() }));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
vi.mock("../../../src/lib/cms/navigation.ts", () => ({
  getSiteNavigation: async () => ({
    navigation: { header: [{ label: "Writing", href: "/writing/", external: false }], footer: [] },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  }),
}));

import Landing from "../../../src/pages/writing/index.astro";
import AllPosts from "../../../src/pages/writing/all/[...page].astro";
import TopicPage from "../../../src/pages/writing/topics/[topic]/[...page].astro";
import DriftPage from "../../../src/pages/writing/drift/[...page].astro";
import { byName, tags, textOf } from "../html.ts";
import { summary } from "../post/fixtures.ts";

const ORIGIN = "https://example.test";
const HINT = { tags: ["posts"] };

async function draw(route: unknown, path: string, params: Record<string, string> = {}): Promise<string> {
  const container = await AstroContainer.create({ astroConfig: { site: ORIGIN } });
  return container.renderToString(route as never, { request: new Request(`${ORIGIN}${path}`), params });
}

/** The levels of every heading, in order. */
const headingLevels = (html: string) => tags(html).filter((tag) => /^h[1-6]$/.test(tag.name)).map((tag) => Number(tag.name[1]));

function expectAccessibleStructure(html: string, title: RegExp) {
  expect(byName(html, "main")).toHaveLength(1);
  expect(byName(html, "h1")).toHaveLength(1);
  const levels = headingLevels(html);
  expect(levels[0]).toBe(1);
  levels.forEach((level, index) => {
    if (index > 0) expect(level - levels[index - 1]!, `heading order ${levels.join(",")}`).toBeLessThanOrEqual(1);
  });
  expect(textOf(html, "title") ?? "").toMatch(title);
  expect(html).toMatch(/<html[^>]*\blang="en"/);
}

const message = (html: string, text: string) => expect(html.replace(/\s+/g, " ")).toContain(text);

function expectLinkToAllPosts(html: string) {
  const main = html.slice(html.indexOf("<main"));
  const anchors = [...main.matchAll(/<a\b[^>]*href="\/writing\/all\/"[^>]*>([\s\S]*?)<\/a>/g)];
  expect(anchors.length).toBeGreaterThan(0);
  expect(anchors.some((anchor) => anchor[1]!.replace(/<[^>]*>/g, "").trim() === "All posts")).toBe(true);
}

describe("the empty landing and all-posts pages (no published post)", () => {
  let landing = "";
  let all = "";
  beforeAll(async () => {
    getPublishedPosts.mockResolvedValue({ posts: [], cacheHint: HINT });
    landing = await draw(Landing, "/writing/");
    all = await draw(AllPosts, "/writing/all/");
  });

  it("the landing page keeps its structure and says there are no posts", () => {
    expectAccessibleStructure(landing, /^Writing/);
    message(landing, "There are no posts yet.");
  });

  it("the all-posts page keeps its structure and says there are no posts", () => {
    expectAccessibleStructure(all, /^All posts/);
    message(all, "There are no posts yet.");
    expect(textOf(all, "h1")).toBe("All posts");
  });
});

describe("an empty topic and an empty series page", () => {
  let topic = "";
  let series = "";
  beforeAll(async () => {
    // One post, in one topic and in no series: every other configured topic, and both series, are empty.
    getPublishedPosts.mockResolvedValue({ posts: [summary("only-post", { topics: ["agentic-ai"] })], cacheHint: HINT });
    topic = await draw(TopicPage, "/writing/topics/healthcare-leadership/", { topic: "healthcare-leadership" });
    series = await draw(DriftPage, "/writing/drift/");
  });

  it("the topic page keeps its heading and structure, says there are no posts and links to all posts", () => {
    expectAccessibleStructure(topic, /^Healthcare technology leadership/);
    message(topic, "There are no posts on this topic yet.");
    expectLinkToAllPosts(topic);
  });

  it("the series page keeps its heading and structure, says there are no posts and links to all posts", () => {
    expectAccessibleStructure(series, /^Drift/);
    message(series, "There are no posts in this series yet.");
    expectLinkToAllPosts(series);
  });
});
