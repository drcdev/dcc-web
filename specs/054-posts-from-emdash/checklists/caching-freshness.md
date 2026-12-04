# Caching and Freshness Checklist: Serve posts from EmDash

**Purpose**: Validate requirements for edge caching, purge on publish, cache lifetime and the Workers Free request and CPU allowance
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Lifetime and purge

- [ ] CHK001 Is the cache lifetime a number in the spec (the spec says "minutes, not hours" and defers the value to the plan), so that SC-004 can be tested from the spec alone? [Ambiguity, Spec §Assumptions, §SC-004]
- [ ] CHK002 Is "no later than the cache lifetime" reconciled with any stale-while-revalidate window, which can make the true worst case longer? [Conflict, Spec §US2-3, §SC-004]
- [ ] CHK003 Are the pages that each kind of change must purge listed (publish, edit, unpublish, delete, rename, category edit, media edit)? [Completeness, Spec §FR-002]
- [ ] CHK004 Are requirements stated for changes that purge nothing (media edits, topic-settings code changes), with the expected freshness for each? [Gap, Spec §FR-002]
- [ ] CHK005 Is the purge for the home page, About page and sitemap specified as one rule with the same tag scheme, rather than three separate requirements that could drift? [Consistency, Spec §FR-003, §FR-003a, §FR-026]
- [ ] CHK006 Is the "within one minute when the purge succeeds" target measurable, with a start point (publish click) and end point (fresh response)? [Measurability, Spec §SC-004]
- [ ] CHK007 Are failure modes for the purge defined beyond "corrects itself" (rate limit, partial purge, purge of the wrong tag) and is there a way to notice them? [Coverage, Spec §Edge Cases]

## What must not be cached

- [ ] CHK008 Is every response class that must bypass the shared cache listed (draft preview, error pages, not-found for drafts, admin, questions API)? [Completeness, Spec §FR-015]
- [ ] CHK009 Are the not-found and error responses' cache rules defined so an error is not cached for a full lifetime and a not-found draft address does not stay hidden after publishing? [Gap, Spec §US2-3]
- [ ] CHK010 Is cache variation defined (query strings, cookies, Access headers, preview token parameter) so a preview request can never fill or read a shared entry? [Gap, Spec §FR-015]
- [ ] CHK011 Is the header contract for cached HTML and for the feed stated alongside the existing contract it must keep? [Consistency, Spec §FR-008]

## Workers Free allowance

- [ ] CHK012 Is the expected request, CPU and query cost of the first hit after a purge quantified against Free limits, with the accepted risk and its trigger for moving to Workers Paid? [Clarity, Spec §SC-009, Plan §Technical Context]
- [ ] CHK013 Is the cost of the extra pages drawn on request (home, About, sitemap) included in the allowance estimate, not only posts and listings? [Gap, Spec §FR-003, §FR-003a, §FR-026]
- [ ] CHK014 Is the effect of a single publish purging many pages followed by a crawl or burst of readers (a stampede of uncached renders) addressed? [Gap]
- [ ] CHK015 Is the daily request allowance and static-asset treatment stated, including whether cached hits still count against the quota? [Assumption, Spec §Assumptions]
- [ ] CHK016 Is "$0 a month added" defined with the condition under which it stops being true and who decides? [Measurability, Spec §SC-009]

## Resilience

- [ ] CHK017 Is serving stale pages during a content database outage a requirement or a side effect, and for how long? [Ambiguity, Spec §Edge Cases]
- [ ] CHK018 Are first-request-after-deploy requirements defined (empty cache after the merge, cold start) so launch day does not breach the budget? [Gap, Spec §FR-025]
- [ ] CHK019 Is the one-time regeneration of questions kept separate in the requirements from page cache behaviour so the two lifetimes are not confused? [Clarity, Spec §FR-018]
