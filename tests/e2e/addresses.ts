// The address lists shared by the axe scan (a11y.spec.ts) and the HTML validity check (html-validity.spec.ts), so
// the list of scanned addresses stays single (issue #263, W3).
import { expect, type APIRequestContext } from "@playwright/test";
import { FIXTURE_SITE } from "./templates.ts";

export type ScanExpectation = {
  /** The status the address must answer; undefined checks nothing. */
  status?: number;
  /** The number of `main h1` elements (1 unless an address says otherwise). */
  h1?: number;
  /** A notice that must be visible. */
  notice?: string;
  /** A selector that must match once before axe runs. */
  ready?: string;
  /** The number of `[data-post-body]` elements, when the address is a post. */
  postBody?: number;
  /** Axe findings this address is allowed. A node is dropped only when its rule id and target selector both match. */
  axeExceptions?: { rule: string; selector: string; why: string }[];
};

// The addresses that differ from the default, as fixed literals (never computed from the seed):
// a page whose body starts with a level-1 heading draws a second h1 as written (rule 32), and the seeded
// built-in-blocks post holds exactly one post body.
export const EXPECTED: Record<string, ScanExpectation> = {
  "/fixture-h1-body/": { h1: 2 },
  "/writing/built-in-blocks/": { postBody: 1 },
  // The one recorded axe exception. The About template draws the Career heading as an h3 whatever the body holds, so
  // when the body has no h2 the h3 follows the page h1 directly and axe's heading-order fails on it. Tracked in
  // issue #273 (https://github.com/drcdev/dcc-web/issues/273); the fix for #273 removes this exception.
  "/fixture-about-short/": {
    axeExceptions: [
      {
        rule: "heading-order",
        selector: "#career-heading",
        why: "the template draws Career as an h3 after the page h1 when the body has no h2 (#273)",
      },
    ],
  },
  // The same defect at the empty About page (W6): its body is empty, so it has no h2 before the timeline. Tracked in
  // issue #273; the fix for #273 removes this exception too.
  "/fixture-empty-about/": {
    axeExceptions: [
      {
        rule: "heading-order",
        selector: "#career-heading",
        why: "the template draws Career as an h3 after the page h1 when the body has no h2 (#273)",
      },
    ],
  },
};

export async function sitemapPaths(request: APIRequestContext): Promise<string[]> {
  const response = await request.get(`${FIXTURE_SITE}/sitemap.xml`);
  expect(response.status(), "/sitemap.xml answers").toBe(200);
  const xml = await response.text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1].replace(/&amp;/g, "&")).pathname);
  return [...new Set(paths)].sort();
}

// Addresses the sitemap never lists, each a fixed literal: error and not-found pages, signed draft previews and
// the two states of the filtered Projects index that need a query string. A signed preview needs the fixture-only
// page `/preview-link/` (a seeded draft's id is made at seed time). The error page is drawn by its own address:
// the seeded server cannot make its database fail, so the failure path (500, no-store) is covered by
// tests/component/ServerError.test.ts, and this case covers the page's contrast and CSP.
export const previewOf = (collection: string, slug: string) => async (request: APIRequestContext): Promise<string> => {
  const response = await request.get(`${FIXTURE_SITE}/preview-link/?collection=${collection}&slug=${slug}`);
  expect(response.status(), "the fixture-only preview-link page answers").toBe(200);
  return `${FIXTURE_SITE}${((await response.json()) as { path: string }).path}`;
};
// The entries the fixture-only /seo-panel/ route (tests/fixtures/server/seo-panel.ts, spec 058) keeps out of the sitemap:
// three marked noindex, three whose canonical names another address (a path on this site, another page, another host).
// Each still answers 200, so the scans below keep them.
export const PANEL_NOINDEX = ["/writing/fixture-post-10/", "/fixture-h1-body/", "/projects/fixture-project-04/"];
export const PANEL_OTHER_CANONICAL = ["/writing/fixture-post-08/", "/fixture-contact-plain/", "/projects/fixture-project-02/"];
export const PANEL_LEFT_OUT = [...PANEL_NOINDEX, ...PANEL_OTHER_CANONICAL];

export const OUTSIDE_SITEMAP: { name: string; address: string | ((request: APIRequestContext) => Promise<string>); expected: ScanExpectation }[] = [
  { name: "not-found", address: "/nope/", expected: { status: 404 } },
  { name: "project not-found", address: "/projects/no-such-project/", expected: { status: 404 } },
  { name: "error page", address: "/500/", expected: {} },
  {
    name: "page draft preview",
    address: previewOf("pages", "fixture-draft-page"),
    expected: { status: 200, notice: "This page is a placeholder and will change." },
  },
  {
    name: "draft preview",
    address: previewOf("posts", "fixture-draft"),
    expected: { notice: "This post is a draft and is not on the live site." },
  },
  {
    name: "project draft preview",
    address: previewOf("projects", "draft"),
    expected: { status: 200, notice: "This project is not published yet and will change." },
  },
  ...PANEL_LEFT_OUT.map((address) => ({
    name: `panel left out: ${address}`,
    address,
    // The h1 count is the default for all but the page whose body starts with a heading.
    expected: { status: 200, ...(EXPECTED[address] ?? {}) },
  })),
  { name: "the filtered index", address: "/projects/?theme=tooling", expected: { status: 200, ready: "project-filter[data-ready]" } },
  {
    name: "the empty index (unknown theme)",
    address: "/projects/?theme=nonsense",
    expected: { status: 200, ready: "project-filter[data-ready]" },
  },
];

