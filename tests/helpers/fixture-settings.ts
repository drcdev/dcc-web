// The fixture site's settings as the seeded specs expect them to draw (spec 066, FR-011). These are fixed
// literals, not values computed from seed/fixtures.json, so the specs check the reader's result and not the
// reader itself. The seed holds the GitHub value as "@dcc-fixtures" and the LinkedIn value as a full address.
export const FIXTURE_SITE = {
  name: "dcc-web fixtures",
  description: "Fixture tagline: the default description of the fixture site.",
  github: "https://github.com/dcc-fixtures",
  linkedin: "https://www.linkedin.com/in/dcc-fixtures-li/",
} as const;

// The fixture widget text as the seeded specs expect it to draw (spec 067). Fixed literals, never computed from
// seed/fixtures.json, and different from the code text of each place.
export const FIXTURE_WIDGETS = {
  footerNote: { text: "Fixture footer note, drawn on every page.", emphasis: "every page" },
  viewsNote: { text: "Fixture views note, drawn under every post.", leftOutHeading: "Left-out views heading" },
  recentWritingIntro: { text: "Fixture intro with bold words, a Drift link and this unsafe link.", bold: "bold words", link: "Drift link", unsafe: "this unsafe link", leftOut: "Left-out intro list item" },
} as const;
