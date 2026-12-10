# Feature Specification: Page fields to built-ins, stage 1

**Feature Branch**: `059-page-fields-built-ins`

**Created**: 2026-12-09

**Status**: Draft

**Input**: Item E2 of `docs/complexity-review.md` ("E. Content model and EmDash built-ins"): "Pages from 17
fields to 8. The two home buttons become a third menu (label, address and order are built in). The contact note
becomes the contact page's own body, which that template never draws today. `intro_name` already falls back to
the title; `intro_tagline` folds into the bio or site settings." (−7 fields; "A menu has no draft. Two validation
patterns go with the link fields.") Don's instruction: work in stages as E1 did. The code reads the new place
first and falls back to the old field, so nothing depends on when Don moves the values. Don creates the menu and
moves the values himself in the EmDash admin, preview first, and runs every model change himself with
`scripts/operations/model-change.ts`, preview database first. `description` and `share_image` stay: their
removal is folded into E3.

## Context and fixed decisions

These are constraints, not open questions:

1. **This run is stage 1 only**, as E1's #286 was: the site learns to read the new places, with the old fields as
   the fallback. No field is removed and no model change is made in this run.
2. **Stage 2 is Don's, in the EmDash admin**, preview first and then production, once stage 1 is live: he
   creates the third menu and puts the two home buttons in it, moves the contact note into the contact page's
   body, makes the home page's title the name on the card, and moves the tagline wording into the bio or drops it
   (see FR-011). Agents never sign
   in to the admin and never edit content (constitution Principle II, `CLAUDE.md` "Content"). The pipeline stops
   and asks Don before any step that needs him there.
3. **Stage 3 is a later run**: it removes the seven fields with `scripts/operations/model-change.ts
   remove-field`, which Don runs himself on the preview content database first (Principle V), and removes the
   fallbacks this run adds. The pipeline stops and asks before any model change.
4. **`description` and `share_image` stay on pages** in every stage of E2; their removal is in E3.
5. **A full local gate needs Don's go-ahead.**

### What the tree does today (checked on `origin/main` at 8a8ac26e)

- `pages` has 17 fields (`seed/seed.json`): `title`, `description`, `path`, `template`, `share_image`,
  `feature_image`, `intro_photo`, `intro_name`, `intro_tagline`, `intro_bio`, `intro_link_label`,
  `intro_link_url`, `intro_second_link_label`, `intro_second_link_url`, `contact_note`, `content`,
  `content_after`.
- The home template's introduction card draws a photo, a name (the page's one top-level heading), a tagline, a
  bio, the social links and 0 to 2 buttons. The first button is styled as the main action, the second as a
  secondary one. A button is drawn only when both its label and its address hold text.
- `intro_link_url` and `intro_second_link_url` each carry a save-time pattern: the address must start with one
  slash (not two, not a backslash) or with `https://`. These are the two validation patterns the row names.
- The site has two menus, `header` and `footer`, both read for every page through EmDash's menu reader; a link to
  a page follows the page's path, a link to an unpublished page is left out, a custom address is kept as written,
  a child link is drawn flat after its parent, and the menus' cache tags go on the page. If a menu read fails,
  the route answers the error page.
- The contact template draws the title, the note (plain-text paragraphs split on blank lines, markup kept as
  text) beside the form, the form, and the privacy sentence. It never draws the page's `content` body.
- When `intro_name` is empty, the home card uses the page's `title` for its heading. On the home page the
  document title is the site name unless the SEO panel sets one, so the page `title` shows only on the card.
- `intro_tagline` is read only by the home card, as the line under the name.
- The site reads no EmDash site settings today: its name, description and default share image are in code. EmDash
  has a site-settings `tagline`, and production already has a title and tagline set there ("Checked against
  production" in the review). Moving site settings into the CMS is row E5.

## Clarifications

### Session 2026-12-09

- Q: Where should the line under the name on the home card come from once `intro_tagline` is gone? → A: The
  bio (option B). In stage 2 Don moves the tagline wording into `intro_bio` (or drops it) and empties
  `intro_tagline`. This run adds no site-settings read and no purge; the existing `intro_tagline` read stays as the
  fallback until stage 3 removes the tagline line from the card.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Home buttons from a menu (Priority: P1)

Don edits the home page's buttons as a menu in the EmDash admin, where label, address and order are built in and
a link to a page follows that page's path. Until he has made the menu, visitors keep seeing the buttons from the
old fields.

**Why this priority**: The buttons are four of the seven fields and two of the save-time patterns, and the
menu is a new place the site must read before Don can fill it.

**Independent Test**: On the seeded site, a home page with the new menu filled draws the menu's links as its
buttons; with the menu absent or empty it draws the buttons from the old fields, exactly as today.

**Acceptance Scenarios**:

1. **Given** the home-buttons menu has two links, **When** a visitor opens the home page, **Then** the card's
   buttons are those two links, in the menu's order, the first styled as the main action and the second as the
   secondary one, and the old button fields are ignored.
2. **Given** the home-buttons menu does not exist, or has no link the site can draw, **When** a visitor opens the
   home page, **Then** the buttons come from the old fields as they do today.
3. **Given** a menu link points at a page, **When** that page's path changes, **Then** the button follows the
   new path; **when** the page is a draft or gone, **then** that button is left out.
4. **Given** Don saves the home-buttons menu, **When** the save completes, **Then** the cached home page is
   purged for that menu, as a header or footer change purges today.

---

### User Story 2 - Contact note from the page body (Priority: P1)

Don writes the note beside the contact form as the contact page's own body, with the editor's built-in blocks,
instead of in a plain-text field.

**Why this priority**: The contact template ignores the body today, so a field duplicates what the body is for.

**Independent Test**: On the seeded site, a contact page whose body holds text draws that body beside the form;
one whose body is empty draws the old note; one with neither draws the form alone.

**Acceptance Scenarios**:

1. **Given** a contact page whose body holds text, **When** a visitor opens it, **Then** the body is drawn where
   the note is drawn today, beside the form, with the same layout, and the old note field is ignored.
2. **Given** a contact page whose body is empty and whose note field holds text, **When** a visitor opens it,
   **Then** the note is drawn as today.
3. **Given** both are empty, **When** a visitor opens it, **Then** the page draws the form and the privacy sentence
   with no note, as today.
4. **Given** any of the above, **Then** the form, its privacy sentence, the Turnstile check and the content
   security policy behave exactly as today.

---

### User Story 3 - Name and tagline without their own fields (Priority: P2)

The name on the home card is the page's title, and the tagline wording moves into the bio (or is dropped), so
the two fields can be removed in stage 3 without changing what visitors see.

**Why this priority**: Neither needs new code: the name's fallback to the title exists, and the tagline line is
drawn from `intro_tagline` only while it holds text, which it stops doing once Don empties it in stage 2.

**Independent Test**: On the seeded site, a home page with `intro_name` empty shows its title as the card
heading (already covered); a home page with `intro_tagline` set draws the line under the name, and one with it
empty draws no such line.

**Acceptance Scenarios**:

1. **Given** `intro_name` is empty, **When** a visitor opens the home page, **Then** the card heading is the
   page's title (today's behaviour, kept).
2. **Given** `intro_tagline` holds text, **When** a visitor opens the home page, **Then** the line under the name
   is that text (today's behaviour, kept); **given** it is empty, **then** the line is left out and any tagline
   wording Don moved into the bio shows in the bio paragraph.

---

### Edge Cases

- The menu holds more than two links: only the first two the site can draw become buttons (the card's design has
  two); the rest are ignored, and the docs say so.
- A menu link with an empty label, or an address that is neither on this site (one leading slash) nor `https://`,
  is left out and the next usable link takes its place. This keeps the rule the two field patterns enforce today,
  which a menu does not check on save.
- A menu has no draft: a saved change is live within the cache lifetime. Don makes the menu on the preview first.
- The menu exists but every link is unusable: the old fields are used, so a half-made menu never empties the card.
- A home-buttons menu read that fails answers the error page, as a failed header or footer read does today; a
  menu that simply does not exist is not a failure.
- A contact body with only empty blocks counts as empty, so the old note is drawn.
- A contact body holding a picture, list or link is drawn with the site's built-in block renderers and styles,
  inside the note area, never inside the form.
- A page with the contact template other than `/contact/` follows the same rules.
- The home-buttons menu is not drawn anywhere else: not in the header, the footer or the sitemap.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The site MUST read a third EmDash menu, named `home-buttons` (label "Home buttons"), for a page
  drawn with the home template, and only for that template.
- **FR-002**: A home-buttons link MUST resolve its address by the same rules as the header and footer menus (a
  page link follows the page's path, a link to an unpublished or missing page is left out, a custom address is
  kept as written, children are drawn flat after their parent).
- **FR-003**: A home-buttons link MUST also be left out when its label is empty or its address does not start with
  one slash (not two, not a backslash) or with `https://`.
- **FR-004**: When the home-buttons menu yields at least one usable link, the card MUST draw the first two usable
  links as its buttons in the menu's order (first as the main action, second as the secondary one) and MUST NOT
  draw buttons from `intro_link_*` or `intro_second_link_*`.
- **FR-005**: When the home-buttons menu does not exist or yields no usable link, the card MUST draw its buttons
  from the four old fields exactly as today.
- **FR-006**: A home page MUST carry the home-buttons menu's cache tag, so saving the menu purges it. A failed menu
  read MUST answer the error page; a missing menu MUST NOT.
- **FR-007**: The header, the footer and every other page MUST behave as today; no other template reads the new
  menu.
- **FR-008**: When the contact page's body holds text, the contact template MUST draw the body, through the site's
  built-in block rendering, in the note area beside the form, and MUST NOT draw `contact_note`.
- **FR-009**: When the contact page's body holds no text, the contact template MUST draw `contact_note` as today,
  and with neither it MUST draw no note.
- **FR-010**: The contact form, its privacy sentence, its Turnstile check and the page's content security policy
  MUST be unchanged in every case.
- **FR-011**: The tagline's new place is the bio: in stage 2 Don moves the wording into `intro_bio` (or drops it)
  and empties `intro_tagline`. The line under the home card's name MUST keep coming from `intro_tagline` as today,
  as the fallback until stage 3, and MUST be left out when it is empty. This run MUST NOT add a site-settings read
  or a purge for site settings; stage 3 removes the tagline line from the card with the field.
- **FR-012**: The card heading MUST keep using `intro_name` and falling back to the page's title; this run changes
  nothing there.
- **FR-013**: The committed seed baseline (`seed/seed.json`) and the fixture seed MUST list the `home-buttons`
  menu (empty in the baseline, filled in the fixtures), and `docs/content-model.md` MUST describe it, so the
  three stay pinned to one another.
- **FR-014**: No field MUST be removed and no field's save-time rule changed in this run; `description` and
  `share_image` stay.
- **FR-015**: The seeded test site MUST hold entries that exercise each case: the menu filled, the menu absent or
  unusable with the old fields filled, a contact page with a body, one with only the old note, and one with
  neither, plus a home page with `intro_tagline` set and one with it empty.
- **FR-016**: `docs/content-model.md` and `docs/writing.md` MUST say where Don now writes the buttons, the contact
  note and the tagline (in the bio), that the old fields are read only as a fallback until stage 3, that a menu has no draft,
  and that only the first two usable menu links show.
- **FR-017**: Row E2 of `docs/complexity-review.md` MUST be updated with what stage 1 did, what the row got wrong
  or left out, and stages 2 and 3 as left to do, in the form E1's row uses.
- **FR-018**: Every page this change touches MUST meet WCAG 2.2 AA (constitution Principle IX): the buttons keep
  their accessible names (the link labels), focus order, 44 px targets, contrast in both themes and forced
  colours; the contact body keeps a correct heading order and the form keeps its labels and error messages.

### Key Entities

- **Home-buttons menu**: an EmDash menu, `home-buttons`, whose ordered links are the home card's buttons. No
  draft; saving it purges by its cache tag.
- **Contact page body**: the existing `content` rich-text field of a page with the contact template, drawn as the
  note beside the form.
- **Tagline's new place**: the existing `intro_bio` field; no new read (FR-011).
- **Old fields (fallback until stage 3)**: `intro_link_label`, `intro_link_url`, `intro_second_link_label`,
  `intro_second_link_url`, `contact_note`, `intro_tagline`, `intro_name`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With stage 1 deployed and no admin change made, the home page and the contact page on preview and
  production look and behave as they did before (same buttons, note and tagline).
- **SC-002**: After Don fills the menu and the contact body (stage 2), the home buttons and the contact note come
  from them, with no deploy.
- **SC-003**: After stage 2 the seven old fields are empty or ignored on every live entry, so stage 3 can remove
  them (pages 17 to 10 fields; 8 once E3 removes `description` and `share_image`) with no visible change.
- **SC-004**: The accessibility scan and the policy-violation check find no new failures on the home and contact
  pages in either theme.
- **SC-005**: Saving the home-buttons menu shows on the home page within the same time as a header menu change
  (about a minute, six at worst).

## Assumptions

- The menu name `home-buttons` and its label are an agent choice; Don creates it with exactly that name.
- The card stays at two buttons, matching its design and the old fields; a third link is ignored, not drawn.
- The address rule of the old field patterns is kept by the reader (FR-003), because a menu checks no address on
  save and Principle V forbids a template failing on content it cannot use.
- Adding the empty menu to the committed seed baseline is a baseline edit, not a model change: menus are content
  (Principle V) and the seed is not applied to any live database. Production differs from the baseline by this
  one menu until Don creates it in stage 2.
- The menu is read only for the home template, so no other page gains a read.
- The home page's title is not shown in the document title (the site name is, unless the SEO panel sets one), so
  Don can set the title to his name in stage 2 without changing the browser tab.
- Stage 2 checks for Don on the preview: the home buttons and the contact note after he fills the menu and body.
