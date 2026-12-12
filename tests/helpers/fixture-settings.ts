// The fixture site's settings as the seeded specs expect them to draw (spec 066, FR-011). These are fixed
// literals, not values computed from seed/fixtures.json, so the specs check the reader's result and not the
// reader itself. The seed holds the GitHub value as "@dcc-fixtures" and the LinkedIn value as a full address.
export const FIXTURE_SITE = {
  name: "dcc-web fixtures",
  description: "Fixture tagline: the default description of the fixture site.",
  github: "https://github.com/dcc-fixtures",
  linkedin: "https://www.linkedin.com/in/dcc-fixtures-li/",
} as const;
