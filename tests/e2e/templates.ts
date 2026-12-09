import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Page templates the shell E2E specs run against (contracts/shell-dom.md).
//
// Slice 9 (T029, T032): every page row is a seeded fixture page on 4321, drawn on request from the `pages`
// collection (seed/fixtures.json), not a page file on the 4321 server.
//
// The not-found page was built in Phase 7 (T071, src/pages/404.astro; T072
// flipped `built` to `true` here), so the header/no-JS assertions that were
// marked `fixme` while it didn't exist now run and must pass.

/**
 * The fixture site (scripts/build-fixture-site.ts), served on port 4321 by playwright.config.ts.
 * A template on it has an absolute address; `page.goto`, `request.get` and `page.route` all take one.
 */
export const FIXTURE_SITE = "http://localhost:4321";

/**
 * The addresses of the fixture home page's two buttons, read from the seed (`intro_link_url` and
 * `intro_second_link_url` of the page at `/`), so a spec never reads a page file for them (slice 9, T029; replaces
 * the old content helper's home-button reader).
 */
const homeButtons = (() => {
  const seed = JSON.parse(readFileSync(fileURLToPath(new URL("../../seed/fixtures.json", import.meta.url)), "utf-8")) as {
    content: { pages: Array<{ data: { path: string; intro_link_url?: string; intro_second_link_url?: string } }> };
  };
  const home = seed.content.pages.find((page) => page.data.path === "/");
  if (!home?.data.intro_link_url || !home.data.intro_second_link_url) throw new Error("the fixture seed's home page has no two button addresses");
  return { first: home.data.intro_link_url, second: home.data.intro_second_link_url };
})();
export const FIXTURE_HOME_BUTTON: string = homeButtons.first;
export const FIXTURE_HOME_SECOND_BUTTON: string = homeButtons.second;

// Every template that shows a post (the post page, the listings, the series and topic pages, and the home
// and About pages that draw from posts) is on the seeded fixture site, whose database holds the posts
// (slice 8, FR-028). The empty server that used to share that port held none, and is retired. Its addresses are absolute.
export const TEMPLATES = [
  { name: "home", path: `${FIXTURE_SITE}/`, built: true },
  { name: "not-found", path: `${FIXTURE_SITE}/nope/`, built: true },
  { name: "work-with-me", path: `${FIXTURE_SITE}/work-with-me/`, built: true },
  { name: "about", path: `${FIXTURE_SITE}/about/`, built: true },
  { name: "privacy-policy", path: `${FIXTURE_SITE}/privacy-policy/`, built: true },
  { name: "terms-of-use", path: `${FIXTURE_SITE}/terms-of-use/`, built: true },
  { name: "technology", path: `${FIXTURE_SITE}/technology/`, built: true },
  { name: "contact", path: `${FIXTURE_SITE}/contact/`, built: true },
  { name: "writing-landing", path: `${FIXTURE_SITE}/writing/`, built: true },
  { name: "writing-all", path: `${FIXTURE_SITE}/writing/all/`, built: true },
  { name: "writing-topic", path: `${FIXTURE_SITE}/writing/topics/technology-teams/`, built: true },
  { name: "writing-series-drift", path: `${FIXTURE_SITE}/writing/drift/`, built: true },
  { name: "writing-series-convergence", path: `${FIXTURE_SITE}/writing/convergence/`, built: true },
  // Blog post pages: the seeded post that shows every part of the template, and the seeded post with no
  // feature image. The draft post page is the signed preview (a11y.spec.ts).
  { name: "writing-post", path: `${FIXTURE_SITE}/writing/every-part/`, built: true },
  { name: "writing-post-text-only", path: `${FIXTURE_SITE}/writing/text-only/`, built: true },
  // Slice 10 (T021, T022): the project pages are drawn on request from the seeded fixture site. The story is the
  // seeded `every-part`, which shows every part of the template (two tables, a photo, a captioned diagram).
  { name: "projects", path: `${FIXTURE_SITE}/projects/`, built: true },
  { name: "project-story", path: `${FIXTURE_SITE}/projects/every-part/`, built: true },
] as const;

export const NOT_FOUND_PENDING = "not-found page is built in Phase 7 (T071); T072 enables this";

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
