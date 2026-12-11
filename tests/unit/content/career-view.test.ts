// The career timeline view helper, on entry inputs (slice 11, FR-007 to FR-009; data-model.md section 3). Neutral names only.
import { describe, expect, it } from "vitest";
import { buildTimeline, formatMonth, formatPeriod } from "../../../src/lib/content/career-view.ts";

/** A career step as the reader hands it over: the slug as `id`, the stored fields (snake case) beside it, related posts already resolved. */
interface StepInput {
  id: string;
  role: string;
  organization: string;
  start: string;
  end: string;
  scope?: string;
  decision?: string;
  changed?: string;
  wish?: string;
  next_move?: string;
  achievements?: Array<{ item: string }>;
  leadership?: Array<{ item: string }>;
  awards?: Array<{ name: string; year: number; link?: string }>;
  volunteer?: boolean;
  posts?: Array<{ title: string; href: string }>;
}

const step = (id: string, start: string, end: string, extra: Partial<StepInput> = {}): StepInput => ({
  id,
  role: `Role ${id}`,
  organization: "Org",
  start,
  end,
  scope: "Scope text.",
  ...extra,
});

// The new input is an entry; the cast stays until the view takes entries (T024).
const build = (steps: StepInput[]) => buildTimeline(steps as never);

describe("formatPeriod", () => {
  it("writes month and year with an en dash", () => {
    expect(formatPeriod("2014-10", "2016-09")).toBe("Oct 2014 – Sep 2016");
  });
  it("ends a running period with the word present", () => {
    expect(formatPeriod("2026-06", "present")).toBe("Jun 2026 – present");
  });
  it("formats a single month", () => {
    expect(formatMonth("2022-01")).toBe("Jan 2022");
  });
});

describe("buildTimeline", () => {
  it("puts the newest step first and draws the scope part only (HC1)", () => {
    const timeline = build([step("a", "2010-01", "2012-01", { wish: "W", decision: "D", changed: "C", next_move: "N" }), step("b", "2020-01", "present")]);
    expect(timeline.steps.map((s) => s.id)).toEqual(["b", "a"]);
    expect(timeline.steps[1]!.parts).toEqual([{ label: "Scope", text: "Scope text." }]);
    expect(timeline.steps[0]!.parts.map((p) => p.label)).toEqual(["Scope"]);
    expect(timeline.steps[0]!.period).toBe("Jan 2020 – present");
  });

  it("draws no reflection on any step, newest or not, even when the data holds all four (FR-004)", () => {
    const all = { decision: "D.", changed: "C.", wish: "W.", next_move: "N." };
    const timeline = build([step("old", "2010-01", "2012-01", all), step("new", "2024-02", "2025-11", all)]);
    for (const s of timeline.steps) expect(s.parts.map((p) => p.label)).toEqual(["Scope"]);
    expect(JSON.stringify(timeline)).not.toMatch(/"(D|C|W|N)\."/);
  });

  it("orders by start month, newest first, with ties by entry id (HC1, lost rule 21)", () => {
    const timeline = build([step("a", "2015-06", "2016-01"), step("c", "2015-06", "2016-01"), step("b", "2021-02", "present"), step("d", "2009-12", "2010-01")]);
    expect(timeline.steps.map((s) => s.id)).toEqual(["b", "c", "a", "d"]);
  });

  it("draws the newest step's end as written (HC2)", () => {
    const timeline = build([step("old", "2010-01", "2012-01"), step("new", "2024-02", "2025-11")]);
    expect(timeline.steps[0]!.period).toBe("Feb 2024 – Nov 2025");
  });

  it("draws an end before the start as written, and items over 200 characters whole (rules 21, 22)", () => {
    const long = "x".repeat(250);
    const timeline = build([step("a", "2020-05", "2019-01", { achievements: [{ item: long }], awards: [{ name: long, year: 2020 }] })]);
    expect(timeline.steps[0]!.period).toBe("May 2020 – Jan 2019");
    expect(timeline.steps[0]!.achievements).toEqual([long]);
    expect(timeline.steps[0]!.awards[0]!.name).toBe(long);
  });

  it("leaves out a step whose start is not a year and month", () => {
    const timeline = build([step("a", "2010-01", "2012-01"), step("bad", "2010", "2012-01"), step("worse", "soon", "present")]);
    expect(timeline.steps.map((s) => s.id)).toEqual(["a"]);
  });

  it("takes the list items from the repeater rows and draws each on one line", () => {
    const timeline = build([
      step("a", "2010-01", "2012-01", { achievements: [{ item: "Did\na thing" }], leadership: [{ item: "Led\n  it" }], scope: "Two\nlines" }),
    ]);
    expect(timeline.steps[0]!.achievements).toEqual(["Did a thing"]);
    expect(timeline.steps[0]!.leadership).toEqual(["Led it"]);
    expect(timeline.steps[0]!.parts[0]!.text).toBe("Two lines");
  });

  it("keeps an award link only when it starts with https:// and names it `href` (HC4, rule 23)", () => {
    const timeline = build([
      step("a", "2010-01", "2012-01", {
        awards: [
          { name: "Secure", year: 2011, link: "https://example.test/a" },
          { name: "Plain", year: 2011, link: "http://example.test/b" },
          { name: "Relative", year: 2011, link: "/a" },
          { name: "None", year: 2011 },
        ],
      }),
    ]);
    const awards = timeline.steps[0]!.awards;
    expect(awards.map((a) => [a.name, a.href])).toEqual([
      ["Secure", "https://example.test/a"],
      ["Plain", undefined],
      ["Relative", undefined],
      ["None", undefined],
    ]);
  });

  it("lists the used categories in the fixed order, never achievements (HC5)", () => {
    const timeline = build([
      step("a", "2010-01", "2012-01", { awards: [{ name: "A", year: 2011 }], volunteer: true }),
      step("b", "2020-01", "present", { achievements: [{ item: "x" }], leadership: [{ item: "y" }] }),
    ]);
    expect(timeline.categories).toEqual(["leadership", "awards", "volunteer"]);
    expect(build([step("b", "2020-01", "present", { achievements: [{ item: "x" }] })]).categories).toEqual([]);
  });

  it("carries the volunteer flag, false when left out, and offers Volunteer only when a step sets it", () => {
    const timeline = build([step("a", "2010-01", "2012-01", { volunteer: true }), step("b", "2020-01", "present", { volunteer: false })]);
    expect(timeline.steps.map((s) => [s.id, s.volunteer])).toEqual([
      ["b", false],
      ["a", true],
    ]);
    expect(timeline.categories).toEqual(["volunteer"]);
    const none = build([step("a", "2010-01", "2012-01"), step("b", "2020-01", "present")]);
    expect(none.steps.every((s) => s.volunteer === false)).toBe(true);
    expect(none.categories).toEqual([]);
  });

  it("is empty with no steps", () => {
    expect(build([])).toEqual({ steps: [], categories: [] });
  });

  it("carries a step's related posts, already resolved, with each title on one line (HC3)", () => {
    const timeline = build([
      step("old", "2010-01", "2012-01", { posts: [{ title: "A live\npost", href: "/writing/live/" }] }),
      step("now", "2020-01", "present"),
    ]);
    expect(timeline.steps[1]!.posts).toEqual([{ title: "A live post", href: "/writing/live/" }]);
    expect(timeline.steps[0]!.posts).toEqual([]);
  });
});
