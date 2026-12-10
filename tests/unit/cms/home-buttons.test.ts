// chooseHomeButtons(menu, fallback): the home card's buttons from the `home-buttons` menu, else the old intro
// fields (page fields to built-ins, stage 1; FR-001 to FR-007). Layer: unit (pure logic).
import { describe, expect, it } from "vitest";
import { chooseHomeButtons } from "../../../src/lib/cms/home-buttons.ts";

const link = (label: string, href: string) => ({ label, href, external: false });
const fallback = [
  { label: "Read the writing", href: "/writing/" },
  { label: "Get in touch", href: "/contact/" },
];

describe("chooseHomeButtons", () => {
  it("takes two usable links in order", () => {
    expect(chooseHomeButtons([link("A", "/a/"), link("B", "https://example.org/")], fallback)).toEqual([
      { label: "A", href: "/a/" },
      { label: "B", href: "https://example.org/" },
    ]);
  });

  it("leaves out an empty or blank label", () => {
    expect(chooseHomeButtons([link("", "/a/"), link("   ", "/b/"), link("C", "/c/")], fallback)).toEqual([{ label: "C", href: "/c/" }]);
  });

  it("leaves out an address that is not one slash or https, and the next usable link takes its place", () => {
    const bad = ["//x", "/\\x", "http://x", "mailto:x", "writing/"].map((href) => link("Bad", href));
    expect(chooseHomeButtons([...bad, link("Good", "/good/")], fallback)).toEqual([{ label: "Good", href: "/good/" }]);
  });

  it("ignores a third usable link", () => {
    expect(chooseHomeButtons([link("A", "/a/"), link("B", "/b/"), link("C", "/c/")], fallback).map((l) => l.label)).toEqual(["A", "B"]);
  });

  it("returns the fallback unchanged when the menu is undefined, empty or has no usable link", () => {
    expect(chooseHomeButtons(undefined, fallback)).toBe(fallback);
    expect(chooseHomeButtons([], fallback)).toBe(fallback);
    expect(chooseHomeButtons([link("", "/a/"), link("X", "http://x")], fallback)).toBe(fallback);
    expect(chooseHomeButtons(undefined, [])).toEqual([]);
  });
});
