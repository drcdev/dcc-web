// Topic pills from EmDash Categories (FR-012; data-model.md "TopicRef"). Pure: no CMS needed.
import { describe, expect, it } from "vitest";
import { categoryIds, hasTopicTerm, isInTopic, pillRowIds, plainTopicPageIds, seriesPageIds, shownTopic, topicPageIds, topicsFromTerms } from "../../../src/lib/cms/topics.ts";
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
    expect(ref).toMatchObject({ id: "convergence", series: true, freeForm: false, colour: "sage" });
  });

  it("maps a controlled topic to its settings name and colour", () => {
    const [ref] = topicsFromTerms({ category: [term("agentic-ai", "Agentic")] }, topics);
    expect(ref).toMatchObject({ id: "agentic-ai", series: false, freeForm: false, colour: "mauve" });
  });

  it("treats a term with no settings entry as a free-form topic", () => {
    const [ref] = topicsFromTerms({ category: [term("cloud-cost", "Cloud cost")] }, topics);
    expect(ref).toEqual({ id: "cloud-cost", series: false, freeForm: true });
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

describe("pillRowIds", () => {
  const posts = (...rows: string[][]) => rows.map((ids) => ({ topics: ids }));
  const termsOf = (...pairs: [string, string][]) => pairs.map(([slug, label]) => ({ slug, label }));
  const SERIES = termsOf(["drift", "Drift"], ["convergence", "Convergence"]);
  const NAMED = termsOf(["agentic-ai", "Agentic AI"], ["healthtech-leadership", "Healthtech leadership"], ["cloud-cost", "Cloud cost"], ...SERIES.map((t) => [t.slug, t.label] as [string, string]));

  it("counts posts per plain Category, most first, ties by label, series never listed", () => {
    const rows = posts(
      ["agentic-ai", "drift"], ["agentic-ai", "healthtech-leadership"], ["agentic-ai", "healthtech-leadership", "convergence"],
      ["healthtech-leadership"], ["cloud-cost"],
    );
    expect(pillRowIds(rows, NAMED, topics)).toEqual(["agentic-ai", "healthtech-leadership", "cloud-cost"]);
  });

  it("breaks a count tie by label A to Z ignoring case, then by slug", () => {
    const terms = termsOf(["z-slug", "apple"], ["a-slug", "Banana"], ["b-slug", "banana"]);
    const rows = posts(["z-slug"], ["a-slug"], ["b-slug"]);
    expect(pillRowIds(rows, terms, topics)).toEqual(["z-slug", "a-slug", "b-slug"]);
  });

  it("leaves out a term with no listed post and a category with no term", () => {
    const terms = termsOf(["agentic-ai", "Agentic AI"], ["cloud-cost", "Cloud cost"]);
    expect(pillRowIds(posts(["agentic-ai", "no-term"]), terms, topics)).toEqual(["agentic-ai"]);
  });

  it("lists whichever of healthcare-leadership and healthtech-leadership has a term and posts", () => {
    const rows = posts(["healthcare-leadership"], ["healthtech-leadership"]);
    expect(pillRowIds(rows, termsOf(["healthcare-leadership", "H"]), topics)).toEqual(["healthcare-leadership"]);
    expect(pillRowIds(rows, termsOf(["healthtech-leadership", "H"]), topics)).toEqual(["healthtech-leadership"]);
    expect(pillRowIds(rows, termsOf(["healthcare-leadership", "H"], ["healthtech-leadership", "H"]), topics)).toEqual(["healthcare-leadership", "healthtech-leadership"]);
    expect(pillRowIds(rows, termsOf(["other", "O"]), topics)).toEqual([]);
  });

  it("gives nothing when there are no terms", () => {
    expect(pillRowIds(posts(["agentic-ai"]), undefined, topics)).toEqual([]);
    expect(pillRowIds(posts(["agentic-ai"]), [], topics)).toEqual([]);
  });
});

describe("plainTopicPageIds", () => {
  const terms = [{ slug: "zebra", label: "Z" }, { slug: "drift", label: "Drift" }, { slug: "apple", label: "A" }, { slug: "convergence", label: "C" }, { slug: "apple", label: "A again" }];

  it("lists every non-series term once, sorted, with or without posts", () => {
    expect(plainTopicPageIds(terms, topics)).toEqual(["apple", "zebra"]);
  });

  it("does not list an address with no term, and gives nothing for no terms", () => {
    expect(plainTopicPageIds([{ slug: "apple", label: "A" }], topics)).not.toContain("no-term");
    expect(plainTopicPageIds(undefined, topics)).toEqual([]);
    expect(plainTopicPageIds([], topics)).toEqual([]);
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

describe("shownTopic as stored", () => {
  const withTerm = (slug: string, label: string, description?: string) => [{ slug, label, ...(description === undefined ? {} : { description }) }];

  it("shows the label exactly as stored, including an automatic-looking one", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "Agentic Ai"))?.name).toBe("Agentic Ai");
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "Agentic AI"))?.name).toBe("Agentic AI");
    expect(shownTopic("fixture-cards", withTerm("fixture-cards", "Fixture Cards"))?.name).toBe("Fixture Cards");
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "  Agentic AI  "))?.name).toBe("  Agentic AI  ");
  });

  it("shows the address when the label is blank or only spaces", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", ""))?.name).toBe("agentic-ai");
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "   "))?.name).toBe("agentic-ai");
  });

  it("gives undefined with no term or no terms", () => {
    expect(shownTopic("agentic-ai", [])).toBeUndefined();
    expect(shownTopic("agentic-ai", undefined)).toBeUndefined();
    expect(shownTopic("agentic-ai", withTerm("drift", "Drift"))).toBeUndefined();
  });

  it("shows the description as stored, and undefined when blank or missing", () => {
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x", "  Edited text.  "))?.description).toBe("  Edited text.  ");
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x", ""))?.description).toBeUndefined();
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x", "  "))?.description).toBeUndefined();
    expect(shownTopic("agentic-ai", withTerm("agentic-ai", "x"))?.description).toBeUndefined();
  });

  it("takes colour, series and freeForm from settings only", () => {
    const series = topics.find((topic) => "series" in topic)!;
    expect(shownTopic(series.id, withTerm(series.id, "Renamed"))).toMatchObject({ name: "Renamed", colour: series.colour, series: true, freeForm: false });
    expect(shownTopic("some-thing", withTerm("some-thing", "Some thing!", "About it."))).toMatchObject({ name: "Some thing!", description: "About it.", freeForm: true, colour: undefined, series: false });
  });

  it("uses the first matching term", () => {
    const terms = [...withTerm("agentic-ai", "First"), ...withTerm("agentic-ai", "Second")];
    expect(shownTopic("agentic-ai", terms)?.name).toBe("First");
  });
});

describe("topicsFromTerms carries no label", () => {
  it("returns id, colour, series and freeForm only", () => {
    const [controlled] = topicsFromTerms({ category: [term("agentic-ai", "Agentic")] }, topics);
    expect(controlled).toEqual({ id: "agentic-ai", colour: "mauve", series: false, freeForm: false });
    const [free] = topicsFromTerms({ category: [term("cloud-cost", "Cloud cost")] }, topics);
    expect(free).toEqual({ id: "cloud-cost", series: false, freeForm: true });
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
