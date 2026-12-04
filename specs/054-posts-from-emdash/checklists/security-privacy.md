# Privacy and Security Checklist: Serve posts from EmDash

**Purpose**: Validate requirements for draft secrecy, signed preview links, the questions panel and its API, the content security policy, caching of private responses, and admin and preview access
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Drafts and signed preview links

- [ ] CHK001 Is every route by which a draft could leak enumerated (post page, listings, feed, related posts, home, About, sitemap, questions API, image URLs, redirects), not only the ones named in FR-014? [Completeness, Spec §FR-014]
- [ ] CHK002 Is the sitemap named in the draft-secrecy requirement everywhere FR-014 lists surfaces, given FR-026 adds request-time listing? [Consistency, Spec §FR-014, §FR-026]
- [ ] CHK003 Are the signed preview link's lifetime, signature scope (one post, one version or any) and revocation behaviour specified or explicitly delegated to EmDash? [Gap, Spec §FR-015]
- [ ] CHK004 Is the response to an expired, altered or replayed link defined to be indistinguishable from a missing address, so it does not reveal that a draft exists? [Clarity, Spec §Edge Cases, §US2-2]
- [ ] CHK005 Are the required headers for a preview response stated exactly (noindex mechanism, cache directive, referrer policy), rather than "marked not to be indexed"? [Ambiguity, Spec §FR-015]
- [ ] CHK006 Is it specified that a preview link in a URL cannot leak through the Referer header, logs or analytics? [Gap, Privacy]
- [ ] CHK007 Is the fixture-only page that signs links for tests required to be absent from production builds, with a measurable check? [Gap, Plan §Complexity Tracking]
- [ ] CHK008 Is the shared preview copy of content required to hold no production visitor or account data, and is that boundary stated as a requirement rather than a decision reference? [Clarity, Spec §FR-016, §Decision 9]

## Questions panel and API

- [ ] CHK009 Is "never text a caller sends" defined to cover every input channel (body, query, headers, version field), and is the version field's validation specified? [Clarity, Spec §FR-017]
- [ ] CHK010 Are the not-found answers for a draft and for an unknown address required to be identical in status, body and timing-sensitive behaviour? [Gap, Spec §US5-2]
- [ ] CHK011 Is the request the site makes to itself to read a post's text specified for authentication and for whether it can ever return a draft? [Gap, Spec §FR-017]
- [ ] CHK012 Is the usage-bucket impact of the one-time cache regeneration quantified against the bucket size, so the first-day cost is measurable? [Measurability, Spec §FR-018, §US5-3]
- [ ] CHK013 Are abuse protections (rate limits, Turnstile or other) stated as unchanged with a reference, and does the new internal read path avoid bypassing them? [Consistency, Spec §Assumptions]
- [ ] CHK014 Does the requirement for the panel to be absent from a draft preview also cover the panel's script and any prefetch, so no request leaves the page? [Completeness, Spec §FR-015]

## Content security policy and body content

- [ ] CHK015 Is the strict policy requirement stated for every response type new in this slice (request-time pages, preview pages, assessment page, error pages), including how hashes are produced for request-time responses? [Coverage, Spec §FR-008]
- [ ] CHK016 Is the handling of untrusted content in a body (links, images, embedded HTML, `javascript:` URLs) specified, given only Don publishes but the isolated HTML block is excluded? [Gap, Spec §Decision 15]
- [ ] CHK017 Is the rule that no `style` attribute, inline script or inline event handler may reach a public page testable by a named check across all built-in blocks? [Measurability, Spec §FR-010, §SC-005]
- [ ] CHK018 Are third-party origins for images or media restricted by requirement (same-origin media only)? [Gap]

## Privacy and access

- [ ] CHK019 Are the privacy requirements stated for what is logged or cached per request (no visitor identifiers in cache keys, tags or purge calls)? [Gap, Constitution §VII]
- [ ] CHK020 Is it specified that the admin and every preview stay behind Cloudflare Access after this slice changes routes, and that the new request-time pages do not widen the paths Access leaves open? [Completeness, Spec §FR-016]
- [ ] CHK021 Is no-token-for-agents (decision 14) reflected as a requirement on the migration and verification steps, including that logs and the migration output hold no secrets? [Consistency, Spec §Context]
- [ ] CHK022 Is the sitemap's request-time read required to expose only addresses, never draft titles or counts? [Clarity, Spec §FR-026]
- [ ] CHK023 Are old shared result links addressed for privacy (the fragment is never sent to a server) and is that required of the new page too? [Coverage, Spec §Key Entities]
