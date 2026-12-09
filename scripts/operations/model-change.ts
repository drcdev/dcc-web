/**
 * The content model change routine: regenerates the types and exports the model baseline.
 *
 * Don runs this himself, from the repository root:
 *   node scripts/operations/model-change.ts types
 *   node scripts/operations/model-change.ts baseline <dump-dir>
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
 *
 * What it guarantees:
 *   - It runs only from the repository root, on the .nvmrc Node major.
 *   - The dump stays outside the repository: a directory inside the working tree (a symlink into it
 *     included) is refused. The temporary database is deleted on success and on failure.
 *   - It makes no network call and needs no token. It never prints a row or a secret; the log in
 *     .cache/operations/ holds file names and counts only.
 *
 * Erasable TypeScript only (Node type stripping runs it). A command is one entry in `commands`.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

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
  const logFile = join(logDir, `model-change-${utcStamp()}.log`);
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

export interface MainOptions {
  cwd?: string;
  print?: Print;
  /** Overridable for tests; defaults to this process's Node major. */
  nodeMajor?: string;
}

const commands: Record<string, (args: string[], ctx: { root: string; print: Print }) => Promise<number>> = {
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
export async function main(argv: string[], { cwd = process.cwd(), print = console.log, nodeMajor = process.versions.node.split(".")[0] }: MainOptions = {}): Promise<number> {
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
    return await command(args, { root, print });
  } catch (error) {
    print(`Stopped: ${(error as Error).message}`);
    return 1;
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
