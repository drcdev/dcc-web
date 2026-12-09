// The content model baseline (seed/seed.json) is EmDash's own export of the model, so EmDash's export of
// a database seeded from it reproduces it byte for byte (docs/operations.md, "Changing the content model
// on production"; .specify/chores/model-change-routine/plan.md, W1). Layer: scripts, because it runs the
// EmDash CLI as a child process. It needs no network, no token and no deployed site.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baseline, exportModel, loadDump, main, stripToModel, typesCommand, type Seed } from "../../scripts/operations/model-change.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const emdash = join(repoRoot, "node_modules", ".bin", "emdash");

const run = (args: string[]) => {
  const result = spawnSync(emdash, args, { cwd: repoRoot, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`emdash ${args[0]} failed with status ${result.status}`);
  return result.stdout;
};

describe("seed/seed.json", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "model-change-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("is what EmDash's export-seed writes for a database seeded from it, byte for byte", () => {
    const database = join(dir, "m.db");
    run(["seed", "seed/seed.json", "--no-content", "--database", database]);
    const exported = run(["export-seed", "--database", database]);
    expect(exported).toBe(readFileSync(join(repoRoot, "seed", "seed.json"), "utf-8"));
  }, 120_000);
});

// ---- The routine (scripts/operations/model-change.ts): `types` and `baseline` ----------------------------
// Plan W3. Layer: scripts. Everything runs against temporary directories and local SQLite files; there is
// no network, no token and no deployed site. The script is imported for its pure parts and spawned for its
// guards. Linux CI runs it too: nothing here needs the sqlite3 CLI or a macOS-only flag.
const DUMP_FILES = ["backup-schema.sql", "backup-folders.sql", "backup-data.sql", "backup-indexes.sql"];

const quote = (v: unknown): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  if (v instanceof Uint8Array) return `X'${Buffer.from(v).toString("hex")}'`;
  return `'${String(v).replaceAll("'", "''")}'`;
};

/** Writes the four dump files in D1's export style from a local database (quoted identifiers, a deferred-FK pragma). */
const writeDump = (databasePath: string, dumpDir: string) => {
  const db = new DatabaseSync(databasePath);
  mkdirSync(dumpDir, { recursive: true });
  const masters = db.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL").all() as Array<{
    type: string;
    name: string;
    tbl_name: string;
    sql: string;
  }>;
  const tables = masters.filter((m) => m.type === "table" && !m.name.startsWith("sqlite_") && !m.name.startsWith("_emdash_fts"));
  const rowsOf = (table: string) => {
    const rows = db.prepare(`SELECT * FROM "${table}"`).all() as Array<Record<string, unknown>>;
    return rows.map((r) => `INSERT INTO "${table}" (${Object.keys(r).map((k) => `"${k}"`).join(", ")}) VALUES (${Object.values(r).map(quote).join(", ")});`);
  };
  const header = "PRAGMA defer_foreign_keys=TRUE;\n";
  writeFileSync(join(dumpDir, "backup-schema.sql"), `${header}${tables.map((t) => `${t.sql};`).join("\n")}\n`);
  writeFileSync(join(dumpDir, "backup-folders.sql"), `${header}${tables.some((t) => t.name === "media_folders") ? rowsOf("media_folders").join("\n") : ""}\n`);
  writeFileSync(
    join(dumpDir, "backup-data.sql"),
    `${header}${tables.filter((t) => t.name !== "media_folders").flatMap((t) => rowsOf(t.name)).join("\n")}\n`,
  );
  const kept = new Set(tables.map((t) => t.name));
  writeFileSync(
    join(dumpDir, "backup-indexes.sql"),
    masters.filter((m) => (m.type === "index" || m.type === "trigger") && kept.has(m.tbl_name)).map((m) => `${m.sql};`).join("\n") + "\n",
  );
  db.close();
};

describe("model-change routine", () => {
  let work: string;
  let seededDb: string;
  let overlayDump: string;
  let overlaySeed: Seed;

  beforeAll(() => {
    work = realpathSync(mkdtempSync(join(tmpdir(), "model-change-w3-")));
    // fixtures.json holds the model plus content, terms, menu items and redirects. The overlay adds what a
    // real site holds that the baseline must drop: a setting, a byline, and a widget area with one widget.
    overlaySeed = JSON.parse(readFileSync(join(repoRoot, "seed", "fixtures.json"), "utf-8")) as Seed;
    overlaySeed.settings = { title: "Stub site" };
    overlaySeed.bylines = [{ id: "stub-byline", slug: "stub", displayName: "Stub" }];
    overlaySeed.widgetAreas = [
      { name: "sidebar", label: "Sidebar", widgets: [{ type: "content", title: "Stub widget", content: [] }] },
    ];
    writeFileSync(join(work, "overlay.json"), JSON.stringify(overlaySeed));
    seededDb = join(work, "seeded.db");
    run(["seed", join(work, "overlay.json"), "--database", seededDb]);
    overlayDump = join(work, "dump");
    writeDump(seededDb, overlayDump);
  }, 240_000);
  afterAll(() => rmSync(work, { recursive: true, force: true }));

  /** A scratch repository root with the committed seed and types, so no command touches the real files. */
  const scratchRoot = (name: string) => {
    const root = join(work, name);
    mkdirSync(join(root, "seed"), { recursive: true });
    copyFileSync(join(repoRoot, "seed", "seed.json"), join(root, "seed", "seed.json"));
    copyFileSync(join(repoRoot, "package.json"), join(root, "package.json"));
    copyFileSync(join(repoRoot, ".nvmrc"), join(root, ".nvmrc"));
    return root;
  };

  describe("types", () => {
    it("writes emdash-env.d.ts from the seed with EmDash's generator, matching the committed file", async () => {
      const root = scratchRoot("types");
      await typesCommand(root);
      expect(readFileSync(join(root, "emdash-env.d.ts"), "utf-8")).toBe(readFileSync(join(repoRoot, "emdash-env.d.ts"), "utf-8"));
    }, 120_000);
  });

  describe("export and strip", () => {
    it("writes the committed seed byte for byte when the database holds the model only", () => {
      const database = join(work, "model-only.db");
      run(["seed", "seed/seed.json", "--no-content", "--database", database]);
      expect(exportModel(database, repoRoot)).toBe(readFileSync(join(repoRoot, "seed", "seed.json"), "utf-8"));
    }, 120_000);

    it("keeps the model and drops settings, bylines, terms, menu items, widgets, content and redirects", () => {
      const out = JSON.parse(exportModel(seededDb, repoRoot)) as Seed;
      const committed = JSON.parse(readFileSync(join(repoRoot, "seed", "seed.json"), "utf-8")) as Seed;
      expect(out.widgetAreas).toEqual([expect.objectContaining({ name: "sidebar", widgets: [] })]);
      expect({ ...out, widgetAreas: [] }).toEqual(committed);
      for (const key of ["settings", "bylines", "content", "redirects"]) expect(out).not.toHaveProperty(key);
      for (const t of out.taxonomies ?? []) expect(t).not.toHaveProperty("terms");
      for (const m of out.menus ?? []) expect(m.items).toEqual([]);
    }, 120_000);

    it("stripToModel removes the content-bearing keys and leaves the model alone", () => {
      const stripped = stripToModel({
        collections: [{ slug: "a" }],
        settings: { x: 1 },
        bylines: [{}],
        content: { a: [] },
        redirects: [{}],
        taxonomies: [{ name: "t", terms: [{}] }],
        menus: [{ name: "m", items: [{}] }],
        widgetAreas: [{ name: "w", widgets: [{}] }],
      });
      expect(stripped).toEqual({
        collections: [{ slug: "a" }],
        taxonomies: [{ name: "t" }],
        menus: [{ name: "m", items: [] }],
        widgetAreas: [{ name: "w", widgets: [] }],
      });
    });
  });

  describe("the dump loader", () => {
    it("runs the four files in order with node:sqlite and loads a hand-written D1-style dump", () => {
      const dir = join(work, "hand");
      mkdirSync(dir);
      writeFileSync(join(dir, "backup-schema.sql"), 'PRAGMA defer_foreign_keys=TRUE;\nCREATE TABLE "t" ("id" TEXT PRIMARY KEY, "n" INTEGER);\n');
      writeFileSync(join(dir, "backup-folders.sql"), "PRAGMA defer_foreign_keys=TRUE;\n");
      writeFileSync(join(dir, "backup-data.sql"), `PRAGMA defer_foreign_keys=TRUE;\nINSERT INTO "t" ("id", "n") VALUES ('it''s', 2);\n`);
      writeFileSync(join(dir, "backup-indexes.sql"), 'CREATE INDEX "t_n" ON "t" ("n");\n');
      const database = join(work, "hand.db");
      loadDump(dir, database);
      const db = new DatabaseSync(database);
      expect(db.prepare('SELECT "id", "n" FROM "t"').all()).toEqual([{ id: "it's", n: 2 }]);
      expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 't_n'").all()).toHaveLength(1);
      db.close();
    });

    it("refuses a directory missing any of the four files, naming it", () => {
      for (const missing of DUMP_FILES) {
        const dir = join(work, `missing-${missing}`);
        mkdirSync(dir);
        for (const f of DUMP_FILES.filter((x) => x !== missing)) writeFileSync(join(dir, f), "");
        expect(() => loadDump(dir, join(work, "never.db"))).toThrow(missing);
      }
      expect(existsSync(join(work, "never.db"))).toBe(false);
    });
  });

  describe("baseline", () => {
    it("loads a dump, writes the model-only seed and the types, logs, and prints counts only", async () => {
      const root = scratchRoot("baseline");
      const lines: string[] = [];
      await baseline({ dumpDir: overlayDump, root, print: (l) => lines.push(l) });
      const written = JSON.parse(readFileSync(join(root, "seed", "seed.json"), "utf-8")) as Seed;
      expect(written.widgetAreas).toEqual([expect.objectContaining({ name: "sidebar", widgets: [] })]);
      expect(written).not.toHaveProperty("settings");
      expect(readFileSync(join(root, "emdash-env.d.ts"), "utf-8")).toBe(readFileSync(join(repoRoot, "emdash-env.d.ts"), "utf-8"));
      // Never a row value: neither the stub setting nor the widget title nor a post title appears in output or log.
      const log = readdirSync(join(root, ".cache", "operations")).filter((f) => f.startsWith("model-change-"));
      expect(log).toHaveLength(1);
      const text = [...lines, readFileSync(join(root, ".cache", "operations", log[0]), "utf-8")].join("\n");
      expect(text).not.toContain("Stub site");
      expect(text).not.toContain("Stub widget");
      expect(text).toMatch(/seed\/seed\.json/);
      expect(text).toMatch(/docs\/content-model\.md/);
      // Its temporary database is gone.
      expect(readdirSync(tmpdir()).filter((f) => f.startsWith("model-change-db-"))).toEqual([]);
    }, 240_000);

    it("refuses a dump directory inside the repository, and a symlink into it, before writing anything", async () => {
      const root = scratchRoot("refuse");
      const inside = join(root, "dump");
      mkdirSync(inside);
      for (const f of DUMP_FILES) copyFileSync(join(overlayDump, f), join(inside, f));
      const link = join(work, "link-into-repo");
      symlinkSync(inside, link);
      const before = readFileSync(join(root, "seed", "seed.json"), "utf-8");
      for (const dumpDir of [inside, link]) {
        await expect(baseline({ dumpDir, root, print: () => {} })).rejects.toThrow(/inside the (repository|working tree)/);
      }
      expect(readFileSync(join(root, "seed", "seed.json"), "utf-8")).toBe(before);
    });

    it("deletes its temporary database when the load fails", async () => {
      const root = scratchRoot("fails");
      const bad = join(work, "bad-dump");
      mkdirSync(bad);
      for (const f of DUMP_FILES) writeFileSync(join(bad, f), f === "backup-data.sql" ? "INSERT INTO nowhere VALUES (1);\n" : "");
      await expect(baseline({ dumpDir: bad, root, print: () => {} })).rejects.toThrow();
      expect(readdirSync(tmpdir()).filter((f) => f.startsWith("model-change-db-"))).toEqual([]);
    });
  });

  describe("guards shared by every command", () => {
    it("prints usage and exits 2 without a command or with an unknown one", async () => {
      expect(await main([], { cwd: repoRoot, print: () => {} })).toBe(2);
      expect(await main(["nonsense"], { cwd: repoRoot, print: () => {} })).toBe(2);
    });

    it("refuses to run outside the repository root", async () => {
      const lines: string[] = [];
      expect(await main(["types"], { cwd: work, print: (l) => lines.push(l) })).toBe(2);
      expect(lines.join("\n")).toMatch(/repository root/);
    });

    it("refuses a Node major other than .nvmrc", async () => {
      const lines: string[] = [];
      expect(await main(["types"], { cwd: repoRoot, print: (l) => lines.push(l), nodeMajor: "1" })).toBe(2);
      expect(lines.join("\n")).toMatch(/\.nvmrc/);
    });

    it("runs as a script: usage on no arguments", () => {
      const r = spawnSync(process.execPath, [join(repoRoot, "scripts", "operations", "model-change.ts")], { cwd: repoRoot, encoding: "utf-8" });
      expect(r.status).toBe(2);
      expect(r.stdout + r.stderr).toMatch(/Usage: node scripts\/operations\/model-change\.ts/);
    });
  });
});
