// emdash-env.d.ts is EmDash's own generated output for seed/seed.json, compared byte for byte
// (docs/content-model.md and the seed are checked in description.test.ts). Layer: unit.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

describe("emdash-env.d.ts", () => {
  it("is what EmDash's generator writes for the seed, byte for byte", async () => {
    // The generator is imported by file path because EmDash's `exports` map does not list it. It is EmDash's
    // offline equivalent of the dev-server writer. If an upgrade moves it, this import fails loudly.
    const { generateProjectEnvTypes } = (await import("../../../node_modules/emdash/dist/schema/project-env-types.mjs")) as {
      generateProjectEnvTypes: (root: string) => Promise<string>;
    };
    const committed = readFileSync(`${repoRoot}emdash-env.d.ts`, "utf-8");
    expect(committed).toBe(await generateProjectEnvTypes(repoRoot));
  });
});
