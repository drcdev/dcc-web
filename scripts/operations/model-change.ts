/**
 * The content model change routine: regenerates the types and exports the model baseline.
 *
 * Don runs this himself, from the repository root:
 *   node scripts/operations/model-change.ts types
 *   node scripts/operations/model-change.ts baseline <dump-dir>
 *   node scripts/operations/model-change.ts remove-field --to preview --preview-url <alias> <collection> <field>...
 *   node scripts/operations/model-change.ts remove-field --to production <collection> <field>...
 * Agents run it only against local databases, temporary directories and stubs, never against a deployed
 * site (the constitution, Principle V). Procedure: docs/operations.md, "Changing the content model on
 * production". Plan: .specify/chores/model-change-routine/plan.md.
 *
 * Commands:
 *   types                   Writes emdash-env.d.ts from seed/seed.json with EmDash's own generator.
 *   baseline <dump-dir>     Loads the four-file backup dump (backup-content.sh writes it) into a temporary
 *                           SQLite database outside the repository, runs EmDash's `export-seed`, drops what
 *                           is content (settings, bylines, content, redirects, taxonomy terms, menu items,
 *                           widgets) and writes seed/seed.json. It then regenerates emdash-env.d.ts, prints
 *                           `git diff --stat` for both and the next steps.
 *   remove-field            Removes fields from a deployed site's content model with EmDash's own
 *                           `schema remove-field`. DON RUNS THIS HIMSELF; agents never run it against a deployed
 *                           site, the preview included (the constitution, Principles II and V). Order: preview
 *                           first, then production; a backup (backup-content.sh) before each; and only once the
 *                           code no longer reads the field. Removal is not idempotent and not undoable except by
 *                           a restore, so every field is checked present (`schema get`) before any is removed,
 *                           and the run stops at the first error. It ends by telling you to take a backup and run
 *                           `baseline` on it. Tokens: EMDASH_PREVIEW_TOKEN for the preview, EMDASH_TOKEN for
 *                           production (never swapped), Access headers in EMDASH_HEADERS. Production asks for the
 *                           database name typed. Production takes its address from wrangler.jsonc; the preview path refuses a version address (<8 hex>-dcc-web).
 *
 * What it guarantees:
 *   - It runs only from the repository root, on the .nvmrc Node major.
 *   - The dump stays outside the repository: a directory inside the working tree (a symlink into it
 *     included) is refused. The temporary database is deleted on success and on failure.
 *   - `types` and `baseline` make no network call and need no token. No command prints a row or a secret; the log in
 *     .cache/operations/ holds file names and counts only.
 *
 * Erasable TypeScript only (Node type stripping runs it). A command is one entry in `commands`.
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { parsePullArgs, redact, resolveTargets } from "../lib/content-pull.ts";
import { stripJsonc } from "../lib/jsonc.ts";

/** The repository this script lives in; the EmDash CLI and generator come from its node_modules. */
const repoDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const EXIT_BLOCKED = 2;
const DUMP_FILES = ["backup-schema.sql", "backup-folders.sql", "backup-data.sql", "backup-indexes.sql"];

export interface Seed {
  [key: string]: unknown;
  collections?: Array<Record<string, unknown>>;
  taxonomies?: Array<Record<string, unknown>>;
  menus?: Array<Record<string, unknown>>;
  widgetAreas?: Array<Record<string, unknown>>;
}

type Print = (line: string) => void;

export const helpText = `Usage: node scripts/operations/model-change.ts <command>

  types                  Write emdash-env.d.ts from seed/seed.json with EmDash's generator.
  baseline <dump-dir>    Rebuild seed/seed.json (the model only) and emdash-env.d.ts from a backup dump.
  remove-field --to preview --preview-url <alias> <collection> <field>...
  remove-field --to production <collection> <field>...
                         Remove fields from a deployed model. Preview first; a backup before; the code must
                         no longer read the field.

Run from the repository root. Don runs this; agents never run it against a deployed site.`;

/** Removes everything that is content from an exported seed, keeping the model. Pure. */
export function stripToModel(seed: Seed): Seed {
  const out: Seed = { ...seed };
  for (const key of ["settings", "bylines", "content", "redirects"]) delete out[key];
  // A taxonomy without terms omits the key; a menu without items keeps an empty array (the seed schema requires it).
  if (out.taxonomies) {
    out.taxonomies = out.taxonomies.map((t) => {
      const rest = { ...t };
      delete rest.terms;
      return rest;
    });
  }
  if (out.menus) out.menus = out.menus.map((m) => ({ ...m, items: [] }));
  if (out.widgetAreas) out.widgetAreas = out.widgetAreas.map((area) => ({ ...area, widgets: [] }));
  return out;
}

const isInside = (child: string, parent: string) => child === parent || child.startsWith(parent + sep);

/** Writes emdash-env.d.ts for the seed under `root`. */
export async function typesCommand(root: string): Promise<void> {
  // The generator is imported by file path because EmDash's `exports` map does not list it. It is EmDash's
  // offline equivalent of the dev-server writer (tests/unit/content-model/types.test.ts pins the same import).
  const { generateProjectEnvTypes } = (await import("../../node_modules/emdash/dist/schema/project-env-types.mjs")) as {
    generateProjectEnvTypes: (projectRoot: string) => Promise<string>;
  };
  writeFileSync(join(root, "emdash-env.d.ts"), await generateProjectEnvTypes(root));
}

/** Runs the four dump files, in order, into a new SQLite file. Refuses a directory missing any of them. */
export function loadDump(dumpDir: string, databasePath: string): void {
  const missing = DUMP_FILES.filter((f) => !existsSync(join(dumpDir, f)));
  if (missing.length > 0) throw new Error(`The dump directory is missing ${missing.join(", ")}.`);
  // Foreign keys stay off while loading: the dump is in table order, not dependency order.
  const db = new DatabaseSync(databasePath, { enableForeignKeyConstraints: false });
  try {
    for (const file of DUMP_FILES) {
      try {
        db.exec(readFileSync(join(dumpDir, file), "utf-8"));
      } catch (error) {
        // SQLite's message names a table or column, never a row value.
        throw new Error(`${file} did not load: ${(error as Error).message}`);
      }
    }
  } finally {
    db.close();
  }
}

/** EmDash's export of a local database, with the content removed, as the text seed/seed.json holds. */
export function exportModel(databasePath: string, cwd: string = repoDir): string {
  const result = spawnSync(join(repoDir, "node_modules", ".bin", "emdash"), ["export-seed", "--database", databasePath], {
    cwd,
    encoding: "utf-8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`emdash export-seed failed with status ${result.status}.`);
  // EmDash writes tab-indented JSON and a final newline; the stripped seed keeps that shape.
  return `${JSON.stringify(stripToModel(JSON.parse(result.stdout) as Seed), null, "\t")}\n`;
}

const utcStamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

export interface BaselineOptions {
  dumpDir: string;
  root: string;
  print?: Print;
}

/** Rebuilds seed/seed.json and emdash-env.d.ts under `root` from a backup dump. */
export async function baseline({ dumpDir, root, print = console.log }: BaselineOptions): Promise<void> {
  const realDump = realpathSync(dumpDir);
  if (isInside(realDump, realpathSync(root))) {
    throw new Error(
      `The dump directory (${realDump}) is inside the repository. A dump holds site content and user rows and must never sit where it could be committed; use a directory outside it.`,
    );
  }
  const logDir = join(root, ".cache", "operations");
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, `model-change-${utcStamp()}-${randomUUID().slice(0, 8)}.log`);
  const say = (line: string) => {
    print(line);
    appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`);
  };

  const scratch = mkdtempSync(join(tmpdir(), "model-change-db-"));
  try {
    const database = join(scratch, "dump.db");
    say(`Loading ${DUMP_FILES.join(", ")} into a temporary database.`);
    loadDump(realDump, database);
    say("Exporting with EmDash's export-seed and removing the content.");
    const text = exportModel(database);
    const seed = JSON.parse(text) as Seed;
    writeFileSync(join(root, "seed", "seed.json"), text);
    const fieldCount = (seed.collections ?? []).reduce((n, c) => n + ((c.fields as unknown[] | undefined)?.length ?? 0), 0);
    say(
      `Wrote seed/seed.json: ${seed.collections?.length ?? 0} collections, ${fieldCount} fields, ${(seed.relations as unknown[] | undefined)?.length ?? 0} relations, ${seed.taxonomies?.length ?? 0} taxonomies, ${seed.menus?.length ?? 0} menus, ${seed.widgetAreas?.length ?? 0} widget areas.`,
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }

  await typesCommand(root);
  say("Wrote emdash-env.d.ts.");

  const diff = spawnSync("git", ["-C", root, "diff", "--stat", "--", "seed/seed.json", "emdash-env.d.ts"], { encoding: "utf-8" });
  say(diff.status !== 0 ? "git diff skipped (not a git work tree)." : diff.stdout.trim() === "" ? "git diff: no change to seed/seed.json or emdash-env.d.ts." : diff.stdout.trimEnd());
  say("Next: update the field tables in docs/content-model.md to match, run tests/unit/content-model/, and commit seed/seed.json and emdash-env.d.ts in a pull request.");
  say(`Log: ${logFile}`);
}

export interface EmdashResult {
  status: number | null;
  stdout: string;
  stderr: string;
}
/** Runs the EmDash CLI with the given arguments and environment. Replaced by a stub in tests. */
export type EmdashRunner = (args: string[], env: NodeJS.ProcessEnv) => EmdashResult;

const runEmdash: EmdashRunner = (args, env) => {
  const r = spawnSync(join(repoDir, "node_modules", ".bin", "emdash"), args, { cwd: repoDir, env, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
};

const readTypedLine = (prompt: string): Promise<string> =>
  new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(prompt, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });

export interface RemoveFieldOptions {
  argv: string[];
  root: string;
  print: Print;
  env: NodeJS.ProcessEnv;
  emdash: EmdashRunner;
  ask: (prompt: string) => Promise<string>;
}

/** Removes fields from a deployed content model. Returns the exit code. */
export async function removeFields({ argv, root, print, env, emdash, ask }: RemoveFieldOptions): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: { to: { type: "string" }, "preview-url": { type: "string" } },
  });
  const [collection, ...fields] = positionals;
  if (values.to !== "preview" && values.to !== "production") throw new Error("--to is required: preview or production.");
  if (!collection || fields.length === 0) throw new Error("Name a collection and at least one field to remove.");

  const targets = resolveTargets(JSON.parse(stripJsonc(readFileSync(join(root, "wrangler.jsonc"), "utf-8"))));
  let url: string;
  let tokenName: string;
  let database: string;
  if (values.to === "preview") {
    // parsePullArgs holds the rules: a preview alias only, never a production version address.
    url = parsePullArgs(["--to", "preview", ...(values["preview-url"] ? ["--preview-url", values["preview-url"]] : [])]).previewUrl!;
    tokenName = "EMDASH_PREVIEW_TOKEN";
    database = targets.preview.name;
  } else {
    if (values["preview-url"] !== undefined) throw new Error("--preview-url only applies to --to preview.");
    url = targets.productionUrl;
    tokenName = "EMDASH_TOKEN";
    database = targets.production.name;
  }
  const token = env[tokenName];
  if (!token) throw new Error(`${tokenName} is not set. It is the ${values.to} Admin token; the other environment's token is never used. Nothing was called.`);
  if (!env.EMDASH_HEADERS) throw new Error("EMDASH_HEADERS (the Cloudflare Access headers) is not set. Nothing was called.");

  // Only the target's token reaches the child, as EMDASH_TOKEN; the other is dropped.
  const childEnv: NodeJS.ProcessEnv = { ...env, EMDASH_TOKEN: token };
  delete childEnv.EMDASH_PREVIEW_TOKEN;
  const secrets = [token, env.EMDASH_PREVIEW_TOKEN, env.EMDASH_TOKEN, env.EMDASH_HEADERS, ...env.EMDASH_HEADERS.split("\n").map((l) => l.slice(l.indexOf(":") + 1).trim()).filter((v) => v.length >= 4)];

  const logDir = join(root, ".cache", "operations");
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, `model-change-remove-field-${utcStamp()}-${randomUUID().slice(0, 8)}.log`);
  const say = (line: string) => {
    const safe = redact(line, secrets);
    print(safe);
    appendFileSync(logFile, `${new Date().toISOString()} ${safe}\n`);
  };

  try {
    if (values.to === "production") {
      const typed = await ask(`This removes ${fields.length} field(s) from "${collection}" on PRODUCTION (${url}). Have a backup and the code no longer read them. Type the database name ${database} to continue: `);
      if (typed !== database) throw new Error(`Not confirmed (expected "${database}"). Nothing was changed.`);
    }

    const call = (args: string[]): EmdashResult => {
      const r = emdash([...args, "--url", url], childEnv);
      return { ...r, stdout: redact(r.stdout, secrets), stderr: redact(r.stderr, secrets) };
    };
    say(`Target: ${values.to} (${url}). Collection: ${collection}. Fields: ${fields.join(", ")}.`);
    const got = call(["schema", "get", collection, "--json"]);
    if (got.status !== 0) throw new Error(`schema get ${collection} failed: ${got.stderr.trim() || "no detail"}`);
    const parsed = JSON.parse(got.stdout) as { fields?: Array<{ slug: string }> | Record<string, unknown> };
    const present = new Set(Array.isArray(parsed.fields) ? parsed.fields.map((f) => f.slug) : Object.keys(parsed.fields ?? {}));
    const absent = fields.filter((f) => !present.has(f));
    if (absent.length > 0) {
      throw new Error(`${collection} has no field ${absent.join(", ")} on the ${values.to}; removal is not idempotent, so nothing was removed. Log: ${logFile}`);
    }
    for (const field of fields) {
      const r = call(["schema", "remove-field", collection, field]);
      if (r.status !== 0) throw new Error(`schema remove-field ${collection} ${field} failed: ${r.stderr.trim() || "no detail"}. Stopped; later fields were not touched. Log: ${logFile}`);
      say(`Removed ${collection}.${field}.`);
    }
    say(`Next: take a backup (bash scripts/operations/backup-content.sh), then run: node scripts/operations/model-change.ts baseline <that backup directory>. Log: ${logFile}`);
    return 0;
  } catch (error) {
    // The message is already redacted (it is built from redacted CLI output); the log keeps it.
    appendFileSync(logFile, `${new Date().toISOString()} Stopped: ${redact((error as Error).message, secrets)}\n`);
    throw error;
  }
}

export interface MainOptions {
  env?: NodeJS.ProcessEnv;
  emdash?: EmdashRunner;
  ask?: (prompt: string) => Promise<string>;
  cwd?: string;
  print?: Print;
  /** Overridable for tests; defaults to this process's Node major. */
  nodeMajor?: string;
}

type Ctx = { root: string; print: Print; env: NodeJS.ProcessEnv; emdash: EmdashRunner; ask: (prompt: string) => Promise<string> };
const commands: Record<string, (args: string[], ctx: Ctx) => Promise<number>> = {
  "remove-field": (argv, { root, print, env, emdash, ask }) => removeFields({ argv, root, print, env, emdash, ask }),
  types: async (_args, { root, print }) => {
    await typesCommand(root);
    print("Wrote emdash-env.d.ts from seed/seed.json.");
    return 0;
  },
  baseline: async (args, { root, print }) => {
    if (args.length !== 1) {
      print(helpText);
      return EXIT_BLOCKED;
    }
    await baseline({ dumpDir: args[0], root, print });
    return 0;
  },
};

/** Runs one command; returns the exit code. Guards run before any command does. */
export async function main(
  argv: string[],
  { cwd = process.cwd(), print = console.log, nodeMajor = process.versions.node.split(".")[0], env = process.env, emdash = runEmdash, ask = readTypedLine }: MainOptions = {},
): Promise<number> {
  const [name, ...args] = argv;
  const command = name === undefined ? undefined : Object.hasOwn(commands, name) ? commands[name] : undefined;
  if (!command) {
    print(helpText);
    return EXIT_BLOCKED;
  }
  const root = realpathSync(repoDir);
  if (realpathSync(cwd) !== root) {
    print(`Stopped before changing anything: run this from the repository root (${root}), not from ${cwd}.`);
    return EXIT_BLOCKED;
  }
  const want = readFileSync(join(root, ".nvmrc"), "utf-8").trim();
  if (nodeMajor !== want) {
    print(`Stopped before changing anything: Node ${want} is required (.nvmrc) and this shell has Node ${nodeMajor}. Run: source ~/.nvm/nvm.sh && nvm use`);
    return EXIT_BLOCKED;
  }
  try {
    return await command(args, { root, print, env, emdash, ask });
  } catch (error) {
    print(`Stopped: ${(error as Error).message}`);
    return 1;
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
