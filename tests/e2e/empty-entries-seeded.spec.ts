// What each empty entry in the fixture seed draws, and what it leaves out (#263, the tolerance rule: a template
// leaves out an optional field that is empty and a reference that resolves to nothing). Request-only, on the seeded
// fixture server (project `e2e`). The entries are in seed/fixtures.json: a post, a project and four pages (one per
// template) that set only their required fields, name a media record that is not in the library, and name the
// collection's draft; and a career step whose related post is the draft. The sitemap scan (`a11y`) and the HTML
// check cover that each address answers well; this file covers what is left out. Fixed slugs are literals on purpose
// (test-owned seed content, docs/testing.md "Real content in tests").
import { test, expect } from "@playwright/test";

const ABSENT_PICTURE = "fixture-absent-";
const DRAFT_POST = "/writing/fixture-draft/";
const DRAFT_PROJECT = "/projects/draft/";

const ADDRESSES = [
  { path: "/writing/fixture-empty/", title: "A post with nothing optional" },
  { path: "/projects/fixture-empty/", title: "A project with nothing optional" },
  { path: "/fixture-empty-default/", title: "A default page with nothing optional" },
  { path: "/fixture-empty-home/", title: undefined },
  { path: "/fixture-empty-about/", title: "An about page with nothing optional" },
  { path: "/fixture-empty-contact/", title: "A contact page with nothing optional" },
];

const body = async (request: import("@playwright/test").APIRequestContext, path: string) => {
  const response = await request.get(path);
  expect(response.status(), path).toBe(200);
  return response.text();
};

test.describe("an empty entry draws its page and leaves out what is missing", () => {
  for (const { path, title } of ADDRESSES) {
    test(`${path} answers 200 with an h1, and names no absent picture or draft`, async ({ request }) => {
      const html = await body(request, path);
      const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html);
      expect(h1, "an h1").not.toBeNull();
      if (title) expect(h1![1]).toContain(title);
      expect(html).not.toContain(ABSENT_PICTURE);
      expect(html).not.toContain(DRAFT_POST);
      expect(html).not.toContain(DRAFT_PROJECT);
    });
  }

  test("/projects/ lists the empty project and names no absent picture", async ({ request }) => {
    const html = await body(request, "/projects/");
    expect(html).toContain('href="/projects/fixture-empty/"');
    expect(html).not.toContain(ABSENT_PICTURE);
  });

  test("the empty project's story does not name its draft replacement", async ({ request }) => {
    expect(await body(request, "/projects/fixture-empty/")).not.toContain("Draft project");
  });

  test("the empty career step is drawn on /about/ and links to no draft post", async ({ request }) => {
    const html = await body(request, "/about/");
    const start = html.indexOf('data-step="00-empty-step"');
    expect(start, "the step").toBeGreaterThan(-1);
    const end = html.indexOf("</li>", start);
    expect(end).toBeGreaterThan(start);
    expect(html.slice(start, end)).not.toContain(DRAFT_POST);
  });
});
