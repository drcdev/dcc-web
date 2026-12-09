#!/usr/bin/env node
// CI step `node scripts/site-check/preview.ts`. Waits for the `Workers Builds: dcc-web` check run
// on the pull request's head commit, then crawls the preview's sitemap and internal links with
// --expect-noindex. The preview sits behind Cloudflare Access, so every request to the preview
// origin (and only that origin) carries the service-token headers. Fails closed: a failed,
// cancelled or missing preview build, a missing token or a refused token never passes.
import { appendFileSync, readFileSync } from "node:fs";
import { previewOrigin } from "../../src/lib/site-origin.ts";
import { crawl, formatFailures, type CrawlResult, type FetchResult } from "./crawl.ts";

/** The check run Workers Builds reports for the production Worker, which also serves previews. */
export function checkRunName(config: { workerName: string }): string {
  return `Workers Builds: ${config.workerName}`;
}
export const POLL_MS = 20_000;
export const TIMEOUT_MS = 20 * 60_000;

export interface CheckRun {
  status: string;
  conclusion: string | null;
  details_url: string;
}

export interface PreviewDeps {
  checkName?: string;
  getCheckRuns: () => Promise<CheckRun[]>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  sha: string;
}

export async function waitForPreview(deps: PreviewDeps): Promise<void> {
  const start = deps.now();
  for (;;) {
    const runs = await deps.getCheckRuns();
    const run = runs.find((r) => r.status === "completed") ?? runs[0];
    if (run && run.status === "completed") {
      if (run.conclusion === "success") return;
      throw new Error(
        `The preview build for ${deps.sha} finished as ${run.conclusion ?? "unknown"}; see ${run.details_url}.`,
      );
    }
    if (deps.now() - start >= TIMEOUT_MS) {
      throw new Error(
        `No "${deps.checkName ?? checkRunName({ workerName: "dcc-web" })}" check run appeared for ${deps.sha} within 20 minutes. Re-run this job once the preview build has reported.`,
      );
    }
    await deps.sleep(POLL_MS);
  }
}

export interface AccessToken {
  id: string;
  secret: string;
}

/** Reads the Access service token; the message names the variable that is missing, never a value. */
export function readAccessToken(env: Record<string, string | undefined>): AccessToken {
  for (const name of ["CF_ACCESS_CLIENT_ID", "CF_ACCESS_CLIENT_SECRET"]) {
    if (!env[name]) {
      throw new Error(
        `The Access service token is not available to this run. ${name} is not set. A fork pull request gets no secrets; a Dependabot pull request reads the Dependabot copies (docs/operations.md#pipeline-secrets).`,
      );
    }
  }
  return { id: env.CF_ACCESS_CLIENT_ID as string, secret: env.CF_ACCESS_CLIENT_SECRET as string };
}

type RawFetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<FetchResult>;

async function fetchOnce(url: string, init?: { headers?: Record<string, string> }): Promise<FetchResult> {
  // redirect: "manual" keeps every redirect visible to the crawl, so the Access headers are never
  // replayed to the host a redirect points at.
  const res = await fetch(url, { redirect: "manual", headers: init?.headers, signal: AbortSignal.timeout(30_000) });
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });
  const body = res.status === 200 ? await res.text() : "";
  if (res.status !== 200) await res.body?.cancel();
  return { status: res.status, headers, body, location: res.headers.get("location") };
}

/** A fetcher that adds the Access headers only when the URL's origin is the preview origin. */
export function accessFetcher(
  origin: string,
  token: AccessToken,
  raw: RawFetch = fetchOnce,
): (url: string) => Promise<FetchResult> {
  return (url) => {
    let sameOrigin = false;
    try {
      sameOrigin = new URL(url).origin === origin;
    } catch {
      sameOrigin = false;
    }
    return raw(
      url,
      sameOrigin ? { headers: { "CF-Access-Client-Id": token.id, "CF-Access-Client-Secret": token.secret } } : undefined,
    );
  };
}

/** One request to `/` before the crawl: Access must accept the token, not redirect or refuse. */
export async function verifyAccess(origin: string, fetcher: (url: string) => Promise<FetchResult>): Promise<void> {
  const res = await fetcher(`${origin}/`);
  let toAccess = false;
  if (res.location) {
    try {
      toAccess = new URL(res.location, origin).hostname.endsWith(".cloudflareaccess.com");
    } catch {
      toAccess = false;
    }
  }
  if (toAccess || res.status === 401 || res.status === 403) {
    throw new Error(
      "Access did not accept the service token. Check that the token's policy covers this preview and that CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET are current (docs/operations.md#pipeline-secrets).",
    );
  }
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/** The visited page paths, one `- /path` line each, so a later reader can check the pages it expects are there. */
export function visitedLines(result: CrawlResult): string[] {
  return result.pagesVisited.map((path) => `- ${path}`);
}

export function summaryMarkdown(result: CrawlResult): string {
  if (result.failures.length === 0) {
    return [
      `Preview site check passed: ${result.pagesChecked} pages, ${result.linksChecked} links.`,
      "",
      "Pages visited:",
      ...visitedLines(result),
      "",
    ].join("\n");
  }
  const rows = result.failures.map(
    (f) =>
      `| ${f.kind} | ${escapeCell(f.target)} | ${escapeCell(f.reason)} | ${escapeCell(f.linkedFrom.join(", "))} |`,
  );
  return [
    "| Kind | Address | Problem | Linked from |",
    "| --- | --- | --- | --- |",
    ...rows,
    "",
    "Pages visited:",
    ...visitedLines(result),
    "",
  ].join("\n");
}

export async function run(env: NodeJS.ProcessEnv): Promise<number> {
  const summaryFile = env.GITHUB_STEP_SUMMARY;
  const summary = (text: string) => {
    if (summaryFile) appendFileSync(summaryFile, text);
  };
  const fatal = (message: string) => {
    console.error(`::error title=Site check::${message}`);
    summary(`${message}\n`);
    return 1;
  };

  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo, HEAD_SHA: sha, HEAD_REF: ref } = env;
  if (!token || !repo || !sha || !ref) return fatal("The preview check needs GITHUB_TOKEN, GITHUB_REPOSITORY, HEAD_SHA and HEAD_REF.");

  let accessToken: AccessToken;
  try {
    accessToken = readAccessToken(env);
  } catch (error) {
    return fatal((error as Error).message);
  }

  const config = JSON.parse(readFileSync(new URL("../../setup/config.json", import.meta.url), "utf-8"));

  const origin = previewOrigin(ref, config);
  if (!origin) {
    return fatal("Could not work out the preview address: the branch name, workerName or workersSubdomain is missing or unusable.");
  }
  const checkName = checkRunName(config);

  try {
    await waitForPreview({
      sha,
      checkName,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      now: () => Date.now(),
      getCheckRuns: async () => {
        const url = `https://api.github.com/repos/${repo}/commits/${sha}/check-runs?check_name=${encodeURIComponent(checkName)}`;
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
        });
        if (!res.ok) throw new Error(`GitHub returned ${res.status} when reading the check runs for ${sha}.`);
        const data = (await res.json()) as { check_runs?: CheckRun[] };
        return data.check_runs ?? [];
      },
    });
  } catch (error) {
    return fatal((error as Error).message);
  }

  const fetcher = accessFetcher(origin, accessToken);
  try {
    await verifyAccess(origin, fetcher);
  } catch (error) {
    return fatal((error as Error).message);
  }

  const result = await crawl({
    base: origin,
    expectOrigin: origin,
    expectNoindex: true,
    checkLinks: true,
    concurrency: 4,
    fetcher,
  });

  console.log(`Checked ${result.pagesChecked} pages and ${result.linksChecked} links on ${origin}`);
  console.log(["Pages visited:", ...visitedLines(result)].join("\n"));
  for (const line of formatFailures(result)) {
    console.log(line);
    console.error(`::error title=Site check::${line}`);
  }
  summary(summaryMarkdown(result));
  return result.failures.length === 0 ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run(process.env).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`::error title=Site check::${(error as Error).message}`);
      process.exitCode = 1;
    },
  );
}
