// The fixture site's settings as the seeded specs expect them to draw (spec 066, FR-011). Name and description are
// read from seed/fixtures.json; the two social addresses are literals so the specs check the reader's result, not
// the reader itself.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const seed = JSON.parse(readFileSync(fileURLToPath(new URL("../../seed/fixtures.json", import.meta.url)), "utf-8")) as {
  settings: { title: string; tagline: string };
};

export const FIXTURE_SITE = {
  name: seed.settings.title,
  description: seed.settings.tagline,
  github: "https://github.com/dcc-fixtures",
  linkedin: "https://www.linkedin.com/in/dcc-fixtures-li/",
} as const;
