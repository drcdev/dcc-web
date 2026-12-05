// The ids the assessment block draws itself with (slice 8: the block now writes its own heading, so the
// id no longer has to equal a Markdown heading's id). They must be valid, stable and distinct, because the
// section's aria-labelledby and the in-page link to its content name them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assessmentContentId, headingId } from "../../../src/lib/assessment/lookup.ts";

const realTitle = /^title:\s*(.+)$/m
  .exec(readFileSync(new URL("../../../src/content/assessments/wayfinder.yaml", import.meta.url), "utf-8"))?.[1]
  ?.trim()
  .replace(/^(["'])(.*)\1$/, "$2");

describe("headingId", () => {
  it("reads the real data file's title", () => expect(realTitle).toBeTruthy());

  it.each([realTitle ?? "", "What is next?", "Step #1: begin", "Don's  map", "It\u2019s \u201cquoted\u201d here", "Many    spaces   inside"])(
    "makes an id with no space, upper case or punctuation for %j",
    (title) => {
      const id = headingId(title);
      expect(id).toMatch(/^[\p{L}\p{N}\p{M}_-]+$/u);
      expect(id).toBe(id.toLowerCase());
      expect(headingId(title)).toBe(id);
    },
  );

  it("gives the content its own id, different from the heading's", () => {
    expect(assessmentContentId("Where do you sit?")).toBe("where-do-you-sit-content");
    expect(assessmentContentId("Where do you sit?")).not.toBe(headingId("Where do you sit?"));
  });
});
