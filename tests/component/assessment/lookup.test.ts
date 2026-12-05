// Component-layer test for the A4 lookup the self-assessment block uses (a unit of build-time wiring:
// no browser, no build).
import { describe, expect, it } from "vitest";
import { findAssessment } from "../../../src/content/collections/assessment-rules.ts";
import { sampleAssessment } from "../../helpers/assessment.ts";
import { render } from "../sections/helpers.ts";
import SelfAssessment from "../../../src/components/assessment/SelfAssessment.astro";

const FILE = "src/pages/interactive/wayfinder.astro";
const known = { sample: sampleAssessment() };

describe("assessment lookup (A4)", () => {
  it("returns the assessment", () => {
    expect(findAssessment(FILE, "sample", known)).toBe(known.sample);
  });

  it("A4: names the file, the assessment id and the known ids", () => {
    const run = () => findAssessment(FILE, "nope", known);
    expect(run).toThrow(FILE);
    expect(run).toThrow('assessment="nope"');
    expect(run).toThrow("sample");
  });

  it("A4: the block given an unknown assessment through its props fails with that message", async () => {
    // With no `data` prop the component reads the collection; an unknown id there raises A4.
    await expect(render(SelfAssessment, { assessment: "nope" }, undefined, { pageFile: FILE })).rejects.toThrow('assessment="nope"');
  });
});
