// checks/session-store.ts (setup item 21): the two session KV namespaces exist, their IDs equal
// wrangler.jsonc (top level and `previews`), and the two differ.
import type { CheckResult, ProviderContext } from "../types.ts";
import { complete, fromProviderError, missing } from "./shared.ts";
import { NAMESPACE_TITLES, PERMISSION_KV, isCheckResult, requireCms } from "./cms-shared.ts";

const ITEM = { id: "session-store", order: 7 };
const SUMMARY = "Could not read the session stores.";

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const gate = requireCms(ctx, ITEM, SUMMARY);
  if (isCheckResult(gate)) return gate;
  const { accountId, config } = gate;
  try {
    const namespaces = await ctx.cloudflare.listKvNamespaces(accountId);
    const problems: string[] = [];
    for (const [title, want] of [
      [NAMESPACE_TITLES.production, config.session.production],
      [NAMESPACE_TITLES.preview, config.session.preview],
    ] as const) {
      const found = namespaces.find((n) => n.title === title);
      if (!found) {
        problems.push(`\`${title}\` not found in the account.`);
      } else if (want.placeholder) {
        problems.push(`${title}: exists, but wrangler.jsonc still has a placeholder id.`);
      } else if (found.id !== want.id) {
        problems.push(`${title}: its ID does not match wrangler.jsonc.`);
      }
    }
    if (!config.session.production.placeholder && config.session.production.id === config.session.preview.id) {
      problems.push("wrangler.jsonc gives production and preview the same namespace ID; they must differ.");
    }
    if (problems.length > 0) {
      return missing(
        ITEM,
        "The session stores are not all in place.",
        "Create dcc-web-session and dcc-web-session-preview in the Cloudflare dashboard (Storage & databases, KV), then copy each ID into wrangler.jsonc.",
        problems,
      );
    }
    return complete(ITEM, "Both session stores exist and match wrangler.jsonc.");
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      `Check the Cloudflare API token in .env is valid and has Account → ${PERMISSION_KV}, then try again (docs/setup.md#local-credentials).`,
    );
  }
}
