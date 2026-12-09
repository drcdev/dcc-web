// checks/media-bucket.ts (setup item 20): the two R2 buckets exist and wrangler.jsonc names them.
import type { CheckResult, ProviderContext } from "../types.ts";
import { complete, fromProviderError, missing } from "./shared.ts";
import { BUCKET_NAMES, PERMISSION_R2, isCheckResult, requireCms } from "./cms-shared.ts";

const ITEM = { id: "media-bucket", order: 6 };
const SUMMARY = "Could not read the media buckets.";

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const gate = requireCms(ctx, ITEM, SUMMARY);
  if (isCheckResult(gate)) return gate;
  const { accountId, config } = gate;
  try {
    const buckets = await ctx.cloudflare.listR2Buckets(accountId);
    const problems: string[] = [];
    for (const [label, wanted] of [
      ["top level", BUCKET_NAMES.production],
      ["previews", BUCKET_NAMES.preview],
    ] as const) {
      const configured = label === "previews" ? config.bucket.preview.name : config.bucket.production.name;
      if (configured !== wanted) problems.push(`wrangler.jsonc ${label} names bucket \`${configured}\`, not \`${wanted}\`.`);
      if (!buckets.some((b) => b.name === wanted)) problems.push(`\`${wanted}\` not found in the account.`);
    }
    if (problems.length > 0) {
      return missing(
        ITEM,
        "The media buckets are not all in place.",
        "Create dcc-web-media and dcc-web-media-preview in the Cloudflare dashboard (Storage & databases, R2).",
        problems,
      );
    }
    return complete(ITEM, "Both media buckets exist and match wrangler.jsonc.");
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      `Check the Cloudflare API token in .env is valid and has Account → ${PERMISSION_R2}, then try again (docs/setup.md#local-credentials).`,
    );
  }
}
