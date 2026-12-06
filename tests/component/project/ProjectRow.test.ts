import { describe, expect, it } from "vitest";
import ProjectRow from "../../../src/components/project/ProjectRow.astro";
import { byName, focusable, textOf } from "../html.ts";
import { render } from "../sections/helpers.ts";
import { listImage, themes } from "./helpers.ts";

const props = {
  slug: "focus-pocus",
  title: "Focus Pocus",
  problem: "Managing OmniFocus meant switching apps.",
  status: "experiment",
  themes,
  listImage: { ...listImage("focus-pocus"), alt: "Claude Desktop answering a question" },
  draft: false,
};

describe("ProjectRow", () => {
  it("is a list item with a text part and a visual part (two-column hooks)", async () => {
    const html = await render(ProjectRow, props);
    const [li] = byName(html, "li").filter((t) => "data-project" in t.attrs);
    expect(li!.attrs["data-project"]).toBe("focus-pocus");
    expect(li!.attrs["data-themes"]).toBe("ai-integration|macos");
    expect(li!.attrs["data-themes"]).toBe(themes.map((t) => t.key).join("|"));
    expect(byName(html, "div").filter((t) => "data-project-text" in t.attrs)).toHaveLength(1);
    expect(byName(html, "div").filter((t) => "data-project-visual" in t.attrs)).toHaveLength(1);
    expect(html.indexOf("data-project-text")).toBeLessThan(html.indexOf("data-project-visual"));
  });

  it("exposes one link to assistive technology and keyboard, named by the title", async () => {
    const html = await render(ProjectRow, props);
    const reachable = focusable(html);
    expect(reachable).toHaveLength(1);
    expect(reachable[0]!.attrs.href).toBe("/projects/focus-pocus/");
    expect(byName(html, "a").filter((t) => t.attrs["aria-hidden"] !== "true")).toHaveLength(1);
    expect(textOf(html, "a")).toBe("Focus Pocus");
    expect(textOf(html, "h2")).toBe("Focus Pocus");
  });

  it("the visual is a hidden link to the same story", async () => {
    const html = await render(ProjectRow, props);
    const links = byName(html, "a");
    expect(links).toHaveLength(2);
    const hidden = links[1]!;
    expect(hidden.attrs.href).toBe(links[0]!.attrs.href);
    expect(hidden.attrs["aria-hidden"]).toBe("true");
    expect(hidden.attrs.tabindex).toBe("-1");
    const between = html.slice(hidden.index, html.indexOf("</a>", hidden.index));
    expect(between).toContain("<img");
  });

  it("shows the problem, the status as text and the themes", async () => {
    const html = await render(ProjectRow, props);
    expect(byName(html, "p").some((t) => "data-project-problem" in t.attrs)).toBe(true);
    expect(html).toContain("Managing OmniFocus meant switching apps.");
    expect(byName(html, "span").find((t) => t.attrs["data-status"])!.attrs["data-status"]).toBe("experiment");
    expect(html).toContain("Experiment");
    expect(byName(html, "ul").find((t) => t.attrs["aria-label"] === "Themes")).toBeDefined();
    expect(html).toContain("AI integration");
  });

  it("keeps the visual's description as screen-reader-only text", async () => {
    const html = await render(ProjectRow, props);
    const [img] = byName(html, "img");
    expect(img!.attrs.alt).toBe("");
    const container = html.slice(html.indexOf("data-project-visual"));
    const span = byName(container, "span").find((t) => t.attrs.class?.split(/\s+/).includes("sr-only"));
    expect(span).toBeDefined();
    expect(container.slice(span!.index, container.indexOf("</span>", span!.index))).toContain(
      "Claude Desktop answering a question",
    );
    expect(span!.index).toBeLessThan(container.indexOf("<a "));
  });

  it("keys the filter on each theme's slug, not on a key worked out from its label", async () => {
    const html = await render(ProjectRow, { ...props, themes: [{ key: "ai", label: "AI integration" }, { key: "mac", label: "macOS" }] });
    expect(byName(html, "li").find((t) => "data-project" in t.attrs)!.attrs["data-themes"]).toBe("ai|mac");
    expect(html).toContain("AI integration");
  });

  it("asks the image path for 480 and 800 px candidates at the row's sizes, and loads lazily by default (PI1)", async () => {
    const [img] = byName(await render(ProjectRow, props), "img");
    expect((img!.attrs.srcset ?? "").split(",").map((c) => c.trim().split(/\s+/)[1])).toEqual(["480w", "800w"]);
    expect(img!.attrs.sizes).toBe("(min-width: 64rem) 32rem, 100vw");
    expect(img!.attrs.loading).toBe("lazy");
    // The image endpoint carries the media address url-encoded in its `href`.
    expect(decodeURIComponent(img!.attrs.src ?? "")).toContain("/_emdash/api/media/file/focus-pocus.png");
  });

  it("loads the first row's picture eagerly (PI1)", async () => {
    const [img] = byName(await render(ProjectRow, { ...props, eager: true }), "img");
    expect(img!.attrs.loading).toBe("eager");
  });

  it("is drawn without a picture when the project has none, with its one link still reachable (PI4)", async () => {
    const html = await render(ProjectRow, { ...props, listImage: undefined });
    expect(byName(html, "img")).toHaveLength(0);
    expect(html).not.toContain("sr-only");
    expect(focusable(html)).toHaveLength(1);
    expect(textOf(html, "h2")).toBe("Focus Pocus");
  });

  it("draws no status pill when the status is unknown", async () => {
    const html = await render(ProjectRow, { ...props, status: undefined });
    expect(byName(html, "span").some((t) => "data-status" in t.attrs)).toBe(false);
  });

  it("carries the view-transition name project-<slug> on the title", async () => {
    const html = await render(ProjectRow, props);
    const [h2] = byName(html, "h2");
    expect(h2!.attrs["data-title-slug"]).toBe("focus-pocus");
    expect(html).not.toMatch(/data-astro-transition-scope/);
  });

  it("marks a draft in text, and only a draft", async () => {
    const draft = await render(ProjectRow, { ...props, draft: true });
    expect(byName(draft, "p").filter((t) => "data-draft-mark" in t.attrs)).toHaveLength(1);
    expect(draft).toContain("Draft");
    const published = await render(ProjectRow, props);
    expect(published).not.toContain("data-draft-mark");
  });

  it("shows the Retired pill for a retired project and changes nothing else", async () => {
    const html = await render(ProjectRow, { ...props, status: "retired" });
    expect(byName(html, "span").some((t) => t.attrs["data-status"] === "retired")).toBe(true);
    expect(html).toContain("Retired");
    expect(byName(html, "li").find((t) => "data-project" in t.attrs)!.attrs["data-themes"]).toBe("ai-integration|macos");
    expect(focusable(html)).toHaveLength(1);
    expect(byName(html, "a").filter((t) => t.attrs["aria-hidden"] !== "true")).toHaveLength(1);
    expect(focusable(html)[0]!.attrs.href).toBe("/projects/focus-pocus/");
  });
});
