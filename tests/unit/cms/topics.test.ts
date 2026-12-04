// Topic pills from EmDash Categories (FR-012; data-model.md "TopicRef"). Pure: no CMS needed.
import { describe, expect, it } from "vitest";
import { categoryIds, isInTopic, topicPageIds, topicsFromTerms } from "../../../src/lib/cms/topics.ts";
import { topics } from "../../../src/config/topics.ts";

const term = (slug: string, label = slug) => ({ slug, label });

describe("topicsFromTerms", () => {
  it("reads Categories only; tags are ignored", () => {
    const refs = topicsFromTerms({ category: [term("agentic-ai")], tag: [term("whatever")] }, topics);
    expect(refs.map((ref) => ref.id)).toEqual(["agentic-ai"]);
  });

  it("gives no pills when there is no category", () => {
    expect(topicsFromTerms({ tag: [term("x")] }, topics)).toEqual([]);
    expect(topicsFromTerms({}, topics)).toEqual([]);
    expect(topicsFromTerms(undefined, topics)).toEqual([]);
  });

  it("lists a repeated category once", () => {
    const refs = topicsFromTerms({ category: [term("agentic-ai"), term("agentic-ai")] }, topics);
    expect(refs).toHaveLength(1);
  });

  it("keeps one series marker, the first in the settings order, when two series are named", () => {
    const refs = topicsFromTerms({ category: [term("convergence"), term("drift"), term("agentic-ai")] }, topics);
    expect(refs.filter((ref) => ref.series).map((ref) => ref.id)).toEqual(["drift"]);
    expect(refs.map((ref) => ref.id)).toContain("agentic-ai");
  });

  it("marks a series-id category as that series, with the settings presentation", () => {
    const [ref] = topicsFromTerms({ category: [term("convergence", "ignored label")] }, topics);
    expect(ref).toMatchObject({ id: "convergence", series: true, freeForm: false, colour: "sage", label: "Convergence" });
  });

  it("maps a controlled topic to its settings name and colour", () => {
    const [ref] = topicsFromTerms({ category: [term("agentic-ai", "Agentic")] }, topics);
    expect(ref).toMatchObject({ id: "agentic-ai", series: false, freeForm: false, colour: "mauve" });
    expect(ref?.label).toBe("Agentic AI in legacy environments");
  });

  it("treats a term with no settings entry as a free-form topic with the term's label", () => {
    const [ref] = topicsFromTerms({ category: [term("cloud-cost", "Cloud cost")] }, topics);
    expect(ref).toEqual({ id: "cloud-cost", label: "Cloud cost", series: false, freeForm: true });
  });
});

describe("topicPageIds", () => {
  const post = (...ids: string[]) => ({ topics: ids });

  it("lists every non-series topic of the settings, then each free-form category in use, sorted", () => {
    const ids = topicPageIds([post("agentic-ai", "zebra"), post("drift", "apple"), post("zebra")], topics);
    expect(ids).toEqual(["compliant-data", "technology-teams", "agentic-ai", "healthcare-leadership", "apple", "zebra"]);
  });

  it("never lists a series, which has its own address, or a category no post uses", () => {
    const ids = topicPageIds([post("drift", "convergence")], topics);
    expect(ids).not.toContain("drift");
    expect(ids).not.toContain("convergence");
    expect(ids).toEqual(["compliant-data", "technology-teams", "agentic-ai", "healthcare-leadership"]);
  });
});

describe("categoryIds and isInTopic", () => {
  it("lists every category once, series included, and ignores tags", () => {
    expect(categoryIds({ category: [term("drift"), term("convergence"), term("drift")], tag: [term("x")] })).toEqual(["drift", "convergence"]);
    expect(categoryIds(undefined)).toEqual([]);
  });

  it("puts a post under every one of its categories, falling back to its topics", () => {
    const both = { topics: ["drift"], categories: ["drift", "convergence"] };
    expect(isInTopic(both, "convergence")).toBe(true);
    expect(isInTopic({ topics: ["drift"] }, "drift")).toBe(true);
    expect(isInTopic({ topics: ["drift"] }, "convergence")).toBe(false);
  });
});
