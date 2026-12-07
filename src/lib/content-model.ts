// The patterns and names the content model (seed/seed.json) and the rules that mirror it share. The
// seed is plain JSON, so it cannot import these; tests/unit/content-model/seed.test.ts compares each
// seed value with the constant here, so a pattern that drifts fails the test. The file schemas of
// content still in files keep their own copies of the two they share (the content config may not reach
// this file); the same test holds them equal until slice 11 removes those schemas. No EmDash runtime
// import: this module is safe in any bundle (specs/053-emdash-install, data-model.md "Shared constants").

/**
 * The first segment of a page address that a code route owns: the routes under src/pages, the
 * directories under public, `api`, which the Worker answers itself, and `pages`, EmDash's preview
 * address. The list is stated here, the one place it is held; a test checks every route's first
 * segment is in it.
 */
export const PAGE_RESERVED_SEGMENTS = ["writing", "projects", "interactive", "api", "files", "404", "500", "pages"] as const;

/**
 * A page address: `/`, or one or more lower-case segments each ending in a slash, never starting
 * with a reserved segment. `_emdash` and `_astro` cannot match because `_` is not allowed.
 */
export const PAGE_PATH = new RegExp(`^/(?!(?:${PAGE_RESERVED_SEGMENTS.join("|")})(?:/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*/)*$`);

/** A link target: an address on this site (one slash, not `//` or `/\`) or an https:// address. */
export const LINK_TARGET = /^(\/(?![/\\])|https:\/\/)/;

/** The longest problem line a project story may have, in characters. */
export const PROBLEM_MAX = 140;

/** The words a project's status takes (the `project_status` field's options). */
export const projectStatuses = ["shipped", "experiment", "in-progress", "retired"] as const;

/** One sentence that ends in . ? or !, with no further sentence after a full stop, ? or !. */
export const ONE_SENTENCE = /^(?![\s\S]*[.?!]\s+\S)[\s\S]*\S[.?!]$/;

/** An https address on drc.dev or a subdomain, with no port and no user name. */
export const DRC_DEV = /^https:\/\/([a-z0-9-]+\.)*drc\.dev(\/[^\s]*)?$/;

/** Any https address. */
export const HTTPS = /^https:\/\//;

// The limits of the career, reading-path and Now collections (slice 11, T021): the home the readers and the seed
// tests read. The file rules under src/content/collections/ keep their own copies until Phase 11 deletes them,
// because content.config.ts may not reach this file (tests/unit/content/collections/boundaries.test.ts).

/** The most paths the home page shows, and the most items in one. */
export const MAX_PATHS = 4;
export const MAX_ITEMS = 5;
export const MAX_DESCRIPTION = 160;

/** A career step's field limits, and the `YYYY-MM` month pattern. */
export const CAREER_SHORT_MAX = 120;
export const CAREER_LONG_MAX = 300;
export const CAREER_ITEM_MAX = 200;
export const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The longest a Now topic may be, and the topics in the order the section shows them. */
export const NOW_TOPIC_MAX = 200;
export const nowTopics = [
  { key: "workingOn", label: "Working on", hint: "what you are working on now" },
  { key: "reading", label: "Reading", hint: "what you are reading now" },
  { key: "mbaResearch", label: "MBA research", hint: "what your MBA research is about now" },
  { key: "aiExperiments", label: "AI experiments", hint: "the AI experiment you are running now" },
] as const;
