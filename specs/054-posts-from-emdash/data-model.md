# Data model: Serve posts from EmDash (slice 8)

The content model does not change in this slice. The `posts` collection, its fields and the
Categories taxonomy were created in slice 5 (`seed/seed.json`, `docs/content-model.md` "Posts").
This page records how the templates read that model, the view shapes they map it to, and the file
data that changes shape because posts leave the repository.

## 1. Post (EmDash `posts` entry), as the templates read it

| Model field | Read as | Used by | When empty or unusable (FR-013) |
|---|---|---|---|
| slug | `entry.id` slug → address `/writing/<slug>/` | every link | an entry with no slug is skipped; a reserved slug (`all`, `drift`, `convergence`, `topics`, `rss.xml`) is unreachable and left out of every list, the feed and the sitemap |
| status | EmDash's draft or published | visibility | drafts never listed; draft served only on a signed preview link |
| `title` | text | post page, cards, feed, sitemap, lists | required by the model |
| `summary` | text | post page, cards, feed | required by the model |
| `date` | date | shown, sort key (newest first) | required by the model |
| `updated` | date | "Updated" line | left out; also left out if before `date` (lost rule 1) |
| `feature_image` | `{ src, alt, caption, width, height }` | hero picture, card picture, share image | no picture; no `alt` → drawn with `alt=""` (decorative), closing lost rule 6 |
| `featured` | boolean | featured mark, landing selection | false |
| `content` | Portable Text blocks | body, reading time, question source | empty body; reading time 1 minute |
| Categories (`entry.data.terms.category`) | term slugs and labels | topic pills, series marker, topic pages | no pills (lost rule 2); repeats dropped (3); first series in settings order (4) |
| Tags | ignored on posts | — | — |

## 2. View shapes (unchanged where possible)

- **`PostSummary`** (`src/lib/content/post-summary.ts`, unchanged shape): `slug`, `href`, `title`,
  `summary`, `date`, `updated?`, `featureImage?`, `topics` (ids), `featured`, `minutesRead`, `draft`
  (always false outside a preview). Built by `toPostSummary(entry)` in `src/lib/cms/posts.ts`.
  `featureImage` changes type from an Astro `ImageMetadata` to the EmDash image value; `PostCard`,
  `LeadStory` and `PostHero` draw it with EmDash's `<Image>` at their display widths.
- **`PostView`** (post page only): `PostSummary` plus `content` (Portable Text), `isPreview`,
  `questionHash?` (absent on a preview), `seriesId?`, `relatedPosts: PostSummary[]` (by the existing
  `selectRelated` rule over published posts).
- **`TopicRef`**: `{ id, label, colour?, series: boolean, freeForm: boolean }` from
  `topicsFromTerms(terms, topics)`; presentation from `src/config/topics.ts` when an entry exists.
- **`QuestionSource`** (`src/lib/questions/source.ts`, unchanged shape): `slug`, `title`, `summary`,
  `text` (plain text from Portable Text, code as `[code example]`, capped at `MAX_INPUT_CHARS`), `hash`
  (SHA-256 of `JSON.stringify([title, summary, JSON.stringify(content)])`). The hash input changes
  once at the switch (FR-018).

## 3. Redirect map (EmDash `_emdash_redirects`, read only)

| Column | Use |
|---|---|
| `source` | old address, e.g. `/writing/old-slug/` (compared with and without the trailing slash) |
| `destination` | new address; normally one hop (EmDash collapses chains); followed for at most 3 hops |
| `enabled` | only `1` rows |

Read by `src/lib/cms/redirects.ts` only when a slug named by a reading path or the career step has no
published post. Written only by EmDash (on a slug change) and, in tests, by the fixture seed's
`redirects` list.

## 4. File data that changes shape (stays in files until slices 9 to 11)

| File | Field | Before | After |
|---|---|---|---|
| `src/content/career/*.yaml` | `posts` | `list("posts", reference("posts"))`, checked to exist | list of post slugs (pattern `^[a-z0-9]+(-[a-z0-9]+)*$`, no repeats); not checked against posts |
| `src/content/reading-paths/*.yaml` | `items[].post` | `reference("posts")`, checked to exist | a post slug, same pattern; not checked |
| `src/content/assessments/wayfinder.yaml` | `post` (new) | — | the Wayfinder post's address, e.g. `/writing/<slug>/`; required |
| `src/content/assessments/wayfinder.yaml` | `shifts[].anchor` | the post heading id | removed (headings have no ids) |

Resolution at render (`src/lib/cms/resolve-posts.ts`): for each named slug, a published post with that
slug; else the redirect map's destination slug, followed for at most 3 hops in memory, if it ends at
a published post; else left out (a loop or a longer chain is left out too, spec FR-003b). Order is
the file's order; a slug that resolves to the same post twice appears once.

## 5. Test data additions

Only what a test needs and the test data lacks (FR-028). Posts and redirects are seeded into EmDash. Reading
paths and career steps are still files in this slice, so on the seeded server (4322) they come from
`tests/fixtures/reading-paths/` and `tests/fixtures/career/valid/`, which `scripts/build-fixture-site.ts`
copies in; the seed's own reading-path and career entries are not read until slice 11.

### 5a. Fixture seed (`seed/fixtures.json`, tasks T026 and T028)

| Addition | Purpose |
|---|---|
| a draft post, `fixture-draft` (status draft, one category) | drafts hidden everywhere; signed preview |
| a redirect `/writing/fixture-old-address/` → `/writing/text-only/` | FR-031 301; FR-003b list follows rename |
| one fixture post with both `drift` and `convergence` categories | one series marker |
| one fixture post whose feature picture has no alt text | decorative picture, a11y passes |
| one published fixture post with the reserved slug `all` | the code route wins; the post is left out of lists, the feed and the sitemap |
| a chain of four redirects, `/writing/fixture-loop-a/` → `-b` → `-c` → `-d` → `/writing/text-only/` (EmDash's database refuses a true loop, so the seed cannot hold one; the loop itself is a unit case) | a chain longer than 3 hops in a list is left out, the page still draws (FR-003b) |
| a code line wider than 320 px in the `built-in-blocks` entry, if it has none | long code lines wrap (FR-011, B3) |

### 5b. Fixture files (task T127, after the rules take plain slugs in T056)

| Addition | Purpose |
|---|---|
| in `tests/fixtures/reading-paths/`: an item naming `fixture-old-address`, one naming a slug that does not exist, and one naming `fixture-loop-a` | rename followed; missing left out; loop left out |
| in `tests/fixtures/career/valid/`: a step whose post list names `fixture-old-address` and `fixture-draft` | About step follows rename, drops unpublished |

These cannot land before T056: while the rules still check `reference("posts")`, a file naming a post that
is not a file fails the seeded build.

Already in the seed and reused: `built-in-blocks` has no category; `cloud-cost` and `fixture-cards`
are free-form topics.

Fixture slugs are the test's own content (`docs/testing.md` "Real content in tests"), so tests name
them as literals. `fixture-seed.test.ts` keeps holding the model part of the seed equal to
`seed/seed.json`.

## 6. Cache tags (state carried by responses)

| Tag | Set by | Purged by |
|---|---|---|
| `posts` | every list query's `cacheHint` | EmDash on any post publish, unpublish, update, delete, restore, term change |
| `<entry id>` | `getEmDashEntry`'s `cacheHint` | EmDash on that entry's changes |
| `astro-path:<path>`, `astro-version:<id>` | the Cloudflare provider | not used by the site |

Lifetime for every tagged page: `maxAge` 300 s, `swr` 60 s (`src/config/cache.ts`).
