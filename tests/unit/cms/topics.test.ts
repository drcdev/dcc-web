// Topic pills from EmDash Categories (FR-012; data-model.md "TopicRef"). Pure: no CMS needed.
import { describe, expect, it } from "vitest";
import { categoryIds, defaultTermLabel, hasTopicTerm, isInTopic, seriesPageIds, shownTopic, topicPageIds, topicsFromTerms } from "../../../src/lib/cms/topics.ts";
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
  const termsFor = (...ids: string[]) => ids.map((id) => ({ slug: id, label: id }));
  const ALL = termsFor("compliant-data", "technology-teams", "agentic-ai", "healthcare-leadership", "drift", "convergence", "apple", "zebra");

  it("lists every non-series topic of the settings, then each free-form category in use, sorted, when every address has a term", () => {
    const ids = topicPageIds([post("agentic-ai", "zebra"), post("drift", "apple"), post("zebra")], topics, ALL);
    expect(ids).toEqual(["compliant-data", "technology-teams", "agentic-ai", "healthcare-leadership", "apple", "zebra"]);
  });

  it("never lists a series, which has its own address, or a category no post uses", () => {
    const ids = topicPageIds([post("drift", "convergence")], topics, ALL);
    expect(ids).not.toContain("drift");
    expect(ids).not.toContain("convergence");
    expect(ids).toEqual(["compliant-data", "technology-teams", "agentic-ai", "healthcare-leadership"]);
  });

  it("leaves out a controlled topic with no term", () => {
    const ids = topicPageIds([post("agentic-ai")], topics, ALL.filter((term) => term.slug !== "healthcare-leadership"));
    expect(ids).toEqual(["compliant-data", "technology-teams", "agentic-ai"]);
  });

  it("leaves out a free-form category with no term", () => {
    const ids = topicPageIds([post("apple", "zebra")], topics, ALL.filter((term) => term.slug !== "apple"));
    expect(ids).toContain("zebra");
    expect(ids).not.toContain("apple");
  });

  it("lists nothing when the terms are missing", () => {
    expect(topicPageIds([post("zebra")], topics, undefined)).toEqual([]);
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

describe("defaultTermLabel", () => {
  it("upper-cases the first letter of each hyphenated word and keeps the rest", () => {
    expect(defaultTermLabel("agentic-ai")).toBe("Agentic Ai");
    expect(defaultTermLabel("leadership")).toBe("Leadership");
  });
});

describe("shownTopic", () => {
  const withTerm = (slug: string, label: string, description?: string) => [{ slug, label, ...(description === undefined ? {} : { description }) }];
  const agentic = topics.find((topic) => topic.id === "agentic-ai")!;

  it("uses an edited label", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "Agentic AI")).name).toBe("Agentic AI");
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "  Agentic AI  ")).name).toBe("Agentic AI");
  });

  it("keeps the code name for the title-cased default label", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "Agentic Ai")).name).toBe(agentic.name);
  });

  it("falls back to the code name for blank, space-only, missing term and undefined terms", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "")).name).toBe(agentic.name);
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "   ")).name).toBe(agentic.name);
    expect(shownTopic("agentic-ai", []).name).toBe(agentic.name);
    expect(shownTopic("agentic-ai", undefined).name).toBe(agentic.name);
  });

  it("uses an edited description, trimmed, else the code description", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x", "  Edited text.  ")).description).toBe("Edited text.");
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x", "")).description).toBe(agentic.description);
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x", "  ")).description).toBe(agentic.description);
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x")).description).toBe(agentic.description);
    expect(shownTopic("agentic-ai", undefined).description).toBe(agentic.description);
  });

  it("free-form: term label wins when edited, else the sentence-case label; description undefined without a term text", () => {
    const withText = shownTopic("some-thing", withTerm("some-thing", "Some thing!", "About it."));
    expect(withText).toMatchObject({ name: "Some thing!", description: "About it.", freeForm: true, colour: undefined, series: false });
    expect(shownTopic("some-thing", withTerm("some-thing", "Some Thing")).name).toBe("Some thing");
    expect(shownTopic("some-thing", undefined)).toMatchObject({ name: "Some thing", description: undefined, freeForm: true });
  });

  it("takes colour, series and freeForm from settings only", () => {
    const series = topics.find((topic) => "series" in topic)!;
    const shown = shownTopic(series.id, withTerm(series.id, "Renamed"));
    expect(shown).toMatchObject({ name: "Renamed", colour: series.colour, series: true, freeForm: false });
  });

  it("uses the first matching term", () => {
    const terms = [...withTerm("agentic-ai", "First"), ...withTerm("agentic-ai", "Second")];
    expect(shownTopic("agentic-ai", terms).name).toBe("First");
  });
});

describe("hasTopicTerm", () => {
  it("is true only when a term has the address", () => {
    expect(hasTopicTerm("drift", [{ slug: "drift", label: "Drift" }])).toBe(true);
    expect(hasTopicTerm("convergence", [{ slug: "drift", label: "Drift" }])).toBe(false);
    expect(hasTopicTerm("drift", [])).toBe(false);
    expect(hasTopicTerm("drift", undefined)).toBe(false);
  });
});

describe("seriesPageIds", () => {
  const both = [{ slug: "convergence", label: "C" }, { slug: "drift", label: "D" }];
  it("lists the series that have a term, in settings order", () => {
    expect(seriesPageIds(both, topics)).toEqual(["drift", "convergence"]);
  });
  it("leaves out a series with no term", () => {
    expect(seriesPageIds([{ slug: "convergence", label: "C" }], topics)).toEqual(["convergence"]);
  });
  it("gives none when terms is undefined", () => {
    expect(seriesPageIds(undefined, topics)).toEqual([]);
  });
});
