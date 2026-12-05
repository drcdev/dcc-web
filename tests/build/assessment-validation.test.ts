// Wiring runs for the assessment data files (contracts/assessment-data.md rows A1 to A3; specs/037). The
// rules are unit-tested (tests/unit/content/collections/assessment-schema.test.ts); these runs prove that
// Astro runs the schema and the file-format check on a real file and that the message reaches the output
// naming the file. `sync` covers the call site in src/content.config.ts. Each run holds one broken file,
// because a sync stops at the first error. The fixture assessment is `sample`.
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureSite, type FixtureSiteResult } from "./fixture-site.ts";

let result: FixtureSiteResult | undefined;
afterEach(() => result?.cleanup());

const sample = "valid/sample.yaml";

describe("assessment data files (sync)", () => {
  it("A1: the collection schema is wired and Astro names the data file and the field", async () => {
    result = await buildFixtureSite([], {
      mode: "sync",
      assessments: [sample, { from: "broken/a01-short-scale.yaml", to: "bad-scale.yaml" }],
    });
    expect(result.ok, "the sync should fail").toBe(false);
    expect(result.message).toContain("bad-scale");
    expect(result.message).toContain("scale");
  });

  it("a .yml assessment fails, naming the file and saying to rename it to .yaml", async () => {
    result = await buildFixtureSite([], { mode: "sync", assessments: [{ from: sample, to: "sample.yml" }] });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("sample.yml");
    expect(result.message).toContain("rename it to .yaml");
  });
});
