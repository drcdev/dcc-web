// Now (spec 040 US1; contracts/home-sections.md; slice 11 HN1, HN2, HN5, HN6): the home page's dated Now section,
// fed by the reader's view (`NowView`, data-model.md section 2): topics, an optional `updated` day and an optional open-to pair.
import { describe, expect, it } from "vitest";
import Now from "../../../src/components/sections/Now.astro";
import { byName, tags, textOf } from "../html.ts";
import { render } from "./helpers.ts";

const now = {
  updated: "2026-10-01",
  topics: {
    workingOn: "Working text.",
    reading: "Reading text.",
    mbaResearch: "Research text.",
    aiExperiments: "Experiment text.",
  },
  openTo: { sentence: "Open to a chat about fixtures, so", label: "get in touch" },
};

describe("Now", () => {
  it("is a region labelled by its h2 'Now'", async () => {
    const html = await render(Now, { now });
    const section = tags(html).find((t) => t.name === "section");
    expect(byName(html, "h2")).toHaveLength(1);
    expect(byName(html, "h2")[0]?.attrs.id).toBe(section?.attrs["aria-labelledby"]);
    expect(textOf(html, "h2")).toBe("Now");
  });

  it("shows the date as 'Updated <time datetime>'", async () => {
    const html = await render(Now, { now });
    expect(html).toMatch(/Updated\s*<time datetime="2026-10-01"[^>]*>October 1, 2026<\/time>/);
  });

  it("lists the four labels in order, each paired with its text", async () => {
    const html = await render(Now, { now });
    const dts = [...html.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => [m[1]!.trim(), m[2]!.trim()]);
    expect(dts).toEqual([
      ["Working on", "Working text."],
      ["Reading", "Reading text."],
      ["MBA research", "Research text."],
      ["AI experiments", "Experiment text."],
    ]);
    expect(byName(html, "dl")).toHaveLength(1);
  });

  it("draws the open-to line as the sentence, a space, a link to /contact/ with the label and a full stop (HN2)", async () => {
    const html = await render(Now, { now });
    const open = html.slice(html.indexOf("data-now-open-to"));
    const paragraph = /<p[^>]*>([\s\S]*?)<\/p>/.exec(open)![1]!;
    expect(paragraph).toMatch(/^Open to a chat about fixtures, so <a [^>]*href="\/contact\/"[^>]*>get in touch<\/a>\.$/);
  });

  it("leaves out the open-to line when the sentence or the label is empty (HN2)", async () => {
    for (const openTo of [undefined, { sentence: "", label: "get in touch" }, { sentence: "A sentence", label: "" }]) {
      const html = await render(Now, { now: { ...now, openTo } });
      expect(html, JSON.stringify(openTo)).not.toContain("data-now-open-to");
      expect(byName(html, "a")).toHaveLength(0);
    }
  });

  it("draws no Updated line when the date is unreadable and still draws the topics (HN5)", async () => {
    const undated = { topics: now.topics, openTo: now.openTo };
    const html = await render(Now, { now: undated });
    expect(html).not.toContain("data-now-updated");
    expect(html).not.toContain("Updated");
    expect(byName(html, "dd")).toHaveLength(4);
  });

  it("draws topic text as plain text, never as markup (HN6)", async () => {
    const html = await render(Now, { now: { ...now, topics: { ...now.topics, reading: "A *book* with <b>tags</b>." } } });
    expect(html).toContain("A *book* with &lt;b&gt;tags&lt;/b&gt;.");
    expect(html).not.toContain("<b>");
  });

  it("draws no section when there is no Now entry (HN1)", async () => {
    const html = await render(Now, { now: null });
    expect(html.trim()).toBe("");
  });

  it("ships no script", async () => {
    expect(await render(Now, { now })).not.toContain("<script");
  });
});
