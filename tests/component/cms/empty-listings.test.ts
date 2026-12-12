// The empty listing states, checked on the markup the routes draw (slice 11, T052 gap from Phase 9; spec FR-001a,
// FR-027). The seed holds posts for every topic but fixture-empty (a seeded empty topic) and both series, so no seeded address draws an empty
// listing. Here the readers are stubbed with no posts (or with posts that miss one topic), the real routes are
// rendered through the Container API, and the structure axe would check by rule is asserted directly: one `main`
// landmark, one `h1` that names the page, no skipped heading level, a message paragraph, and a link with a text
// alternative back to all posts. What this does not cover here is what only a browser measures (colour contrast,
// target size, focus visibility): the fixture-only probe page (tests/fixtures/server/empty-listing-probe.astro) is
// scanned in a browser by tests/e2e/a11y.spec.ts ("blog states the default views do not show"), and the last describe below ties the probe to the real
// templates: its `<main>` must equal the real route's for each listing.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it, vi } from "vitest";

const { getPublishedPosts } = vi.hoisted(() => ({ getPublishedPosts: vi.fn() }));
vi.mock("emdash/runtime", () => ({ getDb: vi.fn() }));
vi.mock("../../../src/lib/cms/posts.ts", () => ({ getPublishedPosts }));
// Every topic and series here has its term (an address with no term is not a topic). `technology-teams`
// has a blank description, as on the fixture site, so the banner without a description is drawn too.
vi.mock("../../../src/lib/cms/topic-terms.ts", async (importOriginal) => {
  const { TODAY_TOPIC_TERMS } = await import("../../helpers/topic-terms.ts");
  return {
    ...(await importOriginal<object>()),
    readTopicTerms: async () => ({
      terms: TODAY_TOPIC_TERMS.map((term) => (term.slug === "technology-teams" ? { slug: term.slug, label: term.label } : term)),
      cacheHint: { tags: [] },
    }),
  };
});
vi.mock("../../../src/lib/cms/navigation.ts", () => ({
  getSiteNavigation: async () => ({
    navigation: { header: [{ label: "Writing", href: "/writing/", external: false }], footer: [] },
    cacheHint: { tags: ["emdash:menu:header", "emdash:menu:footer", "pages"] },
  }),
}));

import Landing from "../../../src/pages/writing/index.astro";
import AllPosts from "../../../src/pages/writing/all/[...page].astro";
import TopicPage from "../../../src/pages/writing/topics/[topic]/[...page].astro";
import DriftPage from "../../../src/routes/writing-series.astro";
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
    topic = await draw(TopicPage, "/writing/topics/technology-teams/", { topic: "technology-teams" });
    series = await draw(DriftPage, "/writing/drift/");
  });

  it("the topic page keeps its heading and structure, says there are no posts and links to all posts", () => {
    expectAccessibleStructure(topic, /^High-performing technology teams/);
    message(topic, "There are no posts on this topic yet.");
    expectLinkToAllPosts(topic);
  });

  it("the series page keeps its heading and structure, says there are no posts and links to all posts", () => {
    expectAccessibleStructure(series, /^Drift/);
    message(series, "There are no posts in this series yet.");
    expectLinkToAllPosts(series);
  });
});

// The fixture-only probe (slice 11, T082) renders the real SeriesPage and TopicPage with no posts. Its imports are
// written for src/pages, where it is copied, so the test copies it under .cache with the imports made absolute.
describe("the empty-listing probe draws what the real routes draw", () => {
  const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
  let Probe: unknown;
  beforeAll(async () => {
    const source = readFileSync(resolve(repoRoot, "tests/fixtures/server/empty-listing-probe.astro"), "utf8");
    const target = resolve(repoRoot, ".cache/empty-listing-probe/probe.astro");
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, source.replace(/from "\.\.\//g, `from "${resolve(repoRoot, "src")}/`));
    Probe = (await import(/* @vite-ignore */ target)).default;
    getPublishedPosts.mockResolvedValue({ posts: [summary("only-post", { topics: ["agentic-ai"] })], cacheHint: HINT });
  });
  const mainOf = (html: string) => html.slice(html.indexOf("<main"), html.indexOf("</main>")).replace(/\s+/g, " ");

  it("draws the real topic page's main for ?listing=topic", async () => {
    const real = await draw(TopicPage, "/writing/topics/technology-teams/", { topic: "technology-teams" });
    const probe = await draw(Probe, "/empty-listing-probe/?listing=topic");
    expect(mainOf(probe)).toContain("There are no posts on this topic yet.");
    expect(mainOf(probe)).toBe(mainOf(real));
  });

  it("draws the real Drift page's main for ?listing=series", async () => {
    const real = await draw(DriftPage, "/writing/drift/");
    const probe = await draw(Probe, "/empty-listing-probe/?listing=series");
    expect(mainOf(probe)).toContain("There are no posts in this series yet.");
    expect(mainOf(probe)).toBe(mainOf(real));
  });

  it("draws an empty header menu for &menu=empty", async () => {
    const probe = await draw(Probe, "/empty-listing-probe/?listing=topic&menu=empty");
    expect(probe).not.toContain("primary-nav-list");
  });
});
