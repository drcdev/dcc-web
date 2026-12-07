// Unit tests for the file-path address helpers the migration tool reads (scripts/migrate-content) and for
// the post and project address helpers. The twin and route-claim checks went with the page files
// (slice 9, FR-026); the reserved first segments are held by tests/unit/content-model/seed.test.ts.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PageContentError } from "../../../src/lib/content/errors.ts";
import {
  addressFromPath,
  idFromPath,
  postHref,
  projectHref,
  slugFromPath,
  slugFromPostPath,
} from "../../../src/lib/content/addresses.ts";

// The address helpers run in the Worker for pages drawn on request, so the module holds no `node:fs` import.
describe("module split", () => {
  const source = (name: string) => readFileSync(new URL(`../../../src/lib/content/${name}`, import.meta.url), "utf-8");

  it("keeps node:fs out of the module that holds the href helpers", () => {
    expect(source("addresses.ts")).not.toMatch(/node:(fs|path)|from "fs"/);
    expect(postHref("a")).toBe("/writing/a/");
    expect(projectHref("a")).toBe("/projects/a/");
  });
});

describe("addressFromPath", () => {
  it.each([
    ["index.mdx", "/"],
    ["about.mdx", "/about/"],
    ["about.md", "/about/"],
    ["x/index.mdx", "/x/"],
    ["legal/accessibility.mdx", "/legal/accessibility/"],
    ["legal/index.md", "/legal/"],
    ["a/b/c.mdx", "/a/b/c/"],
    ["privacy-policy.mdx", "/privacy-policy/"],
    ["2026-plan.mdx", "/2026-plan/"],
  ])("maps %s to %s", (path, address) => {
    expect(addressFromPath(path)).toBe(address);
  });

  it.each(["About_Me.mdx", "about me.mdx", "About.mdx", "legal/Notice.mdx", "Legal/notice.mdx", "a.b.mdx"])(
    "rejects %s with the file name and the naming rule",
    (path) => {
      expect(() => addressFromPath(path)).toThrow(path);
      expect(() => addressFromPath(path)).toThrow("lower-case letters, digits and hyphens");
    },
  );
});

describe("idFromPath", () => {
  it("gives the collection id: index for the home page, else the address without slashes at the ends", () => {
    expect(idFromPath("index.mdx")).toBe("index");
    expect(idFromPath("about.mdx")).toBe("about");
    expect(idFromPath("x/index.mdx")).toBe("x");
    expect(idFromPath("legal/accessibility.mdx")).toBe("legal/accessibility");
  });
});

describe("slugFromPostPath and postHref", () => {
  it("returns the file name without .mdx", () => {
    expect(slugFromPostPath("my-first-post.mdx")).toBe("my-first-post");
    expect(slugFromPostPath("2026-recap.mdx")).toBe("2026-recap");
  });

  it("also drops .md, so a wrong extension is still seen as the same slug", () => {
    expect(slugFromPostPath("x.md")).toBe("x");
  });

  it("builds the address /writing/{slug}/", () => {
    expect(postHref("my-first-post")).toBe("/writing/my-first-post/");
  });

  it("builds the project address /projects/{slug}/", () => {
    expect(projectHref("x")).toBe("/projects/x/");
  });
});

describe("slugFromPath (projects)", () => {
  it.each([
    ["example-project.mdx", "example-project"],
    ["example-project.md", "example-project"],
    ["2026-plan.mdx", "2026-plan"],
  ])("maps %s to %s", (path, slug) => {
    expect(slugFromPath(path)).toBe(slug);
  });

  it.each(["Example.mdx", "example project.mdx", "example_project.mdx", "a.b.mdx", `${"a".repeat(65)}.mdx`, ".mdx"])(
    "rejects %s with the file name and the naming rule",
    (path) => {
      expect(() => slugFromPath(path)).toThrow(path);
      expect(() => slugFromPath(path)).toThrow("lower-case letters, digits and hyphens");
    },
  );

  it("rejects a nested file", () => {
    expect(() => slugFromPath("x/y.mdx")).toThrow("x/y.mdx");
    expect(() => slugFromPath("x/y.mdx")).toThrow(PageContentError);
    expect(() => slugFromPath("x/y.mdx")).toThrow("not in a subfolder");
  });
});
