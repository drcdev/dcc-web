// checks/admin-access.ts (setup item 23): Access guards the production admin and leaves the media
// path open. It lists two self-hosted applications on www.doncoleman.ca, one on /_emdash with only
// Allow policies and one on /_emdash/api/media/file with a Bypass policy that includes Everyone,
// then asks anonymously for the admin page and expects a redirect to cloudflareaccess.com. It
// never reads who an Allow policy admits: those emails are personal data.
import type { CheckResult, CloudflareAccessApplication, ProviderContext } from "../types.ts";
import { complete, fromProviderError, missing } from "./shared.ts";
import { requireCloudflareAccess, isCheckResult } from "./contact-shared.ts";
import { PERMISSION_ACCESS, SITE_HOST, redirectsToAccess } from "./cms-shared.ts";

const ITEM = { id: "admin-access", order: 8 };
const SUMMARY = "Could not read the admin sign-in rules.";
const ADMIN_URI = `${SITE_HOST}/_emdash`;
const MEDIA_URI = `${SITE_HOST}/_emdash/api/media/file`;
const DOCS = "docs/operations.md#live-check";

function find(apps: CloudflareAccessApplication[], uri: string): CloudflareAccessApplication | undefined {
  return apps.find((a) => a.type === "self_hosted" && a.uris.includes(uri));
}

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const access = requireCloudflareAccess(ctx, ITEM, SUMMARY);
  if (isCheckResult(access)) return access;
  try {
    const apps = await ctx.cloudflare.listAccessApplications(access.accountId);
    const problems: string[] = [];

    const admin = find(apps, ADMIN_URI);
    if (!admin) {
      problems.push(`No self-hosted Access application covers ${ADMIN_URI}.`);
    } else if (admin.policies.length === 0 || admin.policies.some((p) => p.decision !== "allow")) {
      problems.push(`The application on ${ADMIN_URI} must have only Allow policies, and at least one.`);
    }

    const media = find(apps, MEDIA_URI);
    if (!media) {
      problems.push(`No self-hosted Access application covers ${MEDIA_URI}.`);
    } else if (!media.policies.some((p) => p.decision === "bypass" && p.includesEveryone)) {
      problems.push(`The application on ${MEDIA_URI} needs a Bypass policy that includes Everyone.`);
    }

    // The live check runs even when a rule is wrong, so one run shows every gap.
    const response = await ctx.http.get(`https://${SITE_HOST}/_emdash/admin`, { redirect: "manual" });
    if (!redirectsToAccess(response)) {
      problems.push(`An anonymous request to https://${SITE_HOST}/_emdash/admin answered ${response.status}, not a redirect to Access sign-in.`);
    }

    if (problems.length > 0) {
      return missing(
        ITEM,
        "The admin's sign-in rules are not all in place.",
        `Create or fix the two Access applications as in ${DOCS}.`,
        problems,
      );
    }
    return complete(
      ITEM,
      "Access guards /_emdash and leaves the media path open; an anonymous visit to the admin is sent to sign-in. (Who the Allow policy admits is not read; check the one address yourself.)",
    );
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      `Check the Cloudflare API token in .env is valid and has Account → ${PERMISSION_ACCESS}, then try again (docs/operations.md#live-check).`,
    );
  }
}

