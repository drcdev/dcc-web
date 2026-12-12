// TopicPill: one link to a topic page, in the topic's colour
// (contracts/blog-pages.md "Post card"; FR-011, FR-017).
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { beforeAll, describe, expect, it } from "vitest";
import TopicPill from "../../../src/components/post/TopicPill.astro";
import { plainTopicStyle } from "../../../src/components/post/topic-styles.ts";
import { seriesIds, topicHref } from "../../../src/config/topics.ts";
import { topicLocals, topicLocalsWithout } from "../../helpers/topic-terms.ts";
import { byName } from "../html.ts";

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe("TopicPill", () => {
  it.each([
    ["compliant-data", "High-compliance data and integration"],
    ["technology-teams", "High-performing technology teams"],
    ["agentic-ai", "Agentic AI in legacy environments"],
    ["healthtech-leadership", "Healthcare technology leadership"],
  ])("links %s to its topic page with its name, in the mist pill", async (id, name) => {
    const html = await container.renderToString(TopicPill, { props: { topic: id }, locals: topicLocals as unknown as App.Locals });
    const links = byName(html, "a");
    expect(links).toHaveLength(1);
    expect(links[0]!.attrs.href).toBe(topicHref(id));
    expect("data-topic-pill" in links[0]!.attrs).toBe(true);
    expect("data-free-form" in links[0]!.attrs).toBe(false);
    expect(links[0]!.attrs.class).toBe(plainTopicStyle.pill);
    expect(html.replace(/<[^>]+>/g, "").trim()).toBe(name.replace("&", "&amp;"));
  });

  it("renders an unknown address as the same mist pill with its label as stored", async () => {
    const html = await container.renderToString(TopicPill, { props: { topic: "cloud-cost" }, locals: { topicTerms: [{ slug: "cloud-cost", label: "Cloud Cost" }] } as unknown as App.Locals });
    const links = byName(html, "a");
    expect(links).toHaveLength(1);
    expect(links[0]!.attrs.href).toBe("/writing/topics/cloud-cost/");
    expect("data-topic-pill" in links[0]!.attrs).toBe(true);
    expect("data-free-form" in links[0]!.attrs).toBe(false);
    expect(links[0]!.attrs.class).toBe(plainTopicStyle.pill);
    expect(html.replace(/<[^>]+>/g, "").trim()).toBe("Cloud Cost");
  });

  it("delegates a series id to the series marker", async () => {
    for (const id of seriesIds) {
      const html = await container.renderToString(TopicPill, { props: { topic: id }, locals: topicLocals as unknown as App.Locals });
      const link = byName(html, "a")[0]!;
      expect("data-series-marker" in link.attrs).toBe(true);
      expect("data-topic-pill" in link.attrs).toBe(false);
      expect(link.attrs.href).toBe(`/writing/${id}/`);
      expect(html.replace(/<[^>]+>/g, "").trim()).toMatch(/^Series: /);
    }
  });
});

describe("TopicPill term wording (spec 062)", () => {
  it("shows the Category term's label from locals, escaped, and keeps the colour", async () => {
    const topicTerms = [{ slug: "agentic-ai", label: "Agents <&> Co" }];
    const html = await container.renderToString(TopicPill, { props: { topic: "agentic-ai" }, locals: { topicTerms } as unknown as App.Locals });
    expect(html).toContain("Agents &lt;&amp;&gt; Co");
    expect(html).not.toContain("<&>");
    expect(byName(html, "a")[0]!.attrs.class).toBe(byName(await container.renderToString(TopicPill, { props: { topic: "agentic-ai" }, locals: topicLocals as unknown as App.Locals }), "a")[0]!.attrs.class);
  });

  it("shows the edited label of a free-form topic, and an automatic-looking label as stored", async () => {
    const edited = await container.renderToString(TopicPill, {
      props: { topic: "cloud-cost" },
      locals: { topicTerms: [{ slug: "cloud-cost", label: "Cloud spend" }] } as unknown as App.Locals,
    });
    expect(edited.replace(/<[^>]+>/g, "").trim()).toBe("Cloud spend");
    const plain = await container.renderToString(TopicPill, {
      props: { topic: "cloud-cost" },
      locals: { topicTerms: [{ slug: "cloud-cost", label: "Cloud Cost" }] } as unknown as App.Locals,
    });
    expect(plain.replace(/<[^>]+>/g, "").trim()).toBe("Cloud Cost");
  });
});

describe("TopicPill with no Category term (spec 063)", () => {
  it.each(["agentic-ai", "cloud-cost", "drift"])("draws nothing for %s", async (id) => {
    const html = await container.renderToString(TopicPill, { props: { topic: id }, locals: topicLocalsWithout(id) });
    expect(html.trim()).toBe("");
  });

  it("draws nothing when there are no terms at all", async () => {
    const html = await container.renderToString(TopicPill, { props: { topic: "agentic-ai" } });
    expect(html.trim()).toBe("");
  });
});
