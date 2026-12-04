# Migration and Rollback Checklist: Serve posts from EmDash

**Purpose**: Validate requirements for moving four posts to production with no public gap, the freeze window, and recovery after the point of no easy return
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Sequencing and no-gap

- [ ] CHK001 Is the order of work (tests, data path, migration, checks and publish, merge, comparison) stated as binding requirements with entry and exit conditions for each step, not narrative? [Clarity, Spec §Context]
- [ ] CHK002 Is "nothing public changes until the merge" defined measurably, given posts are published in EmDash before the merge and EmDash is already deployed? [Ambiguity, Spec §FR-024]
- [ ] CHK003 Is it specified what happens if the merge deploy and the cache state disagree briefly (old static pages versus new request-time pages) and how long that window may last? [Gap, Spec §FR-025]
- [ ] CHK004 Is the post-edit freeze defined with its start, end and owner, and what happens to a change made inside it? [Gap, Spec §Context]
- [ ] CHK005 Are criteria stated for "ready to merge" (all four posts published, each side-by-side read done, preview checks recorded) so the point of no easy return has a gate? [Completeness, Spec §SC-002, §FR-024]

## Migration content fidelity

- [ ] CHK006 Is "no lost paragraph, heading, list, link, code block, table or picture" backed by a defined comparison method and a list of accepted differences per post? [Measurability, Spec §SC-002]
- [ ] CHK007 Are the hand repairs from the slice 6 dry run listed in this spec or referenced with a stable location, so completion can be judged? [Dependency, Spec §Assumptions]
- [ ] CHK008 Is reading-time tolerance (within one minute) defined against a recorded baseline figure per post, taken before the files are deleted? [Measurability, Spec §FR-005]
- [ ] CHK009 Are requirements for category creation specified when a category already exists, and for label corrections after the fact? [Coverage, Spec §FR-023]
- [ ] CHK010 Are picture requirements complete: dimension storage, alt text for every picture, original resolution, duplicate uploads on a re-run? [Completeness, Spec §FR-023]
- [ ] CHK011 Is re-runnability (idempotence) of the migration script required, so a partial failure can be repeated without duplicate posts or media? [Gap, Spec §FR-023]
- [ ] CHK012 Is the order "preview database first, then production" a requirement with a recorded result, and does it say what proves the preview run was good? [Clarity, Spec §Assumptions]
- [ ] CHK013 Is the Wayfinder rewrite (five paragraphs written in, two figures captioned) specified with acceptance wording for who confirms the prose, given Don alone approves copy? [Ambiguity, Spec §FR-021]

## Backup, rollback and recovery

- [ ] CHK014 Is a backup taken of the production content database and media immediately before the migration and before the merge required, with where it is kept? [Gap, Constitution §VI]
- [ ] CHK015 Is a rollback path defined for each stage (migration run wrong, merge deployed wrong, EmDash outage after merge), including whether reverting the pull request restores service given the files are deleted? [Gap, Spec §Context]
- [ ] CHK016 Is the "point of no easy return" defined in terms of what can and cannot be undone, and what the recovery time and data loss are acceptable if it must be undone? [Clarity, Spec §Input]
- [ ] CHK017 Is it stated that the deleted post files remain recoverable from Git history and that the recovery steps are written down? [Assumption, Spec §FR-027]
- [ ] CHK018 Is behaviour specified for the content database becoming unavailable after the merge beyond "site error response", including how long cached pages may serve and what readers of uncached posts see? [Coverage, Spec §Edge Cases]
- [ ] CHK019 Is the restore of a deleted or corrupted post (EmDash trash, backup restore) required to restore its redirect, categories and media references? [Gap]

## Verification after deploy

- [ ] CHK020 Is the post-deploy comparison run against production required to have a pass criterion and a stated action on any mismatch (fix forward or roll back)? [Completeness, Spec §FR-025]
- [ ] CHK021 Are the checks that only Don can do (preview checks, publishing) listed with how a failure is reported back? [Gap, Spec §FR-024]
