# Removal and Production Build Requirements Quality Checklist: Last content from EmDash

**Purpose**: Validate the requirements for deleting file content, integrations and the prune step, and for what the production build ships.
**Created**: 2026-12-06
**Feature**: [spec.md](../spec.md), [plan.md](../plan.md), [research.md](../research.md)

## Deletion Scope

- [x] CHK001 Is the deletion list complete and unambiguous for directories, config files, packages and scripts, with a rule for files not named? [Completeness, Spec §FR-024]
- [x] CHK002 Is the rule "deleted when nothing that remains imports it or names its path" measurable, and is the recorded search specified (what searched, what recorded)? [Measurability, Spec §FR-024]
- [x] CHK003 Is the condition for keeping `satteri` ("unless EmDash needs it") decided by a stated check rather than left open? [Ambiguity, Spec §FR-024]
- [x] CHK004 Is the deletion order (readers first, files last) stated so a leftover reader fails loudly? [Clarity, Spec §FR-023]
- [x] CHK005 Are the migration CLI and round scripts explicitly kept, with the reason and the slice that removes them, and is that consistent with the deletion list? [Consistency, Spec §FR-024, §FR-025]
- [x] CHK006 Is SC-007's search scope (tracked files outside specs, .specify and named exceptions) consistent with FR-024's list and the documents that must still mention old paths? [Consistency, Spec §SC-007]
- [x] CHK007 Are dependency-removal requirements stated for lockfile, workspace settings and any config that names the removed integrations? [Gap, Spec §FR-024]

## Production Build Contents

- [x] CHK008 Is "an asset a visitor could fetch that nothing uses" defined precisely enough to test (what counts as used, which file types)? [Ambiguity, Spec §FR-024a]
- [x] CHK009 Is "anything the server code needs" defined, with the slice 9 font deletion given as a named regression case? [Clarity, Spec §FR-024a]
- [x] CHK010 Is the requirement that EmDash admin files survive the build in production mode stated, given the earlier admin-file deletion by the prune step? [Gap, Dependency]
- [x] CHK011 Are the six icon components required to leave no fetchable SVG in the production output, and is the alternative considered and rejected documented? [Completeness, Plan §Icons, Spec §FR-024a]
- [x] CHK012 Is the decision to use `.astro` icon components traceable to a spec requirement rather than only to the plan, and is its open point resolved? [Traceability, Plan §Risks]
- [x] CHK013 Is removal of the sitemap integration paired with a requirement that `/sitemap.xml` and `robots.txt` answer unchanged? [Consistency, Spec §FR-022, §FR-024]
- [x] CHK014 Is removal of the MDX and markdown integrations paired with a requirement for how published post and project bodies still render? [Gap, Dependency]
- [x] CHK015 Is the check that uses the production-mode build (not preview mode) stated as a requirement? [Gap, Dependency]
- [x] CHK016 Are bundle or build-size expectations after removal stated, or explicitly out of scope? [Gap]
- [x] CHK017 Is SC-010 ("no slower than before") defined with a baseline, a measurement method and a tolerance? [Measurability, Spec §SC-010]

## Other Removals and Documentation

- [x] CHK018 Is the CI content-only tier requirement (classify no path) precise about which rules go and which stay for slice 12? [Clarity, Spec §FR-028]
- [x] CHK019 Are the documents to correct (content model, operations, testing, CLAUDE.md, the content skill) each paired with the statement that becomes false? [Completeness, Spec §FR-029]
- [x] CHK020 Is the requirement that the `/content` skill remain but say it has nothing to edit consistent with its slice 13 retirement? [Consistency, Spec §FR-029]
- [x] CHK021 Is the convention "keep Don's job title on About only" moved to a documented editing convention, with its location named? [Completeness, Spec §Edge Cases, §FR-029]
- [x] CHK022 Is the roadmap "Slice 11 status" content listed (query counts, comparison, results) and the follow-up PR for the comparison stated? [Completeness, Spec §FR-031]
- [x] CHK023 Is the assessment module's move specified with lookup, scoring, print sheet and result-link compatibility, including the rules the schema used to enforce? [Completeness, Spec §FR-014, §FR-016]
- [x] CHK024 Is the result-link compatibility (SC-006) defined for links created before the switch, with a measurable comparison? [Measurability, Spec §SC-006]
- [x] CHK025 Is the requirement that assessment changes remain a pull request change consistent with Principle VI? [Consistency, Spec §FR-017]
