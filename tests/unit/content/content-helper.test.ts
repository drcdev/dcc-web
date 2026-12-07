// The shared content helper (tests/helpers/content.ts) reads src/content/** for the tests, so no
// test needs to name real content. Unit layer: it reads files and builds nothing. Each assertion
// compares the helper with the files themselves, never with today's copy. Pages, posts and projects
// are in EmDash (slice 9, FR-026), so the helper no longer reads them.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { careerSteps, currentCareerStep, now, readingPaths } from "../../helpers/content.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const yamlIn = (dir: string) => readdirSync(join(root, dir)).filter((name) => /\.ya?ml$/.test(name)).sort();

describe("the career steps and reading paths", () => {
  it("hold every YAML file exactly once, in file-name order", () => {
    expect(careerSteps.map((step) => `${step.id}.yaml`)).toEqual(yamlIn("src/content/career"));
    expect(readingPaths.map((path) => `${path.id}.yaml`)).toEqual(yamlIn("src/content/reading-paths"));
  });

  it("name the current role as the step with the latest start", () => {
    const latest = [...careerSteps].map((step) => String(step.data.start)).sort().at(-1);
    expect(String(currentCareerStep(careerSteps).data.start)).toBe(latest);
  });
});

describe("the Now file", () => {
  it("is read with its front matter and body, and shown at the home address", () => {
    expect(now).toBeDefined();
    expect(now!.address).toBe("/");
    expect(now!.draft).toBe(false);
    expect(readFileSync(join(root, now!.file), "utf-8")).toContain(now!.body.trim());
    expect(now!.data.updated).toBeTruthy();
  });
});
