# Chore plan: e5-widget-fallback-removal (E5 in `docs/complexity-review.md`, no issue)

## Goal

Finish item E5 of the simplification plan (`docs/complexity-review.md`, row E5; decisions 2 and 3). Stage 1 (PR #302,
specification 067) made the views note under a post and the Recent writing intro on the home page read an EmDash
widget area first and fall back to text in code. Don has created and filled both areas on the preview and on
production, so this stage removes the two code fallbacks: with no usable widget text, the place draws nothing, as the
footer note already does. It also deletes the unused `copyrightName` from `src/config/site.ts`. The site-settings
fallback (`src/lib/cms/site-settings.ts`, `codeSiteSettings`, the values in `src/config/site.ts`) stays for good,
because the 500 page needs those values; the E5 row records that as a closed decision. Decisions by Don, not reopened:
scope is the two widgets plus `copyrightName`; an empty or missing widget draws nothing.

## Acceptance

**Before (`origin/main` at 45d19f44):**

- `src/components/post/ViewsNote.astro` draws `<p data-views-note>` with `blog.viewsNote` when it gets no text;
  `src/config/blog.ts` holds `viewsNote`; `tests/component/post/ViewsNote.test.ts`, `PostLayout.test.ts` ("draws the
  code text without a viewsNote prop") and `tests/unit/content/blog-config.test.ts` ("has a non-empty views note")
  assert that fallback.
- `src/components/sections/RecentWriting.astro` builds "This is **Drift & Convergence**, in two series: ..." from the
  series terms when it gets no intro; `tests/component/sections/RecentWriting.test.ts` has 8 tests on that sentence
  (one in "RecentWriting", one in "term wording (spec 062)", three in "no series term (spec 063)", one in the widget
  block).
- `git grep -n copyrightName -- src tests` finds `src/config/site.ts` lines 15 and 26 and
  `tests/component/Seo.test.ts` line 40 only; nothing in `src` reads it (checked 2026-12-12).

**After:**

1. Without widget text, `ViewsNote` renders an empty string; `AuthorCard`, `PostFooter` and `PostLayout` draw no
   `[data-views-note]`; with widget text, the note is unchanged (`div[data-views-note]`, italic caption classes).
2. Without an intro, `RecentWriting` draws the `Recent writing` h2, the cards and "All writing", with no paragraph or
   `[data-recent-writing-intro]` between the h2 and the list; with an intro, unchanged.
3. `git grep -nE "blog\.viewsNote|copyrightName|for following curiosity|leading through complexity" -- src tests`
   finds nothing; `viewsNote` is gone from `src/config/blog.ts`; `RecentWriting.astro` no longer imports
   `shownTopic`.
4. `git diff origin/main -- seed/ src/lib/cms/site-settings.ts src/pages` is empty (no seed, model, settings or route
   change), and no doc says either widget falls back to code text.
5. The changed Vitest files and the seeded Playwright specs named below pass, `pnpm run verify:quick` passes, and the
   gate tier for the changed paths is green.
6. On the branch preview, a post still shows its views note and the home page still shows the Recent writing line,
   both as before (W2, `[PREVIEW-CHECK]`).

## Scope

- **In:** remove the views-note fallback and `blog.viewsNote`; remove the term-built Recent writing sentence; delete
  `copyrightName`; rewrite or remove the tests that assert the fallbacks; fix the comments and prop docs that describe
  the fallbacks; update `docs/content-model.md`, `docs/writing.md`, `docs/testing.md` and the E5 row.
- **Out:** the site-settings fallback and the 500 page (stay for good); the footer note (already draws nothing);
  `seed/seed.json` and `seed/fixtures.json` (no change: every seeded page already draws a fixture widget); the routes
  `src/pages/writing/[slug].astro` and `src/pages/[...slug].astro` (they already pass `undefined` when there is no
  text, and the home route keeps reading the series terms, which the cards' topic pills and series markers need);
  `docs/architecture.md` and `docs/operations.md` (checked: no fallback wording for these two); the E4 row's note on
  the hard-coded series list in `RecentWriting.astro` (history; the E5 row says the list went with the fallback);
  old spec and chore records.
- **Follow-ups (PR body):** none new. Decision 2's revisit (a site-registered component widget) waits on an EmDash
  release and is not scheduled work.

## Principles touched

- **I. Tests and the Release Gate:** both removals change behaviour (a page without a widget now draws nothing), so
  each starts with a rewritten component test that asserts "draws nothing" and is seen to fail before the code
  changes. Primary layer: component (Astro container), the cheapest layer that sees the markup; the seeded server
  cannot show a page without a widget, because the fixture fills all three areas. Tests that asserted the code text
  are removed with the coverage mapping in each item; no check on the widget path is loosened.
- **IV. Architecture:** no route, read or cache tag changes. The post and home routes keep their widget reads and
  tags.
- **V. Content in the CMS, Code in Git:** the two notes now come from the CMS only; a template still does not fail on
  missing content, it leaves the note out. No model or seed change, so nothing for Don to apply.
- **IX. Accessible, Fast and Private:** nothing visible changes on production, where both widgets are filled. With no
  widget, an h2 with no line under it and a card with no caption remain valid and accessible.
- **Size bound (`.claude/skills/change/SKILL.md`, "Size switch"):** no new route, page, template, island, redirect,
  content-model, dependency, CI, deployment, token or constitution change, and no new script. On production no
  visitor sees a change. It stays small.

## Work items

### W1: Views note draws nothing without a widget

- [ ] Write the failing tests, then remove the code fallback and `blog.viewsNote`.
  - Files:
    - `src/components/post/ViewsNote.astro`: draw the `div[data-views-note]` with `WidgetText` only when `text` is
      given, else nothing; drop the `blog` import and the `<p>` branch; rewrite the header comment (no code text) and
      the prop comment ("nothing is drawn when omitted"). Keep the div's classes exactly (`mt-4 text-sm italic
      text-dusk-600 dark:text-dusk-300` and the `[&_p]`/`[&_a]` variants), so the widget note keeps its italic
      caption look and nothing changes on production.
    - `src/components/post/AuthorCard.astro`, `PostFooter.astro`, `src/layouts/PostLayout.astro`: prop comments
      only ("the note is left out when omitted").
    - `src/config/blog.ts`: delete `viewsNote` and its comment; drop "the views note" from the header comment.
    - `src/lib/cms/widget-text.ts`: header comment "With no usable widget the place draws its code text" becomes
      "With no usable widget the place draws nothing".
  - Test (layer: component; write first and see it fail):
    - `tests/component/post/ViewsNote.test.ts`: replace "is a plain `<p data-views-note>` with the configured text
      and no role" and "without widget text keeps today's italic paragraph" with one test, "without widget text
      draws nothing" (`html.trim()` is `""`). Mapping: role-absent is already asserted in the widget test; add
      `expect("hidden" in note!.attrs).toBe(false)` there (moved from the removed test); the italic caption classes
      are already asserted in the widget test; the configured text and the single `<p>` asserted the removed code
      text, destination none. Remove `expect(html).not.toContain(blog.viewsNote)` and the `blog` import (the value no
      longer exists).
    - `tests/component/post/PostLayout.test.ts`: move the `viewsNote` fixture const from the "views note widget"
      block to the top of the file and pass it in the shared `render` helper's default props
      (`{ post, navigation, viewsNote, ...extra }`), so "puts the views note after the body", "puts the share area
      after the views note" and the four F1/F2 cases still see one note. In "puts the views note after the body"
      replace `toContain(blog.viewsNote)` with `toContain("Widget views note text.")`. Rewrite "draws the code text
      without a viewsNote prop" as "draws no views note without a viewsNote prop" (render with
      `{ viewsNote: undefined }`; no `data-views-note` in the html; `data-author-card` and `data-share` still
      present). In "passes the viewsNote prop through", drop `not.toContain(blog.viewsNote)` (value gone). Keep the
      `blog` import (used by the eyebrow test).
    - `tests/component/post/AuthorCard.test.ts`: the `render` helper passes a one-paragraph `viewsNote` prop, so A14
      and F2 still find the note; no assertion changes. If a shared fixture reads better, put one `VIEWS_NOTE`
      const in `tests/component/post/fixtures.ts` and use it in both files.
    - `tests/unit/content/blog-config.test.ts`: remove "has a non-empty views note" and the views-note mention in
      the header comment. Mapping: the value is deleted, destination none.
    - Unchanged and must still pass: `tests/component/post/PostFooter.test.ts`,
      `tests/component/cms/post-route-failure.test.ts`, `tests/unit/cms/widget-text.test.ts`,
      `tests/component/cms/WidgetText.test.ts`. Seeded specs that see the fixture widget and need no change:
      `tests/e2e/widgets-seeded.spec.ts`, `blog-seeded.spec.ts` (views note visible, once, ordered),
      `posts-seeded.spec.ts`, `fonts.spec.ts` (`[data-views-note] p` is Inter-Italic, which proves the italic look is
      kept), `blog-forced-colors.spec.ts`.
  - Commands:
    - `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/component/post/ViewsNote.test.ts tests/component/post/PostLayout.test.ts tests/component/post/AuthorCard.test.ts tests/component/post/PostFooter.test.ts tests/component/cms/post-route-failure.test.ts tests/unit/content/blog-config.test.ts`
    - `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=e2e tests/e2e/widgets-seeded.spec.ts tests/e2e/blog-seeded.spec.ts tests/e2e/fonts.spec.ts`
      (if a sibling worktree holds port 4321, leave this to CI and say so)

### W2: Recent writing intro draws nothing without a widget `[PREVIEW-CHECK]`

- [ ] Write the failing test, then remove the term-built sentence.
  - Files:
    - `src/components/sections/RecentWriting.astro`: remove the `series` list, the `shownTopic` import and the
      `!intro && series.length > 0` paragraph; keep the `intro &&` wrapper exactly. Rewrite the header comment and
      the prop comment ("nothing is drawn under the heading when omitted"). The section still renders nothing with no
      posts.
    - `src/layouts/templates/HomePage.astro`: prop comment only.
    - `src/pages/[...slug].astro`: no change (it keeps `readTopicTerms` for the cards' pills and series markers).
  - Test (layer: component; write first and see it fail):
    - `tests/component/sections/RecentWriting.test.ts`: rewrite "draws the term-built sentence and no marked wrapper
      without a widget" as "draws the heading and no intro without a widget": no `data-recent-writing-intro`, no
      `<p` between `</h2>` and `<ul`, three `article`s. Remove, with mapping:
      - "has one paragraph under the heading naming Drift & Convergence with links to both series": asserted the
        removed sentence; the intro's place between the h2 and the list is asserted by the widget test "draws the
        widget text in a marked wrapper", destination none for the wording.
      - the whole "RecentWriting term wording (spec 062)" block (one test): removed sentence, destination none.
        Term-driven names on pills and markers stay covered by the PostCard, TopicPill and SeriesMarker tests.
      - the whole "RecentWriting with no series term (spec 063)" block (three tests): removed sentence. Its one
        assertion on surviving behaviour, three cards drawn with neither series term, moves to the widget test
        "draws the widget text whatever the terms, even with neither series term" as
        `expect(byName(html, "article")).toHaveLength(3)`, added before the block is removed. Drop the
        `topicLocalsWithout` import only if nothing else uses it (the widget test does).
      - In "draws the widget text in a marked wrapper in place of the term-built sentence", rename to "draws the
        widget text in a marked wrapper between the heading and the list"; keep every assertion.
    - Unchanged and must still pass: `tests/component/templates/HomePage.test.ts` (marker passes `given`/`none`),
      `tests/component/cms/home-page-failure.test.ts`, `tests/e2e/home.spec.ts`, `tests/e2e/widgets-seeded.spec.ts`.
  - Preview check for Don: on the branch preview (`<alias>-dcc-web.drc-dev.workers.dev`), open any post and the home
    page. The post's author card still ends with the views note in small italic text, and the home page's Recent
    writing heading still has its intro line under it, both with the same text as before, because the preview
    database holds both widgets.
  - Commands:
    - `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/component/sections/RecentWriting.test.ts tests/component/templates/HomePage.test.ts tests/component/cms/home-page-failure.test.ts`
    - `bash scripts/run-guarded.sh 900 pnpm exec playwright test --project=e2e tests/e2e/home.spec.ts tests/e2e/widgets-seeded.spec.ts`
    - then `bash scripts/run-guarded.sh 900 pnpm run verify:quick`

### W3: Delete `copyrightName` and update the docs

- [ ] Delete the unused field, then bring the docs in line.
  - Files:
    - `src/config/site.ts`: delete `copyrightName` from `SiteConfig` (with its comment) and from `site`. Grep on
      2026-12-12: nothing in `src` reads it; the only reader is the test below. Old records under `specs/` stay as
      written.
    - `docs/content-model.md`, "Widget areas": the table's third column reads "Nothing is drawn." for `views-note`
      and "Nothing is drawn; the Recent writing heading stays." for `recent-writing-intro`; the `views-note` row's
      "in place of the italic note about views" becomes "in small italic text at the end of the author card"; "An
      empty or missing area falls back as the table says" becomes "An empty or missing area draws nothing".
    - `docs/writing.md`, "Editing the footer note, ...": "With no widget, or an empty one, the site draws its own text
      (nothing for the footer note)" becomes "With no widget, or an empty one, nothing is drawn in that place (the
      Recent writing heading stays)".
    - `docs/testing.md`, "Widget areas" bullet: "with text that differs from the code text" becomes "with fixed test
      text"; replace the two sentences on the term-built sentence with one: the home route reads the series terms
      for the cards' pills and markers, covered end to end by the series markers test in
      `tests/e2e/blog-seeded.spec.ts`.
    - `docs/complexity-review.md`, row E5, replace the "Still open: ..." sentence with: Part 3 stage 2 is done in
      `PR #NNN`: the views note and the Recent writing intro have no code text, so an empty or missing widget draws
      nothing, as the footer note does (the term-built sentence and its hard-coded series list in
      `RecentWriting.astro` went with it), and the unused `copyrightName` is gone from `src/config/site.ts`. The
      site-settings fallback in code stays for good, because the 500 page draws those values when the settings
      read fails; that is a closed decision, not open work. Left open only: decision 2's revisit when EmDash lets a
      site register its own component widget, which waits on an EmDash release and is not scheduled. E5 is done.
      `PR #NNN` is a literal placeholder that the orchestrator fills in after the PR opens.
  - Test: `tests/component/Seo.test.ts`, "matches data-model.md SiteConfig": remove
    `expect(site.copyrightName).toBe("Don Coleman")`. Mapping: the field is deleted, destination none; the type check
    proves nothing reads it. The docs are `no behaviour: n/a (documentation wording)`.
  - Commands:
    - `bash scripts/run-guarded.sh 300 pnpm exec vitest run --project unit tests/component/Seo.test.ts`
    - `bash scripts/run-guarded.sh 900 pnpm run verify:quick` (typecheck proves no reader of `copyrightName` or
      `blog.viewsNote` is left)

## Risks

- A sibling worktree holding ports 4321/4322 makes the seeded Playwright runs fail with connection errors; that is
  load, not this change. Leave those specs to CI and say so.
- If the preview database's `views-note` or `recent-writing-intro` area were emptied, the preview would show no note
  or line; that is the decided behaviour, and the W2 preview check catches it before production.
- Production shows nothing new only while both widgets stay filled. Don created and filled both on production
  before this stage, as decision 2's stage plan required.
