// The self-assessment as a data module (slice 11, FR-014 to FR-017; data-model.md section 4): the one
// definition is valid, each rule the YAML schema enforced is still a check, and the statement-set version
// that old result links carry has not moved. Layer: unit.
import { describe, expect, it } from "vitest";
import { wayfinder } from "../../../src/data/assessments/wayfinder.ts";
import { checkAssessment } from "../../../src/lib/assessment/types.ts";
import { statementSetVersion } from "../../../src/lib/assessment/version.ts";
import { sampleAssessment } from "../../helpers/assessment.ts";

/** A copy of the sample with one change, as the loose value `checkAssessment` takes. */
function broken(change: (copy: ReturnType<typeof sampleAssessment>) => void): unknown {
  const copy = sampleAssessment();
  change(copy);
  return copy;
}

describe("the wayfinder definition", () => {
  it("passes checkAssessment with no problem (SA1)", () => {
    expect(checkAssessment(wayfinder)).toEqual([]);
  });

  it("keeps the statement-set version old result links carry (SA2)", () => {
    expect(statementSetVersion(wayfinder.shifts)).toBe("ec56a808");
  });

  it("has five shifts of three statements each, and a five-label scale from Rarely to Almost always", () => {
    expect(wayfinder.shifts).toHaveLength(5);
    for (const shift of wayfinder.shifts) expect(shift.statements).toHaveLength(3);
    expect(wayfinder.scale[0]).toBe("Rarely");
    expect(wayfinder.scale[4]).toBe("Almost always");
  });
});

describe("checkAssessment", () => {
  it("accepts the valid sample", () => {
    expect(checkAssessment(sampleAssessment())).toEqual([]);
  });

  // Each case names the field the message must mention, so a message says which rule broke.
  const cases: Array<[string, (copy: ReturnType<typeof sampleAssessment>) => void, RegExp]> = [
    ["empty title", (c) => (c.title = "   "), /title/i],
    ["empty intro", (c) => (c.intro = ""), /intro/i],
    ["empty statement", (c) => (c.shifts[1]!.statements[2] = " "), /statement/i],
    ["empty practical application", (c) => (c.shifts[0]!.practicalApplication = ""), /practical/i],
    ["upper-case shift id", (c) => (c.shifts[2]!.id = "Charlie"), /\bid\b/i],
    ["shift id with a space", (c) => (c.shifts[2]!.id = "two words"), /\bid\b/i],
    ["duplicate shift id", (c) => (c.shifts[3]!.id = c.shifts[0]!.id), /(duplicate|share|unique|same).*id|id.*(duplicate|share|unique|same)/i],
    ["post that is not a writing address", (c) => ((c as { post: string }).post = "https://example.test/x/"), /post/i],
    ["post with an upper-case slug", (c) => ((c as { post: string }).post = "/writing/Sample/"), /post/i],
    ["four scale labels", (c) => ((c as { scale: string[] }).scale = ["Rarely", "Sometimes", "Often", "Almost always"]), /scale/i],
    ["six scale labels", (c) => ((c as { scale: string[] }).scale = ["Rarely", "a", "b", "c", "d", "Almost always"]), /scale/i],
    ["wrong first scale label", (c) => (c.scale[0] = "Never"), /scale.*(first|rarely)|rarely/i],
    ["wrong last scale label", (c) => (c.scale[4] = "Always"), /scale.*(last|almost always)|almost always/i],
    ["repeated scale label", (c) => (c.scale[2] = c.scale[1]!), /scale.*(different|repeat|unique)|(different|repeat|unique).*scale/i],
    ["four shifts", (c) => ((c as { shifts: unknown[] }).shifts = c.shifts.slice(0, 4)), /shifts/i],
    ["six shifts", (c) => ((c as { shifts: unknown[] }).shifts = [...c.shifts, c.shifts[0]]), /shifts/i],
    ["two statements in a shift", (c) => ((c.shifts[0] as { statements: string[] }).statements = ["a", "b"]), /statements/i],
    ["four statements in a shift", (c) => ((c.shifts[0] as { statements: string[] }).statements = ["a", "b", "c", "d"]), /statements/i],
    ["an unknown key", (c) => ((c as Record<string, unknown>).extra = "x"), /extra|unknown|unrecognized/i],
    ["an unknown key inside a shift", (c) => ((c.shifts[0] as Record<string, unknown>).anchor = "x"), /anchor|unknown|unrecognized/i],
  ];

  it.each(cases)("reports a message naming the rule for %s", (_name, change, rule) => {
    const problems = checkAssessment(broken(change));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.some((message) => rule.test(message)), problems.join(" | ")).toBe(true);
  });

  it.each([null, undefined, "text", 3, []])("reports a problem for %j, and never throws", (value) => {
    expect(checkAssessment(value).length).toBeGreaterThan(0);
  });
});
