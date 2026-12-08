# Test Suite and Constitution Requirements Quality Checklist: Last content from EmDash

**Purpose**: Validate the requirements for deleted tests and their replacement coverage, the single Playwright server on port 4321, and the constitution amendment.
**Created**: 2026-12-06
**Feature**: [spec.md](../spec.md), [plan.md](../plan.md), [.specify/memory/constitution.md](../../../.specify/memory/constitution.md)

## Deleted Tests and Replacement Coverage

- [x] CHK001 Is every deleted test mapped to the requirement it covered and to where that coverage now lives (or an explicit statement that it is retired)? [Traceability, Spec §FR-024, §FR-026]
- [x] CHK002 Is "tests that only covered what is deleted" defined by a criterion that can be applied file by file? [Ambiguity, Spec §FR-024]
- [x] CHK003 Is each lost rule 21 to 31 paired with a named test or a named owner (Editor, Template), with no rule left unassigned? [Completeness, Spec §FR-010 to §FR-013]
- [x] CHK004 Is the test required for each of the Template rules specific enough (inputs and expected result) to write without interpretation? [Clarity, Spec §FR-011, §FR-012, §FR-013]
- [x] CHK005 Are the replaced guards (job title, launch path, career launch) either replaced or explicitly accepted as lost, with the reason recorded? [Gap, Spec §Edge Cases, §FR-029]
- [x] CHK006 Is the seed addition list in FR-026 complete against every edge case in the spec (several Now, none by draft, path cases, fifth path, non-https award, draft related post, non-present newest step)? [Coverage, Spec §FR-026, §Edge Cases]
- [x] CHK007 Is it stated that seed additions must not disturb other specs' fixed expectations (counts, ordering, pagination), and who checks? [Gap, Consistency]
- [x] CHK008 Are fixed expectations required rather than content-derived ones, and is that consistent with the removal of the content helper? [Consistency, Spec §FR-026]
- [x] CHK009 Is the rule on which visual baselines may move ("only shots this slice moves") decidable, with a named decision-maker when unsure? [Ambiguity, Spec §FR-026]
- [x] CHK010 Is the requirement for query-count measurement defined with a test or a recorded measurement and a pass bound? [Measurability, Spec §FR-002a, §FR-031]
- [x] CHK011 Is the requirement that tests are written first and seen to fail traceable to a task ordering the plan keeps? [Traceability, Spec §FR-021, Plan]
- [x] CHK012 Is the net coverage after deletion compared with before (counts or areas), or is the absence of such a comparison acknowledged? [Gap, Measurability]

## One Playwright Server on Port 4321

- [x] CHK013 Is the end state stated exactly (one web server entry, seeded build, port 4321, base address) and measurable? [Measurability, Spec §FR-027, §SC-011]
- [x] CHK014 Is the list of places referring to port 4322 complete, with a rule for historical dated text in the roadmap? [Completeness, Spec §FR-027]
- [x] CHK015 Are the specs that compare two servers each given a replacement comparison (static file and page on one server)? [Coverage, Spec §FR-027]
- [x] CHK016 Is the interaction with sibling worktrees that share port 4321 stated, given the known port collision problem? [Gap, Assumption]
- [x] CHK017 Is the build command for the seeded server and its remaining steps (after the copy steps go) specified in requirements, not only in the plan? [Completeness, Spec §Context]
- [x] CHK018 Is the clarification that moved the port consistent with every later mention (no stale 4322 in the spec, plan, quickstart or contracts)? [Consistency, Spec §Clarifications]
- [x] CHK019 Is the CI workflow's use of the ports addressed if it names 4321 or 4322? [Gap, Dependency]

## Constitution Amendment

- [x] CHK020 Is the amendment's exact scope listed (the Transition section, the named phrases in Principles I, III and IV) and complete against the current constitution text? [Completeness, Spec §FR-030]
- [x] CHK021 Is the version bump type (major, minor, patch) stated with its reason under the constitution's own versioning rule? [Gap, Spec §FR-030]
- [x] CHK022 Is the requirement to use the speckit-constitution skill, not a hand edit, stated and checkable in the pull request? [Clarity, Spec §FR-030]
- [x] CHK023 Is the amendment required to merge in the same pull request as the switch so the constitution never describes missing files, and is the rollback consequence (amendment reverts with the merge) stated? [Consistency, Spec §FR-030, Gap]
- [x] CHK024 Are dependent templates and documents that cite the removed text (plan template, skills, CLAUDE.md) listed for the consistency pass the skill performs? [Gap, Dependency]
- [x] CHK025 Does the amendment avoid altering unrelated principles, and is that boundary stated? [Clarity, Spec §FR-030]
- [x] CHK026 Is the closing of issue #243 as moot specified with who closes it and when? [Completeness, Spec §FR-030]
- [x] CHK027 Is the constitution's own condition for removing the Transition section ("no content left in files") satisfied in a way the spec can show at amendment time? [Consistency, Spec §Context, §FR-030]
