// Unit tests for the assessment page's pre-paint script, src/scripts/assessment-link-init.js (slice 8 FR-019;
// specs/037 FR-018a). It runs where the block starts, before the block is parsed, and marks the page only when the
// address holds a result link, so the block can keep the footer below the window until the earlier result is drawn.
// The script is run in a fresh V8 context with a stubbed document and location, as the browser runs the inline
// <script>. Whether that stops the layout shift is a browser question (tests/e2e/self-assessment.spec.ts).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const source = readFileSync(fileURLToPath(new URL("../../../src/scripts/assessment-link-init.js", import.meta.url)), "utf-8");

function classesAfter(hash: string): string[] {
  const classes = new Set(["dark", "js"]);
  const classList = { add: (...names: string[]) => names.forEach((name) => classes.add(name)) };
  runInNewContext(source, { document: { documentElement: { classList } }, location: { hash } });
  return [...classes];
}

describe("assessment-link-init.js", () => {
  it("marks the page for a result link, readable or not, since both open the block", () => {
    expect(classesAfter("#result=0123abcd.20260901.6-9-12-7-15")).toContain("assessment-link");
    expect(classesAfter("#result=nonsense")).toContain("assessment-link");
  });

  it("leaves the page alone without a result link", () => {
    for (const hash of ["", "#", "#main", "#statement-0-0", "#results=1", "#xresult=1"]) {
      expect(classesAfter(hash), hash).toEqual(["dark", "js"]);
    }
  });
});
