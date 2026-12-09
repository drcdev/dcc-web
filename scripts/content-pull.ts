/**
 * `pnpm content:pull`: copies production content into local development or the shared preview.
 *
 * Don runs this, with production's Admin token in EMDASH_TOKEN (export only), the preview's in
 * EMDASH_PREVIEW_TOKEN (preview import only) and the Cloudflare Access headers in EMDASH_HEADERS. Agents never run it against a deployed site (the constitution,
 * Principle V; docs/operations.md, "Copying content between environments"). It is a thin wrapper over EmDash's `site export` and `site import` and, for `--reset --to
 * preview`, Wrangler's D1 commands; the pure parts (arguments, guards, step plan, drop list,
 * redaction) are in scripts/lib/content-pull.ts. Nothing here ever writes to production.
 *
 * Output is printed with secrets redacted and teed to `.cache/content-pull/<UTC>.log`.
 */
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { stripJsonc } from "./lib/jsonc.ts";
import {
  dropStatements,
  helpText,
  LOCAL_URL,
  PACKAGE_DIR,
  parsePullArgs,
  planSteps,
  redact,
  resolveTargets,
  type MasterRow,
  type PullOptions,
  type SeedShape,
  type Step,
  type Targets,
} from "./lib/content-pull.ts";

const EXIT_BLOCKED = 2;

interface Result {
  code: number;
  stdout: string;
  stderr: string;
}

function utcStamp(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z").replaceAll("-", "").replaceAll(":", "");
}

function secretsFromEnv(env: NodeJS.ProcessEnv): string[] {
  const parts = (env.EMDASH_HEADERS ?? "")
    .split("\n")
    .map((line) => line.slice(line.indexOf(":") + 1).trim())
    .filter((value) => value.length >= 4);
  return [env.EMDASH_TOKEN ?? "", env.EMDASH_PREVIEW_TOKEN ?? "", env.EMDASH_HEADERS ?? "", ...parts].filter(Boolean);
}

function commandLine(step: Step): string {
  return `pnpm exec ${step.tool} ${step.args.join(" ")}`;
}

/** The collection and relation slugs setup's seed creates (`seed/seed.json`), if the file is there. */
function readSeed(): SeedShape | undefined {
  if (!existsSync("seed/seed.json")) return undefined;
  const seed = JSON.parse(readFileSync("seed/seed.json", "utf8")) as {
    collections?: Array<{ slug: string }>;
    relations?: Array<{ slug: string }>;
  };
  return {
    collections: (seed.collections ?? []).map((c) => c.slug),
    relations: (seed.relations ?? []).map((r) => r.slug),
  };
}

async function readTypedLine(): Promise<string> {
  const rl = createInterface({ input: process.stdin });
  let answer = "";
  for await (const line of rl) {
    answer = line;
    break;
  }
  rl.close();
  return answer.trim();
}

async function main(argv: string[]): Promise<number> {
  let options: PullOptions;
  try {
    options = parsePullArgs(argv);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n\n${helpText}`);
    return 1;
  }
  if (options.help) {
    process.stdout.write(helpText);
    return 0;
  }

  let targets: Targets;
  try {
    targets = resolveTargets(JSON.parse(stripJsonc(readFileSync("wrangler.jsonc", "utf8"))));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }

  const stamp = utcStamp();
  const secrets = secretsFromEnv(process.env);
  const steps = planSteps(options, targets, { stamp, seed: readSeed() });
  const target = options.to === "local" ? "the local site" : `the preview (${options.previewUrl})`;

  if (options.dryRun) {
    const purpose = options.reset ? `empty ${target}` : `copy production content into ${target}`;
    process.stdout.write(`Dry run: ${steps.length} steps to ${purpose}. Nothing is called.\n`);
    steps.forEach((step, i) => {
      const line = `${i + 1}. [${step.writes ? "writes" : "reads"}] ${commandLine(step)}\n     ${step.touches}\n`;
      process.stdout.write(redact(line, secrets));
    });
    if (options.reset && options.to === "preview") {
      process.stdout.write(`A real run first asks for a typed confirmation. Type the database name ${targets.preview.name} to continue; nothing is asked in a dry run.\n`);
    }
    process.stdout.write(`EMDASH_TOKEN: ${process.env.EMDASH_TOKEN ? "set" : "not set"} (never printed)\n`);
    process.stdout.write(`EMDASH_PREVIEW_TOKEN: ${process.env.EMDASH_PREVIEW_TOKEN ? "set" : "not set"} (never printed)\n`);
    return 0;
  }

  if (options.to === "preview" && !options.reset && !process.env.EMDASH_PREVIEW_TOKEN) {
    process.stderr.write(
      "The import into the preview needs the preview's own Admin token in EMDASH_PREVIEW_TOKEN (EMDASH_TOKEN is production's and is never sent to the preview). Nothing was called.\n",
    );
    return 1;
  }

  mkdirSync(PACKAGE_DIR, { recursive: true });
  const logPath = `${PACKAGE_DIR}/${stamp}.log`;
  writeFileSync(logPath, "");
  const say = (text: string, to: "out" | "err" = "out"): void => {
    const clean = redact(text, secrets);
    (to === "out" ? process.stdout : process.stderr).write(clean);
    appendFileSync(logPath, clean);
  };
  const note = (text: string): void => appendFileSync(logPath, redact(text, secrets));

  /** Runs one tool step. The token and Access headers reach only the steps that talk to a site. */
  const exec = (step: Step, extra: string[] = [], quiet = false): Promise<Result> =>
    new Promise((resolve) => {
      const env = { ...process.env };
      const sendsSecrets = step.tool === "emdash" && !(step.id !== "export" && options.to === "local");
      if (!sendsSecrets) {
        delete env.EMDASH_TOKEN;
        delete env.EMDASH_HEADERS;
      } else if (step.id !== "export" && options.to === "preview") {
        // EmDash tokens belong to one site. EMDASH_TOKEN is production's and goes only to the export;
        // the preview steps get EMDASH_PREVIEW_TOKEN and nothing else (main() has already stopped if
        // it is not set). The child reads its token from EMDASH_TOKEN, so the preview's is put there.
        env.EMDASH_TOKEN = env.EMDASH_PREVIEW_TOKEN!;
      }
      delete env.EMDASH_PREVIEW_TOKEN;
      const args = [...step.args, ...extra];
      say(`$ pnpm exec ${step.tool} ${args.join(" ")}\n`);
      const child = spawn("pnpm", ["exec", step.tool, ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString();
        if (quiet) note(chunk.toString());
        else say(chunk.toString());
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
        if (quiet) note(chunk.toString());
        else say(chunk.toString(), "err");
      });
      child.on("error", (error) => resolve({ code: 1, stdout, stderr: `${stderr}${error.message}` }));
      child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    });

  const byId = (id: string): Step => steps.find((s) => s.id === id)!;
  const pkg = options.package ?? `${PACKAGE_DIR}/${stamp}.emdash`;
  const urlArg = options.to === "local" ? options.localUrl : options.previewUrl!;
  const db = targets.preview.name;

  if (options.reset && options.to === "preview") {
    say(
      `This empties the shared preview database "${db}" (every table), so whatever is being tested on the previews is wiped.\n` +
        `A Time Travel bookmark is recorded first so the drop can be undone. Type the database name to continue: `,
    );
    if ((await readTypedLine()) !== db) {
      say(`\nNot confirmed (expected "${db}"). Nothing was changed.\n`, "err");
      return 1;
    }
    say("\n");
  }

  say(`Copying production content (${targets.productionUrl}) into ${target}. Log: ${logPath}\n`);

  if (!options.package) {
    mkdirSync(PACKAGE_DIR, { recursive: true });
    const exported = await exec(byId("export"));
    if (exported.code !== 0) {
      say("The export from production failed (check EMDASH_TOKEN and EMDASH_HEADERS). Nothing was changed.\n", "err");
      return 1;
    }
  }

  if (options.reset) {
    if (options.to === "local") {
      const step = byId("move-state");
      say(`${step.touches}: moving .wrangler/state to ${step.args[2]} (stop astro dev first).\n`);
      if (existsSync(".wrangler/state")) renameSync(".wrangler/state", step.args[2]!);
      else say("There was no .wrangler/state to move.\n");
      say(
        `\nNext: start astro dev, open the local admin and finish setup, then run\n  pnpm content:pull --to local --package ${pkg}${urlArg === LOCAL_URL ? "" : ` --local-url ${urlArg}`}\n`,
      );
      return 0;
    }

    const info = await exec(byId("bookmark"), [], true);
    let bookmark = "";
    try {
      bookmark = (JSON.parse(info.stdout) as { bookmark?: string }).bookmark ?? "";
    } catch {
      /* handled below */
    }
    if (info.code !== 0 || !bookmark) {
      say("Could not read the Time Travel bookmark; stopping before any change.\n", "err");
      return 1;
    }
    say(`Time Travel bookmark before the drop: ${bookmark}\n`);
    say(`To undo the drop: pnpm exec wrangler d1 time-travel restore ${db} --bookmark ${bookmark} --env-file /dev/null\n`);

    const listed = await exec(byId("list-tables"), [], true);
    let rows: MasterRow[] = [];
    try {
      rows = (JSON.parse(listed.stdout) as Array<{ results?: MasterRow[] }>)[0]?.results ?? [];
    } catch {
      /* handled below */
    }
    if (listed.code !== 0 || rows.length === 0) {
      say("Could not list the preview database's tables (or it is already empty); stopping.\n", "err");
      return 1;
    }
    const dropFile = byId("drop").args[byId("drop").args.indexOf("--file") + 1]!;
    writeFileSync(dropFile, `${dropStatements(rows).join("\n")}\n`);
    const dropped = await exec(byId("drop"), ["--yes"]);
    if (dropped.code !== 0) {
      say(`The drop failed. Undo any partial change with the restore command above.\n`, "err");
      return 1;
    }
    say(
      `\nThe preview database is empty. Next:\n` +
        `  1. Open the preview admin (${urlArg}/_emdash/admin) so EmDash recreates its tables, and finish setup.\n` +
        `  2. Sign in and create an Admin token on the preview (users do not travel); export it as EMDASH_PREVIEW_TOKEN.\n` +
        `     EMDASH_TOKEN stays production's; the import never receives it.\n` +
        `  3. Run: pnpm content:pull --to preview --preview-url ${urlArg} --package ${pkg}\n`,
    );
    return 0;
  }

  const clearing = steps.find((s) => s.id === "clear-seed-relations");
  if (clearing) {
    say("Clearing the seed's relation definitions (EmDash counts them as content; the package brings them back).\n");
    const cleared = await exec(clearing, [], true);
    if (cleared.code !== 0) {
      say(`Could not clear the seed's relation definitions; stopping before the import.\n${cleared.stderr}`, "err");
      return 1;
    }
  }

  const analyzed = await exec(byId("analyze"), ["--json"], true);
  let plan: { operationId?: string; planDigest?: string; plan?: { blockers?: unknown[] } } = {};
  try {
    plan = JSON.parse(analyzed.stdout);
  } catch {
    /* handled below */
  }
  if (analyzed.code === EXIT_BLOCKED) {
    say("The import plan has blockers:\n", "err");
    for (const blocker of plan.plan?.blockers ?? []) say(`  - ${typeof blocker === "string" ? blocker : JSON.stringify(blocker)}\n`, "err");
    say(`A package only goes into an empty site. To empty the target first, run:\n  pnpm content:pull --to ${options.to} --reset${options.to === "preview" ? ` --preview-url ${urlArg}` : ""} --package ${pkg}\n`, "err");
    if (plan.operationId) say(`Release the write block with: pnpm exec emdash site import abandon ${plan.operationId} --url ${urlArg}\n`, "err");
    return EXIT_BLOCKED;
  }
  if (analyzed.code !== 0 || !plan.planDigest) {
    // EmDash prints a refusal such as TRANSFER_TARGET_NOT_EMPTY as JSON on stdout with exit code 1.
    say(`Analyze failed.\n${analyzed.stdout}${analyzed.stderr}`, "err");
    return 1;
  }

  const confirm = byId("confirm-import");
  const confirmed = await exec({ ...confirm, args: confirm.args.map((a) => (a === "<digest>" ? plan.planDigest! : a)) });
  if (confirmed.code !== 0) {
    say(
      `The import was refused or failed. Release the write block with:\n  pnpm exec emdash site import abandon ${plan.operationId} --url ${urlArg}\n`,
      "err",
    );
    return 1;
  }
  say(`\nDone: production content is in ${target}.\n`);
  return 0;
}

if (import.meta.main) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    },
  );
}
