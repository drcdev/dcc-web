// checks/preview-access.ts (setup item 14): every preview and version address of `dcc-web` on
// workers.dev sends an anonymous visitor to Cloudflare Access sign-in ("Previews only"). It
// requests the newest deployed version's address and, when a pull request is open, that
// branch's preview address, each without following the redirect. The no-index header is no
// longer visible from outside (Access answers first); the CI crawl asserts it with the service
// token. This check never reads the service token.
import { previewOrigin } from "../../../src/lib/site-origin.ts";
import type { CheckResult, ProviderContext, SetupConfig } from "../types.ts";
import { complete, couldNotCheck, fromProviderError, missing } from "./shared.ts";

const ITEM = { id: "preview-access", order: 14 };
const NEXT_ACTION =
  "Turn on Access for dcc-web: Workers & Pages > dcc-web > Access > Protect this Worker behind Access > Previews only";

interface PullRequestSummary {
  head: { ref: string };
}

/** True when a response is a redirect to a `*.cloudflareaccess.com` sign-in page. */
function redirectsToAccess(response: { status: number; headers: Record<string, string> }): boolean {
  if (response.status < 300 || response.status >= 400) return false;
  const location = response.headers.location ?? response.headers.Location;
  if (typeof location !== "string") return false;
  try {
    const host = new URL(location).hostname;
    return host === "cloudflareaccess.com" || host.endsWith(".cloudflareaccess.com");
  } catch {
    return false;
  }
}

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  if (!ctx.env.has("CLOUDFLARE_API_TOKEN")) {
    return couldNotCheck(
      ITEM,
      "Could not find the newest dcc-web version to check.",
      "CLOUDFLARE_API_TOKEN is not set in .env.",
      "Create a read-only token (docs/setup.md#local-credentials) and add it to .env.",
    );
  }
  const accountId = ctx.env.get("CLOUDFLARE_ACCOUNT_ID");
  if (!accountId) {
    return couldNotCheck(
      ITEM,
      "Could not find the newest dcc-web version to check.",
      "CLOUDFLARE_ACCOUNT_ID is not set in .env.",
      "Add CLOUDFLARE_ACCOUNT_ID to .env (docs/setup.md#local-credentials).",
    );
  }

  const config = ctx.fs.readJson<SetupConfig>("setup/config.json");
  const subdomain = config?.workersSubdomain;
  if (!subdomain) {
    return couldNotCheck(
      ITEM,
      "Could not work out the workers.dev addresses to check.",
      "workersSubdomain is not set in setup/config.json.",
      "Add workersSubdomain (the account's workers.dev subdomain) to setup/config.json, then try again.",
    );
  }
  const workerName = config?.workerName ?? "dcc-web";

  try {
    const versionId = await ctx.cloudflare.getLatestVersionId(accountId, workerName);
    if (!versionId) {
      return couldNotCheck(
        ITEM,
        "Could not find the newest dcc-web version to check.",
        `Cloudflare lists no deployed version of ${workerName}.`,
        "Deploy dcc-web (merge to main), then try again.",
      );
    }
    const targets = [`https://${versionId.slice(0, 8)}-${workerName}.${subdomain}.workers.dev/`];

    const owner = config?.owner ?? "drcdev";
    const repo = config?.repo ?? "dcc-web";
    const prs = await ctx.github.api<PullRequestSummary[]>(
      `repos/${owner}/${repo}/pulls?state=open&sort=created&direction=desc&per_page=1`,
    );
    const branch = prs[0]?.head?.ref;
    const preview = branch ? previewOrigin(branch, { workerName, workersSubdomain: subdomain }) : null;
    if (preview) targets.push(`${preview}/`);

    const failing: string[] = [];
    for (const url of targets) {
      const response = await ctx.http.get(url, { redirect: "manual" });
      if (!redirectsToAccess(response)) failing.push(`${url} answered ${response.status}`);
    }

    if (failing.length > 0) {
      return missing(
        ITEM,
        `${failing.length} dcc-web preview or version address(es) do not send an anonymous visitor to Access sign-in.`,
        NEXT_ACTION,
        failing,
      );
    }
    return complete(
      ITEM,
      preview
        ? "The newest version address and the open pull request's preview both send an anonymous visitor to Access sign-in."
        : "The newest version address sends an anonymous visitor to Access sign-in; no open pull request, so no preview address was checked.",
    );
  } catch (err) {
    return fromProviderError(
      ITEM,
      "Could not request the dcc-web preview and version addresses.",
      err,
      "Check dcc-web is deployed and reachable and gh is signed in, then try again.",
    );
  }
}
