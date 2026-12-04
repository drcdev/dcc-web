// Topic pills from EmDash Categories (FR-012; data-model.md "TopicRef"). Pure: no CMS needed.
import { describe, expect, it } from "vitest";
import { topicsFromTerms } from "../../../src/lib/cms/topics.ts";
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
