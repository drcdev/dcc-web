// The one list of axe tags every axe call in the e2e specs uses (issue #263). The six WCAG tags hold WCAG 2.0, 2.1
// and 2.2 at levels A and AA; `best-practice` adds axe's own best-practice rules (heading order, landmarks and the
// like). Tag names: https://github.com/dequelabs/axe-core/blob/develop/doc/API.md#axe-core-tags
// Experimental and deprecated rules stay off by axe's own default. No rule is disabled globally: a per-address
// exception goes in `EXPECTED` in a11y.spec.ts, with the reason beside it.
export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa", "best-practice"] as const;
