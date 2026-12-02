// Writes the Worker config that `wrangler dev` uses under Playwright: the build's generated config
// (dist/server/wrangler.json) without the `ai` binding, any `routes` or the `previews` block (see
// lib/e2e-wrangler-config.ts for why). The panel journeys stub /api/questions with page.route, so no
// E2E test reaches the binding. The file sits next to the generated config, because wrangler
// resolves `main`, `assets` and `migrations_dir` from the config's own directory; dist/ is ignored.
import { generateE2eConfig } from "./lib/e2e-wrangler-config.ts";

try {
  generateE2eConfig(new URL("../", import.meta.url));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
