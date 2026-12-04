#!/usr/bin/env node
// Address reference tooling for the posts switch (spec 054, FR-025).
//   node scripts/site-check/cli.ts capture --base <origin> [--out <dir>] [--redirects <file>]
//   node scripts/site-check/cli.ts compare --base <origin> [--reference <dir>]
// Public GET requests only: no cookie, token or credential is sent, and the client name is generic.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FetchResult } from "./crawl.ts";
import { capture, compare, formatComparison, REFERENCE_FILES } from "./reference.ts";

const DEFAULT_DIR = "specs/054-posts-from-emdash/reference";
const DEFAULT_REDIRECTS = "public/_redirects";

export interface Args {
  mode: "capture" | "compare";
  base: string;
  out: string;
  reference: string;
  redirects: string;
}

export function parseArgs(argv: string[]): Args {
  const [mode, ...rest] = argv;
  if (mode !== "capture" && mode !== "compare") throw new Error("The first argument must be capture or compare.");
  const flags = new Map<string, string>();
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i]!;
    const value = rest[i + 1];
    if (!name.startsWith("--") || value === undefined) throw new Error(`Flag ${name} needs a value.`);
    flags.set(name, value);
  }
  const base = flags.get("--base");
  if (!base) throw new Error("--base <origin> is required.");
  return {
    mode,
    base,
    out: flags.get("--out") ?? DEFAULT_DIR,
    reference: flags.get("--reference") ?? DEFAULT_DIR,
    redirects: flags.get("--redirects") ?? DEFAULT_REDIRECTS,
  };
}

/** A plain GET with a generic client name. Redirects stay visible; nothing else is sent. */
export async function publicFetch(url: string): Promise<FetchResult> {
  const res = await fetch(url, {
    redirect: "manual",
    headers: { "User-Agent": "site-check/1.0" },
    signal: AbortSignal.timeout(30_000),
  });
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key] = value;
  });
  const body = res.status === 200 ? await res.text() : "";
  if (res.status !== 200) await res.body?.cancel();
  return { status: res.status, headers, body, location: res.headers.get("location") };
}

export async function run(argv: string[], io: { log: (line: string) => void } = { log: console.log }): Promise<number> {
  const args = parseArgs(argv);
  if (args.mode === "capture") {
    const result = await capture({
      base: args.base,
      redirects: readFileSync(args.redirects, "utf-8"),
      fetcher: publicFetch,
    });
    mkdirSync(args.out, { recursive: true });
    for (const [name, content] of Object.entries(result.files)) writeFileSync(join(args.out, name), content);
    for (const problem of result.problems) io.log(`problem  ${problem}`);
    io.log(`Recorded ${result.rows.length} addresses and ${Object.keys(result.files).length - 1} sitemap files in ${args.out}.`);
    return result.problems.length === 0 ? 0 : 1;
  }
  const result = await compare({
    base: args.base,
    answers: readFileSync(join(args.reference, REFERENCE_FILES.answers), "utf-8"),
    fetcher: publicFetch,
  });
  for (const line of formatComparison(result)) io.log(line);
  return result.ok ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error((error as Error).message);
      process.exitCode = 1;
    },
  );
}
