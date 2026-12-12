// Tailwind needs whole class names in source, so the series pill, border, banner and marker classes live in
// one static map keyed by a series' `colour`, and the one plain-topic pill and banner beside it (research R2).
// Only existing palette tokens are used (no new colours; FR-010a). Every text and background
// pair is at least 4.5:1 in both themes, and the 2px series-marker outline is at least 3:1
// against its fill and the page surface; the unit test tests/unit/content/topics.test.ts
// computes both from the tokens in src/styles/global.css (FR-010, FR-016c, FR-017).
import type { SeriesColour } from "../../config/topics.ts";

export interface TopicStyle {
  /** Topic pill link: background and text, light and dark. */
  pill: string;
  /** Decorative border of a card with no image, in the topic's colour. */
  border: string;
  /** Introduction banner of the topic page: background and text, light and dark. */
  banner: string;
  /** Series marker link: semibold, 2px outline in shade 700 (light) or 300 (dark), fill and text. */
  marker: string;
  /** Edge of a series tile or banner: 1px shade 300 in dark mode, 1px system colour in forced colours; none in light. */
  outline: string;
}

// The transparent border is invisible normally and shows in forced-colours mode, where the
// background is removed and the pill would otherwise read as plain link text (FR-051).
const pillBase =
  "inline-block rounded-full border border-transparent px-3 py-1 text-sm font-medium no-underline hover:underline";

// The series marker is told apart from an ordinary pill without colour: semibold text and a 2px
// solid outline. In forced-colours mode the outline keeps its 2px width in the system text
// colour (FR-016c, FR-016d). Hover adds an underline only; no colour change, no transition.
const markerBase =
  "inline-block rounded-full border-2 border-solid px-3 py-1 text-sm font-semibold no-underline hover:underline forced-colors:border-[CanvasText]";

const lavender: TopicStyle = {
  pill: `${pillBase} bg-lavender-100 text-lavender-900 dark:bg-lavender-900 dark:text-lavender-100`,
  border: "border-lavender-500 dark:border-lavender-400",
  banner: "bg-lavender-100 text-lavender-950 dark:bg-lavender-900 dark:text-lavender-50",
  marker: `${markerBase} border-lavender-700 dark:border-lavender-300 bg-lavender-100 text-lavender-900 dark:bg-lavender-900 dark:text-lavender-100`,
  outline: "dark:border dark:border-lavender-300 forced-colors:border forced-colors:border-[CanvasText]",
};

const sage: TopicStyle = {
  pill: `${pillBase} bg-sage-100 text-sage-900 dark:bg-sage-900 dark:text-sage-100`,
  border: "border-sage-600 dark:border-sage-400",
  banner: "bg-sage-100 text-sage-950 dark:bg-sage-900 dark:text-sage-50",
  marker: `${markerBase} border-sage-700 dark:border-sage-300 bg-sage-100 text-sage-900 dark:bg-sage-900 dark:text-sage-100`,
  outline: "dark:border dark:border-sage-300 forced-colors:border forced-colors:border-[CanvasText]",
};

/** The two series' styles, keyed by a series' colour. */
export const seriesStyles: Record<SeriesColour, TopicStyle> = { lavender, sage };

/** Every plain (non-series) topic: the mist pill and banner. The pill has a mist-500 edge in dark mode (issue #46). */
export const plainTopicStyle: { pill: string; banner: string } = {
  pill: `${pillBase} bg-mist-200 text-mist-900 dark:border-mist-500 dark:bg-mist-900 dark:text-mist-100`,
  banner: "bg-mist-200 text-mist-950 dark:bg-mist-900 dark:text-mist-50",
};

/**
 * The edge of a card or lead story that has an image: 1px dusk-200 in light, 1px dusk-500 in dark
 * (3.16:1 against the page, dusk-BASE; the old dusk-700 was 1.64:1). Series outlines use shade 300
 * of the series colour, as the series marker does (at least 3:1, proven in topics.test.ts). Cards with no image keep
 * their 2px topic-coloured border (`border`).
 */
export const cardEdge = "border border-dusk-200 dark:border-dusk-500";

/** The "Featured" mark on a card or a post. */
export const featuredMark =
  "inline-block rounded border border-transparent px-2 py-0.5 text-xs font-semibold uppercase tracking-wide bg-accent-100 text-accent-900 dark:bg-accent-900 dark:text-accent-100";

/** The "Draft" label on a card (non-production builds only). */
export const draftLabel =
  "inline-block rounded border border-rust-700 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide bg-rust-50 text-dusk-900 dark:border-rust-400 dark:bg-dusk-900 dark:text-white";
