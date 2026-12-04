# Removal and Test Migration Checklist: Serve posts from EmDash

**Purpose**: Validate requirements for deleting the post files, validators, fixtures, tests, components and docs in the same pull request, and for moving the tests to the fixture seed
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Scope of deletion

- [ ] CHK001 Is the deletion list exhaustive or is it open-ended ("and the tests that only covered them"), and is there a rule that decides borderline files? [Ambiguity, Spec §FR-027]
- [ ] CHK002 Is the rule for keeping a component "still used by pages or projects that have not moved" testable, with each kept component named? [Clarity, Spec §FR-027]
- [ ] CHK003 Are shared assets used by both posts and non-post content (image folders, content utilities, validators of addresses and images) distinguished from post-only ones? [Gap, Spec §FR-027]
- [ ] CHK004 Is the fate of the topic settings, the topics validators and content-model checks that referenced posts specified? [Gap, Spec §FR-029]
- [ ] CHK005 Is the Shiki plugin removal's effect on any remaining code shown in pages or projects addressed? [Dependency, Spec §FR-027]
- [ ] CHK006 Are build-time and CI steps that read post files (sitemap, feed, search index, fonts or diagram scripts, link checks) enumerated for change? [Gap, Spec §FR-001]

## Single home and consistency

- [ ] CHK007 Is "no reference to the old posts collection remains" defined as a search with named patterns, so SC-008 is measurable? [Measurability, Spec §US4-1, §SC-008]
- [ ] CHK008 Are the removal requirements consistent with the rule that this merge is the only time posts are served from one place, with no period in which both exist on `main`? [Consistency, Spec §Context]
- [ ] CHK009 Are the guard tests that name posts (drift guard, literal guard, content-derived helpers) listed for removal or change? [Gap, Spec §FR-028]

## Tests and fixtures

- [ ] CHK010 Is "rewritten against the fixture seed with fixed expectations" specified per test area so none is dropped silently, with a map from old to new tests? [Completeness, Spec §FR-028]
- [ ] CHK011 Are the fixture seed cases the slice needs listed (rename, draft, no category, two series, no alt text, collision slug), or left as "only where a test needs a case"? [Gap, Spec §Assumptions]
- [ ] CHK012 Is it clear which tests stay on the real-content server on port 4321 and which move to 4322 after the files are gone? [Ambiguity, Spec §Assumptions]
- [ ] CHK013 Are the assessment's tests required to follow it to the new page, with the removed per-mindset link tests deleted rather than weakened? [Clarity, Spec §FR-028, §FR-019a]
- [ ] CHK014 Is test-first ordering (tests against the seed before the data path) stated as a requirement with a point at which tests are expected to fail? [Consistency, Spec §Context, Constitution §I]
- [ ] CHK015 Are visual baselines to be refreshed enumerated by area, with the full regeneration reserved for slice 12? [Completeness, Spec §Follow-up]

## Documentation

- [ ] CHK016 Is the interim state of author guidance specified (no `docs/posts.md`, no `docs/writing.md` until slice 13), including where Don and agents look in the meantime? [Gap, Spec §FR-030]
- [ ] CHK017 Are the references in `CLAUDE.md`, pipeline skills and `/content` that mention posts as files handled or explicitly deferred with an owner? [Gap, Spec §Follow-up]
- [ ] CHK018 Is the `docs/content-model.md` change (posts filled, lost rule 6 settled) specified precisely, including other lost rules that now apply? [Clarity, Spec §FR-030]
- [ ] CHK019 Does the roadmap record the slice's completion and the deviations (home and About on request, assessment page address)? [Gap, Spec §Context]
