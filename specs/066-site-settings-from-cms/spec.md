# Feature Specification: Site settings from the CMS

**Feature Branch**: `066-site-settings-from-cms`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "Site settings from the CMS (E5 part 2, stage 1): read site name, tagline, social links and default share image from EmDash site settings first, falling back to code values." Source: the E5 row of `docs/complexity-review.md` and its Decisions table, row 3: "Move them into the CMS. Site name, tagline, social links and the default share image. The amendment adds settings to what is authored in the CMS. The 500 page keeps a fallback in code."

## Scope

This is part 2 of 3 of item E5 in the simplification plan (`docs/complexity-review.md`), and stage 1 of that part.

- **In scope (stage 1)**: every public page reads the four decision-3 settings (site name, tagline, social links,
  default share image) from EmDash's built-in site settings first and falls back, setting by setting, to today's
  value in code. Pages that draw them are tagged so a saved settings change purges them. The fixture content
  seeds settings values so the reads are tested. The docs and the E5 row say what was done and what is left.
- **Out of scope**:
  - Stage 2 of part 2: removing the code fallbacks once Don has filled the values in. That is a later pull request.
    The 500 page keeps its fallback in code for good (decision 3), so stage 2 leaves that one in place.
  - Part 3 of E5, the widget trial (decision 2). A separate later pull request.
  - Any apply command, script or seed-apply step that writes setting values into the preview or production
    content database. Don enters the values in the admin himself (Operator steps below).
  - The other EmDash settings the site does not use today: logo, favicon, site URL, title separator, posts per page,
    date format, time zone, robots text, search engine verification, and the Twitter, Facebook, Instagram and
    YouTube profile fields.
  - The values that stay in code and are not part of decision 3: Open Graph locale (`en_CA`), the contact email
    address, the blog's own settings in `src/config/blog.ts` (feed title, feed description, author card name),
    and the consent wording on the contact form that names Don.
  - Any change to the content model. Site settings are not collections or fields, so the committed model
    baseline (`seed/seed.json`) does not change.

## What the tree shows today

Checked against `origin/main` at `00e6cd08` on 2026-12-12, with EmDash 1.7.0 installed.

- **Site name**: `site.name` ("Don Coleman") in `src/config/site.ts`. Used for the document title (alone on the home
  page, `<page title> · Don Coleman` elsewhere), the share title fallback and `og:site_name` (`src/components/Seo.astro`),
  the name linked home in the header (`src/components/SiteHeader.astro`), and the name and copyright line in the
  footer (`src/components/SiteFooter.astro`). `site.copyrightName` exists but nothing reads it. EmDash has a
  first-party field: `title`, shown in the admin as General Settings, Site Identity, "Site Title" ("The name of your
  site, used in the header and metadata"). Not read from the CMS anywhere today.
- **Tagline**: no tagline is drawn anywhere today. The home page tagline (`intro_tagline`) was dropped in E2. The nearest
  code value is `site.defaultDescription` ("Writing, projects and consulting from Don Coleman."), the description
  `Seo.astro` uses when a page sets none of its own. EmDash has a first-party field: `tagline`, General Settings,
  Site Identity, "Tagline" ("A short description of your site"). Not read from the CMS today. Don set the site title
  and tagline on production on 8 December 2026 (`docs/complexity-review.md`, "Checked against production").
- **Social links**: `socialNavigation` in `src/config/navigation.ts`: GitHub `https://github.com/drcdev` and LinkedIn
  `https://www.linkedin.com/in/drcdev`. Drawn as icon links with a visually hidden name in the footer
  (`SiteFooter.astro`), on the home intro card (`src/components/page/HomeIntro.astro`) and on the contact page
  (`src/components/sections/ContactForm.astro`). EmDash has first-party fields: `social.github` and `social.linkedin`
  (also Twitter, Facebook, Instagram, YouTube), on the Social Settings screen, "Social Profiles". The admin asks for a
  username ("Your GitHub username", "Your LinkedIn profile username"), not an address. Not read from the CMS today.
- **Default share image**: `site.defaultImage` (`/og-default.png`, a 1200 × 630 PNG in `public/`) with
  `site.defaultImageAlt` ("Don Coleman"), used by `Seo.astro` for `og:image` and `og:image:alt` when a page passes no
  image (after E1's SEO panel and each collection's own fallbacks). EmDash has a first-party field:
  `seo.defaultOgImage`, a media library reference with its own alt text, on SEO Settings, "Default Social Image" ("Used
  as the fallback Open Graph image when a page has none. Recommended size: 1200×630."). Not read from the CMS today.
- **Elsewhere**: there is no JSON-LD on the site. The feed (`src/lib/feed.ts`) uses the blog's feed title and
  description, not the site name, so it is unaffected. The 500 page (`src/pages/500.astro`) already catches a failed
  menu read and draws the shell with no links; the 404 page lets a failed menu read throw to the error page.
- **The runtime API**: EmDash exports `getSiteSettings()` and `getSiteSettingsWithCacheHint()`; the hint carries the
  tag `emdash:settings`, and the admin's settings save purges that tag from the route cache. Unset values come back
  undefined. The default social image comes back with its resolved address, size and alt text.
- **How earlier staged reads behave**: E1 (SEO panel), E2 (home buttons menu, contact body) and E4 (topic names) read in
  `src/lib/cms/`, treat an empty or missing CMS value as "use the fallback", and let a failed read throw so the route
  answers the error page (the 500 page alone catches it). The shell's reads add their tags to every page through
  `cacheWithShell` in `src/lib/cms/cache.ts`. E1's panel image falls back as if empty when the media record is missing
  or has no stored size.
- **Fixture build**: `scripts/build-fixture-site.ts` installs `seed/fixtures.json` as the fixture site's seed. EmDash's
  seed format has an optional `settings` key; neither seed file has one today. `model-change.ts baseline` drops
  `settings` from an export, so production values never reach `seed/seed.json`.
- **The constitution** (6.1.0, Principle V) already lists "site settings" among authored content that lives in
  EmDash. No amendment is needed; decision 3's amendment is in force.

## Clarifications

### Session 2026-12-12

- Q: Should the CMS Tagline become the site's default description (search results and link previews of pages with no
  description of their own), or be drawn nowhere in this stage? → A: Default description, with the code value as the
  fallback when the tagline is empty (FR-004).
- Q: The production Site Title and Tagline are already set and their values are unknown to agents; should Don check them
  against the code values before the pull request merges? → A: Yes, check before merge: Don confirms both on the
  production admin before approving (Operator steps, step 0).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Don changes the site name and links in the admin (Priority: P1)

Don edits the site title or a social profile in the EmDash admin, saves, and the public site shows the new value
within moments, with no pull request and no deploy.

**Why this priority**: it is the point of decision 3: these values become content Don owns.

**Independent Test**: on the fixture site, seed settings values that differ from the code values and check that the
header, footer, document titles, `og:site_name` and the social links on the footer, home card and contact page show the
seeded values.

**Acceptance Scenarios**:

1. **Given** the Site Title is set in the CMS, **When** any public page is drawn, **Then** the header name, the footer
   name, the copyright line, the document title suffix (or the whole title on the home page), the share title fallback
   and `og:site_name` use it.
2. **Given** the GitHub and LinkedIn profiles are set in the CMS, **When** the footer, home intro card or contact page
   is drawn, **Then** each social link points at the profile built from the CMS value.
3. **Given** a cached page, **When** Don saves the settings in the admin, **Then** the cached page is purged and the
   next visit shows the new value.

---

### User Story 2 - Nothing changes on deploy while values are missing (Priority: P1)

The pull request deploys before Don has entered every value. Each setting he has not filled in keeps today's value
from code, so a visitor sees no change caused by the deploy.

**Why this priority**: the staged approach (as in E1, E2 and E4) depends on it; it lets the deploy and Don's admin work
happen in either order.

**Independent Test**: with no settings seeded (and again with only some), check that every page draws exactly today's
name, description, social links and share image.

**Acceptance Scenarios**:

1. **Given** no site settings are set, **When** any public page is drawn, **Then** it matches today's output for name,
   default description, social links and default share image.
2. **Given** only the Site Title is set, **When** a page is drawn, **Then** the name comes from the CMS and the other
   three settings come from code.

---

### User Story 3 - The default share image comes from the media library (Priority: P2)

A page with no share image of its own uses the Default Social Image Don picked in SEO Settings, with the alt text he
gave it.

**Why this priority**: it completes decision 3, but a missing or broken value has a safe fallback.

**Independent Test**: on the fixture site, seed a default social image and check `og:image` and `og:image:alt` on a
page with no image of its own; then seed one whose media record is missing and check the code default is used.

**Acceptance Scenarios**:

1. **Given** a Default Social Image is set and usable, **When** a page with no share image of its own is drawn,
   **Then** `og:image` is an absolute address of that picture and `og:image:alt` is its alt text.
2. **Given** a page that has its own share image (SEO panel or its collection's picture), **When** it is drawn,
   **Then** its own image is used, as today.

---

### User Story 4 - The error page still draws when settings cannot be read (Priority: P2)

When the content database cannot be read, the 500 page still draws with the site name, social links and description
from code.

**Why this priority**: decision 3 keeps a fallback in code for the 500 page for good.

**Independent Test**: draw the 500 page with the settings read failing and check it shows the code values.

**Acceptance Scenarios**:

1. **Given** the settings read fails, **When** the 500 page is drawn, **Then** it shows the name, social links and
   share defaults from code and still answers 500.

### Edge Cases

- A setting saved as empty or only spaces counts as not set and falls back to code, setting by setting.
- A social value typed as a full `https://` address instead of a username is used as given; a value typed with a
  leading `@` has the `@` removed. Any other value is used as a username.
- A social value for a network the site draws no icon for (Twitter, Facebook, Instagram, YouTube) is not drawn.
- Only one of GitHub or LinkedIn is set in the CMS: the set one comes from the CMS, the other from code (each profile
  falls back on its own). Stage 2 removes this fallback, so clearing a profile only hides it after stage 2.
- The Default Social Image points at a media item that has been deleted, or has no stored size: the code default image
  and its alt text are used, as if not set.
- The Default Social Image has no alt text: the site name is used as `og:image:alt`.
- A settings read fails on any page other than the 500 page: the page answers the error page, as a failed menu read
  does today, and is never cached with half its shell.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The site MUST read EmDash's built-in site settings (title, tagline, the GitHub and LinkedIn profiles and the
  default social image) through one reader in `src/lib/cms/`, the one place that may import EmDash.
- **FR-002**: Each of the four settings MUST fall back on its own to today's code value when it is not set or is empty
  after trimming: site name "Don Coleman"; description "Writing, projects and consulting from Don Coleman."; GitHub
  `https://github.com/drcdev`; LinkedIn `https://www.linkedin.com/in/drcdev`; share image `/og-default.png` with alt
  text "Don Coleman".
- **FR-003**: The site name from FR-002 MUST be used everywhere `site.name` is used today: the header name, the footer
  name and copyright line, the document title (alone on the home page, as the suffix elsewhere), the share title
  fallback and `og:site_name`.
- **FR-004**: The tagline MUST replace the code default description: it is the meta description and `og:description` of
  every page that sets no description of its own, with the code value from FR-002 as the fallback when the tagline is
  not set or is empty after trimming. The tagline is drawn nowhere else.
- **FR-005**: The GitHub and LinkedIn links MUST be built from the CMS values everywhere `socialNavigation` is drawn today
  (footer, home intro card, contact page): a username becomes `https://github.com/<username>` or
  `https://www.linkedin.com/in/<username>`; a value that is already an `https://` address is used as given; a leading
  `@` is removed. Each link keeps today's icon, order (GitHub, then LinkedIn) and accessible name.
- **FR-006**: A page with no share image of its own MUST use the CMS Default Social Image when it is set and its media
  item exists with a stored size, served at an absolute address sized the same way as an E1 panel image, with the
  image's own alt text, or the site name when the alt text is empty. Otherwise it MUST use the code default image and
  its alt text.
- **FR-007**: Share images a page already has (the SEO panel, then each collection's own fallbacks from E1) MUST keep
  their current precedence over the default.
- **FR-008**: Every public page that draws any of the four settings MUST carry EmDash's site settings cache tag
  (`emdash:settings`) in addition to the tags it carries today, so a settings save in the admin purges it.
- **FR-009**: A failed settings read MUST make the route answer the error page, as a failed menu read does, on every
  page except the 500 page.
- **FR-010**: The 500 page MUST catch a failed settings read and draw with the code values from FR-002, and MUST keep
  that code fallback when stage 2 removes the others. It stays uncached (`no-store`).
- **FR-011**: The fixture seed (`seed/fixtures.json`) MUST hold site settings values that differ from the code values for
  the site name, tagline, GitHub and LinkedIn, so tests can tell a CMS value from a fallback; the default social image
  is seeded only if the fixture's media allows it. The model baseline `seed/seed.json` MUST NOT change.
- **FR-012**: When no settings are set, every public page MUST render the same name, description, social links and
  share image as before this change.
- **FR-013**: Public pages MUST still meet WCAG 2.2 AA: social links keep a visible focus indicator and their "GitHub"
  and "LinkedIn" accessible names, whatever value the CMS holds; the name link in the header keeps its accessible name.
- **FR-014**: Public pages MUST ship no new client-side JavaScript, and the change MUST stay within the performance
  budget: at most one settings read per uncached render (EmDash caches the settings in the Worker).
- **FR-015**: The docs MUST be updated: `docs/content-model.md` (which site settings the site reads, where Don edits each,
  and the fallbacks), `docs/writing.md` (the screens and fields for site settings, the username format for social
  profiles, and that a saved setting shows within moments), `docs/architecture.md` (the `emdash:settings` tag on every
  page that draws the shell), and the E5 row of `docs/complexity-review.md` (part 2 stage 1 done in this pull request;
  what remains: the fallback-removal stage, keeping the 500 page's fallback, and part 3, the widget trial).

### Operator steps (Don, in the EmDash admin; preview first, then production)

Agents never sign in to the admin. Don does each step on the preview admin, checks the preview, then repeats it on
production. No command or script is involved. Each value below is today's value in code, so entering it changes nothing
a visitor sees.

0. **Before approving the pull request, on production**: open **Settings, General** (General Settings screen),
   section **Site Identity**, in the production admin and confirm that **Site Title** reads `Don Coleman` and
   **Tagline** reads the wording Don wants as the site's default description (the code value is
   `Writing, projects and consulting from Don Coleman.`). Both were set on 8 December 2026, and once this deploys the
   CMS values replace the code values, so correct them here first and save. This step is listed in the PR body under
   its own heading, before the preview checks.
1. **Settings, General** (General Settings screen), section **Site Identity**:
   - **Site Title**: `Don Coleman`. On production this is already confirmed by step 0.
   - **Tagline**: `Writing, projects and consulting from Don Coleman.`, or the wording Don wants as the site's default
     description (FR-004). On production this is already confirmed by step 0.
   - Save.
2. **Settings, Social Links** (Social Settings screen), section **Social Profiles**:
   - **GitHub**: `drcdev`
   - **LinkedIn**: `drcdev`
   - Leave Twitter, Facebook, Instagram and YouTube empty. Save.
3. **Media library**: upload `public/og-default.png` from the repository (1200 × 630) and set its alt text to
   `Don Coleman`.
4. **Settings, SEO** (SEO Settings screen), section **Search Engine Optimization**:
   - **Default Social Image**: Select Image, and pick the picture uploaded in step 3.
   - Leave Title Separator empty (the site does not read it). Save.

[PREVIEW-CHECK] After step 4 on the preview: the header and footer read "Don Coleman", the footer, home card and contact
page link to `https://github.com/drcdev` and `https://www.linkedin.com/in/drcdev`, and a page with no image of its own
(for example the contact page) has an `og:image` that is the uploaded picture.

### Key Entities

- **Site settings**: EmDash's built-in, site-wide settings record (not a collection, not part of the content model). The
  site reads four of its values: Site Title, Tagline, the GitHub and LinkedIn profiles, and the Default Social Image (a
  media library reference with alt text).
- **Code defaults**: today's values in `src/config/site.ts` and `src/config/navigation.ts`, kept as the per-setting
  fallback in stage 1 and as the 500 page's permanent fallback.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With no settings set, a before-and-after comparison of every page template shows no difference in name,
  title, description, social links, share image or share alt text.
- **SC-002**: With settings seeded, all four settings show their CMS value on every page template that draws them
  (header, footer, home card, contact page, and the head of every page).
- **SC-003**: A settings save in the admin is visible on a previously cached page on the next visit, without a deploy.
- **SC-004**: With the settings read failing, the 500 page still renders, answers status 500, and shows the code values.
- **SC-005**: Every page template passes the automated WCAG 2.2 AA checks and the performance budget, as before.

## Assumptions

- Each setting falls back on its own (as E1, E2 and E4 fall back per value), not as a group.
- A failed read throws to the error page rather than falling back to code, matching the menus and E1's image read; the
  500 page alone catches it (decision 3).
- Social profiles are entered as usernames, as the admin asks; a pasted full address is accepted too.
- Only GitHub and LinkedIn are drawn, because the site has icons for those two only; adding a network is a later change.
- The default share image is sized through the same path as E1's panel image, so it costs no new service and nothing
  new each month.
- The copyright line keeps using the site name; the unused `copyrightName` value is left alone (a stage 2 tidy-up).
- The constitution needs no amendment: Principle V already names site settings as authored content.
