// tests/fixtures/redirect-lines.ts is the test-data copy of public/_redirects (slice 9, T006): it must hold
// every source line of the file, with its destination and status, until the file is deleted. Layer: unit.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { REDIRECT_LINES } from "../../fixtures/redirect-lines.ts";

const file = readFileSync(fileURLToPath(new URL("../../../public/_redirects", import.meta.url)), "utf-8");
const lines = file
  .split("\n")
  .filter((line) => line.trim() !== "" && !line.startsWith("#"))
  .map((line) => {
    const [source, destination, status] = line.trim().split(/\s+/);
    return { source, destination, status: Number(status) };
  });

describe("tests/fixtures/redirect-lines.ts", () => {
  it("holds every source line of public/_redirects, in order, with its destination and status", () => {
    expect(lines.length).toBeGreaterThan(0);
    expect([...REDIRECT_LINES]).toEqual(lines);
  });
});
