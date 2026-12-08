// Unit tests for the post and project address helpers. The reserved first segments are held by
// tests/unit/content-model/seed.test.ts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { postHref, projectHref } from "../../../src/lib/content/addresses.ts";

// The address helpers run in the Worker for pages drawn on request, so the module holds no `node:fs` import.
describe("module split", () => {
  const source = (name: string) => readFileSync(new URL(`../../../src/lib/content/${name}`, import.meta.url), "utf-8");

  it("keeps node:fs out of the module that holds the href helpers", () => {
    expect(source("addresses.ts")).not.toMatch(/node:(fs|path)|from "fs"/);
    expect(postHref("a")).toBe("/writing/a/");
    expect(projectHref("a")).toBe("/projects/a/");
  });
});

describe("postHref and projectHref", () => {
  it("builds the address /writing/{slug}/", () => {
    expect(postHref("my-first-post")).toBe("/writing/my-first-post/");
  });

  it("builds the project address /projects/{slug}/", () => {
    expect(projectHref("x")).toBe("/projects/x/");
  });
});
