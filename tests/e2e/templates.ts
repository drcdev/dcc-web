import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Page templates the shell E2E specs run against (contracts/shell-dom.md).
//
// Slice 9 (T029, T032): every page row is a seeded fixture page on 4321, drawn on request from the `pages`
// collection (seed/fixtures.json), not a page file on the 4321 server.

/**
 * The fixture site (scripts/build-fixture-site.ts), served on port 4321 by playwright.config.ts.
 * A template on it has an absolute address; `page.goto`, `request.get` and `page.route` all take one.
 */
export const FIXTURE_SITE = "http://localhost:4321";

/**
 * The addresses of the fixture home page's two buttons, read from the seed's `home-buttons` menu (the first two
 * usable items; a page reference resolves to that page's `path`, a draft page or a protocol-relative address is
 * skipped), so a spec never reads a page file for them (page fields to built-ins, FR-011).
 */
const homeButtons = (() => {
  type Item = { type: string; ref?: string; url?: string };
  const seed = JSON.parse(readFileSync(fileURLToPath(new URL("../../seed/fixtures.json", import.meta.url)), "utf-8")) as {
    content: { pages: Array<{ id: string; status: string; data: { path: string } }> };
    menus: Array<{ name: string; items: Item[] }>;
  };
  const addresses = (seed.menus.find((menu) => menu.name === "home-buttons")?.items ?? []).flatMap((item) => {
    const address = item.type === "page" ? seed.content.pages.find((page) => page.id === item.ref && page.status === "published")?.data.path : item.url;
    return address && address.startsWith("/") && !address.startsWith("//") ? [address] : [];
  });
  if (addresses.length < 2) throw new Error("the fixture seed's home-buttons menu has no two usable items");
  return { first: addresses[0]!, second: addresses[1]! };
})();
export const FIXTURE_HOME_BUTTON: string = homeButtons.first;
export const FIXTURE_HOME_SECOND_BUTTON: string = homeButtons.second;

// Every template that shows a post (the post page, the listings, the series and topic pages, and the home
// and About pages that draw from posts) is on the seeded fixture site, whose database holds the posts
// (slice 8, FR-028). The empty server that used to share that port held none, and is retired. Its addresses are absolute.
export const TEMPLATES = [
  { name: "home", path: `${FIXTURE_SITE}/` },
  { name: "not-found", path: `${FIXTURE_SITE}/nope/` },
  { name: "work-with-me", path: `${FIXTURE_SITE}/work-with-me/` },
  { name: "about", path: `${FIXTURE_SITE}/about/` },
  { name: "privacy-policy", path: `${FIXTURE_SITE}/privacy-policy/` },
  { name: "terms-of-use", path: `${FIXTURE_SITE}/terms-of-use/` },
  { name: "technology", path: `${FIXTURE_SITE}/technology/` },
  { name: "contact", path: `${FIXTURE_SITE}/contact/` },
  { name: "writing-landing", path: `${FIXTURE_SITE}/writing/` },
  { name: "writing-all", path: `${FIXTURE_SITE}/writing/all/` },
  { name: "writing-topic", path: `${FIXTURE_SITE}/writing/topics/technology-teams/` },
  { name: "writing-series-drift", path: `${FIXTURE_SITE}/writing/drift/` },
  { name: "writing-series-convergence", path: `${FIXTURE_SITE}/writing/convergence/` },
  // Blog post pages: the seeded post that shows every part of the template, and the seeded post with no
  // feature image. The draft post page is the signed preview (a11y.spec.ts).
  { name: "writing-post", path: `${FIXTURE_SITE}/writing/every-part/` },
  { name: "writing-post-text-only", path: `${FIXTURE_SITE}/writing/text-only/` },
  // Slice 10 (T021, T022): the project pages are drawn on request from the seeded fixture site. The story is the
  // seeded `every-part`, which shows every part of the template (two tables, a photo, a captioned diagram).
  { name: "projects", path: `${FIXTURE_SITE}/projects/` },
  { name: "project-story", path: `${FIXTURE_SITE}/projects/every-part/` },
] as const;

export const PRIMARY = [
  ["Home", "/"],
  ["Work with me", "/work-with-me/"],
  ["Writing", "/writing/"],
  ["Projects", "/projects/"],
  ["About", "/about/"],
  ["Contact", "/contact/"],
] as const;

export const MENU_BUTTON = 'button[aria-controls="primary-nav-list"]';
export const NAV_LIST = "#primary-nav-list";

/**
 * The templates the shell checks run on: the header, the footer, the skip link, the menu, forced colours, reduced
 * motion and the no-JavaScript render. They are the same header and footer on every template, so three that
 * draw the three different page shells cover it: `home` (the pages layout, with the most focus stops and
 * `aria-current` on Home), `writing-post` (the post layout, with the sticky questions sidebar and the code copy
 * buttons) and `project-story` (the fixed reading-progress bar and cross-document view transitions, with
 * `aria-current` on Projects). Each puts something different next to the header, the skip link and the menu.
 * The other templates keep their own content checks; `chrome-seeded.spec.ts` GM1 checks the menus on eight kinds
 * of page.
 */
export const SHELL_TEMPLATES = TEMPLATES.filter((template) =>
  ["home", "writing-post", "project-story"].includes(template.name),
);
