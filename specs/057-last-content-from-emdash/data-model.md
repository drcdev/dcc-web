# Data model: slice 11 (career steps, reading paths, Now; the assessment module)

The stored model is unchanged: `seed/seed.json` and `docs/content-model.md` define `career_steps`,
`reading_paths`, `now` and the `career_posts` relation (slice 5). This page gives the shapes the readers
return to the templates, the rules each reader applies (the lost rules the Template covers), the self-assessment
module's type and rules, the fixture-seed additions and the migration mapping. Research items are `R<n>` in
`research.md`.

## 1. Stored entries (EmDash, unchanged)

| Collection | Fields read | System values read |
|---|---|---|
| `now` | `updated` (datetime), `working_on`, `reading`, `mba_research`, `ai_experiments`, `open_to`, `open_to_link_label` | `id`, `publishedAt`, `updatedAt`, slug |
| `reading_paths` | `title`, `description`, `position` (1–4), `items[]` of `{ kind: "post" \| "project", entry: string }` | slug |
| `career_steps` | `role`, `organization`, `start`, `end`, `scope`, `decision`, `changed`, `wish`, `next_move`, `achievements[].item`, `leadership[].item`, `awards[]` of `{ name, year, link? }`, `volunteer` | slug, `translationGroup` |
| `career_posts` (relation) | links `parent_group` (step) → `child_group` (post) with `sort_order`, live selection only (R2) | — |
| `posts` (read already) | as slice 8 | `translationGroup` added to the summary as `group` |

Only `status: "published"` entries are read for a visitor (FR-003). No reader serves a preview: none of
the three collections has a page of its own.

## 2. View shapes (what the components receive)

```ts
// src/lib/cms/now.ts
interface NowView {
  updated?: string;                        // "YYYY-MM-DD", UTC day of the stored datetime; absent if unreadable
  topics: { workingOn: string; reading: string; mbaResearch: string; aiExperiments: string };
  openTo?: { sentence: string; label: string }; // absent when either field is empty
}
getNow(request): Promise<{ now: NowView | null; cacheHint: CmsCacheHint }>

// src/lib/cms/reading-paths.ts (ResolvedPath / ResolvedItem keep today's shape)
interface ResolvedItem { kind: "post" | "project"; title: string; href: string; minutesRead: number }
interface ResolvedPath { id: string; title: string; description: string; items: ResolvedItem[] }
getReadingPaths(request): Promise<{ paths: ResolvedPath[]; cacheHint: CmsCacheHint }>

// src/lib/cms/career.ts (Timeline / TimelineStep keep today's shape, src/lib/content/career-view.ts)
getCareerTimeline(request): Promise<{ timeline: Timeline; cacheHint: CmsCacheHint }>
```

`Now.astro` takes `now?: NowView | null` (null or absent data from the reader → no section). The component
loses its `OpenTo` render function. `StartHere.astro` and `CareerTimeline.astro` keep their props.
`TimelineStep.awards[].href` stays the name the component reads.

## 3. Reader rules (Template's lost rules)

### Now (FR-004, FR-005; lost rules 29, 30, 31)

1. Entries with no usable topic text are skipped (a required field cannot be empty on save; this only guards).
2. Pick: latest `updated`; tie → latest `publishedAt`; tie → latest `updatedAt`; tie → slug descending.
3. None left → `now: null`; the home page leaves out the Now section and draws the rest.
4. `updated` in the future → drawn as written (rule 30).
5. `openTo` present only when both `open_to` and `open_to_link_label` hold text after trimming. Rendered as
   `<p>{sentence} <a href="/contact/">{label}</a>.</p>`; the address is fixed (rule 31 replaced by two
   fields; R4).
6. Topic text is drawn as plain text (no Markdown), on one line as today.

### Reading paths (FR-006; lost rules 26, 27, 28)

1. Each item: `kind` not `post`/`project` → left out. Otherwise resolved by slug through the shared draw
   (`namedPostsForRequest` / `namedProjectsForRequest`): rename followed (≤ 3 steps), missing, draft or
   looped → left out (rule 26).
2. Within a path, an item whose resolved `href` was already shown is left out (rule 27).
3. A path with no item left → left out.
4. The remaining paths sorted by `position` (an absent or non-integer position sorts last), then `title`,
   then slug; the first four are shown (rule 28). Empty paths are removed before the cut, so they never take
   a slot.

### Career steps (FR-007 to FR-009; lost rules 21 to 25)

1. Order: `start` descending, ties by slug descending (today's `orderSteps`: file id descending; the slug is
   the old file name). A step with a `start` that is not `YYYY-MM` is left out (the admin refuses it; guard).
2. The first is the current role (`end` shown as written). Its `next_move` is left out; no error (rule 25).
3. `end` before `start` → drawn as written (rule 21). Items and award names over 200 characters → drawn as
   written (rule 22).
4. Award `link` kept only when it starts with `https://`; otherwise the award is shown without a link
   (rule 23).
5. Related posts: the step's live links in `sort_order`, each matched by `group` to a published post; no
   match → left out; a post already shown on this step → left out (rule 24). Title and address from the
   post summary (a renamed post shows its current title).
6. Categories derived as today (`leadership`, `awards`, `volunteer`) by `career-filter.ts` (FR-009).
7. Text fields are drawn on one line as today (`oneLine`).

## 4. The self-assessment module (FR-014 to FR-017)

`src/lib/assessment/types.ts`:

```ts
type Text = string;                                   // non-empty after trim: checkAssessment
interface Shift {
  id: string;                                         // ^[a-z0-9]+(-[a-z0-9]+)*$, unique: checkAssessment
  name: Text; from: Text; to: Text; practicalApplication: Text;
  statements: readonly [Text, Text, Text];
}
interface Assessment {
  title: Text; intro: Text;
  post: `/writing/${string}/`;                        // slug part: ^[a-z0-9]+(-[a-z0-9]+)*$
  scale: readonly ["Rarely", Text, Text, Text, "Almost always"]; // all different: checkAssessment
  shifts: readonly [Shift, Shift, Shift, Shift, Shift];
}
function checkAssessment(value: unknown): string[]   // one message per broken rule, naming it; [] when valid
```

`src/data/assessments/wayfinder.ts` exports `wayfinder` (`as const satisfies Assessment`), word for word from
the YAML (R6). Unit test: `checkAssessment(wayfinder)` is `[]`; each rule broken on a copy gives its message
(empty text, upper-case id, duplicate id, wrong post shape, 4 or 6 scale labels, wrong first or last label,
repeated label, 4 or 6 shifts, 2 or 4 statements, an unknown key); and
`statementSetVersion(wayfinder.shifts) === "ec56a808"`.

## 5. Cache tags per page (FR-002)

| Page | Tags (beside the menu tags) |
|---|---|
| Home (`template: "home"`) | `pages`, `posts`, `projects`, `now`, `reading_paths`, and the ids EmDash's hints carry |
| About (`template: "about"`) | `pages`, `posts`, `career_steps`, ids from the hints |
| `/interactive/wayfinder/` | unchanged (`pages` and the menu tags) |

Lifetime unchanged: 5 minutes, 1 minute stale (`src/config/cache.ts`). A failed read of any of the three
collections answers the site's error page with a 5xx and is never cached.

## 6. Fixture seed additions (`seed/fixtures.json`; FR-026; R17)

| Collection | Entry (slug) | State | Proves |
|---|---|---|---|
| `now` | `now` (existing, `updated` 2026-01-15) | published | shown |
| `now` | `now-older` (`updated` 2025-06-01) | published | the older of several is ignored |
| `now` | `now-draft` (`updated` 2026-03-01) | draft | a draft is never shown, even when newest |
| `reading_paths` | `fixture-path-one` (pos 1): `fixture-post-02`, `fixture-old-address`, `fixture-missing-post`, `every-part`, `fixture-post-02` | published | rename followed, missing dropped, repeat shown once |
| `reading_paths` | `fixture-path-two` (pos 2): as today (`fixture-post-03`, project `fixture-old-project`, project `draft`, `long-title`) | published | project rename, draft project dropped |
| `reading_paths` | `fixture-path-three` (pos 2), `fixture-path-four` (pos 3), `fixture-path-five` (pos 4) | published | shared position ordered by title; fifth path dropped |
| `reading_paths` | `fixture-path-empty` (pos 1): only missing items | published | path with no item left out |
| `reading_paths` | `fixture-path-draft` (pos 1) | draft | never shown |
| `career_steps` | `02-second-role` gains a draft related post (`draft`), a repeat (`every-part` twice) and an award with `http://` link | published | rules 23, 24 |
| `career_steps` | `03-current-role` gains `next_move` | published | an older step's next move is drawn (it is no longer the newest) |
| `career_steps` | `04-newest-not-present` (`start` 2024-02, `end` 2025-11, `next_move` set) | published | newest drawn as current role, its next move left out (rule 25) |
| `career_steps` | `05-draft-step` (`start` 2025-01) | draft | never shown |

Exact titles and texts are fixed by the tasks; every seeded spec asserts fixed
values, never real content.

## 7. Migration mapping (existing CLI; FR-018, FR-018a)

| File | Entry | Notes |
|---|---|---|
| `src/content/career/<id>.yaml` (7) | `career_steps/<id>` draft | `nextMove`→`next_move`; lists → `{ item }`; `awards[].href`→`link` (a non-https link reported `award-link`, new); `posts` → `career_posts` links (a missing post reported `relation`) |
| `src/content/reading-paths/<id>.yaml` (2) | `reading_paths/<id>` draft | `{ post }`/`{ project }` → `{ kind, entry }`, order kept; a target missing on the site reported `path-item` (new, R12) |
| `src/content/now/now.mdx` (1) | `now/now` draft | front matter → four topics and `updated`; body split into `open_to` and `open_to_link_label` (`now-link` reported if the link is not `/contact/`, absent, one of several, or followed by text; FR-018a) |
| `src/content/assessments/wayfinder.yaml` | not migrated | becomes `src/data/assessments/wayfinder.ts` (§4) |

Entries arrive as drafts; Don repairs, reads and publishes (FR-019).
