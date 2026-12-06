import { describe, expect, it } from "vitest";
import DraftNotice from "../../../src/components/page/DraftNotice.astro";
import StoryHeader from "../../../src/components/project/StoryHeader.astro";
import { byName, textOf } from "../html.ts";
import { render } from "../sections/helpers.ts";
import { allLinks } from "./helpers.ts";

const props = {
  title: "Focus Pocus",
  problem: "Managing OmniFocus meant switching apps.",
  status: "experiment",
  themes: ["AI integration", "macOS"],
};

describe("StoryHeader", () => {
  it("has one h1 with the title, the problem line, the status and the themes", async () => {
    const html = await render(StoryHeader, props);
    expect(byName(html, "h1")).toHaveLength(1);
    expect(textOf(html, "h1")).toBe("Focus Pocus");
    expect(byName(html, "p").some((t) => "data-story-problem" in t.attrs)).toBe(true);
    expect(html).toContain("Managing OmniFocus meant switching apps.");
    expect(byName(html, "span").some((t) => t.attrs["data-status"] === "experiment")).toBe(true);
    expect(html).toContain("Experiment");
    expect(byName(html, "ul").some((t) => t.attrs["aria-label"] === "Themes")).toBe(true);
    expect(html).toContain("AI integration");
  });

  describe("the build links (PS2, PS3)", () => {
    const header = (buildLinks: Record<string, unknown>) => render(StoryHeader, { ...props, title: "Focus Pocus", buildLinks });

    it("sit directly under the problem line and before the status and themes", async () => {
      const html = await header(allLinks);
      const at = (marker: string) => html.indexOf(marker);
      expect(at("data-story-problem")).toBeGreaterThan(-1);
      expect(at("data-build-links")).toBeGreaterThan(at("data-story-problem"));
      expect(at("data-story-meta")).toBeGreaterThan(at("data-build-links"));
      // Nothing but the problem line's own closing tag sits between the problem and the links.
      const between = html.slice(html.indexOf("</p>", at("data-story-problem")), html.indexOf("<ul", at("data-story-problem")));
      expect(between.replace(/\s+/g, "")).toBe("</p>");
    });

    it("give each link an accessible name that names the project", async () => {
      const html = await header(allLinks);
      const names = byName(html, "a").map((t) => html.slice(t.index, html.indexOf("</a>", t.index)).replace(/<[^>]+>/g, "").trim());
      expect(names).toEqual(["Open the Focus Pocus live demo", "Focus Pocus stand-in", "Source code for Focus Pocus"]);
    });

    it("draw one list when only some links are set, and none when none is", async () => {
      const one = await header({ source: allLinks.source });
      expect(byName(one, "ul").filter((t) => "data-build-links" in t.attrs)).toHaveLength(1);
      expect(byName(one, "a")).toHaveLength(1);
      const none = await header({});
      expect(byName(none, "ul").filter((t) => "data-build-links" in t.attrs)).toHaveLength(0);
    });
  });

  it("draws no status pill when the status is unknown", async () => {
    const html = await render(StoryHeader, { ...props, status: undefined });
    expect(byName(html, "span").some((t) => "data-status" in t.attrs)).toBe(false);
    expect(byName(html, "ul").some((t) => t.attrs["aria-label"] === "Themes")).toBe(true);
  });

  it("names the h1 for the view transition when given a slug", async () => {
    const html = await render(StoryHeader, { ...props, slug: "focus-pocus" });
    expect(byName(html, "h1")[0]!.attrs["data-title-slug"]).toBe("focus-pocus");
  });

  it("has no contents list, chapter numbers or in-page links, and no link at all when the project has none", async () => {
    const html = await render(StoryHeader, props);
    expect(byName(html, "nav")).toHaveLength(0);
    expect(byName(html, "ol")).toHaveLength(0);
    expect(byName(html, "a")).toHaveLength(0);
    expect(byName(html, "ul").some((t) => "data-build-links" in t.attrs)).toBe(false);
    expect(html).not.toContain("In this story");
    expect(html).not.toContain("data-story-contents");
    expect(html).not.toMatch(/data-chapter|Chapter \d/);
  });

  it("draws a draft's notice with the site's DraftNotice, before the h1 (FR-018, T086)", async () => {
    const html = await render(StoryHeader, { ...props, draft: true });
    const shared = await render(DraftNotice, { message: "This project is not published yet and will change." });
    // The notice is exactly the shared component's markup, with its shared classes.
    expect(html).toContain(shared.trim());
    const notice = byName(html, "p").find((t) => "data-draft-notice" in t.attrs)!;
    expect(notice.attrs.class).toContain("rounded-lg");
    expect(html.indexOf("data-draft-notice")).toBeLessThan(html.indexOf("<h1"));
  });

  it("shows the draft notice only for a draft", async () => {
    expect(await render(StoryHeader, props)).not.toContain("data-draft-notice");
    const html = await render(StoryHeader, { ...props, draft: true });
    expect(byName(html, "p").filter((t) => "data-draft-notice" in t.attrs)).toHaveLength(1);
    expect(html).toContain("Draft");
  });

  describe("the retired note", () => {
    const retired = { ...props, status: "retired" };
    const note = (html: string) => byName(html, "p").filter((t) => "data-retired-note" in t.attrs);
    const lead = "Retired. I no longer use or maintain this project.";
    // The note's text with tags removed (the dev build adds source attributes to every tag).
    const noteText = (html: string) =>
      /<p[^>]*data-retired-note[^>]*>([\s\S]*?)<\/p>/.exec(html)![1]!.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

    it("says only that the project is retired when there is no replacement", async () => {
      const html = await render(StoryHeader, retired);
      expect(note(html)).toHaveLength(1);
      expect(noteText(html)).toBe(lead);
      expect(html).toMatch(/<strong[^>]*>Retired\.<\/strong>/);
      expect(html).not.toContain("replaced by");
      expect(byName(html, "a")).toHaveLength(0);
    });

    it("names a replacement without a link", async () => {
      const html = await render(StoryHeader, { ...retired, replacement: { name: "Metronome" } });
      expect(noteText(html)).toBe(`${lead} It was replaced by Metronome.`);
      expect(byName(html, "a")).toHaveLength(0);
    });

    it("links the replacement's name in the same tab", async () => {
      const html = await render(StoryHeader, { ...retired, replacement: { name: "Metronome", href: "/projects/metronome/" } });
      const links = byName(html, "a");
      expect(links).toHaveLength(1);
      expect(links[0]!.attrs.href).toBe("/projects/metronome/");
      expect(links[0]!.attrs.target).toBeUndefined();
      expect(textOf(html, "a")).toBe("Metronome");
      expect(noteText(html)).toBe(`${lead} It was replaced by Metronome.`);
      expect(links[0]!.attrs.class ?? "").toContain("underline");
    });

    it("has no note on other statuses, even with a replacement", async () => {
      const html = await render(StoryHeader, { ...props, replacement: { name: "Metronome" } });
      expect(note(html)).toHaveLength(0);
    });

    it("puts the draft notice before the header and the note after the meta", async () => {
      const html = await render(StoryHeader, { ...retired, draft: true });
      expect(html.indexOf("data-draft-notice")).toBeLessThan(html.indexOf("data-story-header"));
      expect(html.indexOf("data-story-meta")).toBeLessThan(html.indexOf("data-retired-note"));
      expect(html.indexOf("data-retired-note")).toBeLessThan(html.indexOf("</header>"));
    });

    it("adds no role, aria attribute or script to the pill or the note", async () => {
      const html = await render(StoryHeader, { ...retired, replacement: { name: "Metronome", href: "/projects/metronome/" } });
      expect(byName(html, "script")).toHaveLength(0);
      const tags = [...note(html), ...byName(html, "span").filter((t) => t.attrs["data-status"] === "retired")];
      expect(tags).toHaveLength(2);
      for (const tag of tags) {
        expect(Object.keys(tag.attrs).filter((k) => k === "role" || k.startsWith("aria-"))).toEqual([]);
      }
    });
  });
});
