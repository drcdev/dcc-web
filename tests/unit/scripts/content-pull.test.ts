import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  clearSeedRelationsSql,
  dropStatements,
  helpText,
  parsePullArgs,
  planSteps,
  redact,
  resolveTargets,
  type Targets,
} from "../../../scripts/lib/content-pull.ts";
import { stripJsonc } from "../../../scripts/lib/jsonc.ts";

const PREVIEW_URL = "https://abc123-dcc-web.example-sub.workers.dev";

const config = {
  vars: { EMDASH_SITE_URL: "https://prod.example" },
  d1_databases: [
    { binding: "DB", database_name: "app-db", database_id: "id-app" },
    { binding: "CONTENT_DB", database_name: "content-db", database_id: "id-prod" },
  ],
  previews: {
    d1_databases: [
      { binding: "DB", database_name: "app-db-preview", database_id: "id-app-prev" },
      { binding: "CONTENT_DB", database_name: "content-db-preview", database_id: "id-prev" },
    ],
  },
};

const targets: Targets = resolveTargets(config);

describe("parsePullArgs", () => {
  it("requires --to", () => {
    expect(() => parsePullArgs([])).toThrow(/--to/);
  });

  it("accepts local and preview and nothing else", () => {
    expect(parsePullArgs(["--to", "local"]).to).toBe("local");
    expect(parsePullArgs(["--to", "preview", "--preview-url", PREVIEW_URL]).to).toBe("preview");
    for (const bad of ["production", "content-db", "id-prod", "prod", ""]) {
      expect(() => parsePullArgs(["--to", bad])).toThrow(/local|preview/);
    }
  });

  it("requires a preview alias URL for the preview target", () => {
    expect(() => parsePullArgs(["--to", "preview"])).toThrow(/--preview-url/);
    for (const bad of [
      "http://abc-dcc-web.sub.workers.dev",
      "https://www.doncoleman.ca",
      "https://abc.sub.workers.dev",
      "https://abc-dcc-web.sub.workers.dev.evil.example",
    ]) {
      expect(() => parsePullArgs(["--to", "preview", "--preview-url", bad])).toThrow(/preview/i);
    }
    expect(() => parsePullArgs(["--to", "local", "--preview-url", PREVIEW_URL])).toThrow(/--preview-url/);
  });

  it("refuses a production version address (<8 hex>-dcc-web), which runs with production's bindings", () => {
    for (const bad of [
      "https://0a1b2c3d-dcc-web.drc-dev.workers.dev",
      "https://deadbeef-dcc-web.drc-dev.workers.dev/",
    ]) {
      expect(() => parsePullArgs(["--to", "preview", "--preview-url", bad])).toThrow(/version address/);
    }
    // nine or seven hex characters, and a longer alias, are branch aliases
    for (const ok of [
      "https://0a1b2c3d4-dcc-web.drc-dev.workers.dev",
      "https://0a1b2c3-dcc-web.drc-dev.workers.dev",
      "https://br-0a1b2c3d-dcc-web.drc-dev.workers.dev",
    ]) {
      expect(parsePullArgs(["--to", "preview", "--preview-url", ok]).to).toBe("preview");
    }
  });

  it("takes a loopback --local-url for a dev server on another port, and nothing else", () => {
    expect(parsePullArgs(["--to", "local"]).localUrl).toBe("http://localhost:4321");
    expect(parsePullArgs(["--to", "local", "--local-url", "http://localhost:4330/"]).localUrl).toBe(
      "http://localhost:4330",
    );
    for (const bad of ["https://www.doncoleman.ca", "http://prod.example:4330", "http://localhost.evil.example"]) {
      expect(() => parsePullArgs(["--to", "local", "--local-url", bad])).toThrow(/loopback|--local-url/);
    }
    expect(() =>
      parsePullArgs(["--to", "preview", "--preview-url", PREVIEW_URL, "--local-url", "http://localhost:4330"]),
    ).toThrow(/--local-url/);
  });

  it("points the local import at --local-url", () => {
    const steps = planSteps(parsePullArgs(["--to", "local", "--local-url", "http://localhost:4330"]), targets);
    expect(steps.at(-1)!.args).toContain("http://localhost:4330");
    expect(steps.at(-1)!.args).not.toContain("http://localhost:4321");
  });

  it("reads the other flags and rejects unknown ones", () => {
    const o = parsePullArgs(["--to", "local", "--reset", "--package", "x.emdash", "--dry-run"]);
    expect(o).toMatchObject({ to: "local", reset: true, package: "x.emdash", dryRun: true, help: false });
    expect(parsePullArgs(["--help"]).help).toBe(true);
    expect(() => parsePullArgs(["--to", "local", "--nope"])).toThrow();
  });
});

describe("resolveTargets", () => {
  it("reads the production URL and both CONTENT_DB entries", () => {
    expect(targets).toEqual({
      productionUrl: "https://prod.example",
      production: { name: "content-db", id: "id-prod" },
      preview: { name: "content-db-preview", id: "id-prev" },
    });
  });

  it("throws when the preview database is production's, by name or by id", () => {
    const same = (patch: object) => ({
      ...config,
      previews: { d1_databases: [{ binding: "CONTENT_DB", ...patch }] },
    });
    expect(() => resolveTargets(same({ database_name: "content-db", database_id: "x" }))).toThrow(/production/);
    expect(() => resolveTargets(same({ database_name: "other", database_id: "id-prod" }))).toThrow(/production/);
  });

  it("throws when a CONTENT_DB entry or the URL is missing", () => {
    expect(() => resolveTargets({ ...config, previews: {} })).toThrow(/preview/);
    expect(() => resolveTargets({ ...config, vars: {} })).toThrow(/EMDASH_SITE_URL/);
  });

  it("works on the real wrangler.jsonc and finds distinct databases", () => {
    const path = fileURLToPath(new URL("../../../wrangler.jsonc", import.meta.url));
    const real = resolveTargets(JSON.parse(stripJsonc(readFileSync(path, "utf-8"))));
    expect(real.production.name).not.toBe(real.preview.name);
    expect(real.production.id).not.toBe(real.preview.id);
    expect(real.productionUrl).toMatch(/^https:\/\//);
  });
});

describe("planSteps", () => {
  const plan = (argv: string[]) => planSteps(parsePullArgs(argv), targets, { stamp: "T1" });
  const all = (steps: ReturnType<typeof plan>) => steps.map((s) => [s.tool, ...s.args].join(" "));

  it("exports from production, analyzes, then confirms the import into local", () => {
    const steps = plan(["--to", "local"]);
    expect(steps.map((s) => s.id)).toEqual(["export", "analyze", "confirm-import"]);
    expect(all(steps)[0]).toContain("site export");
    expect(all(steps)[0]).toContain("https://prod.example");
    expect(all(steps)[0]).toContain(".cache/content-pull/T1.emdash");
    expect(all(steps)[1]).toContain("--analyze");
    expect(all(steps)[2]).toContain("--confirm");
    expect(steps[0]!.writes).toBe(false);
  });

  it("skips the export for --package and uses that file", () => {
    const steps = plan(["--to", "local", "--package", "mine.emdash"]);
    expect(steps.map((s) => s.id)).toEqual(["analyze", "confirm-import"]);
    expect(all(steps).join(" ")).toContain("mine.emdash");
  });

  it("targets the preview URL for the preview import", () => {
    const steps = plan(["--to", "preview", "--preview-url", PREVIEW_URL]);
    expect(all(steps)[1]).toContain(PREVIEW_URL);
    expect(all(steps).join(" ")).not.toContain("content-db --remote");
  });

  it("local reset moves the state aside before the import", () => {
    const steps = plan(["--to", "local", "--reset"]);
    expect(steps.map((s) => s.id)).toEqual(["export", "move-state"]);
    expect(steps[1]).toMatchObject({ tool: "fs", writes: true });
    expect(steps[1]!.args.join(" ")).toContain(".wrangler/state");
  });

  it("preview reset records the bookmark before it drops, and only touches the preview database", () => {
    const steps = plan(["--to", "preview", "--preview-url", PREVIEW_URL, "--reset"]);
    const ids = steps.map((s) => s.id);
    expect(ids).toEqual(["export", "bookmark", "list-tables", "drop"]);
    expect(ids.indexOf("bookmark")).toBeLessThan(ids.indexOf("drop"));
    expect(steps[1]!.writes).toBe(false);
    expect(steps[2]!.writes).toBe(false);
    expect(steps[3]!.writes).toBe(true);
    for (const s of steps.filter((x) => x.tool === "wrangler")) {
      expect(s.args).toContain("content-db-preview");
    }
  });

  // EmDash counts relation definitions as content, and setup's seed creates them, so a freshly set-up
  // target refuses a package until the seed's own relations are cleared (found in the W3 local proof).
  describe("with the seed's relations", () => {
    const seed = { relations: ["rel_a", "rel_b"], collections: ["alpha", "beta"] };
    const withSeed = (argv: string[]) => planSteps(parsePullArgs(argv), targets, { stamp: "T1", seed });

    it("clears them in the local database just before analyze", () => {
      const steps = withSeed(["--to", "local", "--package", "p.emdash"]);
      expect(steps.map((s) => s.id)).toEqual(["clear-seed-relations", "analyze", "confirm-import"]);
      const clear = steps[0]!;
      expect(clear).toMatchObject({ tool: "wrangler", writes: true });
      expect(clear.args.slice(0, 3)).toEqual(["d1", "execute", "CONTENT_DB"]);
      expect(clear.args).toContain("--local");
      expect(clear.args).not.toContain("--remote");
    });

    it("clears them in the preview database for a preview target, never production's", () => {
      const clear = withSeed(["--to", "preview", "--preview-url", PREVIEW_URL, "--package", "p"])[0]!;
      expect(clear.id).toBe("clear-seed-relations");
      expect(clear.args.slice(0, 3)).toEqual(["d1", "execute", "content-db-preview"]);
      expect(clear.args).toContain("--remote");
      expect(clear.args.join(" ")).not.toMatch(/\bcontent-db\b(?!-preview)/);
      expect(clear.args).toContain("--env-file");
    });

    it("deletes only the seed's relation slugs, and only while the site holds no content", () => {
      const sql = clearSeedRelationsSql(seed);
      expect(sql).toMatch(/^DELETE FROM _emdash_relations WHERE slug IN \('rel_a', 'rel_b'\)/);
      for (const c of ["alpha", "beta"]) expect(sql).toContain(`NOT EXISTS (SELECT 1 FROM "ec_${c}")`);
      expect(sql).toContain("NOT EXISTS (SELECT 1 FROM _emdash_content_references)");
      expect(() => clearSeedRelationsSql({ relations: ["x'; DROP TABLE y;--"], collections: [] })).toThrow();
      expect(() => clearSeedRelationsSql({ relations: ["ok"], collections: ["bad name"] })).toThrow();
    });

    it("adds nothing when the seed names no relation", () => {
      const steps = planSteps(parsePullArgs(["--to", "local"]), targets, { stamp: "T1", seed: { relations: [], collections: [] } });
      expect(steps.map((s) => s.id)).toEqual(["export", "analyze", "confirm-import"]);
    });
  });

  it("every Wrangler call carries --env-file /dev/null", () => {
    const steps = plan(["--to", "preview", "--preview-url", PREVIEW_URL, "--reset"]);
    const wrangler = steps.filter((s) => s.tool === "wrangler");
    expect(wrangler.length).toBeGreaterThan(0);
    for (const s of wrangler) {
      const i = s.args.indexOf("--env-file");
      expect(i).toBeGreaterThan(-1);
      expect(s.args[i + 1]).toBe("/dev/null");
    }
  });

  it("never names production's database, a secret-set or deploy command, or a write to production", () => {
    for (const argv of [
      ["--to", "local"],
      ["--to", "local", "--reset"],
      ["--to", "preview", "--preview-url", PREVIEW_URL],
      ["--to", "preview", "--preview-url", PREVIEW_URL, "--reset"],
    ]) {
      const text = all(plan(argv)).join("\n");
      expect(text).not.toMatch(/versions (secret|deploy)/);
      expect(text).not.toMatch(/\bcontent-db\b(?!-preview)/);
      expect(text).not.toContain("id-prod");
      for (const s of plan(argv).filter((x) => x.writes)) {
        expect(s.args.join(" ")).not.toContain("https://prod.example");
        expect(s.touches).not.toMatch(/production/i);
      }
    }
  });

  it("puts no token or header value on any argument", () => {
    const text = all(plan(["--to", "preview", "--preview-url", PREVIEW_URL, "--reset"])).join("\n");
    expect(text).not.toMatch(/--token|-t |--header|-H /);
  });
});

describe("dropStatements", () => {
  const rows = [
    { type: "table", name: "alpha" },
    { type: "table", name: "beta" },
    { type: "table", name: "sqlite_sequence" },
    { type: "table", name: "_cf_KV" },
    { type: "table", name: "gamma_fts", sql: "CREATE VIRTUAL TABLE gamma_fts USING fts5(a)" },
    { type: "table", name: "gamma_fts_data", sql: "CREATE TABLE 'gamma_fts_data'(id INTEGER PRIMARY KEY, block BLOB)" },
    { type: "table", name: "gamma_fts_idx", sql: "CREATE TABLE 'gamma_fts_idx'(segid, term, pgno)" },
    { type: "index", name: "idx_alpha" },
    { type: "view", name: "v_one" },
    { type: "trigger", name: "trg_one" },
    { type: "table", name: 'odd"name' },
  ];
  const out = dropStatements(rows);

  it("starts with the deferred-foreign-keys pragma", () => {
    expect(out[0]).toBe("PRAGMA defer_foreign_keys = on;");
  });

  it("drops every trigger, view and table, leaving out sqlite_*, _cf_* and indexes", () => {
    const text = out.join("\n");
    for (const name of ["alpha", "beta", "gamma_fts", "v_one", "trg_one"]) expect(text).toContain(`"${name}"`);
    expect(text).toContain('"odd""name"');
    expect(text).not.toContain("sqlite_sequence");
    expect(text).not.toContain("_cf_KV");
    expect(text).not.toContain("idx_alpha");
  });

  it("leaves out the shadow tables of a virtual table", () => {
    const text = out.join("\n");
    expect(text).not.toContain("gamma_fts_data");
    expect(text).not.toContain("gamma_fts_idx");
  });

  it("drops triggers first, then views, then tables", () => {
    const at = (needle: string) => out.findIndex((s) => s.includes(needle));
    expect(at("DROP TRIGGER")).toBeLessThan(at("DROP VIEW"));
    expect(at("DROP VIEW")).toBeLessThan(at("DROP TABLE"));
  });

  // SQLite checks a child's foreign key against its parent when the child is dropped, so a parent
  // dropped first makes the child's DROP fail ("no such table: main.users", found in the W3 local proof).
  it("drops a table that references another before the one it references", () => {
    const fk = [
      { type: "table", name: "parent_a", sql: 'CREATE TABLE "parent_a" (id text primary key)' },
      { type: "table", name: "mid", sql: 'CREATE TABLE "mid" (id text, p text references "parent_a" ("id") on delete cascade)' },
      { type: "table", name: "leaf", sql: "CREATE TABLE leaf (m text, FOREIGN KEY (m) REFERENCES `mid`(id))" },
      { type: "table", name: "selfish", sql: "CREATE TABLE selfish (id, up REFERENCES selfish(id))" },
      { type: "table", name: "cyc_x", sql: "CREATE TABLE cyc_x (y REFERENCES cyc_y(id))" },
      { type: "table", name: "cyc_y", sql: "CREATE TABLE cyc_y (x REFERENCES cyc_x(id))" },
    ];
    const drops = dropStatements(fk).filter((s) => s.startsWith("DROP TABLE"));
    const at = (n: string) => drops.findIndex((s) => s === `DROP TABLE IF EXISTS "${n}";`);
    expect(at("leaf")).toBeLessThan(at("mid"));
    expect(at("mid")).toBeLessThan(at("parent_a"));
    expect(drops).toHaveLength(6);
  });

  it("is only a pragma for an empty listing", () => {
    expect(dropStatements([])).toEqual(["PRAGMA defer_foreign_keys = on;"]);
  });
});

describe("redact", () => {
  it("replaces every occurrence of every secret, ignoring empty and missing ones", () => {
    const out = redact("a SECRET1 b SECRET1 c tok2", ["SECRET1", "tok2", "", undefined]);
    expect(out).toBe("a [redacted] b [redacted] c [redacted]");
  });

  it("handles a secret that contains another", () => {
    expect(redact("abcdef", ["abc", "abcdef"])).toBe("[redacted]");
  });

  it("leaves text without secrets alone", () => {
    expect(redact("plain", ["zzz"])).toBe("plain");
  });
});

describe("helpText", () => {
  it("says who runs it, both targets, the flags, the variables and the preview warning", () => {
    for (const needle of [
      "Don",
      "local",
      "preview",
      "--reset",
      "--package",
      "--dry-run",
      "--preview-url",
      "EMDASH_TOKEN",
      "EMDASH_HEADERS",
      "EMDASH_PREVIEW_TOKEN",
    ]) {
      expect(helpText).toContain(needle);
    }
    expect(helpText).toMatch(/never a version address/i);
    expect(helpText).toMatch(/production's Admin token/);
    expect(helpText).not.toMatch(/needs no token/);
    expect(helpText).toMatch(/wipes/i);
  });
});
