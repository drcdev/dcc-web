# Review report: docs-skills-cms (#226)

Round 1, 2026-12-08. The review subagent could not write this file, so the orchestrator committed its text.

## Summary

All nine work items were done as planned, with nothing beyond the plan. In `src/`, `scripts/` and the four
other test files, every changed line is a comment; each was checked, and no code or rendered text changed.
The acceptance greps, the targeted Vitest run, lint, `lint:secrets` and `typecheck` all pass, and the issue
changes on GitHub match the plan. Four HIGH findings need fixing before the PR.

**Counts:** 0 CRITICAL, 4 HIGH, 9 LOW.

## CRITICAL

None.

- The changed lines in `scripts/content-pull.ts:5-6`, `BlockTable.astro:6`, `FeaturedGrid.astro:3`,
  `LeadStory.astro:3`, `TopicBanner.astro:4`, `PostLayout.astro:2`, `ProjectLayout.astro:3`,
  `site-origin.ts:2`, `writing/index.astro:5`, `BlockTable.test.ts:1-2`, `a11y.spec.ts:380`,
  `built-in-blocks.spec.ts:1-2` and `visual.spec.ts:312` are all comments. In the `.astro` files they sit in
  the frontmatter, so nothing reaches the page.
- `src/lib/emdash-options.ts` and `scripts/setup-check/` are unchanged.
- The test move removed no assertion.

## HIGH

**HIGH-1. `docs/operations.md:59` reads `## Backups## Backups`.**

- W1 introduced it (commit 5bb14003) when it inserted "Going back" above the section.
- It renders as one heading, "Backups## Backups", and breaks any `#backups` anchor. Nothing links to that
  anchor today.
- The test misses it because `indexOf("\n## Backups")` still matches.
- Fix: change the line to `## Backups`.

**HIGH-2. The docs say the site has no table renderer of its own, but the code has one.**

- These lines are copied from the roadmap's plan before the build:
  - `docs/content-model.md:327-328`: "The site adds no … renderer of its own".
  - `docs/content-model.md:340`: "A wide table scrolls inside EmDash's own wrapper".
  - `docs/content-model.md:491` (row 37): "EmDash's table has its own scroll wrapper".
  - `docs/writing.md:45` and `:48`: the markup of tables comes from EmDash.
- The code took the allowed exception. `src/lib/cms/EntryBody.astro:25` draws every table in a post, project
  or page body with the site's `BlockTable` (`components={{ type: { table: BlockTable } }}`). That is a
  focusable, labelled scroll region using the site's `.table-wrapper` classes, numbered by
  `src/lib/cms/tables.ts`.
- Fix: say that tables are the one allowed exception (the site's `BlockTable` draws them as a labelled scroll
  region that takes keyboard focus); in row 37 name `BlockTable` under "Now" and "Covered by"; change
  `writing.md:48` to "code and pictures".

**HIGH-3. Two lasting operator facts from the roadmap were lost, although `roadmap-mapping.md:33` marks
"caching and purge" as moved.** Neither is in `docs/operations.md`, `docs/setup.md` or
`docs/content-model.md`:

1. Purges are rate-limited. The limit is 5 a minute, burst 25, on any plan. A purge over the limit fails
   silently and is not retried, so a page can stay stale until its cache lifetime ends. Source: roadmap
   Answers row 2 and lost-function row 20.
2. Cloudflare Images has a free allowance of 5,000 unique transformations a month. Past it, new
   transformations fail and nothing is charged. The roadmap's mitigation was "watch the allowance" (row 21).

- Fix: add both as current fact under "After a publish" or "Known risks" in `docs/operations.md`, and correct
  mapping row 33.

**HIGH-4. Two document-wide checks no longer cover the moved text.**

- On `origin/main`, `docs-operations-structure.test.ts` ran two checks over the whole of
  `docs/operations.md`, including the four writing sections: "keeps the secrets out of the record" (no email
  address or ID-shaped token) and "names only pnpm scripts that exist".
- Those sections now live in `docs/writing.md`, which holds the `cloudflared` commands and the
  `EMDASH_*_HEADERS` exports. `docs-writing-structure.test.ts` copied the path check but not these two.
- This is not a false mapping. The four `it` blocks moved verbatim and the table's four rows are true. But
  the claim that the move needed no added coverage misses these two checks. Both would pass on
  `docs/writing.md` today.
- Fix: add both `it` blocks to `docs-writing-structure.test.ts`, run against `docs/writing.md`. Drop the
  `content:pull` `toContain` line from the scripts check. Add a row naming them to the `plan.md` mapping.

## LOW

1. `plan.md:245` says W2 moved "five `it` blocks". It moved four, and the table's four rows are correct.
2. `TopicBanner.astro:4` and `PostLayout.astro:2` say "the chosen front-page layout". Direction A covered the
   whole blog, so "the chosen blog layout" is accurate.
3. The project diagram is described two ways: `content-model.md:344` says it is uploaded to the media library
   like any picture; `writing.md:56-58` says it goes through the `diagram` field, the only place SVG is
   accepted (`seed/seed.json:335-342`).
4. The agent-access wording differs: `CLAUDE.md:87` says "never edit a published entry", while
   `writing.md:16` and `operations.md:26` say "never edit an entry". They agree in effect, and all are
   consistent with Principles III and VII. Pick one phrasing.
5. `docs/setup.md:1001` adds "its own Access service-token policy", which is not in Don's answer 1.
6. The Access paragraph in `writing.md:44-46` was shortened. It no longer says that the preview and
   production sign-ins are separate, or that a request without the headers fails at the sign-in page and
   changes nothing.
7. Roadmap rows 30 (real content is unchecked by CI; run the crawler against production by hand) and 33
   (local development needs `content:pull`; emdash#4038 slow reloads) are marked history but may still help
   an operator. The same goes for the slice 2/3 rollback, which #216's body partly covers.
8. Issues: #161 drops the examples of where records come from (Inter, healthcare data). #189 drops the
   1.0–5.0 scale, the 3.5 strength/growth cut-off (a reader-facing rule) and the colour names; consider a
   comment restoring the cut-off. #216's body still names `docs/emdash-roadmap.md`; the comment covers it.
9. `content-pull.ts:5-6` cites "Agents and the CMS", which is a table row, not a heading.

## Checks that passed

- **Scope:** W1–W9 were done as planned. The `content` skill is gone, no skill or `_shared` file names
  `/content`, and no shared wording is restated in a pipeline skill. `CLAUDE.md` changed only in the header,
  Orchestration skills and the new Content section. Local toolchain, Visual baselines, Merging and Spec Kit
  extensions are identical to `origin/main`.
- **Roadmap mapping:** apart from HIGH-3, every row marked moved is at its destination: decisions in
  `operations.md:22-33`; decision 15 in `content-model.md:326-353`; lost guarantees 1–18 and 35–38 in
  `content-model.md:445-496` (the Guarantee column resolves: 25 rows point to 1, 9 to 2 and 1 to 4); Known
  risks in `operations.md:35-51` and Going back in `:53-57`; the two rules in `testing.md:190-195`;
  emdash#4028 kept.
- **Test layers:** both docs-structure tests are unit tests of "what a source file contains", the right layer
  under "Where a test goes" in `testing.md:175`. `docs/testing.md` names neither test, so it needed no
  change.
- **Setup:** items 6, 9, 14, 15 and 16 agree with `wrangler.jsonc` (`workers_dev` false, `preview_urls` true,
  `run_worker_first`, `env.preview` named `dcc-web-preview`). The noindex claim matches
  `header-middleware.ts:9,38` and `public/_headers:19-20`. Every `{#anchor}` is unchanged, and the
  `dcc-web-preview` wording still names #216.
- **Agent-access rule:** stated in all four files, consistent with constitution III (`:100-101`) and VII
  (`:196-198`).
- **GitHub:** #160, #161, #164, #168, #170, #171, #178 and #189 are open, each with the plan's body verbatim
  and the re-scope comment from `drc-agents`. #122 and #216 are open with their comments. #254 exists with
  the plan's body.

## Before → after

| #   | Measure                                                                                                     | Before                                                    | After                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | roadmap mentions                                                                                            | 7 files plus the roadmap                                  | roadmap gone; only `constitution.md:7` (kept on purpose)                             |
| 2   | "roadmap decision/item" pointers                                                                            | operations 2, content-pull 1, four test files 1 each      | none                                                                                 |
| 3   | `docs/design`                                                                                               | 62 files and 6 comments citing it                         | folder gone; no citation                                                             |
| 4   | `/content`                                                                                                  | 8 files                                                   | gone; no mention                                                                     |
| 5   | "slice 13"                                                                                                  | `CLAUDE.md` 2, `content` skill 1                          | none                                                                                 |
| 6   | old writing headings in `operations.md`                                                                     | 4                                                         | 0; `writing.md` exists, cited once in `CLAUDE.md` and twice in `operations.md`       |
| 7   | stale skill and setup wording                                                                               | `tweak:43`, `setup:156`                                   | none                                                                                 |
| 8   | Contributor wording; options and setup-check unchanged                                                      | —                                                         | in all four files; no diff                                                           |
| 9   | Vitest (site, content-model, setup, setup-check, site-check, ci, component/portable-text), under the guard | —                                                         | 89 files, 1604 tests passed, `RUN_EXIT=0`, peak 2043 MB                              |
| –   | `lint`, `lint:secrets`, `typecheck`                                                                         | —                                                         | each `RUN_EXIT=0`                                                                    |

## Changed-paths tier

`node scripts/ci/changed-paths.ts --base origin/main` prints `tier=full` ("docs/design/blog/a-landing-desktop-dark.jpg
is not skip-safe or documentation"). This matches the plan's Risks section: CI runs the full gate, and a
local full verify needs Don's okay.

## Follow-ups for the PR body

- #216: retire `dcc-web-preview`, then drop its lines from `setup.md`, the walkthrough, `CLAUDE.md` and
  `operations.md`.
- #122: Don's two admin steps.
- #254: the draft-only Contributor account for agents.
- The `e2e` sharding chore.
- Optionally, a comment on #189 restoring the 3.5 cut-off.

## Round 2 (2026-12-08)

A fresh review after the round 1 fixes (commit cba0a7f5). Counts: 0 CRITICAL, 2 HIGH, 3 LOW.

- Round 1 HIGH-1, HIGH-4 and LOW-1 to LOW-6 and LOW-9: closed. LOW-7 and LOW-8 stay for the PR body.
- **HIGH-A (round 1 HIGH-2 not fully closed).** Three sentences still said EmDash draws or marks up tables:
  `docs/content-model.md:354`, `docs/content-model.md:493` (Lost guarantees row 38) and
  `docs/operations.md:37-38` (Known risks). `src/lib/cms/EntryBody.astro:25` draws every table with the
  site's `BlockTable`.
- **HIGH-B.** `docs/operations.md:363-364` tied the purge limit to "Workers Free". The limit belongs to the
  zone's Cloudflare plan (Free), and Workers Paid does not change it.
- LOW: `docs/content-model.md:490` (row 35) should name `BlockTable`; the comment at
  `tests/e2e/built-in-blocks.spec.ts:2` named a fixture file that does not exist; the "names only pnpm
  scripts that exist" check on `docs/writing.md` matches nothing today and guards future edits only
  (accepted).
- Results: Vitest 89 files and 1606 tests passed under the guard; `lint`, `lint:secrets` and `typecheck`
  each `RUN_EXIT=0`; acceptance commands 1 to 8 as in the round 1 table.

## Closing review (2026-12-08)

A fresh, read-only review of the round 2 fix commit. Counts: 0 CRITICAL, 0 HIGH, 0 LOW.

- HIGH-A closed: no sentence in `docs/*.md` or `CLAUDE.md` says EmDash draws, marks up or wraps a table.
- HIGH-B closed: the limit is stated for Cloudflare's Free zone plan and cites setup item 3, "Cloudflare
  zone".
- Round 2 LOW 1 and 2 closed. The edited table rows keep their column count.
- `git diff origin/main...HEAD -- src scripts` covers 9 files, 10 lines added and 10 removed, all comments.

## Verify

The changed-paths tier is full. Don chose on 2026-12-08 to skip the local full gate and let CI run it.
