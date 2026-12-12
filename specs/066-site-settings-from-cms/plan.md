# Implementation Plan: Site settings from the CMS

**Branch**: `066-site-settings-from-cms` | **Date**: 2026-12-12 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/066-site-settings-from-cms/spec.md` (E5 part 2, stage 1)

## Summary

Every public page reads four of EmDash's built-in site settings (Site Title, Tagline, the GitHub and LinkedIn
profiles, and the Default Social Image) through one new reader, `src/lib/cms/site-settings.ts`, built on EmDash's
own `getSiteSettingsWithCacheHint()`. Each value falls back on its own to today's code value. The read joins the
shell read the pages already make once per request, `getSiteNavigation()`, so no page route changes: the resolved
settings ride on the `navigation` object every page already hands to `BaseLayout`, and the `emdash:settings` tag
joins the shell's cache hint, which `cacheWithShell` already puts on every cached page. The 500 page keeps its
existing catch and draws code values when the read fails. With no setting filled in, every page's HTML is byte for
byte what it is today. The fixture server gets distinct settings values so the seeded specs prove a CMS value wins.

## Technical Context

**Language/Version**: TypeScript (strict), Astro (current stable in the lockfile), Node from `.nvmrc`

**Primary Dependencies**: EmDash 1.7.0 (`getSiteSettingsWithCacheHint`), `astro:assets` `getImage` (the
`cloudflare-binding` image service), the Cloudflare adapter's route cache

**Storage**: EmDash's options table in the content D1 database (`site:*` keys); no new storage

**Testing**: Vitest (unit, component through Astro's Container API), Playwright on the seeded 4321 server

**Target Platform**: one Cloudflare Worker (Workers Free)

**Project Type**: web site (Astro on Workers) with EmDash inside

**Performance Goals**: no new client JavaScript; at most one settings read per uncached render (FR-014)

**Constraints**: a cached view reads no database (Principle IV); no new cost (Principle VIII)

**Scale/Scope**: about 12 source files, about 14 test files, 4 docs

## Principles touched

- **I. Tests and the Release Gate.** Every code change starts with a failing test at one primary layer (see
  "Tests"). No check is removed or loosened. Seeded e2e assertions that pin the literal "Don Coleman" or the
  `drcdev` addresses move to the fixture's settings values, because the fixture server's Site Title already reads
  `dcc-web fixtures` (EmDash's setup call writes it) and becomes visible once the site reads it. Each moved
  assertion checks the same element for the same thing; the coverage mapping is in "Seeded e2e: moved
  expectations".
- **II. Human Review.** Agents never touch the admin. Don checks the production Site Title and Tagline before
  approving (Operator step 0) and enters every value by hand. No apply command, script or seed-apply step is built.
- **III. First-Party Before Custom.** Each capability uses EmDash's or Astro's own feature (table in "First-party
  options"). The Astro Docs MCP was consulted for route-cache tag merging and `getImage()`.
- **IV. Architecture.** The read is in the public-routes group, inside `src/lib/cms/`. Cached pages read nothing;
  the admin's settings save already purges `emdash:settings` (`node_modules/emdash/dist/astro/routes/api/settings.mjs`
  calls `invalidateRouteCache(cache, [siteSettingsTag()])`). No new server-side group or endpoint.
- **V. Content in the CMS.** Site settings are already named as authored content. A missing, empty or unusable
  value is left out in favour of the code value; the template never fails on content it cannot use. The model
  baseline `seed/seed.json` does not change (settings are not part of the model).
- **VII. Access and Security.** A social value is either an `https://` address used as given or a username
  percent-encoded into the network's own `https://` address, so a stored value can never become a `javascript:`,
  `http:` or relative link. No CSP change: no new inline script or style.
- **VIII. Cost Ceiling.** Expected monthly cost of anything new: $0 (see "Cost").
- **IX. Accessible, Fast and Private.** Icons, order and accessible names of the social links are fixed in code
  whatever the CMS holds; the header name link's accessible name is the name it shows. No new client JavaScript.

## First-party options

| Capability | First-party option used | Notes |
|---|---|---|
| Read the settings | EmDash `getSiteSettingsWithCacheHint()` | Request-cached and isolate-cached by EmDash; resolves the Default Social Image's media record (address, width, height) in the same call. Returns `cacheHint.tags = ["emdash:settings"]`. |
| Purge on save | EmDash's settings route (`invalidateRouteCache` with `emdash:settings`) | Nothing to build. |
| Tag the response | Astro route cache `cache.set({ tags })` through the existing `cacheWithShell` | Astro accumulates tags across `set()` calls (docs: "Merge behavior"). |
| Size the default share image | `astro:assets` `getImage()`, same transform as E1's panel image (1200 px wide JPEG, height from the stored ratio) | The `remotePatterns` already allow `/_emdash/api/media/file/**` on production and preview hosts. |
| Fixture values | EmDash seed `settings` key and the setup call's `title`/`tagline` body | The setup call overwrites `seed.settings.title` and `tagline` from its body (`astro/routes/api/setup/index.mjs`), so the fixture setup posts the seed's own values. |
| Social link addresses | none in EmDash (it stores usernames only and draws nothing) | A small pure function in the reader; custom because no first-party helper builds a profile address. |

## Decisions

1. **The read joins `getSiteNavigation()`.** `getSiteNavigation()` (the shell read every page, the 404 and the 500
   already make once) adds `readSiteSettings()` to its `Promise.all` and returns the resolved settings as
   `navigation.site`, with `emdash:settings` added to its `cacheHint.tags`. Every page passes `navigation` to its
   layout already, so the values reach `BaseLayout`, `PageLayout` and `ContactPage` with no page-route change, and
   FR-008 holds on every cached page through `cacheWithShell`. A failed settings read rejects the `Promise.all`, so
   each route's existing catch answers the error page (FR-009).
   - Rejected: a separate `getSiteShell()` that every route calls (ten route edits and their mocks for no gain).
   - Rejected: reading in `BaseLayout` (a throw there escapes the routes' read-failure path, and the layout would
     need its own `cache.set`).
   - Rejected: returning settings beside `navigation` (`{ navigation, site, cacheHint }`), which needs every route to
     pass a second prop.
2. **`navigation.site` is optional in the type; a missing one means code values.** `SiteNavigation.site?:
   SiteSettingsView`. `getSiteNavigation()` always sets it; component tests that build a `navigation` literal keep
   rendering today's code values unchanged. `codeSiteSettings` (the resolver applied to nothing) is the one default,
   used by `BaseLayout`, `SiteHeader`, `SiteFooter`, `HomeIntro`, `ContactForm` and the 500 page.
3. **Resolved shape** (`src/lib/cms/site-settings.ts`):
   ```ts
   interface SiteSettingsView {
     name: string;                      // title, trimmed, else site.name
     description: string;               // tagline, trimmed, else site.defaultDescription
     social: readonly NavigationItem[]; // [GitHub, LinkedIn], each from the CMS or socialNavigation
     shareImage?: { source: string; width: number; height: number; alt: string }; // usable CMS default, else undefined
   }
   ```
   `resolveSiteSettings(data: Partial<SiteSettings> | undefined): SiteSettingsView` is pure and holds every fallback
   rule; `readSiteSettings()` calls `getSiteSettingsWithCacheHint()` and returns `{ settings, cacheHint }`.
   Only GitHub and LinkedIn are read; the other four networks are ignored.
4. **Social values** (FR-005; spec edge cases). Trim; remove one leading `@`; empty after that means "use the code
   address" for that network. A value starting with `https://` that parses as a URL is used as given (its `href`).
   Anything else is a username, percent-encoded with `encodeURIComponent` into `https://github.com/<u>` or
   `https://www.linkedin.com/in/<u>`. So a malformed value (spaces, a slash, `http://…`, `github.com/x`) still yields
   a safe `https://` link on the network's own host, which may 404; it never yields a non-https or off-site link
   other than an explicit `https://` address Don typed. Label, icon and order (GitHub, LinkedIn) stay fixed in code.
   - Rejected: falling back to the code address for a malformed value (the spec says any other value is a username).
   - Rejected: restricting a pasted `https://` address to the network's host (the spec says "used as given").
5. **Default share image** (FR-006, FR-007). EmDash resolves `seo.defaultOgImage` to `{ mediaId, alt, url, width,
   height }`; a deleted media item comes back without `url`, and a record with no size comes back without
   `width`/`height` (`resolveMediaReference`). The resolver keeps the image only when `url` starts with
   `/_emdash/api/media/file/` and `pixels(width)` and `pixels(height)` (from `src/lib/cms/media.ts`) are both set;
   the storage key after the prefix is decoded and re-encoded with `encodeURIComponent`, as E1 builds its address.
   Alt is the reference's own `alt`, trimmed, else the resolved site name. (The admin copies the media item's alt
   into the reference when the picture is picked, so a later alt edit in the media library needs the picture
   picked again; the docs say so.) Sizing happens per request in `BaseLayout`, only when the page passed no image:
   `defaultShareImage(view, origin)` in `site-settings.ts` returns `{ src, alt }`, either `getImage(...)` of the
   absolute media address or the code pair `site.defaultImage` / `site.defaultImageAlt`. A shared pure helper,
   `shareImageTransform(source, width, height)` in `src/lib/cms/media.ts`, returns the `getImage` options
   (`width: 1200`, `height: round(1200 * h / w)`, `format: "jpeg"`); `readPanelImage` switches to it so E1 and the
   default use one transform. Pages with their own image keep it: they pass `image`/`imageAlt`, and `BaseLayout`
   only fills in when `image` is absent.
   - Rejected: sizing inside `getSiteNavigation()` (it has no origin, and pages with their own image would pay for
     a transform they do not use).
   - Rejected: a second media-record lookup as E1 does (EmDash's settings read already resolved the record).
6. **Seo and the shell components take values as props with code defaults.** `Seo.astro` gains `siteName?` and
   `defaultDescription?` (defaults `site.name`, `site.defaultDescription`); its image default logic is unchanged, and
   `BaseLayout` always passes `image` and `imageAlt` as a pair. `SiteHeader` gains `siteName?`; `SiteFooter` gains
   `siteName?` and `social?`; `HomeIntro` gains `social?` (from `PageLayout`, `navigation.site?.social`);
   `ContactForm` gains `social?` (from `ContactPage`). Each default is the code value, so direct renders in
   existing component tests are unchanged.
7. **The 500 page** (FR-010). Its catch already turns a failed `getSiteNavigation()` into empty menus; it now sets
   `{ header: [], footer: [], site: codeSiteSettings }`. When the read succeeds it draws the CMS values like every
   other page; when it fails it draws code values and still answers 500 `no-store`. Stage 2 must leave
   `codeSiteSettings` and this catch in place (said in the file's comment and in the E5 row).
8. **Fixture values** (FR-011). `seed/fixtures.json` gets a `settings` key:
   `title: "dcc-web fixtures"` (today's setup value), `tagline: "Fixture tagline: the default description of the
   fixture site."`, `social: { github: "@dcc-fixtures", linkedin: "https://www.linkedin.com/in/dcc-fixtures-li/" }`.
   These prove the `@` rule and the "used as given" rule on a real EmDash; the plain-username rule is proved at the
   unit layer. `tests/e2e/fixture-seed.setup.ts` posts `title` and `tagline` read from that key, because the setup
   call overwrites both from its body. The Default Social Image is not seeded: the fixture's media are files under
   `/fixture-media/`, not records the settings can point at, and `/_image` is refused on 4321, so the seeded specs
   keep proving the code fallback (`og-default.png`) and the CMS image is proved at the unit and component layers.
   `tests/helpers/fixture-settings.ts` reads `title` and `tagline` from the seed and states the two expected
   social addresses (`https://github.com/dcc-fixtures`, `https://www.linkedin.com/in/dcc-fixtures-li/`) as
   literals, so the specs check the reader's result, not the reader itself.
   - Rejected: setting the fixture title to "Don Coleman" to keep the literals (then no seeded test could tell a CMS
     name from the fallback; FR-011 forbids it).
9. **Unused `site.copyrightName` stays** (spec assumption; stage 2 tidy-up).

## Deploy safety

With no setting filled in, `resolveSiteSettings` returns exactly today's code values, `defaultShareImage` returns
`/og-default.png` with alt "Don Coleman", and every component draws the same strings, so the HTML is byte for byte
what it is today. The one difference on the wire is a response header: cached pages' `Cache-Tag` gains
`emdash:settings`. On production the Site Title and Tagline are already set (8 December 2026), so on deploy they
replace the code values; Operator step 0 confirms they read as Don wants before he approves.

## Tests (written first, each seen to fail)

| Behaviour (FR) | Layer | File | New or changed |
|---|---|---|---|
| Per-setting fallback, trimming, empty, `@`, `https://` as given, username encoding, malformed value, other networks ignored, image kept only with media url and size, alt fallback to the resolved name, code values for `undefined` (FR-002, FR-004, FR-005, FR-006) | unit | `tests/unit/cms/site-settings.test.ts` | new (`resolveSiteSettings`) |
| `readSiteSettings` returns the resolved view and EmDash's tag; a rejected read rejects (FR-001, FR-009) | unit | same file, `emdash` mocked | new |
| `defaultShareImage`: CMS image sized through `getImage` with the shared transform and absolute address; code pair otherwise (FR-006) | unit | same file, `astro:assets` mocked | new |
| `shareImageTransform` gives 1200 px JPEG at the stored ratio; `readPanelImage` still passes | unit | `tests/unit/cms/share-image.test.ts` (unchanged cases must keep passing) | existing, run |
| `getSiteNavigation` sets `navigation.site`, tags `emdash:settings`, makes one settings read, rejects on a failed settings read (FR-001, FR-008, FR-009, FR-014) | unit | `tests/unit/cms/navigation.test.ts` | new cases; the `emdash` mock gains `getSiteSettingsWithCacheHint`; see mapping below |
| Header name, footer name and copyright, document title (home alone, suffix elsewhere), share title, `og:site_name`, meta and `og:description`, social links in footer with fixed names, `og:image`/`og:image:alt` from a settings view; a page's own image wins; no `site` means today's values (FR-003 to FR-007, FR-012, FR-013) | component | `tests/component/BaseLayout.test.ts` | new cases |
| Home card and contact page draw social links from the view; omitted prop draws code links | component | `tests/component/HomeIntro.test.ts`, `tests/component/sections/ContactForm.test.ts` | new cases |
| 500 page with a rejected read draws "Don Coleman", the `drcdev` links and the code description, answers 500 (FR-010) | component | `tests/component/ServerError.test.ts` | new case |
| Fixture seed holds settings whose title, tagline, GitHub and LinkedIn differ from the code values; `seed/seed.json` has no `settings` key (FR-011) | unit | `tests/unit/content-model/fixture-seed.test.ts` | new cases |
| On a real EmDash: header and footer name, a title suffix, `og:site_name`, the tagline as default description, the two social addresses (footer, home card, contact page), and `og:image` still `og-default.png` (FR-003 to FR-006, SC-002) | e2e (seeded 4321) | `tests/e2e/chrome-seeded.spec.ts` (new "site settings" describe), plus the moved expectations below | new and moved |
| `emdash:settings` on every cached page kind (FR-008) | e2e (seeded 4321) | `tests/e2e/chrome-seeded.spec.ts` "menu cache tags (GC2)" loop | new tag in the loop's list |

Why e2e is a second layer for values the component tests also check: only a real EmDash shows the shape
`getSiteSettingsWithCacheHint()` really returns and that the setup call applied the settings (the same reason
`navigation.test.ts` gives for its seeded twin). The resolver's rules stay unit-only.

### Unit: changed assertions in `navigation.test.ts`

- "GM4: an empty or missing menu is an empty list": `expect(navigation).toEqual({ header: [], footer: [] })` becomes
  `expect({ header: navigation.header, footer: navigation.footer }).toEqual({ header: [], footer: [] })`. Same guard
  (both menus empty lists, nothing else in them); `site` is checked by the new cases.
- "returns the cache hint with both menu tags and the pages tag (GC2)" and "a default call reads no home-buttons and
  tags exactly the three": the exact tag lists gain `"emdash:settings"` (FR-008). Still exact equality.

### Seeded e2e: moved expectations

Each assertion keeps its element and comparison; only the expected value comes from
`tests/helpers/fixture-settings.ts` (`FIXTURE_SITE.name`, `.description`, `.github`, `.linkedin`):

- `tests/e2e/shell.spec.ts`: `siteName` (l. 55), the name link focus (l. 157), the social table (l. 221 to 222),
  the copyright line (l. 261), the LinkedIn tab stop (l. 325, 327).
- `tests/e2e/seo-seeded.spec.ts`: `og:site_name` (l. 72, 111).
- `tests/e2e/pages-seeded.spec.ts`: meta and `og:description` of the page with no description (l. 84, 86) now expect
  the fixture tagline (FR-004); the `og-default.png` check (l. 88) stays as is.
- `tests/e2e/a11y.spec.ts`: `SUFFIX` (l. 557, 930).
- `tests/e2e/blog-cards-seeded.spec.ts` (l. 113) and `tests/e2e/blog-seeded.spec.ts` (l. 154, 190, 222, 408, 493,
  523): title suffixes.
- `tests/e2e/analytics.spec.ts` (l. 114), `tests/e2e/menu.spec.ts` (l. 114), `tests/e2e/theme.spec.ts` (l. 96): the
  header name link.
- Not moved: the contact consent label "I agree that Don Coleman" (`contact.spec.ts`, `a11y.spec.ts` l. 387) stays
  in code (out of scope).

The implementer greps `tests/e2e` for `Don Coleman` and `drcdev` after the move; any remaining hit is either the
consent label or an issue link.

## Source changes

```text
src/lib/cms/site-settings.ts        new: SiteSettingsView, resolveSiteSettings, codeSiteSettings, readSiteSettings, defaultShareImage
src/lib/cms/navigation.ts           settings read in the Promise.all; navigation.site; emdash:settings tag
src/lib/cms/media.ts                shareImageTransform (pure)
src/lib/cms/share-image.ts          readPanelImage uses shareImageTransform (no behaviour change)
src/layouts/BaseLayout.astro        resolves view (or codeSiteSettings) and default image; passes name, description, social
src/components/Seo.astro            siteName?, defaultDescription? props
src/components/SiteHeader.astro     siteName? prop
src/components/SiteFooter.astro     siteName?, social? props
src/components/page/HomeIntro.astro social? prop
src/layouts/PageLayout.astro        passes navigation.site?.social to HomeIntro
src/components/sections/ContactForm.astro  social? prop
src/layouts/templates/ContactPage.astro    passes navigation.site?.social
src/pages/500.astro                 catch sets site: codeSiteSettings; comment on the permanent fallback
seed/fixtures.json                  settings key
tests/e2e/fixture-seed.setup.ts     posts title and tagline from the seed
tests/helpers/fixture-settings.ts   new
```

`src/config/site.ts` and `src/config/navigation.ts` keep their values as the fallbacks. No page route changes.

## Docs (no behaviour: n/a, docs)

- `docs/content-model.md`: a "Site settings" section: the four settings the site reads, the admin screen and field
  for each, the per-setting code fallback, the username rule, the image rule (picture with a stored size; alt
  copied when picked), the `emdash:settings` purge; "What stays in code" names the 500 page's fallback, the Open
  Graph locale, the contact email and the consent wording.
- `docs/writing.md`: a "Changing the site name, tagline, social links or share image" section: the screens, the field
  labels, usernames (a full `https://` address also works, a leading `@` is dropped), upload the picture with its
  alt text before picking it, and that a save shows on the next visit.
- `docs/architecture.md`: the Pages paragraph says every page that draws the shell carries `emdash:settings` with
  the menu tags and that the 500 page draws code values when the read fails.
- `docs/complexity-review.md` E5 row: part 2 stage 1 done in this pull request (spec 066); open: stage 2 (remove the
  code fallbacks except the 500 page's, and `copyrightName`) and part 3, the widget trial.

## Cost

$0 a month. The settings read is one EmDash options query on an uncached render when EmDash's own isolate cache is
cold, inside Workers Free and D1's free daily row limits; cached pages read nothing. The default share image uses the
`IMAGES` binding only when a crawler fetches `og:image`, as E1's panel images already do, within the free allowance.

## Operator steps (Don, in the EmDash admin)

Agents never sign in. No command or script. Preview admin first, then production. Each value is today's code value,
so entering it changes nothing a visitor sees.

0. **Before approving the pull request, on production.** Open the production admin, **Settings**, then **General**.
   In **Site Identity**, check that **Site Title** reads `Don Coleman` and **Tagline** reads the wording you want as
   the site's default description for pages with none of their own (today's code value is
   `Writing, projects and consulting from Don Coleman.`). If either is wrong, correct it and click **Save Settings**.
   Once this deploys, these two values replace the code values on every page.
1. **Settings, General**, section **Site Identity**:
   - **Site Title**: `Don Coleman` (on production, already confirmed in step 0)
   - **Tagline**: `Writing, projects and consulting from Don Coleman.` or your chosen wording (on production, already
     confirmed in step 0)
   - Click **Save Settings**.
2. **Settings, Social Links**, section **Social Profiles**:
   - **GitHub**: `drcdev`
   - **LinkedIn**: `drcdev`
   - Leave Twitter, Facebook, Instagram and YouTube empty. Click **Save Settings**.
3. **Media**: **Upload Files**, choose `public/og-default.png` from the repository (1200 × 630). Open the uploaded
   picture and set **Alt text** to `Don Coleman`; save it. Do this before step 4: the settings screen copies the alt
   text at the moment you pick the picture.
4. **Settings, SEO**, section **Search Engine Optimization**:
   - **Default Social Image**: click **Select Image** and pick the picture from step 3.
   - Leave **Title Separator** empty (the site does not read it). Click **Save Settings**.

[PREVIEW-CHECK] After step 4 on the preview: the header and footer read "Don Coleman"; the footer, the home card and
the contact page link to `https://github.com/drcdev` and `https://www.linkedin.com/in/drcdev`; the contact page's
`og:image` (view source) is a `/_image?…` address of the uploaded picture, and `og:image:alt` is `Don Coleman`.

## Validation scenarios (PR body)

1. No settings (component tests): every template draws today's name, description, social links and
   `/og-default.png` with alt "Don Coleman" (FR-012, SC-001).
2. Seeded 4321: header, footer and titles show `dcc-web fixtures`; a page with no description has the fixture
   tagline as its description; the footer, home card and contact page link to `https://github.com/dcc-fixtures` and
   `https://www.linkedin.com/in/dcc-fixtures-li/`; `og:image` is still `og-default.png` (SC-002).
3. Seeded 4321: every cached page kind carries `emdash:settings` beside its menu tags (FR-008, SC-003).
4. Component: a settings view with a usable media image gives `og:image` = the sized `/_image` address and the
   picture's alt; a page with its own image keeps it (FR-006, FR-007).
5. Component: the 500 page with the settings read failing shows code values and answers 500 (FR-010, SC-004).
6. Gate: a11y and the performance budget pass unchanged (SC-005).

## Contract notes (PR body)

- `getSiteNavigation()` now also returns `navigation.site` (resolved settings) and the `emdash:settings` tag; every
  page that uses it is purged by a settings save. Its exact-tag unit assertions gained that tag.
- Social values: `https://…` used as given; one leading `@` dropped; anything else is a percent-encoded username on
  the network's own host. Only GitHub and LinkedIn are drawn.
- The default share image is used only with a stored media url and size; alt is the picked alt, else the site name.
- The 500 page's code fallback (`codeSiteSettings`) is permanent; stage 2 must keep it.
- Seeded e2e literals for the site name and social addresses now come from `tests/helpers/fixture-settings.ts`;
  the fixture setup call posts the seed's title and tagline.

## Requirement coverage

FR-001 Decisions 1, 3 · FR-002 Decisions 3 to 5 · FR-003 Decision 6 · FR-004 Decisions 3, 6 · FR-005 Decision 4 ·
FR-006 Decision 5 · FR-007 Decision 5 · FR-008 Decision 1 · FR-009 Decision 1 · FR-010 Decision 7 · FR-011
Decision 8 · FR-012 Deploy safety · FR-013 Decision 4, Principle IX · FR-014 Decision 1, Cost · FR-015 Docs.

## Risks

- A sibling branch editing the same seeded spec lines (title suffixes) conflicts at merge; resolve by keeping the
  helper value.
- If EmDash's request context is missing in a Container-API component test, `getSiteSettings` is never called there
  (components get the view as props), so no test depends on it.
- Production's Tagline, if left as whatever Don typed on 8 December, becomes the default description on deploy;
  Operator step 0 covers it.
- A Site Title with characters outside the self-hosted Inter subset would draw in the fallback face; plain Latin
  text is covered.
