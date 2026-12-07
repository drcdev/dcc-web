// Whether this Worker serves a preview or production (slice 9, FR-019, GI1; research R11). Decided per request
// from the Worker's own environment, never from build variables: the one build is served on production and, as a
// preview, under another name. `SITE_ENVIRONMENT` is set to `preview` in wrangler.jsonc for every preview and is
// unset on production. Only an unset or empty value is production; any other value, a misspelling included, fails
// safe to "preview", which asks search engines not to index.
import { env } from "cloudflare:workers";

/** False only when SITE_ENVIRONMENT is unset or empty. */
export function isPreviewEnvironment(): boolean {
  const value = (env as { SITE_ENVIRONMENT?: string }).SITE_ENVIRONMENT;
  return typeof value === "string" && value !== "";
}
