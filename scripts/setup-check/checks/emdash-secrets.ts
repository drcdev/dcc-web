// checks/emdash-secrets.ts (setup item 22): the two CMS secret NAMES exist on dcc-web and in its
// Previews Base config. Names only; a value is never read, so the check cannot tell whether the
// two audience tags or the two encryption keys differ (docs/setup.md says they must).
import type { CheckResult, ProviderContext } from "../types.ts";
import { complete, fromProviderError, missing } from "./shared.ts";
import { requireCloudflareAccess, isCheckResult } from "./contact-shared.ts";
import { CMS_SECRET_NAMES, SCRIPT, workerName } from "./cms-shared.ts";

const ITEM = { id: "emdash-secrets", order: 22 };
const SUMMARY = "Could not read the CMS secrets.";

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const access = requireCloudflareAccess(ctx, ITEM, SUMMARY);
  if (isCheckResult(access)) return access;
  const worker = workerName(ctx);
  try {
    const problems: string[] = [];
    if (!(await ctx.cloudflare.getWorkerScript(access.accountId, worker))) {
      problems.push(`${worker} does not exist yet, so none of its secrets are set.`);
    } else {
      const present = new Set(await ctx.cloudflare.listWorkerSecretNames(access.accountId, worker));
      const absent = CMS_SECRET_NAMES.filter((n) => !present.has(n));
      if (absent.length > 0) problems.push(`${worker} is missing: ${absent.join(", ")}.`);
    }
    const previewPresent = new Set(await ctx.cloudflare.listPreviewBaseSecretNames(access.accountId, worker));
    const previewAbsent = CMS_SECRET_NAMES.filter((n) => !previewPresent.has(n));
    if (previewAbsent.length > 0) problems.push(`${worker}'s Previews Base config is missing: ${previewAbsent.join(", ")}.`);
    if (problems.length > 0) {
      return missing(
        ITEM,
        "Some CMS secrets are not set.",
        `Run the guarded setup script again (${SCRIPT}, docs/setup.md#emdash-secrets); it sets only what is missing. Never use wrangler versions secret put.`,
        problems,
      );
    }
    return complete(
      ITEM,
      "Both CMS secrets are set on dcc-web and in its Previews Base config (names only; values are never read).",
    );
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      "Check the Cloudflare API token in .env is valid and has Account → Workers Scripts: Read, then try again.",
    );
  }
}

