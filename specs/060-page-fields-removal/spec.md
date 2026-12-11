# Feature Specification: Page fields to built-ins, stage 3 (remove the seven old fields)

**Feature Branch**: `060-page-fields-removal`

**Created**: 2026-12-09

**Status**: Draft

**Input**: Stage 3 of item E2 in `docs/complexity-review.md` ("Pages from 17 fields to 10"). Don said "go ahead
with stage 3" on 2026-12-09. Remove seven fields from the `pages` collection: `intro_name`, `intro_tagline`,
`intro_link_label`, `intro_link_url`, `intro_second_link_label`, `intro_second_link_url` and `contact_note`. Also
remove the code that reads them as fallbacks, their entries in the model baseline and the fixture site, and the
tests and docs that describe them. Update row E2. `description`, `share_image`, `intro_photo` and `intro_bio`
stay.

## Context and fixed decisions

These are constraints, not open questions:

1. **Stage 1 is live** (PR #287, `specs/059-page-fields-built-ins/`). The home card draws its buttons from the
   `home-buttons` menu, or from the four old link fields when the menu has no usable link. The contact page
   draws its own body as the note, or `contact_note` when the body has no text. When `intro_name` is empty the
   card's name is the page title.
2. **Stage 2 was done by Don on production on 2026-12-09.** The `home-buttons` menu holds two links ("See how I
   can help" to the Contact page, "Read my writing" to `/writing/`). The contact note is in the Contact page
   body. The home page title is "Don Coleman". The tagline was dropped and is not in the bio. The live pages were
   read afterwards and look as before, apart from the tagline. Nobody outside the admin could confirm that the
   old fields are empty.
3. **Two old fields could not be emptied.** `intro_link_url` and `intro_second_link_url` have a save rule: the
   value must start with one slash or `https://`. The admin rejects an empty value, so production still holds
   `/contact/` and `/writing/` in them. Step 5 of the stage 2 instructions in `docs/writing.md` and row E2 both
   tell Don to empty them, which is wrong. Correcting that wording is in scope.
4. **The preview content database is unknown.** It is a copy of production that Don refreshes when he chooses.
   Nobody knows if stage 2 was also done there.
5. **Agents never sign in to the EmDash admin, never edit content and never run
   `scripts/operations/model-change.ts` against a deployed site** (constitution Principles II and V, `CLAUDE.md`
   "Content", and the script's own header). Every step that changes the preview or production content
   database is Don's. The spec gives each of those steps as a full command.
6. **No full local gate without Don's go-ahead.**
7. **`description` and `share_image` stay.** Their removal is folded into E3. `intro_photo` and `intro_bio` stay.

### What the tree does today (checked on `origin/main` at 65de74ee)

- `pages` has 17 fields in `seed/seed.json`: `title`, `description`, `path`, `template`, `share_image`,
  `feature_image`, `intro_photo`, `intro_name`, `intro_tagline`, `intro_bio`, `intro_link_label`,
  `intro_link_url`, `intro_second_link_label`, `intro_second_link_url`, `contact_note`, `content`,
  `content_after`. Removing the seven leaves 10.
- `intro_link_url` and `intro_second_link_url` each carry the pattern `^(\/(?![/\\])|https:\/\/)` in the seed.
  These are the two validation patterns that go with the link fields. The same rule, `LINK_TARGET` in
  `src/lib/content-model.ts`, is also how the `home-buttons` menu reader decides whether a link can be used, so
  `LINK_TARGET` itself stays.
- The page reader (`src/lib/cms/pages.ts`) reads all seven fields into the page view: `intro.name`,
  `intro.tagline`, `intro.links` (from the four link fields) and `contactNote`. The home template chooses between
  the menu and `intro.links`. The page layout uses `intro.name` before the title. The intro card draws
  `intro.tagline` as a line under the name. The contact template chooses between the body and `contactNote`.
- `emdash-env.d.ts` lists the seven fields. It is generated from `seed/seed.json` and a test compares it byte for
  byte.
- `seed/seed.json` is pinned by a round-trip test: EmDash's own export of a database seeded from it must equal
  the file byte for byte (`tests/scripts/model-change.test.ts`). The seed's fields carry no order numbers, so
  removing seven field entries by hand keeps the round trip, and the test proves it.
- `seed/fixtures.json` repeats the model of `seed/seed.json` (a test holds them equal). It fills the seven
  fields on the fixture pages `home`, `fixture-home-text` and `contact-form`. The fixture home's card heading,
  "Fixture Name", comes from `intro_name`. Its title is a different value.
- Tests that name the fields or their fallback: `tests/unit/content-model/seed.test.ts`,
  `tests/unit/content-model/fixture-seed.test.ts`, `tests/unit/cms/pages.test.ts`,
  `tests/unit/cms/home-buttons.test.ts`, `tests/component/templates/HomePage.test.ts`,
  `tests/component/templates/ContactPage.test.ts`, `tests/e2e/pages-seeded.spec.ts`, and the page-view helpers
  and stubs that set `contactNote: []` (`tests/component/templates/helpers.ts`,
  `tests/component/cms/home-page-failure.test.ts`, `tests/component/NotFound.test.ts`,
  `tests/unit/site/sitemap.test.ts`, `src/pages/interactive/wayfinder.astro`).
- Docs that describe the fields: `docs/content-model.md` (the pages field table and the template notes),
  `docs/writing.md` (the home and contact template notes and the stage 2 section) and row E2 of
  `docs/complexity-review.md`.

### What the model-change routine does (`docs/operations.md`, "Changing the content model on production")

- The model lives in the content database, not in the code. `seed/seed.json` only seeds a fresh database (the
  fixture site and the tests). Editing it changes nothing on a deployed site.
- `remove-field` changes only the deployed database it is pointed at. It uses EmDash's `schema remove-field`,
  which deletes the field's column **and its values**. It checks that every named field exists before it removes
  any, stops at the first error, and is not idempotent. It does not touch `seed/seed.json` or any file in the
  repository apart from its log in `.cache/operations/`. A second run with the same fields stops before changing
  anything, because the fields are no longer there.
- The preview run needs `EMDASH_PREVIEW_TOKEN` and the production run needs `EMDASH_TOKEN`, never swapped. Both
  need the Access headers in `EMDASH_HEADERS`. The preview run takes `--preview-url`, a branch preview alias
  (never a version address). The production run takes its address from `wrangler.jsonc` and asks Don to type the
  database name, `dcc-web-content`.
- `baseline <dump-dir>` rebuilds `seed/seed.json` and `emdash-env.d.ts` from a production backup dump
  (`bash scripts/operations/backup-content.sh` writes one under `~/Backups/dcc-web/<UTC stamp>/`). The procedure
  allows editing `seed/seed.json` by hand instead and then running `types`.
- The procedure's order: **removals last, after the code no longer reads the field**. Rehearse on the shared
  preview, then production, with a backup before each. Then back up again and run `baseline`.
- `backup-content.sh` backs up production only. On the preview, the undo is a D1 Time Travel bookmark on
  `dcc-web-content-preview` (the same undo `content:pull --reset` records).
- Every pull request's preview, and the CI crawl of it (the `verify` step "Check the preview's sitemap and
  links"), reads the one shared preview content database. The crawl checks the sitemap and internal links only.
  It does not check that the home buttons or the contact note are present.
- A `content:pull --to preview --reset` brings production's model back to the preview. If it runs after the
  preview removal and before the production removal, the seven fields come back on the preview. That is harmless
  to the site, but the preview run would have to be repeated to rehearse again.

### The order of steps

The agent's pull request can merge **before** any field is removed. Once it merges, nothing reads the seven
fields, and a field that is still in the database but not read changes nothing for a visitor. Removing a field
before that code is deployed would also be safe for a visitor, because stage 1 leaves out a missing value. The
procedure still puts removals last, and this spec follows it.

| # | Who | When | Step |
|---|-----|------|------|
| 1 | Agent | – | Opens the pull request: code, seed (by hand), types, fixtures, tests, docs. Auto-merge is armed. |
| 2 | Don | Before approving | Makes sure the shared preview content database holds stage 2 (see FR-017). Opens `/` and `/contact/` on this branch's preview, `https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev`. Checks that the two buttons and the contact note show. This is the check that the new places are not empty, made with the new code. |
| 3 | Don | Before approving | Records a preview undo point, then runs `remove-field` on the preview and opens `/` and `/contact/` on the preview again. Nothing should change. |
| 4 | Don | – | Approves. The pull request merges when `verify` is green, and production deploys the code. Don opens `https://www.doncoleman.ca/` and `/contact/`, which should look as they do today. |
| 5 | Don | After the deploy | Takes a production backup, then runs `remove-field` on production. Opens the two pages again. Nothing should change. |
| 6 | Don | After step 5 | Takes a second backup and runs `baseline` on it. It should show no change to `seed/seed.json` or `emdash-env.d.ts`. A difference is model drift and goes into a follow-up, not a fix in passing. |

Don's commands, run from the repository root in his own shell, with the tokens exported there:

```sh
# Every step: use the .nvmrc Node first.
source ~/.nvm/nvm.sh && nvm use

# Step 3, the preview: record the undo point (prints a Time Travel bookmark), then remove the fields.
pnpm exec wrangler d1 time-travel info dcc-web-content-preview --env-file /dev/null
node scripts/operations/model-change.ts remove-field --to preview --preview-url https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev pages intro_name intro_tagline intro_link_label intro_link_url intro_second_link_label intro_second_link_url contact_note

# Step 5, production (after the merge has deployed): back up, then remove. Type dcc-web-content at the prompt.
bash scripts/operations/backup-content.sh
node scripts/operations/model-change.ts remove-field --to production pages intro_name intro_tagline intro_link_label intro_link_url intro_second_link_label intro_second_link_url contact_note

# Step 6: back up again, then rebuild the baseline from that backup (the backup prints its directory).
bash scripts/operations/backup-content.sh
node scripts/operations/model-change.ts baseline ~/Backups/dcc-web/<the UTC stamp the backup printed>
```

The preview alias comes from the branch name (`previewAlias` in `src/lib/site-origin.ts` adds `br-` because the
name starts with a digit). Any branch preview alias reaches the same shared preview database. If this branch's
preview is gone by the time Don runs step 3, he can use another live branch alias.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Visitors see the same home and contact pages (Priority: P1)

A visitor opens the home page and the contact page after the change has deployed. The home card shows the photo,
the name (the page title, "Don Coleman"), the bio and the two buttons from the `home-buttons` menu. The contact
page shows the note from the page body beside the form. Nothing on either page comes from the seven old fields,
and no tagline line is drawn.

**Why this priority**: The change must not alter what visitors see. Production already draws from the new places
after stage 2, so the only visible effect is that the fallbacks are gone.

**Independent Test**: Run the seeded-site tests on the fixture site, whose home page is built from the menu and
the title. Then compare the live `/` and `/contact/` before and after the deploy (step 4).

**Acceptance Scenarios**:

1. **Given** a home page whose `home-buttons` menu holds two usable links, **When** a visitor opens it, **Then**
   the card shows those two buttons, the first as the main action, and its one heading is the page title.
2. **Given** a contact page whose body has text, **When** a visitor opens it, **Then** the body is drawn as the
   note beside the form, followed by the privacy sentence.
3. **Given** the deployed code, **When** any page is drawn, **Then** no tagline line is drawn under the card's
   name, and nothing on the page depends on a value in any of the seven fields.

---

### User Story 2 - A new place that turns out empty breaks nothing (Priority: P1)

If the `home-buttons` menu has no usable link, or the contact page body has no text, the page still draws. Once
the fallbacks are gone, the old fields no longer stand in for an empty new place.

**Why this priority**: Principle V says a template must not fail on content it cannot use. After this change
the old fields cannot hide an empty new place, so this is the case that must be safe before anything is removed.

**Independent Test**: Component tests draw the home template with an empty or unusable menu, and the contact
template with an empty body (or a body of only pictures). Step 2 shows Don the real content with the new code
before any field is removed.

**Acceptance Scenarios**:

1. **Given** a home page whose `home-buttons` menu is missing, empty, or holds no link with a label and an
   address that starts with one slash or `https://`, **When** a visitor opens it, **Then** the card draws the
   photo, the name and the bio with no buttons and no gap or empty button. The rest of the page (body when it
   has text, Now, Start here, Recent writing) is drawn as usual. The header still links to Contact and Writing.
2. **Given** a contact page whose body has no text, **When** a visitor opens it, **Then** the page draws the
   title, the form and the privacy sentence with no note, and no error.
3. **Given** a home page with no photo and no bio, **When** a visitor opens it, **Then** the card still has its
   one heading, the page title.

---

### User Story 3 - Don removes the fields without breaking the site (Priority: P2)

Don follows the steps in "The order of steps" and finds every command, its order, what it changes and what to
look at afterwards in this spec and in the docs the pull request updates.

**Why this priority**: The fields are only gone from the admin once Don has run the removals. Each run is not
idempotent and cannot be undone except by a restore.

**Independent Test**: Read `docs/writing.md`, `docs/content-model.md` and row E2 after the change. Each names
the steps and the leftover-value outcome correctly, and none tells Don to empty the two address fields.

**Acceptance Scenarios**:

1. **Given** the pull request is open and the preview database holds stage 2, **When** Don opens the branch
   preview's `/` and `/contact/`, **Then** he sees the buttons and the note, drawn by the new code.
2. **Given** the code is deployed, **When** Don runs `remove-field` on production, **Then** the seven fields and
   all their values, including `/contact/` and `/writing/` in the two address fields, are gone, and `/` and
   `/contact/` look as before.
3. **Given** the production removal is done, **When** Don runs `baseline` on a fresh backup, **Then** it reports
   no change to `seed/seed.json` or `emdash-env.d.ts`.

---

### User Story 4 - The model baseline and the records match (Priority: P3)

A future agent reading `seed/seed.json`, `docs/content-model.md` or row E2 sees `pages` with 10 fields and
knows what stage 3 did.

**Why this priority**: The baseline is what makes a model change show as a diff (Principle V). Stale docs led to
the wrong step 5 in stage 2.

**Independent Test**: The seed, types, fixture-model and doc-field tests pass with the seven fields gone.

**Acceptance Scenarios**:

1. **Given** the change, **When** the seed tests run, **Then** `pages` has exactly the 10 fields `title`,
   `description`, `path`, `template`, `share_image`, `feature_image`, `intro_photo`, `intro_bio`, `content`,
   `content_after`, in that order. Neither link pattern remains.
2. **Given** the change, **When** the round-trip test runs, **Then** EmDash's export of a database seeded from
   `seed/seed.json` equals the file byte for byte.

### Edge Cases

- **The preview database never got stage 2.** Then step 2 shows the branch preview's home with no buttons and
  its contact page with no note. That is the empty-new-place case, seen before anything is removed and before
  the merge. Don brings the preview up to date (FR-017) and looks again. Production is not affected.
- **The old fields on production still hold values.** This includes the two address fields Don could not empty,
  and possibly others that were not confirmed empty. The deployed code ignores them. `remove-field` deletes them
  with their columns. The production backup taken just before the run keeps them, so they can still be read
  back from a restore.
- **A label field still holds text while the menu is in use.** Today the menu already wins. After the change the
  label is never read. No visible difference.
- **`remove-field` stops partway** (a network error after some fields are removed). The site is unaffected,
  because nothing reads the fields. A rerun with all seven names stops before changing anything, because
  removal is not idempotent. Don reruns with only the fields that are still present (the run's log in
  `.cache/operations/` names each field it removed).
- **A preview reset between steps 3 and 5** brings the fields back on the preview. That is harmless. Step 3
  can be repeated if Don wants to rehearse again.
- **The preview check in CI** runs against the shared preview database whether or not the fields are there.
  It checks links only, so neither state makes it red. A home page with no buttons does not fail it either,
  which is why step 2 is a look by Don.
- **`baseline` shows other differences** (model drift from before this change, open item W6 in E0). Those go
  into a follow-up. They are not committed in this change.

## Requirements *(mandatory)*

### Functional Requirements

**The site (agent, in the pull request)**

- **FR-001**: The page reader MUST no longer read `intro_name`, `intro_tagline`, `intro_link_label`,
  `intro_link_url`, `intro_second_link_label`, `intro_second_link_url` or `contact_note`. The page view MUST no
  longer carry a name, a tagline, intro links or a contact note derived from them. A value in any of the seven
  fields on an entry MUST change nothing that is drawn.
- **FR-002**: The home card's heading MUST be the page title. It remains the card's one top-level heading.
- **FR-003**: The home card MUST NOT draw a tagline line.
- **FR-004**: The home card's buttons MUST come only from the `home-buttons` menu, under the stage 1 rules: only
  links with a label and an address starting with one slash (not two, not a backslash) or `https://`, at most
  the first two, the first styled as the main action. With no usable link the card MUST draw no buttons and
  nothing in their place (User Story 2, scenario 1).
- **FR-005**: The contact page's note MUST come only from the page body, under the stage 1 rules (headings of
  level 3 or none; a body of only pictures counts as empty). With no body text the page MUST draw the title, the
  form and the privacy sentence with no note (User Story 2, scenario 2).
- **FR-006**: Every other page and template MUST draw as it does today. The cache tags (including
  `emdash:menu:home-buttons` on the home page only) MUST NOT change.

**The model baseline, types and fixtures (agent)**

- **FR-007**: `seed/seed.json` MUST hold `pages` with exactly 10 fields, as listed in User Story 4. The seven
  removed entries MUST go, with the two link-address patterns. Nothing else in the file may change. The
  round-trip test MUST still pass byte for byte.
- **FR-008**: `emdash-env.d.ts` MUST be regenerated from the edited seed with
  `node scripts/operations/model-change.ts types` (a local command that makes no network call). The byte-for-byte
  types test MUST pass.
- **FR-009**: `seed/fixtures.json` MUST hold the same model, so its model-equality test passes. The fixture page
  entries MUST NOT set any of the seven fields. The fixture site MUST keep a home page whose `home-buttons` menu
  gives two buttons, and a contact page whose body is the note. It MUST keep pages that exercise the
  empty-new-place cases where a seeded test needs them, without using a removed field to do it.
- **FR-010**: `LINK_TARGET` MUST stay, because the `home-buttons` reader uses it. The seed tests MUST stop
  asserting it on the two removed fields, and MUST still assert the rule itself.

**Tests (agent)**

- **FR-011**: Following Principle I, each behaviour change (FR-001 to FR-005) MUST start with a test that fails on
  the current code, at the cheapest layer that can observe it: unit tests for the page reader and the button
  choice, component tests for the home and contact templates, and the seeded-site tests for the fixture home
  heading and buttons. The plan maps every removed assertion to where its behaviour is now covered, or states
  that the behaviour itself is gone (the fallbacks and the tagline).
- **FR-012**: The accessibility checks on the home and contact templates MUST still pass with the new-place
  content and with an empty new place: WCAG 2.2 AA, one `h1` on the home page, no empty link or button.

**Docs (agent)**

- **FR-013**: `docs/content-model.md` MUST list `pages` with the 10 fields. Its template notes MUST say that the
  home card's name is the title, its buttons come from the `home-buttons` menu only, and the contact page's note
  is its body only, with nothing drawn when either is empty. Until Don's removal runs, the seven fields may still
  show in the admin but are no longer read. The doc MUST say so in one sentence that names the removal step.
- **FR-014**: `docs/writing.md` MUST drop the stage 2 instructions that are now wrong or done, including the
  step that says to empty `intro_link_url` and `intro_second_link_url`. It MUST say plainly that those two cannot
  be emptied because of their save rule, that this does not matter, and that `remove-field` deletes their values
  with the fields. Its home and contact template notes MUST match FR-002 to FR-005, with no tagline.
- **FR-015**: Row E2 of `docs/complexity-review.md` MUST record stage 3: the fields and fallbacks removed from
  the code, the seed baseline at 10 `pages` fields, the two patterns gone, and the stage 2 facts (menu, contact
  body, title, tagline dropped, the two address fields not emptiable). It MUST state that the deployed model
  reaches 10 fields when Don's preview and production `remove-field` runs are done, and that the `baseline` run
  is the check. It MUST correct the "empties the old fields" wording. It MUST end at "17 to 10" with −7.
- **FR-016**: The docs MUST give Don's steps as in "The order of steps", with full commands and real collection,
  field and database names, in one place (`docs/writing.md` or `docs/operations.md`, the plan chooses). The
  others link to it. The pull request body MUST repeat steps 2 to 6 under its preview-checks heading.

**Don's steps (encoded as constraints, not agent work)**

- **FR-017**: Before approving the pull request, Don MUST see the branch preview's `/` and `/contact/` show the two
  buttons and the note (step 2). If the shared preview database lacks stage 2, Don either repeats stage 2 in the
  preview admin or refreshes the preview from production with `pnpm content:pull --to preview --reset
  --preview-url https://br-060-page-fields-removal-dcc-web.drc-dev.workers.dev` and then the pull it prints. The
  refresh is the stronger check, because the preview then holds production's content. The tasks mark this
  `[PREVIEW-CHECK]`.
- **FR-018**: The preview removal (step 3) MUST happen before the production removal. The production removal
  (step 5) MUST happen only after the merged code is live on production and Don has looked at `/` and
  `/contact/` there. A production backup MUST be taken immediately before it. No agent runs either.
- **FR-019**: After the production removal, Don MUST take a second backup and run `baseline` on it (step 6).
  The expected result is no change. Any difference is recorded as a follow-up issue, not committed in passing.
- **FR-020**: The values still in the seven fields on production (at least `/contact/` and `/writing/` in the two
  address fields) MUST NOT be emptied by hand first. Nothing reads them after the merge, `remove-field` deletes
  them with the columns, and the backup before step 5 keeps them.

### Key Entities

- **`pages` collection**: 10 fields after this change. The home template uses `title` (the card name),
  `intro_photo`, `intro_bio` and the body. The contact template uses the body as its note.
- **`home-buttons` menu**: the only source of the home card's buttons. Created by Don in stage 2; seeded empty in
  the baseline and filled in the fixtures.
- **The seven removed fields**: `intro_name`, `intro_tagline`, `intro_link_label`, `intro_link_url`,
  `intro_second_link_label`, `intro_second_link_url` and `contact_note`. They are removed from the baseline by
  the pull request and from each deployed database by Don's `remove-field` run.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `pages` has 10 fields in the committed baseline, and 10 in each deployed content database once
  Don's two runs are done. That is 7 fewer, the −7 of row E2.
- **SC-002**: The live `/` and `/contact/` look the same before the deploy, after it, and after each removal run:
  the same buttons, the same note, the same heading, and no tagline.
- **SC-003**: A search of `src/`, `tests/`, `seed/`, `emdash-env.d.ts` and `docs/` finds none of the seven field
  names. The only exceptions are the historical record in row E2 and the stage 3 step commands in the docs.
- **SC-004**: The home and contact templates pass the automated WCAG 2.2 AA checks with filled and with empty
  new places, and the full gate passes in CI.
- **SC-005**: Don's `baseline` run after the production removal reports no change to `seed/seed.json` or
  `emdash-env.d.ts`.

## Assumptions

- The production `home-buttons` menu, the Contact body and the home title are as described in Context 2. Step 4
  (Don's look at production after the deploy) confirms it. If production turned out to lack them, the visitor
  would see the empty-new-place pages of User Story 2, with nothing broken. Don fixes that in the admin, which
  needs no deploy.
- Judgment call: step 2 uses this branch's preview with the new code, not production with the stage 1 code.
  Stage 1 code would hide an empty new place behind the fallback, so only the new code shows whether the new
  places really hold the content.
- Judgment call: the seed is edited by hand in the pull request, then `types` is run, as the procedure allows.
  The alternative is a `baseline` run from a production dump, which only Don can take, and it would come after
  the removal. The hand edit keeps the code and the baseline in one pull request. Don's later `baseline` run
  checks it.
- Judgment call: the preview undo point is a D1 Time Travel bookmark, because `backup-content.sh` backs up
  production only. Reading the bookmark changes nothing.
- The production URL `https://www.doncoleman.ca/` is the main address (memory "www main address 034").
- No recurring cost is added (Principle VIII). No API endpoint, binding or migration changes (Principle IV). No
  personal data is involved (Principle VI).
- Accessibility: every public page touched (home and contact) MUST meet WCAG 2.2 AA (Principle IX), in both the
  filled and the empty-new-place states.
