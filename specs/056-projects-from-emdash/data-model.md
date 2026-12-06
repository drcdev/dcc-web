# Data model: Serve project stories from EmDash (slice 10)

What the templates read, what the model changes, and what the fixture seed gains. Research items are
`research.md` R1 to R16. The full field table is `docs/content-model.md`, "Project stories (`projects`)";
it is not repeated here.

## 1. Project (EmDash `projects` entry), as the templates read it

| Field | Read as | When missing or unusable (FR-013, Edge Cases) |
|---|---|---|
| `slug` | the address, `/projects/<slug>/` | — (EmDash requires it). A slug a code route owns under `/projects/` is left out of every list (none exists today) |
| `title` | `title` | required by the model; an empty string leaves the entry out of lists rather than failing |
| `problem` | `problem` | required by the model (rule in the label, section 3); empty → the line is left out |
| `description` | meta description | empty → the site default |
| `project_status` | `status` (`shipped`, `experiment`, `in-progress`, `retired`) | an unknown value → no status pill |
| `date` | `date`, the sort key (newest first, today's tie-break) | an unparseable date sorts last |
| `list_image` (+ `list_image_description`) | the row picture, through EmDash `<Image>` at today's widths | missing or not in the library → the row has no picture; no alt → decorative (`alt=""`) |
| `share_image` | 1200 px JPEG (`format: "jpeg"`) for `og:image` | none → the site default sharing image |
| `demo_url`, `demo_title` | the open-demo link | none → no link |
| `stand_in_url`, `stand_in_label` | the stand-in link and its "not a live demo" note | left out when a demo is set (lost rule 13) |
| `source_url` | the source-code link | none → no link |
| `invitation` | the invitation sentence | empty → today's standard sentence |
| `replaced_by` (reference, relation `project_replacement`) | `getEmDashEntry(..., { references: { replaced_by } })`, first published entry | ignored unless retired (14); wins over the name (15); a draft, trashed, missing or self target is not returned or is dropped → retired note with no replacement (17) |
| `replaced_by_name`, `replaced_by_url` | a replacement not on the site; linked only when the address is set and https | address without a name is ignored (16) |
| `diagram` | not read by templates; the upload field that lets an SVG into the library | — |
| `content` | Portable Text, drawn by `EntryBody.astro` | empty → no body; any shape drawn as written (20, 32) |
| `terms.tag` | themes: label for pills and the filter, slug for the filter key | none → no pills; repeats shown once; any number shown (11, 12) |
| `terms.category` | ignored | — |
| status (draft or published) | visitors see published only (EmDash) | a draft answers 404 everywhere (FR-017) |

## 2. View shapes

Today's file-based shapes are kept where the components can keep them; the new reader
(`src/lib/cms/projects.ts`) builds them from entries.

- **`ProjectSummary`** (index rows, filter, story navigation, Start here items):
  `{ slug, href, title, problem, status, date, themes: { key, label }[], listImage?: { value, alt },
  minutesRead }`. `minutesRead` comes from the body with `readingMinutes` (research R14).
- **`ProjectView`** (story page): `ProjectSummary` plus `{ id, description, shareImage?, buildLinks:
  { demo?: { href, title }, standIn?: { href, label }, source? }, invitation?, replacement?: { name,
  href? }, content, isPreview, previous?: { slug, title }, next?: { slug, title } }`. `buildLinks` already
  applies lost rule 13; `replacement` already applies 14 to 17.
- **`StoryHeader` props** gain `buildLinks`; `BuildLinks.astro` takes its links as props instead of
  reading `Astro.locals.project` (which goes away with `src/env.d.ts`'s `project` entry).
- **Cache hint**: `CmsCacheHint` (`src/lib/cms/posts.ts`), unchanged.

## 3. Model change (Don applies it; this PR updates the baseline)

| Where | Change |
|---|---|
| `projects.problem.label` | `Problem` → `Problem: one sentence, at most 140 characters, ending in . ? or !` |
| `projects.problem.validation` | unchanged (`maxLength: 140`, the one-sentence pattern); the script reads it back to prove it (research R8) |

Applied to the shared preview database, then production, by `scripts/operations/migrate-projects.sh`
through `scripts/operations/project-model.ts`. `seed/seed.json` and `seed/fixtures.json` change the same
label in this pull request.

## 4. Reusable section (EmDash Sections library)

| Key | Value |
|---|---|
| `slug` | `project-story` |
| `title` | `Project story` |
| `description` | `The four parts of a project story and an empty comparison table.` |
| `keywords` | `project`, `story`, `options` |
| `content` | `h2` Problem; empty paragraph; `h2` Options; empty paragraph; table (`hasHeaderRow: true`, header `Option`, `Criterion 1`, `Criterion 2`, `Criterion 3`; one row of empty cells); `h2` Build; empty paragraph; `h2` Lessons; empty paragraph |

The same entry sits under `sections` in `seed/seed.json` and `seed/fixtures.json`. The round script reads
it from `seed/seed.json` and creates it on a live database only when `project-story` is absent.

## 5. Redirect map

`_emdash_redirects`, read only through `src/lib/cms/redirects.ts` (unchanged). Project rules read
`/projects/<old>/` → `/projects/<new>/`. The resolver in `resolve-posts.ts` takes the prefix (research R5).

## 6. File data that stays (until slices 9 and 11)

- `src/content/reading-paths/*.yaml`: items keep `project: <slug>`, but the rule changes from
  `reference("projects")` to a plain slug (the collection is gone), as slice 8 did for posts. The
  cross-file check that a named project file exists is removed (FR-026); a missing project is left out at
  render.
- `src/content/pages/projects.mdx` (landing file: menu entry, title and intro of `/projects/`): stays.
- `src/config/projects.ts` (`PROJECT_FILTER_THRESHOLD = 10`): stays; the fixture build still rewrites it.

## 7. Test data additions (`seed/fixtures.json`, FR-028)

The seed gains only what a test needs and lacks. Existing fixture projects: `draft`, `every-part`,
`every-setting`, `minimal`, `retired` (replaced by `minimal`).

| Need (FR-028) | Seed change |
|---|---|
| Reusable section | `sections: [project-story]` (section 4) |
| Problem label with the rule | the label change (section 3) |
| Four headings and a comparison table | already in every fixture project |
| A picture with alt text and no caption | `every-part`: one image block after the Problem heading, alt set, no caption, naming a fixture media id with width and height |
| A captioned diagram | `every-part`: one image block in Build pointing at a small fixture SVG under `tests/fixtures/seed/media/projects/every-part/diagram.svg`, with alt, caption, width and height |
| A body picture with no alt text | `every-setting`: one image block with empty alt |
| Build links in the header | `every-setting` (demo and source) and `every-part` (stand-in and source), already there |
| Both demo and stand-in | `every-setting` gains `stand_in_url` (the demo wins) |
| Retired with a picked replacement | `retired` (already) |
| Retired with a named replacement | new `retired-named`: retired, `replaced_by_name` (a long name, over 60 characters, so the 320 px reflow check of FR-012 has a long note to wrap) and an https `replaced_by_url`, no relation |
| Retired whose picked replacement is a draft | new `retired-to-draft`: retired, `replaced_by: "$ref:projects:draft"`; the seeded test proves EmDash returns no replacement and the note is drawn without one (lost rule 17 depends on EmDash, so it is tested on the seeded server) |
| Renamed project with its forward | redirect `/projects/fixture-old-project/` → `/projects/minimal/`; reading path `fixture-path-two` names `fixture-old-project` |
| A project with no tags | `retired-named` has no tags |
| A project that is not retired with a replacement name set | `minimal` gains `replaced_by_name` (ignored) |
| Draft | `draft` (already) |

The seeded server counts change (6 published projects and 1 draft, instead of 4 and 1), so the fixed expectations
in the rewritten tests name these slugs; `tests/unit/content-model/fixture-seed.test.ts` checks each row
above is present.

## 8. Cache tags

| Response | Tags |
|---|---|
| `/projects/` | `projects` (+ adapter's `astro-path:` and `astro-version:`) |
| `/projects/<slug>/` | `projects`, entry id, replacement's id |
| `/` | `posts`, `projects` |
| `/sitemap-writing.xml` | `posts`, `projects` |
| a `_preview` response, a 404, a 5xx | none; `no-store` |
