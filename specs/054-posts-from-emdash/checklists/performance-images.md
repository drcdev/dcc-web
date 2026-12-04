# Performance and Images Checklist: Serve posts from EmDash

**Purpose**: Validate the performance budget and image requirements for request-time posts, resized media and share images
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Budget

- [x] CHK001 Is the budget stated for every page type that moves to request time (home, About, listings, assessment), or only for post pages as in SC-006? [Coverage, Spec §SC-006]
- [x] CHK002 Is the measurement condition for the budget defined (cache hit versus miss, device profile, network profile, tool, run count)? [Clarity, Spec §SC-006]
- [x] CHK003 Is an uncached first hit's acceptable time stated, since SC-006 covers only cached pages? [Gap, Spec §SC-006]
- [x] CHK004 Are the "10 KB of JavaScript, 150 KB total" limits defined as compressed or raw, and do they include images? [Ambiguity, Spec §SC-006]
- [x] CHK005 Does the budget requirement cover the assessment page, which carries more script than a post? [Gap, Spec §FR-019]

## Images

- [x] CHK006 Is "the widths the post column needs" specified as a list of widths and formats rather than a description? [Ambiguity, Spec §FR-009]
- [x] CHK007 Is the transform allowance (5,000 a month) compared with an estimate of distinct image variants so the request-time resizing requirement is shown to fit? [Measurability, Spec §FR-009, Plan §Technical Context]
- [x] CHK008 Is behaviour defined when the transform allowance is exhausted (original served, broken image, error)? [Gap, Spec §FR-009]
- [x] CHK009 Are layout-shift requirements for body and feature images defined through stored dimensions, and what happens when a picture has none? [Completeness, Spec §FR-023]
- [x] CHK010 Are loading rules (lazy loading, priority for the feature picture) specified so the largest contentful paint target can be met? [Gap, Spec §SC-006]
- [x] CHK011 Is the share image's 1200 px width complete with height, format and fallback when a post has no feature picture? [Completeness, Spec §FR-009]
- [x] CHK012 Are the card images on listings (the sizes and quality set by earlier work) retained as a requirement for EmDash-sourced pictures? [Consistency, Spec §FR-001]
- [x] CHK013 Is the loss of build-time resizing recorded alongside a statement of how much slower or larger pages may become, or is it only "accepted"? [Clarity, Spec §Accepted losses]

## Rendering cost

- [x] CHK014 Is a ceiling stated for database queries and CPU per page render, tied to the Free limits? [Gap, Spec §Context]
- [x] CHK015 Are requirements for pages with many posts (the all-posts listing, and related-post selection over all published posts) bounded in cost? [Gap, Spec §FR-006]
- [x] CHK016 Is the reading-time computation required to be cheap, or stored, so it does not add render cost on every miss? [Gap, Spec §FR-005]
- [x] CHK017 Is regression detection for the budget specified (CI check on seeded content versus production monitoring), given CI no longer sees real content? [Coverage, Spec §Follow-up]
