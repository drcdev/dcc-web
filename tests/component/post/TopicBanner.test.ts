// TopicBanner: the introduction banner of a topic page (contracts/blog-pages.md
// "Topic"; FR-013).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import TopicBanner from "../../../src/components/post/TopicBanner.astro";
import { plainTopicStyle } from "../../../src/components/post/topic-styles.ts";
import { todayTerm, topicLocals } from "../../helpers/topic-terms.ts";
import { tags, textOf } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

const cloudCost = { topicTerms: [{ slug: "cloud-cost", label: "Cloud cost" }] } as unknown as App.Locals;

describe("TopicBanner", () => {
  const plainIds = ["compliant-data", "technology-teams", "agentic-ai", "healthtech-leadership"];

  it.each(plainIds)("shows the h1 name and the description of %s, marked data-topic-banner, in mist", async (id) => {
    const html = await container.renderToString(TopicBanner, { props: { topic: id }, locals: topicLocals as unknown as App.Locals });
    expect(tags(html).filter((t) => "data-topic-banner" in t.attrs)[0]!.attrs.class).toContain(plainTopicStyle.banner);
    expect(tags(html).filter((t) => "data-topic-banner" in t.attrs)).toHaveLength(1);
    expect(tags(html).filter((t) => t.name === "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe(todayTerm(id).label);
    expect(textOf(html.slice(html.indexOf("</h1>")), "p")).toBe(todayTerm(id).description);
  });

  it("renders an unknown address as a mist banner with the label as stored and the same headings", async () => {
    const html = await container.renderToString(TopicBanner, { props: { topic: "cloud-cost" }, locals: cloudCost });
    expect(tags(html).filter((t) => "data-topic-banner" in t.attrs)[0]!.attrs.class).toContain(plainTopicStyle.banner);
    expect(tags(html).filter((t) => "data-topic-banner" in t.attrs)).toHaveLength(1);
    expect(tags(html).filter((t) => t.name === "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe("Cloud cost");
    expect(textOf(html, "p")).toBe("Topic");
    expect(tags(html).filter((t) => t.name === "p")).toHaveLength(1);
  });

  it("adds the page number to an unknown address's name", async () => {
    const html = await container.renderToString(TopicBanner, { props: { topic: "cloud-cost", page: 2 }, locals: cloudCost });
    expect(textOf(html, "h1")).toBe("Cloud cost, page 2");
  });

  it.each(plainIds)("has no image in the banner of %s (FR-004)", async (id) => {
    const html = await container.renderToString(TopicBanner, { props: { topic: id }, locals: topicLocals as unknown as App.Locals });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("data-series-image");
  });

  it("has no image in the banner of an unknown address", async () => {
    const html = await container.renderToString(TopicBanner, { props: { topic: "cloud-cost" }, locals: cloudCost });
    expect(html).not.toContain("<img");
  });
});

describe("TopicBanner term wording (spec 062)", () => {
  const locals = (terms: unknown[]) => ({ topicTerms: terms }) as unknown as App.Locals;

  it("shows the term's label and description, escaped", async () => {
    const html = await container.renderToString(TopicBanner, {
      props: { topic: "agentic-ai" },
      locals: locals([{ slug: "agentic-ai", label: "Agents <&>", description: "About <b> & more" }]),
    });
    expect(textOf(html, "h1")).toBe("Agents <&>");
    expect(html).toContain("Agents &lt;&amp;&gt;");
    expect(html).toContain("About &lt;b&gt; &amp; more");
    expect(html).not.toContain("<b>");
  });

  it("shows a description for an unknown address only when the term has one", async () => {
    const withText = await container.renderToString(TopicBanner, {
      props: { topic: "cloud-cost" },
      locals: locals([{ slug: "cloud-cost", label: "Cloud spend", description: "Money." }]),
    });
    expect(textOf(withText, "h1")).toBe("Cloud spend");
    expect(tags(withText).filter((t) => t.name === "p")).toHaveLength(2);
    const without = await container.renderToString(TopicBanner, { props: { topic: "cloud-cost" }, locals: cloudCost });
    expect(tags(without).filter((t) => t.name === "p")).toHaveLength(1);
  });
});

describe("TopicBanner as stored (spec 063)", () => {
  const locals = (terms: unknown[]) => ({ topicTerms: terms }) as unknown as App.Locals;

  it("leaves out the description paragraph when the description is blank or only spaces", async () => {
    for (const description of ["", "   ", undefined]) {
      const html = await container.renderToString(TopicBanner, { props: { topic: "technology-teams" }, locals: locals([{ slug: "technology-teams", label: "Technology Teams", description }]) });
      expect(textOf(html, "h1")).toBe("Technology Teams");
      expect(tags(html).filter((t) => t.name === "p")).toHaveLength(1);
    }
  });

  it("shows the address when the label is only spaces", async () => {
    const html = await container.renderToString(TopicBanner, { props: { topic: "technology-teams" }, locals: locals([{ slug: "technology-teams", label: "  " }]) });
    expect(textOf(html, "h1")).toBe("technology-teams");
  });

  it("throws when the address has no term", async () => {
    await expect(container.renderToString(TopicBanner, { props: { topic: "technology-teams" } })).rejects.toThrow(/technology-teams/);
  });
});
