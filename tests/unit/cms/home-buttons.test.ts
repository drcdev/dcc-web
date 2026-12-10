// chooseHomeButtons(menu): the home card's buttons from the `home-buttons` menu, only
// (page fields to built-ins, stages 1 and 3; FR-001 to FR-007). Layer: unit (pure logic).
import { describe, expect, it } from "vitest";
import { chooseHomeButtons } from "../../../src/lib/cms/home-buttons.ts";

const link = (label: string, href: string) => ({ label, href, external: false });

describe("chooseHomeButtons", () => {
  it("takes two usable links in order", () => {
    expect(chooseHomeButtons([link("A", "/a/"), link("B", "https://example.org/")])).toEqual([
      { label: "A", href: "/a/" },
      { label: "B", href: "https://example.org/" },
    ]);
  });

  it("leaves out an empty or blank label", () => {
    expect(chooseHomeButtons([link("", "/a/"), link("   ", "/b/"), link("C", "/c/")])).toEqual([{ label: "C", href: "/c/" }]);
  });

  it("leaves out an address that is not one slash or https, and the next usable link takes its place", () => {
    const bad = ["//x", "/\\x", "http://x", "mailto:x", "writing/"].map((href) => link("Bad", href));
    expect(chooseHomeButtons([...bad, link("Good", "/good/")])).toEqual([{ label: "Good", href: "/good/" }]);
  });

  it("ignores a third usable link", () => {
    expect(chooseHomeButtons([link("A", "/a/"), link("B", "/b/"), link("C", "/c/")]).map((l) => l.label)).toEqual(["A", "B"]);
  });

  it("returns no buttons when the menu is undefined, empty or has no usable link", () => {
    expect(chooseHomeButtons(undefined)).toEqual([]);
    expect(chooseHomeButtons([])).toEqual([]);
    expect(chooseHomeButtons([link("", "/a/"), link("X", "http://x")])).toEqual([]);
  });
});
