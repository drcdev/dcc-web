// Unit tests for the assessment collection schema (contracts/assessment-data.md rows A1 to A3; slice 8
// FR-019a: a required `post` address, no shift anchors).
import { describe, expect, it } from "vitest";
import { assessmentSchema } from "../../../../src/content/collections/assessment-rules.ts";
import { sampleAssessment } from "../../../helpers/assessment.ts";

const parse = (value: unknown) => assessmentSchema.safeParse(value);
const messages = (value: unknown) => {
  const result = parse(value);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
};

describe("assessment schema", () => {
  it("accepts a complete assessment", () => {
    expect(parse(sampleAssessment()).success).toBe(true);
  });

  it.each(["title", "intro", "post"])("A1: rejects a missing %s", (field) => {
    const data: Record<string, unknown> = { ...sampleAssessment() };
    delete data[field];
    expect(parse(data).success).toBe(false);
  });

  it("A1: rejects an empty text field and names its path", () => {
    const data = sampleAssessment();
    data.shifts[2]!.from = "  ";
    expect(messages(data).join("\n")).toContain("shifts.2.from");
  });

  it("A1: rejects an unknown key at any level", () => {
    expect(parse({ ...sampleAssessment(), extra: 1 }).success).toBe(false);
    const data = sampleAssessment();
    (data.shifts[0] as Record<string, unknown>).colour = "red";
    expect(parse(data).success).toBe(false);
  });

  it("A1: rejects other than five shifts or three statements", () => {
    const four = sampleAssessment();
    four.shifts.pop();
    expect(parse(four).success).toBe(false);
    const two = sampleAssessment();
    two.shifts[1]!.statements.pop();
    expect(messages(two).join("\n")).toContain("shifts.1.statements");
    const four2 = sampleAssessment();
    four2.shifts[1]!.statements.push("Another.");
    expect(parse(four2).success).toBe(false);
  });

  it("A1: rejects a scale that is not five labels", () => {
    const data = sampleAssessment();
    (data as { scale: string[] }).scale = ["Rarely", "Sometimes", "Almost always"];
    expect(parse(data).success).toBe(false);
  });

  it("A1: rejects a scale with two equal labels, with a message on scale", () => {
    const data = sampleAssessment();
    data.scale = ["Rarely", "Sometimes", "Sometimes", "Usually", "Almost always"];
    const found = messages(data);
    expect(found.some((m) => m.startsWith("scale:") && m.includes("different"))).toBe(true);
  });

  it("A2: rejects a repeated shift id, naming the value", () => {
    const id = sampleAssessment();
    id.shifts[3]!.id = id.shifts[0]!.id;
    expect(messages(id).join("\n")).toContain(id.shifts[0]!.id);
  });

  it.each(["/writing/a-post/", "/writing/a-longer-post-address-with-many-words-1/"])(
    "accepts the post address %s",
    (post) => {
      expect(parse({ ...sampleAssessment(), post }).success).toBe(true);
    },
  );

  it.each(["", "a-post", "/writing/a-post", "/writing/A-Post/", "/blog/a-post/", "/writing/a-post/?x=1", "/writing/a/b/", "https://www.doncoleman.ca/writing/a-post/"])(
    "FR-019a: rejects the post address %j (it must be /writing/<slug>/)",
    (post) => {
      expect(messages({ ...sampleAssessment(), post }).join("\n")).toContain("post:");
    },
  );

  it("FR-019a: a shift anchor is no longer a field, because the post's headings have no jump targets", () => {
    const data = sampleAssessment();
    (data.shifts[0] as Record<string, unknown>).anchor = "mindset-shift-1";
    expect(parse(data).success).toBe(false);
  });

  it("A3: rejects a scale that does not start with Rarely and end with Almost always", () => {
    const first = sampleAssessment();
    first.scale[0] = "Never";
    expect(messages(first).join("\n")).toContain("scale");
    const last = sampleAssessment();
    last.scale[4] = "Always";
    expect(messages(last).join("\n")).toContain("scale");
  });

  it("rejects a shift id that is not a lower-case slug", () => {
    const data = sampleAssessment();
    data.shifts[0]!.id = "Not A Slug";
    expect(parse(data).success).toBe(false);
  });
});
