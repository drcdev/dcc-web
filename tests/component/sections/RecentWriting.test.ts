// RecentWriting (spec 008 US7; FR-038, FR-044): the home page's "Recent writing" section.
import { describe, expect, it } from "vitest";
import RecentWriting from "../../../src/components/sections/RecentWriting.astro";
import { topicLocals, topicLocalsWithout } from "../../helpers/topic-terms.ts";
import { byName, tags, textOf } from "../html.ts";
import { summary } from "../post/fixtures.ts";
import { render } from "./helpers.ts";

const posts = (n: number) =>
  Array.from({ length: n }, (_, i) => summary(`p${i}`, { date: new Date(`2026-08-${10 + i}`) }));

describe("RecentWriting", () => {
  it("is a labelled section with the h2 'Recent writing'", async () => {
    const html = await render(RecentWriting, { posts: posts(3) }, undefined, topicLocals);
    const section = tags(html).find((t) => t.name === "section");
    expect(section?.attrs["aria-labelledby"]).toBeTruthy();
    const h2 = byName(html, "h2");
    expect(h2).toHaveLength(1);
    expect(h2[0]?.attrs.id).toBe(section?.attrs["aria-labelledby"]);
    expect(textOf(html, "h2")).toBe("Recent writing");
  });

  it("shows the 3 newest posts as cards with h3 titles", async () => {
    const html = await render(RecentWriting, { posts: posts(5) }, undefined, topicLocals);
    expect(byName(html, "article")).toHaveLength(3);
    expect(byName(html, "h3")).toHaveLength(3);
    expect(html.indexOf("Title of p4")).toBeLessThan(html.indexOf("Title of p3"));
    expect(html).not.toContain("Title of p1");
  });

  it("links to all writing at /writing/", async () => {
    const html = await render(RecentWriting, { posts: posts(3) }, undefined, topicLocals);
    const link = byName(html, "a").find((a) => a.attrs.href === "/writing/");
    expect(link).toBeTruthy();
    expect(html).toContain("All writing");
  });

  it("has one paragraph under the heading naming Drift & Convergence with links to both series", async () => {
    const html = await render(RecentWriting, { posts: posts(3) }, undefined, topicLocals);
    const intro = html.slice(html.indexOf("</h2>"), html.indexOf("<ul"));
    expect(intro).toContain("Drift &amp; Convergence");
    expect(byName(intro, "p")).toHaveLength(1);
    expect(byName(intro, "h3")).toHaveLength(0);
    expect(intro).toMatch(/<a [^>]*href="\/writing\/convergence\/"[^>]*>\s*Convergence\s*<\/a>/);
    expect(intro).toMatch(/<a [^>]*href="\/writing\/drift\/"[^>]*>\s*Drift\s*<\/a>/);
  });

  it("shows series markers on cards of tagged posts", async () => {
    const html = await render(RecentWriting, { posts: posts(3).map((p) => ({ ...p, topics: ["drift"] })) }, undefined, topicLocals);
    expect(html).toContain("data-series-marker");
  });

  it("renders nothing when there are no visible posts", async () => {
    const html = await render(RecentWriting, { posts: [] }, undefined, topicLocals);
    expect(html.trim()).toBe("");
  });
});

describe("RecentWriting term wording (spec 062)", () => {
  const link = (html: string, href: string) => html.match(new RegExp(`<a [^>]*href="${href}"[^>]*>\\s*([^<]*?)\\s*</a>`))?.[1];

  it("shows the two series names from the terms, escaped, and keeps the fixed words", async () => {
    const terms = [
      { slug: "convergence", label: "Converge <&>" },
      { slug: "drift", label: "Wander" },
    ];
    const html = await render(RecentWriting, { posts: posts(3) }, undefined, { topicTerms: terms });
    expect(link(html, "/writing/convergence/")).toBe("Converge &lt;&amp;&gt;");
    expect(link(html, "/writing/drift/")).toBe("Wander");
    expect(html).toContain("for leading through complexity and");
    expect(html).toContain("Drift &amp; Convergence");
  });
});

describe("RecentWriting with no series term (spec 063)", () => {
  const draw = (...without: string[]) => render(RecentWriting, { posts: posts(3) }, undefined, topicLocalsWithout(...without) as unknown as Record<string, unknown>);

  it("leaves out the link and its clause of a series with no term, and the 'and'", async () => {
    const html = await draw("drift");
    expect(html).not.toContain('href="/writing/drift/"');
    expect(html).not.toContain("for following curiosity");
    expect(html).toContain('href="/writing/convergence/"');
    expect(html).toContain("for leading through complexity");
    expect(html).not.toContain("complexity and");
  });

  it("keeps both links with 'and' between them when both have terms", async () => {
    const html = await draw();
    expect(html).toContain("for leading through complexity and");
    expect(html).toContain("for following curiosity");
  });

  it("leaves out the paragraph when neither series has a term", async () => {
    const html = await draw("drift", "convergence");
    expect(html).not.toContain("in two series");
    expect(html).not.toContain("<strong>Drift");
    expect(byName(html, "article")).toHaveLength(3);
  });
});

describe("RecentWriting with the recent-writing-intro widget (spec 067, FR-006)", () => {
  const intro = [
    { _type: "block", _key: "i1", style: "normal", markDefs: [], children: [{ _type: "span", _key: "i1a", text: "Widget intro text.", marks: [] }] },
  ];

  it("draws the widget text in a marked wrapper in place of the term-built sentence, with the terms present", async () => {
    const html = await render(RecentWriting, { posts: posts(3), intro }, undefined, topicLocals);
    expect(html).toContain("Widget intro text.");
    expect(byName(html, "div").some((d) => "data-recent-writing-intro" in d.attrs)).toBe(true);
    expect(html).not.toContain("in two series");
    expect(html).not.toContain('href="/writing/drift/"');
    expect(html.indexOf("Widget intro text.")).toBeGreaterThan(html.indexOf("</h2>"));
    expect(html.indexOf("Widget intro text.")).toBeLessThan(html.indexOf("<ul"));
  });

  it("draws the widget text whatever the terms, even with neither series term", async () => {
    const html = await render(RecentWriting, { posts: posts(3), intro }, undefined, topicLocalsWithout("drift", "convergence") as unknown as Record<string, unknown>);
    expect(html).toContain("Widget intro text.");
  });

  it("still draws nothing when there are no visible posts", async () => {
    const html = await render(RecentWriting, { posts: [], intro }, undefined, topicLocals);
    expect(html.trim()).toBe("");
  });

  it("draws the term-built sentence and no marked wrapper without a widget", async () => {
    const html = await render(RecentWriting, { posts: posts(3) }, undefined, topicLocals);
    expect(html).toContain("in two series");
    expect(html).not.toContain("data-recent-writing-intro");
  });
});
