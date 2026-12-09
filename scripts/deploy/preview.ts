#!/usr/bin/env node
// scripts/deploy/preview.ts — `pnpm run deploy:preview`, the non-production deploy command of the
// `dcc-web` Workers Builds project (docs/operations.md#workers-builds). Applies D1 migrations to the preview
// database (wrangler.preview-migrations.jsonc) on every build (not always additive:
// 0003_drop_messages.sql drops the old messages table), then runs `wrangler preview --name <alias> --var EMDASH_SITE_URL:<origin>`, which creates a Worker Preview of `dcc-web`
// without deploying it. The alias comes from the same function astro.config.mjs uses to compute
// the build's `site`, so a preview build is reachable at the address its own metadata points to
// (specs/002-site-foundation/contracts/site-origin.md). `main` is refused: on `dcc-web` it runs
// the production deploy command (`pnpm run deploy:production`).
import { readFileSync } from "node:fs";
import { previewAlias, previewOrigin, type SiteOriginConfig } from "../../src/lib/site-origin.ts";
import { assertWorkerName, runSteps } from "./run.ts";

export interface DeployPreviewEnv {
  WORKERS_CI_BRANCH?: string;
  WRANGLER_CI_OVERRIDE_NAME?: string;
}

const WORKER_NAME = "dcc-web";
const setupConfig = JSON.parse(
  readFileSync(new URL("../../setup/config.json", import.meta.url), "utf-8"),
) as SiteOriginConfig;

/**
 * The ordered Wrangler steps for a preview deploy. Throws a plain-language error, never
 * printing an environment value, when the Worker override is wrong, the branch is missing or
 * no alias can be derived from it.
 */
export function previewDeploySteps(env: DeployPreviewEnv): string[][] {
  assertWorkerName(env, WORKER_NAME);
  const branch = env.WORKERS_CI_BRANCH;
  if (!branch) {
    throw new Error(
      "WORKERS_CI_BRANCH is not set. deploy:preview only runs as Cloudflare Workers Builds' deploy command.",
    );
  }
  if (branch === "main") {
    throw new Error(
      "deploy:preview does not run for the main branch; on dcc-web, main runs deploy:production.",
    );
  }
  const alias = previewAlias(branch);
  if (!alias) {
    throw new Error("Could not derive a preview alias from the current branch name.");
  }
  return [
    // `wrangler d1 migrations apply` does not read the `previews` block, so it gets the preview
    // database from the migrations config Cloudflare's Previews docs prescribe. Without --config it
    // cannot find this name in wrangler.jsonc and stops, so it cannot reach production.
    ["d1", "migrations", "apply", "dcc-web-preview", "--remote", "--config", "wrangler.preview-migrations.jsonc"],
    // The CMS checks sign-in and request origins against EMDASH_SITE_URL, so a preview names its own
    // address (the same function the build's `site` and the CI crawl use).
    ["preview", "--name", alias, "--var", `EMDASH_SITE_URL:${previewOrigin(branch, setupConfig)}`],
  ];
}

function main(): number {
  let steps: string[][];
  try {
    steps = previewDeploySteps(process.env);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
  return runSteps(steps);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}
