# Address and Redirect Parity Checklist: Serve posts from EmDash

**Purpose**: Validate requirements that every address and redirect from the last static sitemap and `public/_redirects` answers as before, including changed addresses, the sitemap and the assessment move
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## The reference set

- [x] CHK001 Is the "last static sitemap" fixed as a stored artefact (commit, build or file) before the post files are deleted, rather than a description of a build that will no longer exist? [Gap, Spec §Key Entities]
- [x] CHK002 Is "answers as before" defined for each response property (status, destination, trailing-slash form, cache headers, content type) and not only status and destination? [Ambiguity, Spec §SC-001]
- [x] CHK003 Does the reference set include non-HTML addresses (RSS, sitemap, robots, images) and the paginated pages? [Coverage, Spec §FR-001, §FR-026]
- [x] CHK004 Are the exceptions to parity listed exhaustively (sample post, old Wayfinder result links) and no others? [Completeness, Spec §US1-5]
- [x] CHK005 Is the sample post's answer defined as the status production gives today (not-found), and is that status recorded? [Clarity, Spec §FR-022]

## Redirects

- [x] CHK006 Is it specified which mechanism serves each line of `public/_redirects` after the switch, given redirect middleware and static redirects can overlap? [Gap, Spec §FR-025]
- [x] CHK007 Are conflicts defined between an EmDash-recorded redirect and a line in `public/_redirects` for the same source? [Gap, Spec §FR-031]
- [x] CHK008 Is the status of the forward for a changed post address fixed (permanent) and consistent across FR-031, US1-7 and the edge cases? [Consistency, Spec §FR-031, §US1-7]
- [x] CHK009 Are redirect chains and loops (renamed twice, renamed back) specified, including the case where another post later takes the old address? [Coverage, Spec §Edge Cases]
- [x] CHK010 Is the reading-path and career-step "follow the rename" rule bounded (how many hops, cost in queries per page, behaviour on a loop)? [Clarity, Spec §FR-003b]
- [x] CHK011 Is it clear whether a path starting a redirect keeps its query string, and whether the redirect applies to the feed and page-number addresses? [Gap]

## Routes and collisions

- [x] CHK012 Is the collision between post slugs and code routes (`all`, `drift`, `convergence`, `topics`, `rss.xml`) enforced by anything beyond "Don avoids these slugs"? [Gap, Spec §Edge Cases]
- [x] CHK013 Is the rule for category slugs that collide with series or reserved topic addresses defined? [Gap, Spec §FR-012]
- [x] CHK014 Are not-found responses for out-of-range pages, unknown topics and drafts required to be identical and to carry correct status? [Consistency, Spec §Edge Cases, §US2-2]
- [x] CHK015 Is the address for an old shared Wayfinder result link (post address with fragment) required to remain the post address, and is the old assessment-in-post location free of redirects on purpose? [Clarity, Spec §FR-020]

## Sitemap and robots

- [x] CHK016 Is the sitemap's format, ordering, last-modified values and address set defined precisely enough to compare with the old one? [Clarity, Spec §FR-026]
- [x] CHK017 Does the sitemap requirement say how pages still built ahead of time are merged with request-time posts, and what it does when a post read fails? [Gap, Spec §FR-026]
- [x] CHK018 Is the assessment page's sitemap listing consistent with it having no menu entry and with search-engine indexing intent (indexed or not)? [Consistency, Spec §FR-019, §FR-026]
- [x] CHK019 Is the sitemap's cache lifetime and freshness stated alongside the listings it mirrors? [Completeness, Spec §Edge Cases]
- [x] CHK020 Are canonical URL requirements defined for post pages, listings and the new assessment page? [Gap]
