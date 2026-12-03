# Data model: the EmDash content model (`seed/seed.json`)

**Feature**: `053-emdash-install` | **Date**: 2026-12-02 | **Research**: R3, R4

This is the design. Implementation writes it as `seed/seed.json`, whose format is EmDash 1.7.0's
`SeedFile` type, and as `docs/content-model.md`, the plain-language description. A test holds
the seed, the description and the generated `emdash-env.d.ts` equal (spec FR-021). Nothing here is filled with entries. Slices 8 to 11 fill each
collection, and slice 6 writes the fixture seed.

## EmDash's rules for the model

These come from `dist/validate-*.mjs` and `dist/types-*.mjs` in 1.7.0.

- **Slugs.** Collection and field slugs start with a letter and use lower-case letters, digits
  and underscores. That is why the slugs below use `snake_case`.
- **Reserved field slugs.** `id`, `slug`, `status`, `author_id`, `primary_byline_id`,
  `created_at`, `updated_at`, `published_at`, `scheduled_at`, `deleted_at`, `version`,
  `live_revision_id`, `draft_revision_id`, `terms`, `bylines` and `byline`. **Today's project
  `status` therefore becomes `project_status`.**
- **Reserved collection slugs.** `content`, `media`, `users`, `revisions`, `taxonomies`,
  `options`, `audit_logs`, `reorder` and `relations`.
- **Field types.** `string`, `text`, `url`, `slug`, `number`, `integer`, `boolean`, `datetime`,
  `select`, `multiSelect`, `portableText`, `json`, `repeater`, `blocks`, `image`, `file` and
  `reference`.
- **Rules a field can carry.**
  - `required` and `unique`.
  - Under `validation`:
    - `minLength`, `maxLength` and `pattern` for string-shaped fields.
    - `min` and `max` for numbers.
    - `options` for `select`.
    - `subFields`, `minItems` and `maxItems` for a repeater.
    - `allowedMimeTypes` for `image` and `file`.
    - `relation` and `relationSide` for `reference`. How many entries a reference field takes comes
      from the relation's limits (`maxChildrenPerParent`, `maxParentsPerChild`), not from a `multiple`
      rule on the field. `relationSide` is needed on a self-relation, where both ends are one collection.
- **Repeater sub-fields.** They can only be `string`, `text`, `url`, `number`, `integer`,
  `boolean`, `datetime`, `select` or `image`. They carry `required` and `options`, but no length
  rule.
- **Built in, and not modelled again:**
  - slug (the address part)
  - draft and published state
  - revisions
  - publish date (`publishedAt`)
  - signed preview links
  - SEO fields (support `seo`)
  - taxonomy terms (`terms`)
  - an image's alt text and caption (stored on the media item and the image value)

**On every collection**:

- `commentsEnabled: false`
- `supports` includes `no-scheduling`, because there is no cron (FR-020)
- `search` is not in `supports`, because the site has no search
- edit locking stays on, the default

"Draft" and "published" are EmDash's own states. They replace today's `draft` and `visible`
flags.

## Collections

The `Rule` column gives the field rule carried in the seed. "Lost" means today's rule cannot be
expressed as a field rule. Lost rules are listed in `docs/content-model.md` (FR-019) and
summarised at the end of this page.

### `posts`: Post (filled in slice 8)

`labelSingular: "Post"`, `supports: ["drafts", "revisions", "preview", "seo", "no-scheduling"]`,
`urlPattern: "/writing/{slug}/"`, `titleField: "title"`, `dateField: "date"`.

| Field | Type | Rule | From `postSchema` |
|---|---|---|---|
| `title` | string | required, minLength 1 | `title` |
| `summary` | text | required, minLength 1 | `summary` |
| `date` | datetime | required | `date` |
| `updated` | datetime | — (not before `date`: lost) | `updated` |
| `feature_image` | image | — (alt text required: lost; caption is the image's own) | `featureImage.{src,alt,caption}` |
| `featured` | boolean | defaultValue `false` | `featured` |
| `content` | portableText | — | the MDX body |

- **Topics** are terms in EmDash's built-in `category` taxonomy (Categories). Several rules are
  lost: at least one topic, no repeats, at most one series, and the near-miss typo check.
- `draft` is EmDash's draft state.
- **`date` and the publish date.** `date` is shown on the post and sorts posts. EmDash's
  `publishedAt` records when Don published, is not shown, and may differ.

### `pages`: Page (filled in slice 9)

`labelSingular: "Page"`, `supports: ["drafts", "revisions", "preview", "seo", "no-scheduling"]`,
`titleField: "title"`. There is no `urlPattern`, because a page's address is its `path`.

| Field | Type | Rule | From `pageSchema` / spec |
|---|---|---|---|
| `title` | string | required | `title` |
| `description` | text | required | `description` |
| `path` | string | required, unique, pattern `PAGE_PATH` (below) | the file path (`addressFromPath`) |
| `template` | select | required, options `default`, `home`, `about`, `contact`; defaultValue `default` | which route draws the page today |
| `share_image` | image | — | `image.{src,alt}` |
| `feature_image` | image | — | `featureImage.{src,alt,caption}` |
| `intro_photo` | image | — | `intro.photo` |
| `intro_name` | string | — | `intro.name` |
| `intro_tagline` | string | — | `intro.tagline` |
| `intro_bio` | text | — | `intro.bio` |
| `intro_link_label` | string | — | `intro.cta.label` |
| `intro_link_url` | string | pattern `LINK_TARGET` | `intro.cta.href` |
| `intro_second_link_label` | string | — | `intro.secondaryCta.label` |
| `intro_second_link_url` | string | pattern `LINK_TARGET` | `intro.secondaryCta.href` |
| `contact_note` | text | — | the contact page's note (roadmap "lost" 18) |
| `content` | portableText | — | the MDX body |
| `content_after` | portableText | — | About's text after the career timeline (decision 3) |

- **The slug and the path.** The built-in slug cannot hold a slash, so it is only the entry's
  unique name in the admin (for example `privacy-tempo`). `path` is the address.
- **What each template uses.** `default`: title, description, feature image, body. `home`: also
  the intro fields. `about`: also `content_after`, after the career timeline. `contact`: also
  `contact_note`, beside the form. A template ignores the fields it does not use.
- **The intro fields are all optional.** Today the intro is all or nothing, and that rule is
  lost. The home template leaves out what is missing.
- **The menu** replaces today's `nav`, `visible` and `draft` settings (see Menus).
- **The home page must always be visible** (`assertHomeVisible`). This rule is lost and is
  replaced by the draft state.
- **`PAGE_PATH`** is
  `^/(?!(?:writing|projects|api|files|404)(?:/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*/)*$`.
  - It allows `/`, `/about/` and `/privacy/tempo/`.
  - It refuses the code routes `/writing/...`, `/projects/...`, `/api/...`, `/files/...` and
    `/404/` (roadmap "lost" 3). `_emdash` and `_astro` can never match, because `_` is not
    allowed.
  - The reserved list is held in one exported constant (`src/lib/content-model.ts`, below). The
    test holds it equal to the top-level entries of `src/pages/` and `public/` whose names
    (without the file extension) could be a path segment, plus `api`, the Worker's own route
    (`run_worker_first`). Today that gives `writing`, `projects`, `404` and `files`, plus `api`.
- **Reserved segments, as built.** The test counts a name under `src/pages/` (minus `.astro` or `.ts`) and a
  *directory* under `public/`. A file with an extension under `public/` (`og-default.png`, `_headers`) is
  served at its exact name and cannot clash with an address that ends in a slash.
- **Seed patterns are JavaScript regular expression sources**, so a slash is written `\/` (the form
  `RegExp.source` gives), and the test compares each with the constant.
- **`LINK_TARGET`** is `^(\/(?![\/\\])|https:\/\/)`, today's `linkTarget`.

### `projects`: Project story (filled in slice 10)

`labelSingular: "Project"`, `supports: ["drafts", "revisions", "preview", "seo", "no-scheduling"]`,
`urlPattern: "/projects/{slug}/"`, `titleField: "title"`, `dateField: "date"`.

| Field | Type | Rule | From `projectSchema` |
|---|---|---|---|
| `title` | string | required | `title` |
| `problem` | string | required, maxLength 140, pattern `ONE_SENTENCE` | `problem` |
| `description` | text | required | `description` |
| `project_status` | select | required, options `shipped`, `experiment`, `in-progress`, `retired` | `status` (renamed: `status` is reserved) |
| `date` | datetime | required | `date` |
| `list_image` | image | required | `visual.{src,alt}` |
| `list_image_description` | text | — | `visual.description` (when the list picture is a diagram) |
| `share_image` | image | — | `image.{src,alt}` |
| `demo_url` | url | pattern `DRC_DEV` | `demo.href` |
| `demo_title` | string | — | `demo.title` |
| `stand_in_url` | url | pattern `HTTPS` | `standIn.href` |
| `stand_in_label` | string | — | `standIn.label` |
| `source_url` | url | pattern `HTTPS` | `source` |
| `invitation` | text | — | `invitation` |
| `replaced_by` | reference | relation `project_replacement`, side `child`, single | `replacedBy.project` |
| `replaced_by_name` | string | — | `replacedBy.name` |
| `replaced_by_url` | url | pattern `HTTPS` | `replacedBy.href` |
| `diagram` | image | `allowedMimeTypes: ["image/svg+xml", "image/png"]` | the story's diagram (`visuals.*` of kind `diagram`) |
| `content` | portableText | — | the MDX body, holding the four parts and the Options table |

- **Themes** are terms in EmDash's built-in `tag` taxonomy (Tags). Lost: one to four themes, and
  the spelling-variant repeat check (`themeKey`). Picking from the list replaces it.
- **Lost cross-field rules:** demo or stand-in but not both; a replacement only when retired; a
  project or a name but not both; `href` only with a name; one picture per part. The story's
  shape (`validateProjectStory`, `checkOptions`) is lost too (decision 15).
- **`diagram`** is the one SVG-enabled field (FR-003, spike question 9). Uploading through it
  puts the SVG into the media library, from where it is placed in the body. The library refuses
  SVG anywhere else.
- **`list_image`** takes the default image types and not SVG. A diagram used as the list picture
  is uploaded as PNG. `list_image_description` stays optional: today it is required only when the
  list picture is a diagram, a rule between two fields that is lost.
- **`visuals`** is not modelled: pictures sit in the body (decision 15).
- **`ONE_SENTENCE`** is `^(?![\s\S]*[.?!]\s+\S)[\s\S]*\S[.?!]$`, today's three problem rules in
  one. It behaves exactly as today: a decimal such as 1.5 passes, and an abbreviation followed by
  a space ("e.g. this") is refused.
- **`DRC_DEV`** is today's `^https:\/\/([a-z0-9-]+\.)*drc\.dev(\/[^\s]*)?$`.
- **`HTTPS`** is `^https:\/\/`.

### `career_steps`: Career step (filled in slice 11)

`labelSingular: "Career step"`, `supports: ["drafts", "revisions", "no-scheduling"]`,
`routable: false`, `titleField: "role"`.

| Field | Type | Rule | From `careerSchema` |
|---|---|---|---|
| `role` | string | required, maxLength 120 | `role` |
| `organization` | string | required, maxLength 120 | `organization` |
| `start` | string | required, pattern `^\d{4}-(0[1-9]\|1[0-2])$` | `start` |
| `end` | string | required, pattern `^(present\|\d{4}-(0[1-9]\|1[0-2]))$` (not before `start`: lost) | `end` |
| `scope` | text | required, maxLength 300 | `scope` |
| `decision` | text | maxLength 300 | `decision` |
| `changed` | text | maxLength 300 | `changed` |
| `wish` | text | maxLength 300 | `wish` |
| `next_move` | text | maxLength 300 | `nextMove` |
| `achievements` | repeater | subFields: `item` string required (200 limit: lost) | `achievements` |
| `leadership` | repeater | subFields: `item` string required (200 limit: lost) | `leadership` |
| `awards` | repeater | subFields: `name` string required, `year` integer required, `link` url | `awards` (https-only and 200 limit: lost) |
| `related_posts` | reference | relation `career_posts`, side `parent` (many, because the relation has no limit) | `posts` (no repeats, no draft posts: lost) |
| `volunteer` | boolean | defaultValue `false` | `volunteer` |

- The "one current role" check across steps is lost.
- **Order.** There is no position field. Steps are ordered as today (`orderSteps`): newest
  `start` first, and the newest is the current role. `start` and `end` are patterned text, not
  `datetime`, because they name a month and "present" is not a date.
- **Related posts** are listed in the order the relation keeps. Slice 11 decides whether its
  template orders them by date instead.

### `reading_paths`: Reading path (filled in slice 11)

`labelSingular: "Reading path"`, `supports: ["drafts", "revisions", "no-scheduling"]`,
`routable: false`, `titleField: "title"`.

| Field | Type | Rule | From `readingPathSchema` |
|---|---|---|---|
| `title` | string | required | `title` |
| `description` | string | required, maxLength `MAX_DESCRIPTION` (160), pattern `^(?![\s\S]*[.!?]\s+\S)[\s\S]*\.$` | `description` |
| `position` | integer | required, min 1, max `MAX_PATHS` (4) | `position` |
| `items` | repeater | minItems 1, maxItems `MAX_ITEMS` (5); subFields: `kind` select (`post`, `project`) required, `entry` string required | `items` |

- **Why a repeater with a kind and a slug, not references.** A reference field targets one
  collection, and a path mixes posts and projects in an order that matters. Both of today's
  paths show this. Two reference fields, one for posts and one for projects, would lose the
  order between them.
- **What that costs.** The editor cannot pick from a list, and a renamed entry is not followed.
  The template drops an item it cannot resolve, as Principle VI requires.
- **Kept:** one to five items, as the repeater's `minItems` and `maxItems`.
- **Lost:** a missing item, the same item twice, more than four paths, and two paths at one
  position.

### `now`: Now (filled in slice 11)

`labelSingular: "Now"`, `supports: ["drafts", "revisions", "no-scheduling"]`, `routable: false`,
`titleField: "working_on"`.

| Field | Type | Rule | From `nowSchema` / body |
|---|---|---|---|
| `updated` | datetime | required (not in the future: lost) | `updated` |
| `working_on` | string | required, maxLength 200, pattern `^[^\r\n]+$` | `workingOn` |
| `reading` | string | required, maxLength 200, pattern `^[^\r\n]+$` | `reading` |
| `mba_research` | string | required, maxLength 200, pattern `^[^\r\n]+$` | `mbaResearch` |
| `ai_experiments` | string | required, maxLength 200, pattern `^[^\r\n]+$` | `aiExperiments` |
| `open_to` | text | required | the body's sentence |
| `open_to_link_label` | string | required | the body's link text. The template links it to `/contact/`, so the link to the contact page is kept by code and is not a rule that can be broken |

- **Lost:** exactly one Now entry (EmDash has no single-entry collection, spec edge case), and
  the body's one-paragraph rule.

## Relations

| Slug | Parent | Child | Limits | Used by |
|---|---|---|---|---|
| `project_replacement` | `projects` (the replacement) | `projects` (the retired story) | `maxParentsPerChild: 1` | `projects.replaced_by` |
| `career_posts` | `career_steps` | `posts` | none | `career_steps.related_posts` |

A self-relation on `projects` is a documented relation shape (`SeedRelation`). Checked in EmDash 1.7.0:
`validateSeed()` accepts it, and applying the seed to an empty local database created both relations and
all 68 fields. The slug-string fallback is therefore not used.

## Taxonomies

| Name | Label | Collections | Hierarchical | Terms in the seed |
|---|---|---|---|---|
| `category` | Categories (singular Category) | `posts`, `projects` | yes | none (R3). Holds the post topics. A term's slug is the topic's address. Colour, description and series flag stay in `src/config/topics.ts` (decision 12) |
| `tag` | Tags (singular Tag) | `posts`, `projects` | no | none (R3). Holds the project themes. One term per theme, one spelling (label), one address (slug). It replaces free-text themes and `themeKey` matching |

These are the two taxonomies EmDash creates on every database (its migration `006_taxonomy_defs`),
both on `posts` only. The seed names them with their built-in name, label and shape and changes
only the collections. On a new database, applying the seed takes over a built-in definition that
still holds its defaults and writes the seed's label and collections, so no conflict is raised.
There is no custom taxonomy (clarification of 2026-12-02). Because both are on both collections,
the CMS does not stop a post having a tag or a project having a category. Post templates read
categories only and project templates read tags only, so a stray term shows nowhere. This is not
counted as a lost rule, because no file today has a place for it.

## Menus

| Name | Label | Items in the seed |
|---|---|---|
| `header` | Header | none (R3). It replaces `nav.location: header` on pages and the two landing files |
| `footer` | Footer | none. It replaces `nav.location: footer` |

- **Lost:** menu positions cannot clash (`nav.position`). Order is the menu's own drag order.

## What stays in code (FR-018)

- **The self-assessment definition** (`assessments` collection). It becomes a data module in
  slice 11 (decision 1).
- **Topic styling and series flags** (`src/config/topics.ts`), and the series images.
- **Blog settings** (`src/config/`).
- **The landing files' title** (`writing.mdx` and `projects.mdx`). The code routes own their
  heading. The menu label comes from the menu item.

## Shared constants (`src/lib/content-model.ts`)

One small module exports the patterns and limits that both the seed test and
`docs/content-model.md` refer to:

- `PAGE_PATH`
- `PAGE_RESERVED_SEGMENTS`
- `LINK_TARGET`
- `ONE_SENTENCE`
- `DRC_DEV`
- `HTTPS`

Where today's file schemas already export a constant (`projectStatuses`, `MAX_PATHS`,
`MAX_ITEMS`, `nowTopics`), the test imports that constant instead.

- **The seed stays plain JSON.** EmDash inlines it at build time, so it is not generated. The
  test compares each seed value with the constant, so a pattern that drifts fails the test.
- **The module lasts beyond slice 11.** After slice 11 removes the file schemas, it holds the
  only copy of each pattern. Slice 11 moves the remaining constants into it.

## State transitions

EmDash owns them: draft to published, published to unpublished, and revisions. Scheduling is
off on every collection (`no-scheduling`). Only Don publishes (Principle III). There is no agent
account in this slice (decision 14).

## Roadmap "lost" items 1 to 4, as the description records them

- **1.** Rules kept as field rules: required, length, pattern, range, unique, options, and a
  repeater's item count. Lengths count characters of the text, as today's schemas do. Lost:
  real-date checks beyond `datetime`, alt text on every image, no level-1 heading in a body, and
  image existence.
- **2.** Every cross-entry rule above.
- **3.** Page addresses that clash with code routes: kept, through `PAGE_PATH`.
- **4.** Project story shape: lost (decision 15).

## Lost rules and what covers each (spec FR-019, FR-019a)

`docs/content-model.md` carries this list, numbered, so the total can be counted against the
roadmap. "Template" means the template that reads the field must draw the page without failing
(Principle VI), in the slice named. "Editor" means Don's care when editing. "Replaced" means the
model's structure makes the rule unnecessary.

| # | Collection, field | Rule lost | Roadmap item | Covered by |
|---|---|---|---|---|
| 1 | posts, `updated` | not before `date` | 1 | Editor |
| 2 | posts, topics (Categories) | at least one topic | 1 | Template, slice 8 (no topic tags shown) |
| 3 | posts, topics (Categories) | no topic twice | 1 | Template, slice 8 (each term shown once) |
| 4 | posts, topics (Categories) | at most one series | 1 | Template, slice 8 |
| 5 | posts, topics (Categories) | near-miss typo check | 1 | Replaced: terms are picked from the list |
| 6 | posts, `feature_image` | alt text required | 1 | Slice 8 decides (spec follow-up) |
| 7 | pages, intro fields | all or nothing | 1 | Template, slice 9 (leaves out what is missing) |
| 8 | pages, home | always visible | 2 | Editor (the home page is published) |
| 9 | pages, `share_image`, `feature_image`, `intro_photo` | alt text required | 1 | Slice 9 decides (spec follow-up) |
| 10 | menus | positions cannot clash | 2 | Replaced: the menu's own order |
| 11 | projects, themes (Tags) | one to four themes | 1 | Template, slice 10 |
| 12 | projects, themes (Tags) | no spelling variant twice (`themeKey`) | 1 | Replaced: terms are picked from the list |
| 13 | projects, demo and stand-in | not both | 1 | Template, slice 10 |
| 14 | projects, replacement | only when retired | 1 | Template, slice 10 (ignored unless retired) |
| 15 | projects, replacement | a project or a name, not both | 1 | Template, slice 10 |
| 16 | projects, `replaced_by_url` | only with a name | 1 | Template, slice 10 |
| 17 | projects, `replaced_by` | the replacement exists and is not the story itself | 2 | Relation picker; template drops what it cannot resolve |
| 18 | projects, `list_image_description` | required when the list picture is a diagram | 1 | Editor |
| 19 | projects, `list_image`, `share_image`, `diagram` | alt text required | 1 | Slice 10 decides (spec follow-up) |
| 20 | projects, body | four parts in order, one picture per part, one Options table with one chosen option | 4 | None (decision 15); the reusable section in slice 10 |
| 21 | career_steps, `end` | not before `start` | 1 | Editor |
| 22 | career_steps, `achievements`, `leadership`, `awards.name` | at most 200 characters | 1 | Editor |
| 23 | career_steps, `awards.link` | https only | 1 | Template, slice 11 (drops a non-https link) |
| 24 | career_steps, `related_posts` | no post twice, no draft post | 2 | Template, slice 11 (drops repeats and unpublished posts) |
| 25 | career_steps | one current role, with no next move | 2 | Editor; template, slice 11 |
| 26 | reading_paths, `items` | each item exists | 2 | Template, slice 11 (drops it) |
| 27 | reading_paths, `items` | no item twice | 2 | Template, slice 11 |
| 28 | reading_paths | at most four paths, one per position | 2 | Template, slice 11 (shows at most four, by position) |
| 29 | now | exactly one entry | 2 | Template, slice 11 (copes with none or several) |
| 30 | now, `updated` | not in the future | 1 | Editor |
| 31 | now, body | one paragraph | 1 | Replaced: two fields |
| 32 | every body | no level-1 heading | 1 | Slice 8 decides (spec follow-up) |
| 33 | every body | alt text on every image | 1 | Slices 8 to 10 decide (spec follow-up) |
| 34 | every image | the file exists | 1 | Template drops a missing image |
| 35 | every date | a real calendar date written one way | 1 | Replaced: the `datetime` picker |
