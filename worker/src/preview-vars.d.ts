// `wrangler types` reads the top level and `env.*` of wrangler.jsonc, not the `previews` block, so the
// variables a preview sets are declared here by hand, on the global `Env` and on `Cloudflare.Env`
// (`cloudflare:workers`). They are optional because production does not set them.
// tests/unit/site/config-files.test.ts keeps this file in step with `previews.vars`. If a future
// Wrangler reads `previews` for types, delete this file (a duplicate-property error says so).
interface Env {
  ALLOW_TURNSTILE_TESTING?: "true";
  SITE_ENVIRONMENT?: "preview";
}
declare namespace Cloudflare {
  interface Env {
    ALLOW_TURNSTILE_TESTING?: "true";
    SITE_ENVIRONMENT?: "preview";
  }
}
