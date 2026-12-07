// The link-target rule the seed's `href` fields repeat (tests/unit/content-model/seed.test.ts holds the two together).
// Zod comes from Astro's own re-export (docs.astro.build/en/reference/modules/astro-zod/).
import { z } from "astro/zod";

/**
 * A link target: an internal address or an https:// address. A protocol-relative `//host` (or
 * `/\host`, which browsers read the same way) is an off-site link, so it is not internal.
 */
export const linkTarget = z
  .string()
  .regex(/^(\/(?![/\\])|https:\/\/)/, "use an address that starts with a single / or with https://");
