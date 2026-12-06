// Slice 10 (T018; contracts/project-rendering.md PS3): the build links take their links as props, not from
// `Astro.locals.project`. A demo wins over the stand-in; nothing is drawn when no link is set.
import { describe, expect, it } from "vitest";
import BuildLinks from "../../../src/components/project/BuildLinks.astro";
import { byName, textOf } from "../html.ts";
import { render } from "../sections/helpers.ts";

const base = { title: "Focus Pocus" };
const flat = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe("BuildLinks", () => {
  it("draws nothing when the project has no link", async () => {
    const html = await render(BuildLinks, base);
    expect(byName(html, "ul")).toHaveLength(0);
    expect(byName(html, "a")).toHaveLength(0);
  });

  it("is one list marked for the story styles, with plain same-tab links", async () => {
    const html = await render(BuildLinks, { ...base, source: "https://github.com/example/focus-pocus" });
    const lists = byName(html, "ul").filter((t) => "data-build-links" in t.attrs);
    expect(lists).toHaveLength(1);
    const [a] = byName(html, "a");
    expect(a!.attrs.href).toBe("https://github.com/example/focus-pocus");
    expect(a!.attrs.target).toBeUndefined();
    expect(byName(html, "iframe")).toHaveLength(0);
  });

  it("names the demo by its title, or by the project's title when it has none", async () => {
    const titled = await render(BuildLinks, { ...base, demo: { href: "https://demo.example.test/x", title: "Focus Pocus live" } });
    expect(textOf(titled, "a")).toBe("Open the Focus Pocus live demo");
    const plain = await render(BuildLinks, { ...base, demo: { href: "https://demo.example.test/x" } });
    expect(textOf(plain, "a")).toBe("Open the Focus Pocus demo");
  });

  it("names a stand-in by its label, or by the project's title on drc.dev, and says it is not a live demo", async () => {
    const labelled = await render(BuildLinks, { ...base, standIn: { href: "https://example.test/x", label: "Focus Pocus stand-in" } });
    expect(textOf(labelled, "a")).toBe("Focus Pocus stand-in");
    expect(flat(labelled)).toContain("This is not a live demo.");
    expect(byName(labelled, "span").some((t) => "data-demo-note" in t.attrs)).toBe(true);
    const plain = await render(BuildLinks, { ...base, standIn: { href: "https://example.test/x" } });
    expect(textOf(plain, "a")).toBe("Focus Pocus on drc.dev");
  });

  it("names the source link after the project", async () => {
    const html = await render(BuildLinks, { ...base, source: "https://github.com/example/focus-pocus" });
    expect(textOf(html, "a")).toBe("Source code for Focus Pocus");
  });

  it("lists the demo before the source, and a demo hides nothing the caller passes (the reader already dropped the stand-in)", async () => {
    const html = await render(BuildLinks, {
      ...base,
      demo: { href: "https://demo.example.test/x" },
      source: "https://github.com/example/focus-pocus",
    });
    expect(byName(html, "a").map((t) => t.attrs.href)).toEqual(["https://demo.example.test/x", "https://github.com/example/focus-pocus"]);
    expect(flat(html)).not.toContain("This is not a live demo.");
  });

  it("needs no project in the request's locals", async () => {
    await expect(render(BuildLinks, { ...base, source: "https://github.com/example/focus-pocus" }, undefined, {})).resolves.toContain("data-build-links");
  });
});
