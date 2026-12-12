// Updated for slice 8 (T040; FR-009, P4, P5): the feature picture is the EmDash image value
// (`{ value, alt, caption }`, src/lib/cms/posts.ts), so the cards read it through EmDash's media URL and the
// image endpoint, not an imported `ImageMetadata`.
// LeadStory: the newest post, large, at the top of the landing page
// (contracts/blog-pages.md "Landing" item 2; FR-006, FR-011, FR-052).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import LeadStory from "../../../src/components/post/LeadStory.astro";
import { topicLocals, topicLocalsWithout } from "../../helpers/topic-terms.ts";
import { byName, classList } from "../html.ts";
import { cmsWithImage, summary } from "./fixtures.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const render = (post: object) => container.renderToString(LeadStory, { props: { post }, locals: topicLocals as unknown as App.Locals });

describe("LeadStory", () => {
  it("is one <article data-lead-story> with the title as an h2 link to the post", async () => {
    const html = await render(summary("one"));
    const articles = byName(html, "article");
    expect(articles).toHaveLength(1);
    expect("data-lead-story" in articles[0]!.attrs).toBe(true);
    expect(html).toMatch(/<h2[^>]*>\s*<a [^>]*href="\/writing\/one\/"[^>]*>\s*Title of one\s*<\/a>\s*<\/h2>/);
    expect(byName(html, "a").filter((a) => a.attrs.href === "/writing/one/")).toHaveLength(1);
  });

  it("shows the summary, the date, the reading time and the topic pills", async () => {
    const html = await render(summary("one", { topics: ["agentic-ai", "compliant-data"], minutesRead: 9 }));
    expect(html).toContain("Summary of one.");
    expect(byName(html, "time")).toHaveLength(1);
    expect(html.replace(/<[^>]+>/g, " ")).toContain("9 min read");
    expect(byName(html, "a").filter((a) => "data-topic-pill" in a.attrs).map((a) => a.attrs.href)).toEqual([
      "/writing/topics/agentic-ai/",
      "/writing/topics/compliant-data/",
    ]);
  });

  it("loads its feature image eagerly at automatic priority, with its alt text", async () => {
    const html = await render(cmsWithImage("one"));
    const [img] = byName(html, "img");
    expect(img!.attrs.alt).toBe("Picture for one");
    expect(img!.attrs.loading).toBe("eager");
    expect(img!.attrs.fetchpriority).toBe("auto");
    expect("data-text-only" in byName(html, "article")[0]!.attrs).toBe(false);
  });

  it("offers 480w to 960w candidates at its current display sizes, with the stored width and height (FR-009, P4)", async () => {
    const [img] = byName(await render(cmsWithImage("one")), "img");
    const widths = (img!.attrs.srcset ?? "").split(",").map((entry) => entry.trim().split(/\s+/)[1]);
    expect(widths).toEqual(["480w", "640w", "800w", "960w"]);
    expect(img!.attrs.sizes).toBe("(min-width: 1024px) 512px, (min-width: 768px) 50vw, 100vw");
    expect(img!.attrs.width).toBeTruthy();
    expect(img!.attrs.height).toBeTruthy();
  });

  it("puts no quality parameter on any image candidate URL (FR-006)", async () => {
    const html = await render(cmsWithImage("one"));
    const [img] = byName(html, "img");
    expect(`${img!.attrs.src} ${img!.attrs.srcset ?? ""}`).not.toMatch(/[?&]q=/);
  });

  it("is a text-only card with no image when the post has none", async () => {
    const html = await render(summary("one", { topics: ["technology-teams"] }));
    expect(byName(html, "img")).toHaveLength(0);
    const article = byName(html, "article")[0]!;
    expect("data-text-only" in article.attrs).toBe(true);
  });

  it("marks a featured lead story", async () => {
    expect(await render(summary("one", { featured: true }))).toContain("data-featured-mark");
  });

  it("shows the series marker first, then the other topics in written order", async () => {
    const html = await container.renderToString(LeadStory, {
      props: { post: summary("s", { topics: ["agentic-ai", "cloud-cost", "drift"] }) },
      locals: { topicTerms: [...topicLocals.topicTerms, { slug: "cloud-cost", label: "Cloud Cost" }] } as unknown as App.Locals,
    });
    const links = byName(html, "a").filter((a) => "data-topic-pill" in a.attrs || "data-series-marker" in a.attrs);
    expect(links.map((a) => a.attrs.href)).toEqual([
      "/writing/drift/",
      "/writing/topics/agentic-ai/",
      "/writing/topics/cloud-cost/",
    ]);
    expect("data-series-marker" in links[0]!.attrs).toBe(true);
  });

  it("shows no series marker for an untagged post", async () => {
    const html = await render(summary("u", { topics: ["agentic-ai"] }));
    expect(html).not.toContain("data-series-marker");
  });
});

describe("LeadStory full-card link and hover feedback (spec 049)", () => {
  it("marks the title link as the one post link, with the image outside any link", async () => {
    for (const post of [summary("one"), cmsWithImage("two")]) {
      const html = await render(post);
      const toPost = byName(html, "a").filter((a) => a.attrs.href === post.href);
      expect(toPost).toHaveLength(1);
      expect("data-post-link" in toPost[0]!.attrs).toBe(true);
      expect(byName(html, "a").filter((a) => "data-post-link" in a.attrs)).toHaveLength(1);
    }
    expect(await render(cmsWithImage("pic"))).not.toMatch(/<a [^>]*>(?:(?!<\/a>)[\s\S])*<img/);
  });

  it("moves only under motion-safe and never lifts on focus", async () => {
    const html = await render(cmsWithImage("pic"));
    const article = byName(html, "article")[0]!;
    const [img] = byName(html, "img");
    for (const cls of [...classList(article), ...classList(img!)]) {
      if (/(translate|scale|transition)/.test(cls)) expect(cls, cls).toMatch(/^motion-safe:/);
      expect(cls).not.toMatch(/^(focus|focus-visible):.*(translate|scale|shadow)/);
    }
  });
});

describe("LeadStory with no Category term (spec 063)", () => {
  const draw = (post: object, locals: App.Locals) => container.renderToString(LeadStory, { props: { post }, locals });

  it("leaves out the pill and the list item of a topic with no term", async () => {
    const html = await draw(summary("a", { topics: ["agentic-ai", "healthtech-leadership"] }), topicLocalsWithout("healthtech-leadership"));
    const pills = byName(html, "a").filter((a) => "data-topic-pill" in a.attrs);
    expect(pills.map((a) => a.attrs.href)).toEqual(["/writing/topics/agentic-ai/"]);
    expect(byName(html, "li")).toHaveLength(1);
  });

  it("draws no list item when none of its topics has a term", async () => {
    const html = await draw(summary("a", { topics: ["agentic-ai"] }), topicLocalsWithout("agentic-ai"));
    expect(byName(html, "li")).toHaveLength(0);
  });
});

describe("LeadStory border (series only)", () => {
  const edge = async (post: object) => classList(byName(await render(post), "article")[0]!);

  it("gives a text-only drift post the 2px lavender border", async () => {
    const classes = await edge(summary("a", { topics: ["drift"] }));
    expect(classes).toEqual(expect.arrayContaining(["border-2", "border-lavender-500", "dark:border-lavender-400"]));
  });

  it("gives a text-only convergence post the 2px sage border", async () => {
    const classes = await edge(summary("a", { topics: ["convergence"] }));
    expect(classes).toEqual(expect.arrayContaining(["border-2", "border-sage-600", "dark:border-sage-400"]));
  });

  it.each([["agentic-ai"], ["cloud-cost"]])("gives a text-only plain-topic post (%s) the thin grey edge", async (id) => {
    const classes = await edge(summary("a", { topics: [id] }));
    expect(classes).toEqual(expect.arrayContaining(["border", "border-dusk-200", "dark:border-dusk-700"]));
    expect(classes).not.toContain("border-2");
  });

  it("takes the series border when a post is in a series and has a plain topic", async () => {
    const classes = await edge(summary("a", { topics: ["agentic-ai", "drift"] }));
    expect(classes).toEqual(expect.arrayContaining(["border-2", "border-lavender-500"]));
  });

  it("keeps the shared card edge on a post with an image", async () => {
    const classes = await edge(cmsWithImage("pic", { topics: ["drift"] }));
    expect(classes).toEqual(expect.arrayContaining(["border", "border-dusk-200", "dark:border-dusk-500"]));
    expect(classes).not.toContain("border-2");
  });
});
