// checks/contact-bindings.ts (setup item 16): the Cloudflare bindings the contact form needs are
// all in place. Five read-only parts run in one pass, so one run shows every gap:
//   Databases         both D1 databases exist, their IDs equal wrangler.jsonc (a placeholder ID counts
//                     as missing) and each reports region WNAM. `running_in_region` is not in
//                     Cloudflare's published schema, so an absent region is "could not be confirmed",
//                     never a pass.
//   Turnstile widget  "dcc-web contact" exists in managed mode and covers www.doncoleman.ca (the main address), and
//                     drc-dev.workers.dev unless the preview site-key fallback (the site key among dcc-web's
//                     previews build variables) is in use.
//   Worker secrets    the one secret NAME (TURNSTILE_SECRET_KEY) exists on dcc-web and in dcc-web's Previews
//                     Base config. Values are never read.
//   Site key          the PUBLIC_TURNSTILE_SITE_KEY build variable exists in dcc-web's production and
//                     previews build variables (names only).
//   Deploy commands   dcc-web's production deploy command is `pnpm run deploy:production`, previews are
//                     enabled with preview command `pnpm run deploy:preview`, its database has every
//                     migration, and no Cron Trigger is still registered (the retention job is gone).
// dcc-web-preview is not checked here: its builds are disconnected and the Worker goes in slice 3.
import type { CheckResult, CloudflareBuildSettings, ProviderContext } from "../types.ts";
import {
  EXPECTED_REGION,
  PREVIEW_DEPLOY_COMMAND,
  PRODUCTION_DEPLOY_COMMAND,
  REQUIRED_WORKER_SECRETS,
  SITE_KEY_VARIABLE,
  isCheckResult,
  readContactConfig,
  requireCloudflareAccess,
  unappliedMigrations,
  workerNames,
  wranglerUnreadable,
  type ContactConfig,
  type ContactDatabaseConfig,
} from "./contact-shared.ts";
import { FALLBACK_ORIGIN } from "../../../src/lib/site-origin.ts";
import { complete, fromProviderError, missing } from "./shared.ts";

const ITEM = { id: "contact-bindings", order: 16 };
const SUMMARY = "Could not read the contact bindings.";
const DOCS = "docs/setup.md#contact-bindings";
const WIDGET_NAME = "dcc-web contact";
// The main address is www (spec 034); the widget may list the bare domain too, but must list this host.
const PRODUCTION_HOST = new URL(FALLBACK_ORIGIN).host;
const PREVIEW_HOST = "drc-dev.workers.dev";

interface PartResult {
  problems: string[];
  notes: string[];
  fix: string;
}

type Reader = ProviderContext["cloudflare"];
type Settings = CloudflareBuildSettings | null;

async function checkDatabases(cloudflare: Reader, accountId: string, config: ContactConfig): Promise<PartResult> {
  const problems: string[] = [];
  const databases = await cloudflare.listD1Databases(accountId);
  for (const expected of [config.production, config.preview] satisfies ContactDatabaseConfig[]) {
    const found = databases.find((d) => d.name === expected.name);
    if (!found) {
      problems.push(`\`${expected.name}\` not found in the account.`);
      continue;
    }
    if (expected.placeholder) {
      problems.push(`${expected.name}: exists, but wrangler.jsonc still has a placeholder database_id.`);
    } else if (found.uuid !== expected.id) {
      problems.push(`${expected.name}: its ID does not match wrangler.jsonc.`);
    }
    if (found.runningInRegion === undefined) {
      problems.push(`${expected.name}: region could not be confirmed (Cloudflare did not report one).`);
    } else if (found.runningInRegion.toUpperCase() !== EXPECTED_REGION) {
      problems.push(`${expected.name}: is in region ${found.runningInRegion}, not ${EXPECTED_REGION}.`);
    }
  }
  return {
    problems,
    notes: [],
    fix: `Create each missing database with pnpm exec wrangler d1 create <name> --location wnam, then put the IDs from pnpm exec wrangler d1 list --json into wrangler.jsonc (${DOCS}).`,
  };
}

async function checkWidget(
  cloudflare: Reader,
  accountId: string,
  settings: Settings,
): Promise<PartResult> {
  const fix = `Edit the widget in Cloudflare dashboard → Turnstile: name "${WIDGET_NAME}", managed mode, hostnames ${PRODUCTION_HOST} and ${PREVIEW_HOST}. If the dashboard refuses ${PREVIEW_HOST}, use the preview fallback with test keys (${DOCS}).`;
  const widgets = await cloudflare.listTurnstileWidgets(accountId);
  const widget = widgets.find((w) => w.name === WIDGET_NAME);
  if (!widget) {
    return { problems: [`The Turnstile widget "${WIDGET_NAME}" does not exist yet.`], notes: [], fix };
  }

  const problems: string[] = [];
  const notes: string[] = [];
  const hosts = widget.domains.map((d) => d.toLowerCase());
  if (widget.mode !== "managed") problems.push(`The widget mode is "${widget.mode}"; it must be managed.`);
  if (!hosts.includes(PRODUCTION_HOST)) problems.push(`The widget's hostnames do not include ${PRODUCTION_HOST}.`);
  if (!hosts.includes(PREVIEW_HOST)) {
    // The fallback is recognised by the preview site-key build variable existing.
    if (settings?.previewsVariableNames.includes(SITE_KEY_VARIABLE)) {
      notes.push(`The widget does not list ${PREVIEW_HOST}; the preview fallback (test keys, preview only) is in use.`);
    } else {
      problems.push(`The widget's hostnames do not include ${PREVIEW_HOST}.`);
    }
  }
  return { problems, notes, fix };
}

async function checkSecrets(cloudflare: Reader, accountId: string, worker: string): Promise<PartResult> {
  const problems: string[] = [];
  let productionMissing = false;
  let previewMissing = false;
  if (!(await cloudflare.getWorkerScript(accountId, worker))) {
    problems.push(`${worker} does not exist yet, so none of its secrets are set.`);
    productionMissing = true;
  } else {
    const present = new Set(await cloudflare.listWorkerSecretNames(accountId, worker));
    const absent = REQUIRED_WORKER_SECRETS.filter((s) => !present.has(s));
    if (absent.length > 0) {
      problems.push(`${worker} is missing: ${absent.join(", ")}.`);
      productionMissing = true;
    }
  }
  const previewPresent = new Set(await cloudflare.listPreviewBaseSecretNames(accountId, worker));
  const previewAbsent = REQUIRED_WORKER_SECRETS.filter((s) => !previewPresent.has(s));
  if (previewAbsent.length > 0) {
    problems.push(`${worker}'s Previews Base config is missing: ${previewAbsent.join(", ")}.`);
    previewMissing = true;
  }
  const fixes: string[] = [];
  if (productionMissing) {
    fixes.push(`Run pnpm exec wrangler secret put <NAME> --env-file /dev/null for each name missing on ${worker}`);
  }
  if (previewMissing) {
    fixes.push(
      previewAbsent
        .map((name) => `Run pnpm exec wrangler preview base-config secret put ${name} --worker-name ${worker} --env-file /dev/null`)
        .join("; "),
    );
  }
  return {
    problems,
    notes: [],
    fix: `${fixes.join("; ")}, as described in ${DOCS}. Type the value at the prompt; never paste it into a chat or a file.`,
  };
}

function checkSiteKey(worker: string, settings: Settings): PartResult {
  const problems: string[] = [];
  if (!settings) {
    problems.push(`${worker} has no build configuration yet, so the variable cannot be set.`);
  } else {
    if (!settings.productionVariableNames.includes(SITE_KEY_VARIABLE)) {
      problems.push(`${worker}'s production build variables have no ${SITE_KEY_VARIABLE}.`);
    }
    if (!settings.previewsVariableNames.includes(SITE_KEY_VARIABLE)) {
      problems.push(`${worker}'s previews build variables have no ${SITE_KEY_VARIABLE}.`);
    }
  }
  return {
    problems,
    notes: [],
    fix: `Add ${SITE_KEY_VARIABLE} as a plain-text build variable under Settings → Build → Variables and secrets on ${worker}, in both the production and the previews variables (${DOCS}).`,
  };
}

async function checkDeployCommands(
  ctx: ProviderContext,
  accountId: string,
  config: ContactConfig,
  worker: string,
  settings: Settings,
): Promise<PartResult> {
  const { cloudflare } = ctx;
  const problems: string[] = [];

  if (!settings) {
    problems.push(`${worker} has no build configuration.`);
  } else {
    if (settings.productionDeployCommand !== PRODUCTION_DEPLOY_COMMAND) {
      problems.push(`${worker}'s production deploy command is not "${PRODUCTION_DEPLOY_COMMAND}".`);
    }
    if (!settings.previewsEnabled) {
      problems.push(`${worker}'s preview builds are off: previews are not enabled.`);
    } else if (settings.previewsDeployCommand !== PREVIEW_DEPLOY_COMMAND) {
      problems.push(`${worker}'s preview command is not "${PREVIEW_DEPLOY_COMMAND}".`);
    }
  }

  const databases = await cloudflare.listD1Databases(accountId);
  const database = databases.find((d) => d.name === config.production.name);
  if (!database) {
    problems.push(`The production database ${config.production.name} does not exist yet.`);
  } else {
    const applied = await cloudflare.listD1AppliedMigrations(accountId, database.uuid);
    const notApplied = unappliedMigrations(ctx, applied);
    if (notApplied.length > 0) problems.push(`${config.production.name} has not applied: ${notApplied.join(", ")}.`);
  }

  const crons = await cloudflare.listWorkerCrons(accountId, worker);
  if (crons.length > 0) {
    problems.push(
      `${worker} still has a Cron Trigger registered (${crons.join(", ")}); it should have been removed by the last deploy.`,
    );
  }
  return {
    problems,
    notes: [],
    fix: `Set dcc-web's production deploy command to ${PRODUCTION_DEPLOY_COMMAND} and turn on preview builds with the preview command ${PREVIEW_DEPLOY_COMMAND} (Settings → Build), then Retry the latest main build; that deploy applies migrations and removes any old Cron Trigger (${DOCS}).`,
  };
}

export async function check(ctx: ProviderContext): Promise<CheckResult> {
  const access = requireCloudflareAccess(ctx, ITEM, SUMMARY);
  if (isCheckResult(access)) return access;
  const config = readContactConfig(ctx);
  if (!config) return wranglerUnreadable(ITEM, SUMMARY);
  const names = workerNames(ctx);
  const { cloudflare } = ctx;

  try {
    const settings = await cloudflare.getBuildSettings(access.accountId, names.production);
    const parts: Array<[string, PartResult]> = [
      ["Databases", await checkDatabases(cloudflare, access.accountId, config)],
      ["Turnstile widget", await checkWidget(cloudflare, access.accountId, settings)],
      ["Worker secrets", await checkSecrets(cloudflare, access.accountId, names.production)],
      ["Site key", checkSiteKey(names.production, settings)],
      ["Production deploy", await checkDeployCommands(ctx, access.accountId, config, names.production, settings)],
    ];

    const problems = parts.flatMap(([label, part]) => part.problems.map((line) => `${label}: ${line}`));
    const notes = parts.flatMap(([label, part]) => part.notes.map((line) => `${label}: ${line}`));
    const firstFailing = parts.find(([, part]) => part.problems.length > 0);
    if (firstFailing) {
      return missing(ITEM, "Some contact bindings are not in place.", firstFailing[1].fix, [...problems, ...notes]);
    }
    return complete(
      ITEM,
      `The databases, Turnstile widget, secrets, site key variable and deploy commands are in place.`,
      notes,
    );
  } catch (err) {
    return fromProviderError(
      ITEM,
      SUMMARY,
      err,
      "Check the Cloudflare API token in .env is valid and has Account → D1: Read, Turnstile Sites: Read, Workers Builds Configuration: Read and Workers Scripts: Read, then try again.",
    );
  }
}
