# Chore plan: e2-row-done

Branch: `chore/e2-row-done`, from `origin/main` at 0e27f2d7 (after #288). No issue: Don's request of
2026-12-10, "i didnt bother with the baseline check. mark e2 done". Docs only.

## Goal

Item E2 of the simplification plan (pages from 17 fields to 10) is finished: stage 1 merged as #287
(2026-12-09), Don did stage 2 in the production admin on 2026-12-09, stage 3's code change merged as
#288 (2026-12-10), and Don ran `model-change.ts remove-field` for the seven old `pages` fields on the
preview database before approving and on production after the merge, both on 2026-12-10. The live
home and contact pages were read afterwards and draw as before (one h1 "Don Coleman", the two
buttons, the contact note from the body). Don chose not to run the final `baseline` check (a second
backup and `model-change.ts baseline`). The pages collection has 10 fields in the repository and in
both databases. Three docs still describe the removal as to come; this chore marks E2 done and
brings them into line, saying plainly that the baseline check was skipped.

## Acceptance

**Before (origin/main 0e27f2d7):**

- `docs/complexity-review.md` line 144, row E2: Fields column says "Don's two `remove-field` runs
  bring the databases to match"; Notes end "Still to be run by Don at the time of #288: the removal
  ... then a `baseline` run on a fresh backup as the check ... The deployed model reaches 10 fields
  when those runs are done." No "E2 is done" or "Done in".
- `docs/writing.md` lines 232–262: "Removing the old home and contact fields (stage 3, Don only)",
  a six-step procedure with `remove-field` and `baseline` commands still to run.
- `docs/content-model.md` line 113: "Until Don's `remove-field` run (see "Removing the old home and
  contact fields" in `docs/writing.md`), seven old fields ... may still show in the admin but are not
  read."

**Mechanical criteria:**

1. Row E2 reads as done in the file's own convention for finished rows (D rows: "Done in #NNN";
   B3: "B3 is done."): the Fields column states −7 realised in the repository (#288) and both
   databases (Don's runs, 2026-12-10); the Notes column replaces the "Still to be run by Don ..."
   sentences with the past-tense facts above, says plainly that the `baseline` check was not run
   (Don's choice), and ends "E2 is done." The rest of the row (stale-row findings, stage 1 and 2
   record) is unchanged.
2. `docs/writing.md`: the stage 3 section becomes a past-tense note of two or three sentences, in
   the form of "Where the migrated pages came from": the seven fields were removed from `pages` on
   the preview and production databases on 2026-12-10 with `model-change.ts remove-field`, and the
   procedure is in git history (#288). The general `remove-field` routine stays in
   `docs/operations.md`, which this chore does not touch.
3. `docs/content-model.md`: the "Until Don's `remove-field` run ..." sentence is removed (the fields
   are gone), leaving the `contact` sentence before it intact.
4. `git grep -n -e "Still to be run by Don" -e "may still show in the admin" -e "stage 3, Don only"
   -- docs/` prints nothing, and no doc says the seven fields still exist or that a `remove-field`
   run on them is still to come.
5. The docs tier is green:
   `bash scripts/run-guarded.sh 600 bash -c 'pnpm run lint:secrets && pnpm run test:unit'`
   (`RUN_EXIT=0`, no `RUN_KILLED=`).

## Scope

- **In:** row E2 of `docs/complexity-review.md`, the stage 3 section of `docs/writing.md`, one
  sentence of `docs/content-model.md`.
- **Out:** code, seed, fixtures, tests, any other row (E1's "−4 (not yet realised)" and E3 stay as
  they are), `docs/operations.md`, the "Not yet verified" and "Checked against production" lists
  (they describe the 8 December export, not E2's state), and E3.
- **Follow-ups (PR body):** none required. The skipped `baseline` check is recorded in the row; Don
  can run it any time with the routine in `docs/operations.md`, and E0's W6 (first `baseline` on a
  production dump) is still open there.

## Principles touched

- **I (tests):** no behaviour change. The docs tier still runs `test:unit`, which holds
  `docs/content-model.md` to the seed (`tests/unit/content-model/description.test.ts`) and checks
  that every path a doc names exists (`tests/unit/site/docs-named-paths.test.ts`).
- **II (review):** the PR goes through Don's review as usual.
- **V (content in the CMS):** the docs record that the model change was applied by Don, not an
  agent; nothing is edited in the CMS.

## Work items

### W1: Mark E2 done and retire the pending stage 3 text

- [ ] Edit row E2 in `docs/complexity-review.md`, shrink the stage 3 section of `docs/writing.md` to
  a past-tense note, and remove the pending sentence from `docs/content-model.md`, per acceptance
  1–4. State only the facts in Goal; do not claim the baseline check passed.
- Files: `docs/complexity-review.md`, `docs/writing.md`, `docs/content-model.md`.
- Test: no behaviour: n/a (docs wording only). Run the docs tier (acceptance 5) and the grep in
  acceptance 4.

## Risks

- The writing.md note could drop a path that `docs-named-paths.test.ts` relies on being named; it
  only checks that named paths exist, so removing names is safe, and the docs tier confirms it.
- Overstating the result: the row must not imply the `baseline` check ran or that the seed was
  compared with production after the removal.
