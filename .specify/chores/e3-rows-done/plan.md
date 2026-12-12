# Chore plan: e3-rows-done

Branch: `chore/e3-rows-done`, from `origin/main` at dfdaa7f5 (merge of #290). No issue: the docs
follow-up that rows E1 and E3 of `docs/complexity-review.md` ask for once Don's runs are done. Docs only.

## Goal

Items E1 (read the SEO panel) and E3 (small removals) of the simplification plan are finished. The
code change merged as #290 (change 061) on 11 December 2026; the production build for merge commit
dfdaa7f5 completed 04:42 UTC. The first live reading (10 December 2026, before any code change) took
the meta description and share image of all 27 sitemap addresses on www.doncoleman.ca and the
list-picture alts on `/projects/` (all six empty). The second live reading (11 December 2026 04:42 UTC,
after that deploy and before any production removal, all 27 addresses fresh, cache status MISS) was
identical to the first, and the six alts were still empty. Don approved the PR before the preview
runs, so the preview runs came after the merge instead of before approval; that is equally safe,
because the code ignores the fields either way. Don checked the draft "Work with me" page's SEO panel
description in the production admin first, then ran the four preview `remove-field` runs and cleared
the four Now patterns in the preview admin, then the four production `remove-field` runs and cleared
the four patterns in the production admin, and reported both rounds done and looking good on
11 December 2026 (his time). The third live reading (12 December 2026 00:53 UTC, after the production
removals) found all 27 addresses 200, fresh and identical to the first reading, and the six alts still
empty. Result: 12 fields removed on both databases, 61 to 49 (projects 19 to 14, pages 10 to 8, career
steps 14 to 10, Now 7 to 6); E1's −4 is realised; the four Now patterns are cleared; Tags and
Categories stay attached to posts and projects by Don's decision of 10 December 2026. No post-removal
`baseline` comparison of a production backup against the seed was run (it was optional). Four doc
passages still describe the runs as to come; this chore marks E1 and E3 done and brings them into line.

## Acceptance

**Before (origin/main dfdaa7f5):**

- `docs/complexity-review.md` line 143, row E1: Fields column "−4 (61 to 49 with E3; realised in the
  repository in this change, not yet in the databases)"; Notes contain "Left to do, for Don: the
  preview `remove-field` runs ... then a docs follow-up that marks the row done." No "E1 is done".
- `docs/complexity-review.md` line 145, row E3: Notes contain "Left to do, in this order: Don's preview
  `remove-field` runs ... A docs follow-up then marks E1 and E3 done." No "E3 is done".
  `grep -c "Left to do" docs/complexity-review.md` prints 2 (both in these rows).
- `docs/writing.md` lines 281–316: "**Removing the E3 fields (Don only).**", an eight-step procedure
  with `remove-field` commands still to run, the pattern-clearing steps and the optional `baseline`.
- `docs/content-model.md` lines 45–50, "Fields removed in E3": "Until Don's `remove-field` runs on a
  database (see "Removing the E3 fields (Don only)" in `docs/writing.md`), the admin of that database
  may still show them ... The four one-line Now fields keep an old pattern there until Don clears it,
  so a line break may be refused until then."
- `docs/testing.md` and `docs/operations.md`: no E1 or E3 to-do text (checked by grep; the
  `remove-field` lines in `docs/operations.md` 412–414 are the general routine and stay).

**Mechanical criteria:**

1. Row E1 reads as done in the file's convention (E2: "E2 is done."): the Fields column says −4
   realised in the repository (#290) and in both databases (Don's runs, 11 December 2026); the "Left
   to do, for Don ..." sentence is replaced by the past-tense facts in Goal that concern E1 (the three
   live readings, the "Work with me" panel check), and the Notes end "E1 is done." The stage 1 and
   stage 2 record and the stale-row findings are unchanged, except that "the E3 change (the 061 pull
   request)" may become "#290".
2. Row E3 reads as done: the Fields column states the −8 (−12 with E1, 61 to 49) as realised in both
   databases; the "Left to do, in this order ..." and "A docs follow-up then marks ..." sentences are
   replaced by the facts in Goal (preview runs after the merge because Don approved first, and why
   that is equally safe; four preview and four production runs, four patterns cleared on each; the
   second and third live readings identical to the first; Tags and Categories stay); it says plainly
   that no `baseline` comparison of a production backup against the seed was run; and it ends "E3 is
   done." "the 061 pull request" may become "#290".
3. `docs/writing.md`: the "Removing the E3 fields (Don only)" paragraph, its numbered steps and the
   "After a partial run ..." paragraph become one past-tense note of two or three sentences in the
   form of "Where the old home and contact fields went" (line 232): the twelve fields were removed
   from the preview and production databases on 11 December 2026 with `model-change.ts remove-field`,
   the four Now patterns were cleared in both admins, and the procedure is in git history (#290).
4. `docs/content-model.md`: the "Fields removed in E3" bullet keeps its list of the twelve fields and
   says they were removed from both databases (11 December 2026); the "Until Don's `remove-field`
   runs ..." and "keep an old pattern there until Don clears it" sentences go.
5. `git grep -n -e "Left to do" -e "Removing the E3 fields" -e "not yet in the databases" -e "until Don
   clears it" -e "A docs follow-up then marks" -- docs/` prints nothing, and no doc says a
   `remove-field` run on the twelve fields or the clearing of the Now patterns is still to come.
6. No doc claims a post-removal `baseline` comparison was run.
7. The docs tier is green:
   `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'`
   (`RUN_EXIT=0`, no `RUN_KILLED=`). `test:unit` holds `docs/content-model.md` to the seed and checks
   every path a doc names exists.

## Scope

- **In:** rows E1 and E3 of `docs/complexity-review.md`, the E3 steps in `docs/writing.md`, the
  "Fields removed in E3" bullet of `docs/content-model.md`.
- **Out:** code, tests, seed, fixtures, skills; `docs/testing.md` and `docs/operations.md` (no E1 or
  E3 to-do text; the general `remove-field` routine stays); row E0 (a record of #285; its "first real
  run is E3, on the preview" line is history, and E2's runs were in fact first, but rewriting E0 is
  not this chore); the summary table at the top of `docs/complexity-review.md` ("Now" is the
  8 December snapshot, "After the plan" already says 49); the "Not yet verified" and "Checked against
  production" lists (they describe the 8 December review and export).
- **Follow-ups (PR body):** none required. The optional `baseline` comparison of a production backup
  against the seed was not run; Don can run it any time with the routine in `docs/operations.md`, and
  E0's W6 (first `baseline` on a production dump) is still open there.

## Principles touched

- **I (tests):** no behaviour change. The docs tier runs `test:unit`, which includes
  `tests/unit/content-model/description.test.ts` (content-model doc against the seed) and
  `tests/unit/site/docs-named-paths.test.ts` (named paths exist).
- **II (review):** the PR goes through Don's review as usual.
- **V (content in the CMS):** the docs record that Don, not an agent, applied the model change and
  cleared the patterns; nothing is edited in the CMS.

## Work items

### W1: Mark E1 and E3 done and retire the pending E3 steps

- [x] Edit rows E1 and E3 in `docs/complexity-review.md`, shrink the E3 steps in `docs/writing.md`
  (lines 281–316) to a past-tense note, and make the "Fields removed in E3" bullet of
  `docs/content-model.md` past tense, per acceptance 1–6. State only the facts in Goal, with the
  dates and times as given; do not claim the `baseline` check ran.
- Files: `docs/complexity-review.md`, `docs/writing.md`, `docs/content-model.md`.
- Test: no behaviour: n/a (docs wording only). Run the grep in acceptance 5 and the docs tier in
  acceptance 7.

## Risks

- Overstating the result: the rows must not imply a `baseline` comparison ran, or that the preview
  runs came before approval.
- The writing.md note drops the preview alias and script paths; `docs-named-paths.test.ts` only checks
  that named paths exist, so removing names is safe, and the docs tier confirms it.
- `description.test.ts` may read the "Fields removed" bullet; keep the twelve field names in it so the
  doc still matches the seed.
