// checks/content-database.ts (setup item 19): the two EmDash content databases exist in WNAM and
// their IDs equal wrangler.jsonc (top level and `previews`), and the two differ. Reads D1 list only.
import type { CheckResult, ProviderContext } from "../types.ts";
import { complete, fromProviderError, missing } from "./shared.ts";
import { EXPECTED_REGION } from "./contact-shared.ts";
import { isCheckResult, requireCms, type CmsResourceConfig } from "./cms-shared.ts";

const ITEM = { id: "content-database", order: 5 };
const SUMMARY = "Could not read the content databases.";
const NEXT = "Create dcc-web-content and dcc-web-content-preview in the Cloudflare dashboard (Storage & databases, D1, location WNAM), then copy each ID into wrangler.jsonc.";

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const gate = requireCms(ctx, ITEM, SUMMARY);
  if (isCheckResult(gate)) return gate;
  const { accountId, config } = gate;
  try {
    const databases = await ctx.cloudflare.listD1Databases(accountId);
    const problems: string[] = [];
    const expected: CmsResourceConfig[] = [config.database.production, config.database.preview];
    for (const want of expected) {
      const found = databases.find((d) => d.name === want.name);
      if (!found) {
        problems.push(`\`${want.name}\` not found in the account.`);
        continue;
      }
      if (want.placeholder) {
        problems.push(`${want.name}: exists, but wrangler.jsonc still has a placeholder database_id.`);
      } else if (found.uuid !== want.id) {
        problems.push(`${want.name}: its ID does not match wrangler.jsonc.`);
      }
      if (found.runningInRegion === undefined) {
        problems.push(`${want.name}: region could not be confirmed (Cloudflare did not report one).`);
      } else if (found.runningInRegion.toUpperCase() !== EXPECTED_REGION) {
        problems.push(`${want.name}: is in region ${found.runningInRegion}, not ${EXPECTED_REGION}.`);
      }
    }
    if (!config.database.production.placeholder && config.database.production.id === config.database.preview.id) {
      problems.push("wrangler.jsonc gives production and preview the same database ID; they must differ.");
    }
    if (problems.length > 0) {
      return missing(ITEM, "The content databases are not all in place.", NEXT, problems);
    }
    return complete(ITEM, "Both content databases exist in WNAM and match wrangler.jsonc.");
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      "Check the Cloudflare API token in .env is valid and has Account → D1 Read, then try again (docs/setup.md#local-credentials).",
    );
  }
}
