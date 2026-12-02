// checks/admin-sign-in.ts (setup item 24, after the merge): each content database has finished
// EmDash setup and has exactly one user, an Admin (role 50), and media stays open to anonymous
// visitors. It reads a flag, a count and the lowest role through two fixed SELECTs
// (providers/cloudflare.ts); it never reads an email address (Principle VII). Tables that do not
// exist yet mean the database has never been served, which is reported as could-not-check.
import type { CheckResult, EmdashSetupState, ProviderContext } from "../types.ts";
import { complete, couldNotCheck, fromProviderError, missing } from "./shared.ts";
import { SITE_HOST, redirectsToAccess, requireCms, isCheckResult } from "./cms-shared.ts";

const ITEM = { id: "admin-sign-in", order: 24 };
const SUMMARY = "Could not read the admin set-up state.";
const ADMIN_ROLE = 50;
const PROBE = `https://${SITE_HOST}/_emdash/api/media/file/setup-check-probe`;

type Verdict = { ok: true } | { ok: false; line: string };

function judge(name: string, state: EmdashSetupState): Verdict {
  if (!state.setupComplete) return { ok: false, line: `${name}: EmDash setup is not finished.` };
  if (state.userCount !== 1) return { ok: false, line: `${name}: it has ${state.userCount} users, not exactly one.` };
  if (state.lowestRole !== ADMIN_ROLE) return { ok: false, line: `${name}: its one user is not an Admin.` };
  return { ok: true };
}

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const gate = requireCms(ctx, ITEM, SUMMARY);
  if (isCheckResult(gate)) return gate;
  const { accountId, config } = gate;
  try {
    const databases = await ctx.cloudflare.listD1Databases(accountId);
    const problems: string[] = [];
    const unserved: string[] = [];
    for (const [label, want] of [
      ["production", config.database.production],
      ["preview", config.database.preview],
    ] as const) {
      const found = databases.find((d) => d.name === want.name);
      if (!found) {
        return couldNotCheck(
          ITEM,
          SUMMARY,
          `The database ${want.name} was not found in the account.`,
          "Finish the earlier content database step first (docs/setup.md#content-database).",
        );
      }
      const state = await ctx.cloudflare.readEmdashSetupState(accountId, found.uuid);
      if (!state.tablesExist) {
        unserved.push(want.name);
        continue;
      }
      const verdict = judge(want.name, state);
      if (!verdict.ok) {
        const host = label === "production" ? SITE_HOST : "the preview address";
        problems.push(`${verdict.line} Open /_emdash/admin on ${host} and sign in.`);
      }
    }
    if (unserved.length > 0) {
      return couldNotCheck(
        ITEM,
        SUMMARY,
        `${unserved.join(" and ")} has no EmDash tables yet, so the database has not been served.`,
        "Open /_emdash/admin on that host once and sign in, then run the check again (docs/setup.md#admin-sign-in).",
      );
    }

    const probe = await ctx.http.get(PROBE, { redirect: "manual" });
    if (redirectsToAccess(probe)) {
      problems.push(`Media is not open: an anonymous request for a media file was sent to Access sign-in (${PROBE}). Fix the media application (docs/setup.md#admin-access).`);
    }

    if (problems.length > 0) {
      return missing(
        ITEM,
        "The admin is not fully set up.",
        "Open /_emdash/admin on each host named below and sign in as yourself; recovery steps are in docs/setup.md#admin-sign-in.",
        problems,
      );
    }
    return complete(
      ITEM,
      "Both content databases have one Admin and finished setup, and media is open to anonymous visitors. (Whether the one Admin is you is not read; confirm it in the admin.)",
    );
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      "Check the Cloudflare API token in .env is valid and has Account → D1 Read, then try again (docs/setup.md#local-credentials).",
    );
  }
}
