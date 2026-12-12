// SeriesBanner: the introduction banner of a series page (spec 013 contracts/writing-pages.md
// "Series page"; FR-009, FR-016a, FR-016b).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import SeriesBanner from "../../../src/components/post/SeriesBanner.astro";
import { todayTerm, topicLocals, topicLocalsWithout } from "../../helpers/topic-terms.ts";
import { byName, tags, textOf } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const render = (props: { series: string; page?: number }) => container.renderToString(SeriesBanner, { props, locals: topicLocals as unknown as App.Locals });

describe("SeriesBanner", () => {
  it.each([
    ["drift", "Convergence", "/writing/convergence/"],
    ["convergence", "Drift", "/writing/drift/"],
  ])("shows %s with one h1, the description and the links", async (id, otherName, otherHref) => {
    const series = todayTerm(id);
    const html = await render({ series: id });
    expect(tags(html).filter((t) => t.attrs["data-series-banner"] === id)).toHaveLength(1);
    expect(byName(html, "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe(series.label);
    expect(html).toContain(series.description.replaceAll("'", "&#39;"));
    const links = byName(html, "a").map((a) => a.attrs.href);
    expect(links).toEqual([otherHref, "/writing/"]);
    expect(html).toContain(`Read ${otherName}`);
    expect(html).toContain("All writing");
  });

  it("has a Series eyebrow that is a paragraph, not a heading", async () => {
    const html = await render({ series: "drift" });
    expect(html).toMatch(/<p[^>]*>\s*Series\s*<\/p>/);
    expect(byName(html, "h2")).toHaveLength(0);
  });

  it("adds no landmark", async () => {
    const html = await render({ series: "drift" });
    for (const name of ["nav", "aside", "section", "main", "footer"]) expect(byName(html, name)).toHaveLength(0);
    expect(tags(html).filter((t) => "role" in t.attrs)).toHaveLength(0);
  });

  it("adds the page number to the name on page 2 and later", async () => {
    expect(textOf(await render({ series: "drift", page: 2 }), "h1")).toBe("Drift, page 2");
    expect(textOf(await render({ series: "drift", page: 1 }), "h1")).toBe("Drift");
  });

  it("never links to a /writing/topics/ address", async () => {
    const html = await render({ series: "convergence" });
    expect(html).not.toContain("/writing/topics/");
  });

  it("has no transition, animate or duration class on the banner or its links", async () => {
    const html = await render({ series: "drift" });
    expect(html).not.toMatch(/class="[^"]*\b(transition|animate|duration)[\w-]*/);
  });

  it("throws for an id that is not a series", async () => {
    await expect(render({ series: "agentic-ai" })).rejects.toThrow(/agentic-ai/);
  });

  describe("series image strip (specs/025-topic-images contracts/series-cards.md section 2; FR-003, FR-016)", () => {
    it.each(["drift", "convergence"])("puts the %s strip first in the header, before the eyebrow", async (id) => {
      const html = await render({ series: id });
      const images = byName(html, "img");
      expect(images).toHaveLength(1);
      const img = images[0]!;
      expect(img.attrs["data-series-image"]).toBe(id);
      expect(img.attrs.alt).toBe("");
      expect(img.attrs.width).toBe("1536");
      expect(img.attrs.height).toBe("384");
      expect(img.attrs.loading).toBe("eager");
      expect(img.attrs.fetchpriority).toBe("high");
      expect(html.indexOf("<img")).toBeLessThan(html.search(/<p[^>]*>\s*Series\s*<\/p>/));
      expect(html.indexOf("<img")).toBeGreaterThan(html.indexOf("<header"));
    });

    it("keeps the image out of any link and the h1 as the only heading", async () => {
      const html = await render({ series: "drift" });
      expect(html).not.toMatch(/<a\b[^>]*>[^]*<img/);
      expect(byName(html, "h1")).toHaveLength(1);
      expect(byName(html, "h2")).toHaveLength(0);
    });

    it("shows the same strip on page 2", async () => {
      const html = await render({ series: "drift", page: 2 });
      expect(byName(html, "img")).toHaveLength(1);
      expect(byName(html, "img")[0]!.attrs["data-series-image"]).toBe("drift");
    });

    it.each([["drift", "lavender"], ["convergence", "sage"]])("draws %s in the %s palette", async (series, colour) => {
      const html = await render({ series });
      expect(html).toContain(`bg-${colour}-100 text-${colour}-950`);
      expect(html).toContain(`dark:border-${colour}-300`);
    });

    it("applies the series outline", async () => {
      const html = await render({ series: "drift" });
      expect(html).toContain("forced-colors:border-[CanvasText]");
    });
  });
});

describe("SeriesBanner term wording (spec 062)", () => {
  const locals = {
    topicTerms: [
      { slug: "drift", label: "Drift <&>", description: "Words <i> & more" },
      { slug: "convergence", label: "Converge" },
    ],
  } as unknown as App.Locals;

  it("shows the term's heading, description and 'Read <other>', escaped", async () => {
    const html = await container.renderToString(SeriesBanner, { props: { series: "drift" }, locals });
    expect(textOf(html, "h1")).toBe("Drift <&>");
    expect(html).toContain("Drift &lt;&amp;&gt;");
    expect(html).toContain("Words &lt;i&gt; &amp; more");
    expect(html).not.toContain("<i>");
    expect(html).toContain("Read Converge");
  });

  it("leaves out the description paragraph, not an empty one, when the term has none", async () => {
    const html = await container.renderToString(SeriesBanner, { props: { series: "convergence" }, locals });
    expect(textOf(html, "h1")).toBe("Converge");
    expect(html).not.toContain(todayTerm("convergence").description.replaceAll("'", "&#39;"));
    expect(html).not.toMatch(/<p[^>]*max-w-prose[^>]*>\s*<\/p>/);
    expect(byName(html, "p")).toHaveLength(2);
  });

  it("throws when the series has no term", async () => {
    await expect(container.renderToString(SeriesBanner, { props: { series: "drift" }, locals: topicLocalsWithout("drift") })).rejects.toThrow(/drift/);
  });
});

describe("SeriesBanner with no term for the other series (spec 063)", () => {
  it("leaves out the 'Read <other>' link and keeps 'All writing'", async () => {
    const html = await container.renderToString(SeriesBanner, { props: { series: "drift" }, locals: topicLocalsWithout("convergence") });
    expect(byName(html, "a").map((a) => a.attrs.href)).toEqual(["/writing/"]);
    expect(html).toContain("All writing");
  });
});
