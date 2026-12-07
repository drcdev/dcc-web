# Accessibility Requirements Quality Checklist: Last content from EmDash

**Purpose**: Validate that accessibility requirements for the re-sourced home page, About career timeline, reading paths, self-assessment and the six icon components are complete, clear and measurable (WCAG 2.2 AA).
**Created**: 2026-12-06
**Feature**: [spec.md](../spec.md), [plan.md](../plan.md)

## Requirement Completeness

- [x] CHK001 Is WCAG 2.2 AA named as the conformance level for the home, About and assessment pages, not only "pass the automated checks"? [Completeness, Spec §SC-005]
- [x] CHK002 Are accessibility requirements stated for every re-sourced section (Now, Start here, career timeline, timeline category filter, related posts, awards) and not only the pages as a whole? [Coverage, Spec §FR-001]
- [x] CHK003 Are heading-level and landmark requirements defined for sections that can disappear (no Now, no paths, no steps) so the remaining outline stays valid? [Completeness, Spec §FR-005, Edge Cases]
- [x] CHK004 Are requirements defined for the accessible name and text alternative of each of the six icons, including which are decorative and which carry meaning? [Gap, Plan §Icons]
- [x] CHK005 Is it specified that the icon components keep today's accessibility attributes (aria-hidden, role, title, focusable) and not only the visual markup? [Gap, Plan §R9]
- [x] CHK006 Are keyboard requirements stated for the timeline category filter, the self-assessment form, its printable sheet link and result link? [Coverage, Spec §FR-009, §FR-015]
- [x] CHK007 Are focus-visibility and focus-order requirements stated for the reading path items and award links? [Gap]
- [x] CHK008 Are requirements defined for text that comes from editor-authored fields (very long names, 200+ characters, empty link label) so layout and reading order survive? [Edge Case, Spec §Edge Cases]
- [x] CHK009 Are color-contrast requirements stated for both themes and for forced-colors mode on the re-sourced sections? [Gap]
- [x] CHK010 Is the accessible treatment of an award shown without a link (non-https) specified, so it is not left as a dead or misleading link? [Edge Case, Spec §FR-011]

## Requirement Clarity

- [x] CHK011 Is "pass the automated accessibility checks" defined by tool, rule set and the viewports it runs at? [Clarity, Spec §SC-005, User Story 1]
- [x] CHK012 Is it stated which accessibility properties cannot be checked automatically and who judges them? [Ambiguity, Gap]
- [x] CHK013 Is "as before" quantified for icon output (identical markup versus identical rendering)? [Clarity, Plan §R9]
- [x] CHK014 Is the date shown for Now ("updated") specified in a machine-readable and human-readable form for assistive technology? [Clarity, Spec §FR-004]

## Requirement Consistency

- [x] CHK015 Are the accessibility checks on the seeded server (with fixture entries) required to match what real content produces, or is the gap acknowledged? [Consistency, Spec §FR-026]
- [x] CHK016 Do the viewport widths named for accessibility checks agree between User Story 1 and the test plan? [Consistency, Spec §User Story 1, Plan]
- [x] CHK017 Are requirements for empty states (no Now, no paths, no steps) consistent between functional requirements and the accessibility checks that cover them? [Consistency, Spec §FR-005, Plan §R11]

## Scenario and Edge Coverage

- [x] CHK018 Are accessibility requirements defined for the case of an empty listing, which the plan says needs a seeded empty listing? [Coverage, Plan §R11]
- [x] CHK019 Is a content-security-policy violation required to fail the accessibility run, and is that stated for all three pages? [Completeness, Spec §User Story 1]
- [x] CHK020 Are requirements stated for the signed-in editor view (private response) regarding any admin toolbar overlapping page content? [Gap, Spec §Edge Cases] (n/a: the signed-in view is private, never cached and seen only by Don; Principle X puts the admin outside the public-page standards, and this slice changes no editor view or toolbar. FR-003 and Edge Cases keep editor-only content out of visitor pages.)
- [x] CHK021 Are reduced-motion and zoom/reflow (320 px, 400%) requirements stated for the timeline and assessment? [Gap]
- [x] CHK022 Is the target-size minimum (WCAG 2.2, 2.5.8) addressed for the filter controls and assessment answers? [Gap]
- [x] CHK023 Is the printable assessment sheet's accessibility covered, or explicitly excluded? [Gap, Spec §FR-015]

## Dependencies and Assumptions

- [x] CHK024 Is the assumption that existing accessibility specs remain valid after the test rewrite documented, with which spec covers which page? [Assumption, Plan §Tests]
- [x] CHK025 Is it stated that no visual baseline moves because of the icon change, and who decides if one does? [Assumption, Spec §FR-026, Plan §R9]
