// Unit tests for the post check A10 (contracts/assessment-data.md). The From and To line check (A9) and the
// block heading check (A11) are gone: they compared a post's headings with each shift's `anchor`, and
// the anchors went with the per-mindset links (slice 8, FR-019a).
import { describe, expect, it } from "vitest";
import { assessmentsNamedIn, checkNoMovedText } from "../../../../src/content/collections/assessment-rules.ts";
import { sampleAssessment } from "../../../helpers/assessment.ts";

const FILE = "src/content/posts/example.mdx";
const assessment = sampleAssessment();

describe("A10 checkNoMovedText", () => {
  it("accepts a body that holds none of the moved texts", () => {
    expect(() => checkNoMovedText({ file: FILE, body: "Plain prose.", assessment })).not.toThrow();
  });

  it("rejects a practical application still in the prose, naming the post and the field", () => {
    const shift = assessment.shifts[3]!;
    const run = () => checkNoMovedText({ file: FILE, body: `Text.\n\n**Practical Application**: ${shift.practicalApplication}\n`, assessment });
    expect(run).toThrow(FILE);
    expect(run).toThrow("practicalApplication");
    expect(run).toThrow(shift.name);
  });
});

describe("assessmentsNamedIn", () => {
  it("lists the assessment ids used by any component, and those with a block", () => {
    const body =
      'Text.\n\n<PracticalApplication assessment="one" shift="a" />\n\n<SelfAssessment assessment="one" />\n\n<SelfAssessment assessment="two" />\n\n<PracticalApplication assessment="three" shift="a" />';
    const named = assessmentsNamedIn(body);
    expect([...named.used].sort()).toEqual(["one", "three", "two"]);
    expect([...named.withBlock].sort()).toEqual(["one", "two"]);
  });

  it("finds nothing in a plain post", () => {
    expect(assessmentsNamedIn("Plain prose.")).toEqual({ used: [], withBlock: [] });
  });
});
