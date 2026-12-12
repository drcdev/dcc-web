#!/usr/bin/env node
// scripts/deploy/production.ts — `pnpm run deploy:production`, the deploy command of the
// `dcc-web` Workers Builds project (docs/operations.md#workers-builds). Applies D1 migrations to the
// production database, then deploys the production Worker. Refuses to run off `main` or when
// pointed at another Worker (specs/007-contact-form/contracts/worker-config.md). Once every step has
// succeeded it waits 30 s, then warms the edge cache by requesting each sitemap address once
// (scripts/deploy/warm.ts); the warm-up never changes the exit code.
import { FALLBACK_ORIGIN } from "../../src/lib/site-origin.ts";
import { assertWorkerName, runSteps } from "./run.ts";
import { warmCache, type WarmResult } from "./warm.ts";

export interface DeployProductionEnv {
  WORKERS_CI_BRANCH?: string;
  WRANGLER_CI_OVERRIDE_NAME?: string;
}

const WORKER_NAME = "dcc-web";

/** The ordered Wrangler steps for a production deploy. Throws when the environment is wrong. */
export function productionDeploySteps(env: DeployProductionEnv): string[][] {
  assertWorkerName(env, WORKER_NAME);
  if (env.WORKERS_CI_BRANCH !== "main") {
    throw new Error("deploy:production only runs for the main branch; other branches deploy with deploy:preview.");
  }
  return [["d1", "migrations", "apply", "DB", "--remote"], ["deploy"]];
}

export interface DeployThenWarmDeps {
  runSteps: (steps: string[][]) => number;
  warm: () => Promise<WarmResult>;
  wait: (ms: number) => Promise<void>;
  log: (line: string) => void;
}

const WARM_DELAY_MS = 30_000;

/** Runs the deploy steps; only after all succeed, waits, warms the cache and logs one line. Returns the deploy's exit code. */
export async function deployThenWarm(steps: string[][], deps: DeployThenWarmDeps): Promise<number> {
  const code = deps.runSteps(steps);
  if (code !== 0) return code;
  try {
    await deps.wait(WARM_DELAY_MS);
    const result = await deps.warm();
    deps.log(
      result.sitemapOk
        ? `Cache warm-up: ${result.total} addresses, ${result.ok} stored, ${result.failed} failed.\n`
        : "Cache warm-up skipped: the sitemap did not load.\n",
    );
  } catch (err) {
    const reason = err instanceof Error ? err.message.split("\n")[0] : "unknown error";
    deps.log(`Cache warm-up skipped: ${reason}\n`);
  }
  return 0;
}

async function main(): Promise<number> {
  let steps: string[][];
  try {
    steps = productionDeploySteps(process.env);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
  return deployThenWarm(steps, {
    runSteps,
    warm: () => warmCache({ origin: FALLBACK_ORIGIN }),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (line) => process.stdout.write(line),
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await main();
}
