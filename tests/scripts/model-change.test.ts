// The content model baseline (seed/seed.json) is EmDash's own export of the model, so EmDash's export of
// a database seeded from it reproduces it byte for byte (docs/operations.md, "Changing the content model
// on production"; .specify/chores/model-change-routine/plan.md, W1). Layer: scripts, because it runs the
// EmDash CLI as a child process. It needs no network, no token and no deployed site.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveTargets } from "../../scripts/lib/content-pull.ts";
import { stripJsonc } from "../../scripts/lib/jsonc.ts";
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

// ---- `remove-field` (plan W4) ------------------------------------------------------------------------------
// Layer: scripts. The EmDash CLI is replaced by an injected runner that records every call; nothing here
// reaches a deployed site, and no real token exists in this file. Agents never run the command for real.
describe("remove-field", () => {
  const PREVIEW_URL = "https://alpha-dcc-web.example-sub.workers.dev";
  const PREVIEW_TOKEN = "PREVIEW-TOKEN-SENTINEL-0123";
  const PROD_TOKEN = "PROD-TOKEN-SENTINEL-4567";
  const HEADER_SECRET = "ACCESS-SECRET-SENTINEL-89ab";
  const HEADERS = `CF-Access-Client-Id: id.access\nCF-Access-Client-Secret: ${HEADER_SECRET}`;
  // Each test removes the log files it wrote into the repository's .cache/operations.
  const opsLogDir = join(repoRoot, ".cache", "operations");
  const listLogs = () => (existsSync(opsLogDir) ? readdirSync(opsLogDir) : []);
  let logsBefore = new Set<string>();
  beforeEach(() => {
    logsBefore = new Set(listLogs());
  });
  afterEach(() => {
    for (const f of listLogs()) if (!logsBefore.has(f)) rmSync(join(opsLogDir, f), { force: true });
  });
  const wrangler = resolveTargets(JSON.parse(stripJsonc(readFileSync(join(repoRoot, "wrangler.jsonc"), "utf-8"))));

  interface Call {
    args: string[];
    env: NodeJS.ProcessEnv;
  }
  /** A stub of the EmDash CLI. `fields` lists the fields each `schema get` reports; `failOn` fails a remove call. */
  const stub = (opts: { fields?: Record<string, string[]>; failOn?: string } = {}) => {
    const calls: Call[] = [];
    const emdash = (args: string[], env: NodeJS.ProcessEnv) => {
      calls.push({ args, env });
      if (args[0] === "schema" && args[1] === "get") {
        const slug = args[2];
        const fields = opts.fields?.[slug];
        if (!fields) return { status: 1, stdout: "", stderr: `no collection ${slug} ${env.EMDASH_TOKEN}` };
        return { status: 0, stdout: JSON.stringify({ slug, fields: fields.map((f) => ({ slug: f })) }), stderr: "" };
      }
      if (args[0] === "schema" && args[1] === "remove-field") {
        if (opts.failOn === args[3]) return { status: 1, stdout: "", stderr: `boom ${env.EMDASH_TOKEN}` };
        return { status: 0, stdout: "removed", stderr: "" };
      }
      return { status: 9, stdout: "", stderr: "unexpected" };
    };
    return { calls, emdash };
  };
  const removes = (calls: Call[]) => calls.filter((c) => c.args[1] === "remove-field").map((c) => c.args.slice(2, 4).join(" "));

  const go = async (
    argv: string[],
    o: { env?: NodeJS.ProcessEnv; emdash: ReturnType<typeof stub>["emdash"]; typed?: string },
  ) => {
    const lines: string[] = [];
    const asked: string[] = [];
    const code = await main(["remove-field", ...argv], {
      cwd: repoRoot,
      print: (l) => lines.push(l),
      env: o.env ?? { EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN, EMDASH_TOKEN: PROD_TOKEN, EMDASH_HEADERS: HEADERS },
      emdash: o.emdash,
      ask: async (prompt) => {
        asked.push(prompt);
        return o.typed ?? "";
      },
    });
    return { code, lines, asked, out: lines.join("\n") };
  };

  it("removes each field on the preview, checking first, with the preview token and address", async () => {
    const s = stub({ fields: { posts: ["subtitle", "extra"] } });
    const r = await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts", "subtitle", "extra"], { emdash: s.emdash });
    expect(r.code).toBe(0);
    expect(s.calls.map((c) => c.args.slice(0, 2).join(" "))).toEqual(["schema get", "schema remove-field", "schema remove-field"]);
    expect(removes(s.calls)).toEqual(["posts subtitle", "posts extra"]);
    for (const c of s.calls) {
      expect(c.args).toContain(PREVIEW_URL);
      expect(c.env.EMDASH_TOKEN).toBe(PREVIEW_TOKEN);
      expect(c.env.EMDASH_PREVIEW_TOKEN).toBeUndefined();
      expect(c.env.EMDASH_HEADERS).toBe(HEADERS);
    }
    expect(r.asked).toEqual([]);
    expect(r.out).toContain("baseline");
  });

  it("refuses a production version address and a non-preview address, before any call", async () => {
    for (const url of ["https://0123abcd-dcc-web.example-sub.workers.dev", "https://www.example.test"]) {
      const s = stub({ fields: { posts: ["subtitle"] } });
      const r = await go(["--to", "preview", "--preview-url", url, "posts", "subtitle"], { emdash: s.emdash });
      expect(r.code).not.toBe(0);
      expect(s.calls).toEqual([]);
    }
    const s = stub();
    expect((await go(["--to", "preview", "posts", "subtitle"], { emdash: s.emdash })).code).not.toBe(0);
    expect(s.calls).toEqual([]);
  });

  it("rejects --preview-url with --to production, a missing target, and a missing field", async () => {
    const s = stub({ fields: { posts: ["subtitle"] } });
    expect((await go(["--to", "production", "--preview-url", PREVIEW_URL, "posts", "subtitle"], { emdash: s.emdash })).code).not.toBe(0);
    expect((await go(["posts", "subtitle"], { emdash: s.emdash })).code).not.toBe(0);
    expect((await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts"], { emdash: s.emdash })).code).not.toBe(0);
    expect(s.calls).toEqual([]);
  });

  it("needs the database name typed on production, then uses wrangler's address and EMDASH_TOKEN", async () => {
    const s = stub({ fields: { posts: ["subtitle"] } });
    const r = await go(["--to", "production", "posts", "subtitle"], { emdash: s.emdash, typed: wrangler.production.name });
    expect(r.code).toBe(0);
    expect(r.asked).toHaveLength(1);
    expect(r.asked[0]).toContain(wrangler.production.name);
    expect(removes(s.calls)).toEqual(["posts subtitle"]);
    for (const c of s.calls) {
      expect(c.args).toContain(wrangler.productionUrl);
      expect(c.env.EMDASH_TOKEN).toBe(PROD_TOKEN);
    }
  });

  it("stops on production when the typed name is wrong, before any call", async () => {
    const s = stub({ fields: { posts: ["subtitle"] } });
    const r = await go(["--to", "production", "posts", "subtitle"], { emdash: s.emdash, typed: "yes" });
    expect(r.code).not.toBe(0);
    expect(s.calls).toEqual([]);
  });

  it("never swaps tokens: a missing token for the target stops the run before any call", async () => {
    const s = stub({ fields: { posts: ["subtitle"] } });
    const onlyProd = { EMDASH_TOKEN: PROD_TOKEN, EMDASH_HEADERS: HEADERS };
    const onlyPreview = { EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN, EMDASH_HEADERS: HEADERS };
    const a = await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts", "subtitle"], { emdash: s.emdash, env: onlyProd });
    const b = await go(["--to", "production", "posts", "subtitle"], { emdash: s.emdash, env: onlyPreview, typed: wrangler.production.name });
    const c = await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts", "subtitle"], {
      emdash: s.emdash,
      env: { EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN },
    });
    for (const r of [a, b, c]) expect(r.code).not.toBe(0);
    expect(a.out).toContain("EMDASH_PREVIEW_TOKEN");
    expect(b.out).toContain("EMDASH_TOKEN");
    expect(c.out).toContain("EMDASH_HEADERS");
    expect(s.calls).toEqual([]);
  });

  it("stops without removing anything when a field is already absent", async () => {
    const s = stub({ fields: { posts: ["subtitle"] } });
    const r = await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts", "subtitle", "gone"], { emdash: s.emdash });
    expect(r.code).not.toBe(0);
    expect(r.out).toContain("gone");
    // Every field is checked against one `schema get` before any is removed, so a typo removes nothing.
    expect(removes(s.calls)).toEqual([]);
    expect(s.calls.map((c) => c.args.slice(0, 2).join(" "))).toEqual(["schema get"]);
  });

  it("stops at the first error from the CLI", async () => {
    const s = stub({ fields: { posts: ["a", "b", "c"] }, failOn: "b" });
    const r = await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts", "a", "b", "c"], { emdash: s.emdash });
    expect(r.code).not.toBe(0);
    expect(removes(s.calls)).toEqual(["posts a", "posts b"]);
  });

  it("never prints or logs a token or an Access secret, even when the CLI echoes one", async () => {
    const before = new Set(existsSync(join(repoRoot, ".cache", "operations")) ? readdirSync(join(repoRoot, ".cache", "operations")) : []);
    const s = stub({ fields: { posts: ["a", "b"] }, failOn: "b" });
    const r = await go(["--to", "preview", "--preview-url", PREVIEW_URL, "posts", "a", "b"], { emdash: s.emdash });
    const logDir = join(repoRoot, ".cache", "operations");
    const fresh = readdirSync(logDir).filter((f) => !before.has(f));
    expect(fresh.length).toBeGreaterThan(0);
    const logged = fresh.map((f) => readFileSync(join(logDir, f), "utf-8")).join("\n");
    for (const text of [r.out, logged]) {
      for (const secret of [PREVIEW_TOKEN, PROD_TOKEN, HEADER_SECRET]) expect(text).not.toContain(secret);
    }
  });
});

// ---- `add-sections` (specs/065-starter-sections, T007) ----------------------------------------------------
// Layer: scripts, because it runs the real entry point with an injected stub sections API and no network.
// No real token exists in this file, and agents never run the command for real.
describe("add-sections", () => {
  const PREVIEW_URL = "https://alpha-dcc-web.example-sub.workers.dev";
  const PREVIEW_TOKEN = "PREVIEW-TOKEN-SENTINEL-0123";
  const PROD_TOKEN = "PROD-TOKEN-SENTINEL-4567";
  const HEADER_SECRET = "ACCESS-SECRET-SENTINEL-89ab";
  const HEADERS = `CF-Access-Client-Id: id.access\nCF-Access-Client-Secret: ${HEADER_SECRET}`;
  const opsLogDir = join(repoRoot, ".cache", "operations");
  const listLogs = () => (existsSync(opsLogDir) ? readdirSync(opsLogDir) : []);
  let logsBefore = new Set<string>();
  beforeEach(() => {
    logsBefore = new Set(listLogs());
  });
  afterEach(() => {
    for (const f of listLogs()) if (!logsBefore.has(f)) rmSync(join(opsLogDir, f), { force: true });
  });
  const wrangler = resolveTargets(JSON.parse(stripJsonc(readFileSync(join(repoRoot, "wrangler.jsonc"), "utf-8"))));
  const seedSections = (JSON.parse(readFileSync(join(repoRoot, "seed", "seed.json"), "utf-8")) as { sections: Array<Record<string, unknown>> }).sections;
  const comparison = seedSections.find((s) => s.slug === "comparison")!;

  interface Settings {
    baseUrl: string;
    token: string;
    headers: Record<string, string>;
  }
  interface ApiCall {
    method: string;
    path: string;
    body?: unknown;
  }
  /** A stub sections API over an in-memory store. `failPost` makes a POST fail; `echoToken` puts the token in the error. */
  const stub = (opts: { stored?: Record<string, unknown>; failPost?: boolean } = {}) => {
    const calls: ApiCall[] = [];
    const settingsSeen: Settings[] = [];
    const store: Record<string, unknown> = { ...(opts.stored ?? {}) };
    const makeSectionsApi = (settings: Settings) => {
      settingsSeen.push(settings);
      return {
        request: async (method: string, path: string, body?: unknown) => {
          calls.push({ method, path, body });
          if (method === "GET") {
            const slug = path.replace("/sections/", "");
            if (!(slug in store)) throw Object.assign(new Error("Not found"), { status: 404 });
            return store[slug];
          }
          if (method === "POST" && opts.failPost) throw Object.assign(new Error(`boom ${settings.token}`), { status: 500 });
          if (method === "POST") {
            const b = body as { slug: string };
            store[b.slug] = body;
            return body;
          }
          throw new Error(`unexpected ${method}`);
        },
      };
    };
    return { calls, settingsSeen, store, makeSectionsApi };
  };
  const posts = (calls: ApiCall[]) => calls.filter((c) => c.method === "POST");

  const go = async (
    argv: string[],
    o: { env?: NodeJS.ProcessEnv; api: ReturnType<typeof stub>; typed?: string },
  ) => {
    const lines: string[] = [];
    const asked: string[] = [];
    const code = await main(["add-sections", ...argv], {
      cwd: repoRoot,
      print: (l) => lines.push(l),
      env: o.env ?? { EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN, EMDASH_TOKEN: PROD_TOKEN, EMDASH_HEADERS: HEADERS },
      makeSectionsApi: o.api.makeSectionsApi,
      ask: async (prompt) => {
        asked.push(prompt);
        return o.typed ?? "";
      },
    });
    return { code, lines, asked, out: lines.join("\n") };
  };
  const preview = ["--to", "preview", "--preview-url", PREVIEW_URL];

  it("creates only the missing section, leaves an edited one alone, and a second run creates nothing", async () => {
    const edited = { slug: "project-story", title: "Edited by Don", content: [] };
    const api = stub({ stored: { "project-story": edited } });
    const first = await go(preview, { api });
    expect(first.code).toBe(0);
    expect(posts(api.calls)).toHaveLength(1);
    const body = posts(api.calls)[0].body as Record<string, unknown>;
    expect(posts(api.calls)[0].path).toBe("/sections");
    expect(body.slug).toBe("comparison");
    expect(body.source).toBe("user");
    expect(body.content).toEqual(comparison.content);
    expect(api.store["project-story"]).toBe(edited);
    expect(first.out).toContain("comparison: created");
    expect(first.out).toContain("project-story: already present");

    api.calls.length = 0;
    const second = await go(preview, { api });
    expect(second.code).toBe(0);
    expect(posts(api.calls)).toEqual([]);
    expect(second.out).toContain("comparison: already present");
    expect(second.out).toContain("project-story: already present");
  });

  it("never makes a PUT or DELETE call", async () => {
    const api = stub();
    await go(preview, { api });
    await go(preview, { api });
    expect(api.calls.filter((c) => c.method !== "GET" && c.method !== "POST")).toEqual([]);
  });

  it("--check makes only GET calls and says what is missing", async () => {
    const api = stub({ stored: { "project-story": { slug: "project-story" } } });
    const r = await go([...preview, "--check"], { api });
    expect(r.code).toBe(0);
    expect(api.calls.length).toBeGreaterThan(0);
    expect(api.calls.every((c) => c.method === "GET")).toBe(true);
    expect(r.out).toContain("comparison: missing");
    expect(r.out).toContain("project-story: already present");
  });

  it("uses the preview token and address on the preview, with the Access headers parsed", async () => {
    const api = stub();
    await go(preview, { api });
    expect(api.settingsSeen).toHaveLength(1);
    expect(api.settingsSeen[0].baseUrl).toBe(PREVIEW_URL);
    expect(api.settingsSeen[0].token).toBe(PREVIEW_TOKEN);
    expect(api.settingsSeen[0].headers).toEqual({ "CF-Access-Client-Id": "id.access", "CF-Access-Client-Secret": HEADER_SECRET });
  });

  it("asks for the database name on production, then uses EMDASH_TOKEN and wrangler's address", async () => {
    const api = stub();
    const r = await go(["--to", "production"], { api, typed: wrangler.production.name });
    expect(r.code).toBe(0);
    expect(r.asked).toHaveLength(1);
    expect(r.asked[0]).toContain(wrangler.production.name);
    expect(api.settingsSeen[0].baseUrl).toBe(wrangler.productionUrl);
    expect(api.settingsSeen[0].token).toBe(PROD_TOKEN);
    // The stub starts empty, so both seed sections are created.
    expect(posts(api.calls).map((c) => (c.body as { slug: string }).slug)).toEqual(seedSections.map((s) => s.slug));
  });

  it("asks nothing on production under --check", async () => {
    const api = stub();
    const r = await go(["--to", "production", "--check"], { api });
    expect(r.code).toBe(0);
    expect(r.asked).toEqual([]);
    expect(posts(api.calls)).toEqual([]);
  });

  it("stops before any call on a wrong typed name, a bad target, a version address, or a missing token or headers", async () => {
    const cases: Array<{ argv: string[]; env?: NodeJS.ProcessEnv; typed?: string }> = [
      { argv: ["--to", "production"], typed: "yes" },
      { argv: [] },
      { argv: ["--to", "staging"] },
      { argv: ["--to", "preview"] },
      { argv: ["--to", "preview", "--preview-url", "https://0123abcd-dcc-web.example-sub.workers.dev"] },
      { argv: ["--to", "production", "--preview-url", PREVIEW_URL], typed: wrangler.production.name },
      { argv: preview, env: { EMDASH_TOKEN: PROD_TOKEN, EMDASH_HEADERS: HEADERS } },
      { argv: ["--to", "production"], env: { EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN, EMDASH_HEADERS: HEADERS }, typed: wrangler.production.name },
      { argv: preview, env: { EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN } },
    ];
    for (const c of cases) {
      const api = stub();
      const r = await go(c.argv, { api, env: c.env, typed: c.typed });
      expect(r.code, c.argv.join(" ")).not.toBe(0);
      expect(api.calls, c.argv.join(" ")).toEqual([]);
    }
  });

  it("never prints or logs a token or Access secret, even when the API error echoes one", async () => {
    const api = stub({ failPost: true });
    const r = await go(preview, { api });
    const fresh = listLogs().filter((f) => !logsBefore.has(f));
    expect(fresh.length).toBeGreaterThan(0);
    const logged = fresh.map((f) => readFileSync(join(opsLogDir, f), "utf-8")).join("\n");
    expect(r.out).toContain("boom");
    for (const text of [r.out, logged]) {
      for (const secret of [PREVIEW_TOKEN, PROD_TOKEN, HEADER_SECRET]) expect(text).not.toContain(secret);
    }
  });

  it("exits 1 after one POST attempt when the write fails, with no retry", async () => {
    const api = stub({ failPost: true });
    const r = await go(preview, { api });
    expect(r.code).toBe(1);
    expect(posts(api.calls)).toHaveLength(1);
  });
});
