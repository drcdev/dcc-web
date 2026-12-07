# Migration and Switch-over Requirements Quality Checklist: Last content from EmDash

**Purpose**: Validate the requirements for freeze, migration rounds, backups, address comparison, rollback, draft exposure and editor/admin access.
**Created**: 2026-12-06
**Feature**: [spec.md](../spec.md), [plan.md](../plan.md), [quickstart.md](../quickstart.md)

## Sequence and Ownership

- [ ] CHK001 Is each of the nine switch steps assigned to exactly one actor (Don or agent), with no step left ambiguous? [Clarity, Spec §FR-021]
- [ ] CHK002 Is it specified what must be true (exit condition) before each step may start, not only the order? [Completeness, Spec §FR-021]
- [ ] CHK003 Is the rule that agents hold no token and send public GET requests only stated for every agent step, and consistent with decisions 4 and 14? [Consistency, Spec §FR-021, Context]
- [ ] CHK004 Is the meaning of "tests first, seen to fail" measurable (which tests, what evidence is recorded)? [Measurability, Spec §FR-021]
- [ ] CHK005 Is "recapture if main moved" defined with a precise trigger (any commit, or only changes to listed paths)? [Ambiguity, Spec §FR-021 step 6]

## Freeze

- [ ] CHK006 Are the start and end of the freeze defined by observable events, and is its owner named? [Clarity, Spec §FR-021a]
- [ ] CHK007 Is the scope of "frozen" stated (which collections, which edit types, admin and file edits both)? [Clarity, Spec §FR-021a]
- [ ] CHK008 Is the handling of a Now change Don needs urgently during the freeze defined? [Gap, Edge Case]
- [ ] CHK009 Is the requirement for what happens if the freeze is broken (re-run migration, recompare) specified? [Gap, Exception Flow]

## Migration Round

- [ ] CHK010 Are migration outputs required to land as drafts, and is it stated that nothing becomes public before Don publishes? [Completeness, Spec §FR-018, §FR-019]
- [ ] CHK011 Is the split of the Now body into "open to" sentence and link label specified for every input shape, including bodies that do not fit? [Edge Case, Spec §FR-018a]
- [ ] CHK012 Is idempotence required if the round script is run twice against the same database? [Gap, Recovery]
- [ ] CHK013 Are requirements defined for a partial migration failure (some entries created, some not)? [Gap, Exception Flow]
- [ ] CHK014 Is "Don compares each entry with its file version" given a defined comparison basis and recorded outcome (without asking Don to hand-write records)? [Measurability, Spec §SC-002]
- [ ] CHK015 Are related posts, reading path items and award links required to be resolvable at migration time, with the order of publishing posts versus these entries stated? [Dependency, Spec §FR-008, Context]
- [ ] CHK016 Is the shared preview database prerequisite (linked content published first) stated for the preview crawl? [Dependency, Spec §FR-021 step 3]

## Backups

- [ ] CHK017 Are backup A and backup B each tied to a precise point in the sequence and to a recorded artifact? [Clarity, Spec §FR-020]
- [ ] CHK018 Is the restore requirement for these backups stated, or is the slice 7 restore explicitly relied on? [Dependency, Spec Context]

## Address Comparison

- [ ] CHK019 Is "the same kind of content" defined measurably for the comparison? [Ambiguity, Spec §FR-022]
- [ ] CHK020 Is the reference set's membership fully derived from named sources, and is it stated what happens to addresses that change between capture and merge? [Completeness, Spec §FR-022]
- [ ] CHK021 Are 100 percent match (SC-001) and the fix-forward-or-revert decision criteria consistent, including a time bound for "the same day"? [Consistency, Spec §SC-001, §FR-022]
- [ ] CHK022 Is the reference stored with no private data, and is its location consistent between spec and plan? [Consistency, Spec §FR-022]

## Rollback

- [ ] CHK023 Are rollback requirements defined for each step after 4, including what is reverted (merge, data, constitution amendment)? [Gap, Recovery, Spec §FR-021]
- [ ] CHK024 Is it stated how a revert interacts with the deleted content files and the deleted packages (restored by the revert, not by hand)? [Gap, Recovery]
- [ ] CHK025 Is the reference to slice 10's rollback requirement resolvable and sufficient for this slice's different content? [Dependency, Spec §FR-021]

## Draft Exposure and Admin Access (security decision)

- [ ] CHK026 Is "zero draft entries reach a visitor" tied to a defined check for each of the three collections and for related-post and path-item lookups? [Measurability, Spec §SC-008, §FR-003]
- [ ] CHK027 Are requirements stated that signed-in editor responses are private and uncached, and that cached visitor pages never contain editor-only content? [Completeness, Spec §Edge Cases]
- [ ] CHK028 Is it stated that this slice adds no new admin role, token, route or write path beyond the migration run by Don? [Assumption, Spec §Context]
- [ ] CHK029 Are edge cases for database unavailability and cache lifetime quantified (lifetime values, error status, never cached)? [Clarity, Spec §Edge Cases, §FR-002]
- [ ] CHK030 Is the query-count bound for an uncached page stated as a fixed number and tied to a measurement? [Measurability, Spec §FR-002a]
- [ ] CHK031 Is the zero added running cost (Workers Free) backed by a stated limit the slice's queries must stay within? [Measurability, Spec §SC-009]
