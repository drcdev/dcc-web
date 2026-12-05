# Accessibility (WCAG 2.2 AA) Checklist: Serve posts from EmDash

**Purpose**: Validate that accessibility requirements for request-time post pages, bodies drawn by EmDash renderers, the assessment page and the draft preview are complete, clear and measurable
**Created**: 2026-12-03
**Feature**: [spec.md](../spec.md)

## Post bodies and built-in blocks

- [x] CHK001 Is the WCAG 2.2 AA conformance target stated for every new or changed page type (post, listing, series, topic, home, About, assessment), not only "post pages"? [Completeness, Spec §FR-008, §SC-005]
- [x] CHK002 Are keyboard-scroll and labelling requirements for the site table renderer specified (focusable wrapper, accessible name source, header cell scope), not only "scrolled by keyboard and labelled"? [Clarity, Spec §US1-4]
- [x] CHK003 Is the source of a table's accessible label defined when EmDash stores no caption or label for a table? [Gap, Spec §FR-010]
- [x] CHK004 Are contrast thresholds named for each styled block (prose, code, caption, table) in both themes, and is the slice 6 caption colour fix tied to a measurable ratio? [Measurability, Spec §FR-011]
- [x] CHK005 Are requirements defined for code blocks that overflow narrow viewports (keyboard reach, reflow at 320 CSS px, no two-dimensional scroll for prose)? [Gap, WCAG 1.4.10]
- [x] CHK006 Is heading structure (one h1, no skipped levels) required for migrated bodies now that headings carry no ids, and who checks it? [Gap, Spec §FR-021]
- [x] CHK007 Are link-purpose and in-page navigation requirements restated for the loss of heading anchors, so that nothing that relied on a jump target is left without an alternative? [Coverage, Spec §Accepted losses]
- [x] CHK008 Is the "decorative picture" rule for a missing alt text consistent with the requirement that every migrated picture is uploaded with alt text, and is it clear when an empty alt is acceptable versus a content failure? [Consistency, Spec §FR-013, §FR-023]
- [x] CHK009 Are requirements for captioned images (figure and figcaption association, caption not duplicating alt text) specified? [Gap, Spec §US1-4]

## Topics, listings and pagination

- [x] CHK010 Are the accessible names and non-colour cues for topic pills specified, so colour from topic settings is never the only signal? [Gap, Spec §FR-012, WCAG 1.4.1]
- [x] CHK011 Is contrast required for free-form topic pills, which have no colour entry in the topic settings? [Gap, Spec §US2-5]
- [x] CHK012 Are pagination landmarks, current-page indication and focus requirements stated for the paginated pages, and is the out-of-range page behaviour accessible (a proper not-found page)? [Coverage, Spec §US1-2]

## Assessment page

- [x] CHK013 Are heading, landmark and focus-order requirements defined for `/interactive/wayfinder/` with its new title, introduction and link above the assessment? [Completeness, Spec §FR-019]
- [x] CHK014 Is "works without JavaScript to the same extent it does today" defined precisely enough to test (which parts must work, which may not)? [Ambiguity, Spec §US3-1]
- [x] CHK015 Is the single "Read the Wayfinder post" link's text and context defined so it is unambiguous out of context? [Clarity, Spec §FR-019a]
- [x] CHK016 Are focus and announcement requirements for the result display, copyable link and chart text alternative unchanged and stated, or only implied by "as today"? [Gap, Spec §US3-1]
- [x] CHK017 Is the removal of the per-mindset links checked against any accessible name or ARIA relationship that referenced them? [Dependency, Spec §FR-019a]

## Draft previews and errors

- [x] CHK018 Are accessibility requirements stated for the draft preview, including whether any preview banner or toolbar must itself meet WCAG? [Gap, Spec §FR-015]
- [x] CHK019 Does the error response for a database outage or a hidden draft meet the same accessibility requirements as a normal page? [Coverage, Spec §Edge Cases]

## Measurement

- [x] CHK020 Are the viewport widths, themes and tooling for the accessibility checks named, and are the checks required against seeded content that includes every built-in block? [Measurability, Spec §SC-005]
- [x] CHK021 Is it clear which accessibility failures from EmDash's own markup (other than the table) are accepted, fixed in CSS or escalated to a site renderer? [Clarity, Spec §FR-010, §Edge Cases]
