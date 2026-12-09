import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stripJsonc } from "../../../scripts/lib/jsonc.ts";
import { FALLBACK_ORIGIN } from "../../../src/lib/site-origin.ts";
import { CONTACT_DESTINATION, CONTACT_SENDER } from "../../../worker/src/contact/email.ts";

describe("wrangler.jsonc", () => {
  const wranglerPath = fileURLToPath(new URL("../../../wrangler.jsonc", import.meta.url));
  const config = JSON.parse(stripJsonc(readFileSync(wranglerPath, "utf-8")));

  it("keeps the production workers.dev address off and turns preview addresses on (#82)", () => {
    expect(config.workers_dev).toBe(false);
    expect(config.preview_urls).toBe(true);
  });

  // No `env` block: previews are configured in `previews`.
  it("has no env block (#216)", () => {
    expect(config).not.toHaveProperty("env");
    expect(config.previews).toBeDefined();
    expect(config.previews).not.toHaveProperty("routes");
    expect(config.previews).not.toHaveProperty("triggers");
  });

  // `wrangler types` reads the top level and `env.*` only, so the Worker's types for the preview-only
  // variables are declared by hand in worker/src/preview-vars.d.ts; this keeps them in step with the config.
  it("declares every preview variable for the Worker's types (#216)", () => {
    const declared = readFileSync(fileURLToPath(new URL("../../../worker/src/preview-vars.d.ts", import.meta.url)), "utf-8");
    const vars = Object.entries(config.previews.vars as Record<string, string>);
    expect(vars.length).toBeGreaterThan(0);
    for (const [key, value] of vars) expect(declared, key).toContain(`${key}?: ${JSON.stringify(value)};`);
  });

  // W4: Wrangler 4.169.1 rejects `secrets` under `previews` (the secret lives in the Previews Base
  // config), so the block holds exactly these keys, and its CMS resources are copies apart from
  // production's.
  it("adds exactly the preview content database, media bucket and session store to previews (W4)", () => {
    const previews = config.previews;
    expect(Object.keys(previews).sort()).toEqual(["ai", "d1_databases", "images", "kv_namespaces", "r2_buckets", "send_email", "vars"]);
    expect(previews.d1_databases.map((d: { binding: string }) => d.binding).sort()).toEqual(["CONTENT_DB", "DB"]);
    const content = previews.d1_databases.find((d: { binding: string }) => d.binding === "CONTENT_DB");
    const prodContent = config.d1_databases.find((d: { binding: string }) => d.binding === "CONTENT_DB");
    expect(content.database_name).toBe(`${prodContent.database_name}-preview`);
    expect(content.database_id).not.toBe(prodContent.database_id);
    expect(content).not.toHaveProperty("migrations_dir");
    expect(previews.r2_buckets).toEqual([{ binding: "MEDIA", bucket_name: `${config.r2_buckets[0].bucket_name}-preview` }]);
    expect(previews.kv_namespaces).toHaveLength(1);
    expect(previews.kv_namespaces[0].binding).toBe("SESSION");
    expect(previews.kv_namespaces[0].id).not.toBe(config.kv_namespaces[0].id);
  });

  // W2
  it("binds the site database DB and the content database CONTENT_DB, MEDIA and SESSION at the top level (W2)", () => {
    expect(config.d1_databases.map((d: { binding: string }) => d.binding).sort()).toEqual(["CONTENT_DB", "DB"]);
    const content = config.d1_databases.find((d: { binding: string }) => d.binding === "CONTENT_DB");
    expect(content.database_name).toBe("dcc-web-content");
    // EmDash migrates its own tables in the content database; the repository's migrations are for DB only.
    expect(content).not.toHaveProperty("migrations_dir");
    expect(config.r2_buckets).toEqual([{ binding: "MEDIA", bucket_name: "dcc-web-media" }]);
    expect(config.kv_namespaces).toHaveLength(1);
    expect(config.kv_namespaces[0].binding).toBe("SESSION");
  });

  // W6: the real IDs from the hand-off.
  it("has real, distinct ids for the content database and the session store, in every scope (W6)", () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const hex32 = /^[0-9a-f]{32}$/i;
    const placeholder = (id: string) => /^0{28,}/.test(id.replaceAll("-", ""));
    const ids = [
      config.d1_databases.find((d: { binding: string }) => d.binding === "CONTENT_DB").database_id,
      config.previews.d1_databases.find((d: { binding: string }) => d.binding === "CONTENT_DB").database_id,
      config.kv_namespaces[0].id,
      config.previews.kv_namespaces[0].id,
    ] as string[];
    expect(ids[0]).toMatch(uuid);
    expect(ids[1]).toMatch(uuid);
    expect(ids[2]).toMatch(hex32);
    expect(ids[3]).toMatch(hex32);
    for (const id of ids) expect(placeholder(id), `${id} is a placeholder`).toBe(false);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // W7
  it("turns on nodejs_compat at the top level only (W7)", () => {
    expect(config.compatibility_flags).toContain("nodejs_compat");
    expect(config.previews).not.toHaveProperty("compatibility_flags");
  });

  // W9
  it("sets the production origin as EMDASH_SITE_URL at the top level only (W9)", () => {
    expect(config.vars?.EMDASH_SITE_URL).toBe(FALLBACK_ORIGIN);
    expect(config.previews.vars).not.toHaveProperty("EMDASH_SITE_URL");
  });

  // W11
  // Slice 8 adds the IMAGES binding on purpose (W3 above), so W11 no longer names it.
  it("has no worker loader, Durable Object or exports (W11)", () => {
    for (const key of ["worker_loaders", "durable_objects", "exports", "migrations"]) {
      expect(config, key).not.toHaveProperty(key);
      expect(config.previews, key).not.toHaveProperty(key);
    }
  });

  // F1
  it("ignores EmDash's local migration record and commits its generated types (F1)", () => {
    const gitignore = readFileSync(fileURLToPath(new URL("../../../.gitignore", import.meta.url)), "utf-8").split("\n");
    expect(gitignore).toContain(".emdash/migrations.json");
    expect(gitignore).not.toContain("emdash-env.d.ts");
  });

  it(
    "reads through wrangler's own config reader with the previews block present (#82)",
    async () => {
      const { unstable_readConfig } = await import("wrangler");
      const resolved = unstable_readConfig({ config: wranglerPath }) as unknown as Record<string, unknown>;
      expect(resolved.previews).toMatchObject({ vars: { SITE_ENVIRONMENT: "preview" } });
    },
    60_000,
  );

  it("never sets ALLOW_TURNSTILE_TESTING in production vars", () => {
    expect(config.vars ?? {}).not.toHaveProperty("ALLOW_TURNSTILE_TESTING");
  });

  // Slice 11 (PW1): the E2E server is the fixture build, so nothing generates a second Worker configuration.
  it("has no generated e2e Worker configuration and nothing that builds one (PW1)", () => {
    for (const file of ["scripts/e2e-wrangler-config.ts", "scripts/lib/e2e-wrangler-config.ts"]) {
      expect(existsSync(fileURLToPath(new URL(`../../../${file}`, import.meta.url))), file).toBe(false);
    }
    const playwright = readFileSync(fileURLToPath(new URL("../../../playwright.config.ts", import.meta.url)), "utf-8");
    expect(playwright).not.toContain("e2e-wrangler-config");
    expect(playwright).not.toContain("wrangler.e2e.json");
  });

  // Slice 9 (specs/055-pages-from-emdash, GW1, GW2, research R6) replaces slice 8's W1 and slice 10's PW1/PW2:
  // no public page is prerendered, so no built file can answer an address ahead of the Worker, and
  // `not_found_handling` goes: a request that matches no static file runs the Worker.
  it("has one Worker entry and no assets.not_found_handling (GW1)", () => {
    expect(config.main).toBe("./src/worker.ts");
    expect(config.assets).not.toHaveProperty("not_found_handling");
  });

  it("runs the Worker first for exactly /api/*, /_emdash/* and /_image (GW2)", () => {
    expect([...config.assets.run_worker_first].sort()).toEqual(["/_emdash/*", "/_image", "/api/*"]);
  });

  it("sets SITE_ENVIRONMENT to preview for every preview, and nowhere on production (GI1)", () => {
    expect(config.previews.vars?.SITE_ENVIRONMENT).toBe("preview");
    expect(config.vars ?? {}).not.toHaveProperty("SITE_ENVIRONMENT");
  });

  // GW1, GW2: `assets` is not inherited into an environment as a different value by accident, so no block may
  // override it: every deploy runs the Worker first for the same three paths and has no not_found_handling.
  it("no environment block overrides assets (GW1, GW2)", () => {
    expect(config.previews).not.toHaveProperty("assets");
  });

  // W3: the Images binding the image endpoint resizes with.
  it("binds IMAGES at the top level and under previews (W3)", () => {
    expect(config.images).toEqual({ binding: "IMAGES" });
    expect(config.previews.images).toEqual({ binding: "IMAGES" });
  });

  // The D1 assertions check shape and internal consistency, never live ids or names, so they hold
  // before and after the database swap commit (W01).
  it("binds DB in each environment, the preview named like production plus -preview", () => {
    const db = (block: { d1_databases: { binding: string }[] }) => block.d1_databases.filter((d) => d.binding === "DB");
    expect(db(config)).toHaveLength(1);
    expect(db(config)[0]).toMatchObject({ binding: "DB", migrations_dir: "migrations" });
    const production = (db(config)[0] as unknown as { database_name: string }).database_name;
    expect(typeof production).toBe("string");
    expect(production.length).toBeGreaterThan(0);
    const preview = db(config.previews);
    expect(preview).toHaveLength(1);
    expect(preview[0]).toMatchObject({ binding: "DB", migrations_dir: "migrations" });
    expect((preview[0] as unknown as { database_name: string }).database_name).toBe(`${production}-preview`);
    // Four: production's two and the previews block's two.
    expect(JSON.stringify(config).match(/"database_name"/g)).toHaveLength(4);
  });

  it("never makes the AI binding remote in either environment", () => {
    expect(config.ai).not.toHaveProperty("remote");
    expect(config.previews.ai ?? {}).not.toHaveProperty("remote");
  });

  it("has two different database ids, each a real UUID (no placeholder)", () => {
    // Don created both databases on 2026-09-29 (setup item contact-bindings); placeholders no longer pass.
    const isAllowed = (id: unknown) =>
      typeof id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) &&
      !/^0{8}-0{4}-0{4}-0{4}-0{12}$|^00000000-0000-0000-0000-00000000000[0-9]$/.test(id);
    const production = config.d1_databases.find((d: { binding: string }) => d.binding === "DB").database_id;
    const preview = config.previews.d1_databases.find((d: { binding: string }) => d.binding === "DB").database_id;
    expect(isAllowed(production)).toBe(true);
    expect(isAllowed(preview)).toBe(true);
    expect(production).not.toBe(preview);
  });

  it("applies migrations by the DB binding in the deploy scripts (W04)", () => {
    const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), "utf-8");
    const applied = (text: string) => [...text.matchAll(/"apply",\s*"([^"]+)"|migrations apply ([\w-]+)/g)].map((m) => m[1] ?? m[2]);
    expect(applied(read("scripts/deploy/production.ts"))).toEqual(["DB"]);
    expect(applied(read("scripts/deploy/preview.ts"))).toEqual(["dcc-web-preview"]);
    // Slice 11 (R11): Playwright's one server is the fixture build and applies no questions-database migration.
    expect(applied(read("playwright.config.ts"))).toEqual([]);
    expect(read("scripts/deploy/preview.ts")).toContain('"--config", "wrangler.preview-migrations.jsonc"');
  });

  it("the preview migrations config targets the preview database only (W1)", () => {
    const migrations = JSON.parse(
      stripJsonc(readFileSync(fileURLToPath(new URL("../../../wrangler.preview-migrations.jsonc", import.meta.url)), "utf-8")),
    );
    expect(Object.keys(migrations)).toEqual(["d1_databases"]);
    expect(migrations.d1_databases).toHaveLength(1);
    const previewDb = config.previews.d1_databases.find((d: { binding: string }) => d.binding === "DB");
    const entry = migrations.d1_databases[0];
    for (const key of ["database_name", "database_id", "migrations_dir"]) expect(entry[key], key).toBe(previewDb[key]);
    const top = config.d1_databases.map((d: { binding: string; database_name: string; database_id: string }) => d);
    expect(top.map((d: { database_id: string }) => d.database_id)).not.toContain(entry.database_id);
    expect(top.map((d: { database_name: string }) => d.database_name)).not.toContain(entry.database_name);
    expect(top.map((d: { binding: string }) => d.binding)).not.toContain(entry.binding);
  });

  // The cron list is present and empty, not omitted: an omitted list leaves the deployed cron in place.
  it("declares an empty top-level cron list (no retention job, feature 033)", () => {
    expect(config.triggers?.crons).toEqual([]);
  });

  it("binds exactly one send_email binding, CONTACT_EMAIL, locked to the fixed destination and sender", () => {
    for (const block of [config, config.previews]) {
      expect(block.send_email).toHaveLength(1);
      expect(block.send_email[0]).toEqual({
        name: "CONTACT_EMAIL",
        destination_address: CONTACT_DESTINATION,
        allowed_sender_addresses: [CONTACT_SENDER],
      });
      expect(block.send_email[0]).not.toHaveProperty("remote");
    }
    // The sender is on the separate sending domain drc.dev, never on doncoleman.ca or a subdomain of it.
    expect(CONTACT_SENDER).toBe("contact-form@drc.dev");
  });

  // W8: the CMS secrets belong to the production Worker only; a preview gets its secrets from the Previews Base config.
  it("requires the CMS secrets on production only (W8)", () => {
    expect([...config.secrets.required].sort()).toEqual(["CF_ACCESS_AUDIENCE", "EMDASH_ENCRYPTION_KEY", "TURNSTILE_SECRET_KEY"]);
    expect(config.previews).not.toHaveProperty("secrets");
  });

  it("marks only the preview environment with SITE_ENVIRONMENT", () => {
    expect(config.previews.vars?.SITE_ENVIRONMENT).toBe("preview");
    expect(config.vars ?? {}).not.toHaveProperty("SITE_ENVIRONMENT");
  });

  it("keeps no retired contact-storage name in configuration, workflows or the e2e environment (FR-009, FR-017a)", () => {
    const files = [
      "wrangler.jsonc",
      ".env.example",
      "tests/fixtures/worker/e2e.env",
      ...readdirSync(fileURLToPath(new URL("../../../.github/workflows/", import.meta.url))).map(
        (name) => `.github/workflows/${name}`,
      ),
    ];
    for (const file of files) {
      const text = readFileSync(fileURLToPath(new URL(`../../../${file}`, import.meta.url)), "utf-8");
      expect(text, file).not.toMatch(/CONTACT_READ_TOKEN|IP_HASH_SALT|RETENTION|\/api\/messages/);
    }
    expect(JSON.stringify(config)).not.toMatch(/"messages"|messages_/);
  });

  it("keeps invocation logs off", () => {
    expect(config.observability?.enabled).toBe(true);
    expect(config.observability?.logs?.invocation_logs).toBe(false);
  });

  it("serves production only on a Custom Domain for the site's own host (#156)", () => {
    expect(config.routes).toEqual([
      { pattern: new URL(FALLBACK_ORIGIN).hostname, custom_domain: true },
    ]);
  });

  it("never declares the bare domain in any environment (#156)", () => {
    const bare = new URL(FALLBACK_ORIGIN).hostname.replace(/^www\./, "");
    const scopes = [config, config.previews as { routes?: unknown[] }];
    for (const scope of scopes) {
      for (const route of scope.routes ?? []) {
        const pattern = typeof route === "string" ? route : (route as { pattern: string }).pattern;
        expect(pattern).not.toBe(bare);
      }
    }
  });

  it("holds no secret-looking vars", () => {
    const vars = {
      ...(config.vars ?? {}),
      ...(config.previews?.vars ?? {}),
    };
    for (const name of Object.keys(vars)) {
      expect(name).not.toMatch(/SECRET|TOKEN|SALT|KEY|PASSWORD/i);
    }
  });

});

// Importing these configs pulls in Astro, Vite or ESLint, which takes over 5 s when the machine is loaded.
const HEAVY_IMPORT_TIMEOUT = 60_000;

describe("astro.config.mjs", () => {
  // A1: sessions are on (the SESSION namespace backs EmDash's admin sessions).
  it("uses the Cloudflare adapter with server output and sessions on (A1)", async () => {
    const config = (await import("../../../astro.config.mjs")).default;
    expect(config.adapter?.name).toBe("@astrojs/cloudflare");
    expect(config.output).toBe("server");
    expect(config.session).not.toBe(false);
  }, HEAVY_IMPORT_TIMEOUT);
});

describe("vitest.config.ts", () => {
  it("includes unit and component tests", async () => {
    const configFn = (await import("../../../vitest.config.ts")).default;
    const resolved = await configFn({ command: "serve", mode: "test" });
    const projects = (resolved.test?.projects ?? []) as { test?: { include?: string[] } }[];
    const include = projects.flatMap((project) => project.test?.include ?? []);
    expect(include).toEqual(
      expect.arrayContaining(["tests/unit/**/*.test.ts", "tests/component/**/*.test.ts"]),
    );
  }, HEAVY_IMPORT_TIMEOUT);

  // The shell-script tests are a project of their own so CI can run them only when a path they read changed
  // (scripts/ci/changed-paths.ts, script_tests). `vitest run` still runs them.
  it("keeps the shell-script tests in their own scripts project, out of the unit project", async () => {
    const configFn = (await import("../../../vitest.config.ts")).default;
    const resolved = await configFn({ command: "serve", mode: "test" });
    const projects = (resolved.test?.projects ?? []) as { test?: { name?: string; include?: string[] } }[];
    const scripts = projects.find((project) => project.test?.name === "scripts")?.test;
    const unit = projects.find((project) => project.test?.name === "unit")?.test;
    expect(scripts?.include).toEqual(["tests/scripts/**/*.test.ts"]);
    expect((unit?.include ?? []).filter((glob) => glob.startsWith("tests/scripts"))).toEqual([]);
  }, HEAVY_IMPORT_TIMEOUT);

  // Each build project worker runs one Astro build at a time. With no cap, a local run started a
  // build on every core at once and ran the machine out of memory (specs/053-emdash-install
  // research.md R16). The cap times the measured peak of one fixture build must stay within 8 GB.
  it("caps the build project's workers so its builds fit in 8 GB, in a group of its own", async () => {
    const measuredBuildPeakMb = 3_400;
    const configFn = (await import("../../../vitest.config.ts")).default;
    const resolved = await configFn({ command: "serve", mode: "test" });
    const projects = (resolved.test?.projects ?? []) as {
      test?: { name?: string; maxWorkers?: unknown; sequence?: { groupOrder?: number } };
    }[];
    const build = projects.find((project) => project.test?.name === "build")?.test;
    const unit = projects.find((project) => project.test?.name === "unit")?.test;
    expect(typeof build?.maxWorkers).toBe("number");
    const cap = build!.maxWorkers as number;
    expect(cap).toBeGreaterThanOrEqual(1);
    expect(cap * measuredBuildPeakMb).toBeLessThanOrEqual(8_000);
    // Vitest refuses projects with different worker caps in one group.
    expect(build?.sequence?.groupOrder ?? 0).not.toBe(unit?.sequence?.groupOrder ?? 0);
  }, HEAVY_IMPORT_TIMEOUT);
});

interface TestPlaywrightProject {
  name: string;
  testMatch?: unknown;
  testIgnore?: unknown;
  dependencies?: string[];
  use?: { defaultBrowserType?: string };
}

interface TestPlaywrightConfig {
  retries: number;
  webServer: { command: string; url: string; env?: Record<string, string> }[];
  use?: { baseURL?: string };
  updateSnapshots?: string;
  projects: TestPlaywrightProject[];
}

describe("playwright.config.ts", () => {
  async function loadConfig(): Promise<TestPlaywrightConfig> {
    const config = (await import("../../../playwright.config.ts")).default;
    return config as unknown as TestPlaywrightConfig;
  }

  function matchesPattern(pattern: unknown, filePath: string): boolean {
    const patterns = Array.isArray(pattern) ? pattern : pattern ? [pattern] : [];
    return patterns.some((p) => (p instanceof RegExp ? p.test(filePath) : false));
  }

  const DEFAULT_TEST_MATCH = /.*\.(test|spec)\.(js|mjs|cjs|ts|mts|cts|jsx|tsx)$/;

  function projectMatches(project: { testMatch?: unknown; testIgnore?: unknown }, filePath: string): boolean {
    const matchesInclude = project.testMatch
      ? matchesPattern(project.testMatch, filePath)
      : DEFAULT_TEST_MATCH.test(filePath);
    if (!matchesInclude) return false;
    if (project.testIgnore && matchesPattern(project.testIgnore, filePath)) return false;
    return true;
  }

  // Slice 11 (FR-027, SC-011, PW1): the seeded fixture build is the one server, so there is one port and no
  // project carries an address of its own.
  it("starts one web server, the seeded build on 4321, ready on /writing/ (PW1)", async () => {
    const config = await loadConfig();
    expect(config.webServer).toHaveLength(1);
    expect(config.webServer[0]!.url).toBe("http://localhost:4321/writing/");
    expect(config.webServer[0]!.command).toContain("--port 4321");
  });

  it("sets the base address to http://localhost:4321 and gives no project another one (PW1)", async () => {
    const config = await loadConfig();
    expect(config.use?.baseURL).toBe("http://localhost:4321");
    for (const project of config.projects) {
      const own = (project as { use?: { baseURL?: string } }).use?.baseURL;
      expect(own === undefined || own === "http://localhost:4321", `${project.name} baseURL ${own}`).toBe(true);
    }
  });

  it("has retries: 0", async () => {
    const config = await loadConfig();
    expect(config.retries).toBe(0);
  });

  it("never auto-updates snapshots (a missing snapshot fails)", async () => {
    const config = await loadConfig();
    expect(config.updateSnapshots).toBe("none");
  });

  // `astro preview` under the adapter sends every response uncompressed, so the budget project's
  // total-transfer check measured the fixture pages at four times what production sends. Wrangler
  // serves the fixture build the way the real site's test server does, compressed (#217).
  it("serves the fixture site with wrangler dev on the fixture build's generated config (#217)", async () => {
    const config = await loadConfig();
    const fixture = config.webServer.find((server) => /:4321(\/|$)/.test(server.url));
    expect(fixture, "a fixture-site server on port 4321").toBeDefined();
    expect(fixture!.command).toContain("pnpm run build:fixtures && pnpm exec wrangler dev");
    expect(fixture!.command).toContain("wrangler dev --config .cache/fixture-site/dist/server/wrangler.json");
    expect(fixture!.command).toContain("--port 4321");
    expect(fixture!.command).not.toContain("astro preview");
  });

  // Slice 6 (#219): the fixture D1 and R2 start empty on every run and are seeded through EmDash's
  // setup call by the fixture-seed project.
  it("starts the fixture server on fresh persisted state, after the build, with the env file (#219, W6)", async () => {
    const config = await loadConfig();
    const fixture = config.webServer.find((server) => /:4321(\/|$)/.test(server.url))!;
    const command = fixture.command;
    expect(command).toMatch(/^rm -rf \.cache\/fixture-state && pnpm run build:fixtures && /);
    expect(command).toContain("--persist-to .cache/fixture-state");
    expect(command).toContain("--env-file tests/fixtures/worker/e2e.env");
    expect(command.indexOf("rm -rf .cache/fixture-state")).toBeLessThan(command.indexOf("wrangler dev"));
  });

  it("seeds the fixture server first: every project but fixture-seed depends on it (#219, W6)", async () => {
    const config = await loadConfig();
    const setup = config.projects.find((p) => p.name === "fixture-seed");
    expect(setup, "a fixture-seed project").toBeDefined();
    expect(setup!.testMatch).toEqual(/fixture-seed\.setup\.ts$/);
    expect(setup!.dependencies ?? []).toEqual([]);
    const others = config.projects.filter((p) => p.name !== "fixture-seed");
    expect(others.length).toBeGreaterThan(0);
    for (const project of others) {
      expect(project.dependencies, project.name).toContain("fixture-seed");
    }
  });

  it("matches the setup file in no other project, and the file exists (#219, W6)", async () => {
    const config = await loadConfig();
    expect(readdirSync(fileURLToPath(new URL("../../../tests/e2e/", import.meta.url)))).toContain("fixture-seed.setup.ts");
    const matching = config.projects.filter((p) => projectMatches(p, "fixture-seed.setup.ts"));
    expect(matching.map((p) => p.name)).toEqual(["fixture-seed"]);
  });

  it("posts the seed to the fixture server's setup route and checks the blocks page (#219, W6)", () => {
    const text = readFileSync(fileURLToPath(new URL("../../e2e/fixture-seed.setup.ts", import.meta.url)), "utf-8");
    expect(text).toContain("http://localhost:4321/_emdash/api/setup");
    expect(text).toContain("includeContent: true");
    expect(text).toContain("seedComplete");
    expect(text).toContain("/built-in-blocks/");
    expect(text).toContain("409");
  });

  it("matches every existing tests/e2e/*.spec.ts file to exactly one project (FR-030a)", async () => {
    const config = await loadConfig();
    const e2eDir = fileURLToPath(new URL("../../../tests/e2e/", import.meta.url));
    const files = readdirSync(e2eDir).filter((f) => f.endsWith(".spec.ts"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const matching = config.projects.filter((p) => projectMatches(p, file));
      expect(
        matching.map((p) => p.name),
        `${file} should be matched by exactly one project`,
      ).toHaveLength(1);
    }
  });
});

describe("package.json scripts", () => {
  const packageJsonPath = fileURLToPath(new URL("../../../package.json", import.meta.url));
  const pkg = JSON.parse(readFileSync(packageJsonPath, "utf-8"));

  it("keeps verify as the exact gate sequence (contracts/verify-gate.md)", () => {
    expect(pkg.scripts.verify).toBe(
      "pnpm run lint:secrets && pnpm run lint && pnpm run typecheck && pnpm run test && pnpm run build && pnpm run test:e2e",
    );
  });

  it("runs every verify:quick member as a defined script that verify also runs", () => {
    const runs = (script: string): string[] => [...script.matchAll(/pnpm run (\S+)/g)].map((m) => m[1] as string);
    const members = runs(pkg.scripts["verify:quick"]);
    expect(members.length).toBeGreaterThan(0);
    const verifyMembers = runs(pkg.scripts.verify);
    const testMembers = runs(pkg.scripts.test);
    for (const name of members) {
      expect(pkg.scripts[name], `${name} is a defined script`).toBeTypeOf("string");
      // verify runs a member directly, or through test (vitest run covers test:unit).
      const direct = verifyMembers.includes(name);
      const viaTest =
        verifyMembers.includes("test") && (testMembers.includes(name) || name === "test:unit" || name === "test:scripts");
      expect(direct || viaTest, `${name} is run by verify`).toBe(true);
    }
  });

  it("runs test:e2e with no --project filter, so every Playwright project runs", () => {
    expect(pkg.scripts["test:e2e"]).toMatch(/^playwright test/);
    expect(pkg.scripts["test:e2e"]).not.toMatch(/--project/);
  });

  it("keeps test:a11y as a documented manual command", () => {
    expect(pkg.scripts["test:a11y"]).toBeTypeOf("string");
  });

  const projectFlags = (script: string): string[] =>
    [...script.matchAll(/--project[= ](\S+)/g)].map((m) => m[1] as string);

  it("covers every Vitest project from test:unit, test:scripts and test:build", async () => {
    const source = readFileSync(fileURLToPath(new URL("../../../vitest.config.ts", import.meta.url)), "utf-8");
    const declared = [...source.matchAll(/\bname:\s*"([^"]+)"/g)].map((m) => m[1]).sort();
    const scripted = [
      ...projectFlags(pkg.scripts["test:unit"]),
      ...projectFlags(pkg.scripts["test:scripts"]),
      ...projectFlags(pkg.scripts["test:build"]),
    ].sort();
    expect(declared.length).toBeGreaterThan(0);
    expect(scripted).toEqual(declared);
  });

  it("runs the shell-script tests through test:scripts, in the scripts project only", () => {
    expect(pkg.scripts["test:scripts"]).toBe("vitest run --project scripts");
  });

  it("declares exactly the four Playwright projects", async () => {
    const config = (await import("../../../playwright.config.ts")).default as unknown as {
      projects: { name: string }[];
    };
    expect(config.projects.map((p) => p.name).sort()).toEqual(["a11y", "budget", "e2e", "fixture-seed"]);
  });

  it("runs the budget project alone, at one worker, after e2e and a11y", async () => {
    vi.stubEnv("E2E_SPLIT", "");
    vi.resetModules();
    const config = (await import("../../../playwright.config.ts")).default as unknown as {
      projects: { name: string; workers?: number; dependencies?: string[] }[];
    };
    const budget = config.projects.find((p) => p.name === "budget");
    expect(budget?.workers).toBe(1);
    expect([...(budget?.dependencies ?? [])].sort()).toEqual(["a11y", "e2e", "fixture-seed"]);
    expect(config.projects.filter((p) => p.dependencies?.includes("budget"))).toEqual([]);
    expect(pkg.scripts["test:e2e:parallel"]).toBeUndefined();
    expect(pkg.scripts["test:budget"]).toBeUndefined();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("in CI's split, budget waits for a11y only, and the two legs cover every project", async () => {
    vi.stubEnv("E2E_SPLIT", "1");
    vi.resetModules();
    try {
      const config = (await import("../../../playwright.config.ts")).default as unknown as {
        projects: { name: string; workers?: number; dependencies?: string[] }[];
      };
      const byName = new Map(config.projects.map((p) => [p.name, p]));
      const budget = byName.get("budget");
      expect(budget?.workers).toBe(1);
      expect([...(budget?.dependencies ?? [])].sort()).toEqual(["a11y", "fixture-seed"]);
      expect(config.projects.filter((p) => p.dependencies?.includes("budget"))).toEqual([]);
      const closure = (name: string, seen = new Set<string>()): Set<string> => {
        if (seen.has(name)) return seen;
        seen.add(name);
        for (const dep of byName.get(name)?.dependencies ?? []) closure(dep, seen);
        return seen;
      };
      expect([...closure("e2e")].sort()).toEqual(["e2e", "fixture-seed"]);
      expect([...closure("budget")].sort()).toEqual(["a11y", "budget", "fixture-seed"]);
      const union = new Set([...closure("e2e"), ...closure("budget")]);
      expect([...union].sort()).toEqual(config.projects.map((p) => p.name).sort());
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

});

describe(".env.example", () => {
  const envExamplePath = fileURLToPath(new URL("../../../.env.example", import.meta.url));
  const contents = readFileSync(envExamplePath, "utf-8");
  const lines = contents
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  it("contains only comment lines and NAME= lines with empty values", () => {
    for (const line of lines) {
      expect(line.startsWith("#") || /^[A-Z0-9_]+=$/.test(line)).toBe(true);
    }
  });

});

describe("worker workspace and tooling wiring (007 contact form)", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const read = (path: string) => readFileSync(`${root}${path}`, "utf-8");
  const pkg = JSON.parse(read("package.json")) as {
    scripts: Record<string, string>;
    devDependencies: Record<string, string>;
  };

  it("gives worker a strict tsconfig", () => {
    const workerTsconfig = JSON.parse(stripJsonc(read("worker/tsconfig.json")));
    expect(workerTsconfig.compilerOptions.strict).toBe(true);
  });

  it("covers worker/** in ESLint with no-floating-promises on", async () => {
    const configs = (await import("../../../eslint.config.js")).default as unknown as {
      files?: string[];
      rules?: Record<string, unknown>;
      languageOptions?: { parserOptions?: Record<string, unknown> };
    }[];
    const entry = configs.find(
      (c) =>
        c.files?.some((f) => f.startsWith("worker/")) &&
        c.rules?.["@typescript-eslint/no-floating-promises"],
    );
    expect(entry).toBeDefined();
    expect(entry?.rules?.["@typescript-eslint/no-floating-promises"]).toBe("error");
    expect(entry?.languageOptions?.parserOptions?.projectService).toBeTruthy();
  }, HEAVY_IMPORT_TIMEOUT);

  it("keeps ESLint out of Claude Code worktrees", async () => {
    const configs = (await import("../../../eslint.config.js")).default as unknown as {
      ignores?: string[];
    }[];
    expect(configs.some((c) => c.ignores?.includes(".claude/worktrees/**"))).toBe(true);
  }, HEAVY_IMPORT_TIMEOUT);

  it("typechecks the worker and checks its generated types", () => {
    expect(pkg.scripts.typecheck).toContain("tsc -p worker");
    expect(pkg.scripts.typecheck).toMatch(/wrangler types .*--check/);
    expect(pkg.scripts["types:worker"]).toBeTypeOf("string");
  });
});

describe("contact Worker files", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));

  // 0003 is the one deliberate destructive migration: it drops the retired messages table (feature 033, FR-009).
  it("has only additive migrations, apart from the one that drops messages (no DELETE or RENAME)", () => {
    const dir = `${root}migrations/`;
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const sql = readFileSync(`${dir}${file}`, "utf-8");
      const checked = file === "0003_drop_messages.sql" ? sql.replace(/^DROP TABLE IF EXISTS messages;$/m, "") : sql;
      expect(checked, file).not.toMatch(/\b(DROP|DELETE|RENAME)\b/i);
    }
  });

  it("ignores .cache/ in git", () => {
    const gitignore = readFileSync(`${root}.gitignore`, "utf-8").split("\n");
    expect(gitignore).toContain(".cache/");
  });

  it("provides the e2e env file with public test values only", () => {
    const text = readFileSync(`${root}tests/fixtures/worker/e2e.env`, "utf-8");
    expect(text).toContain("TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA");
    expect(text).not.toContain("ALLOW_TURNSTILE_TESTING");
    // F2: test-only CMS values. The key is `emdash_enc_v1_` and 43 `A`s, canonical for 32 zero bytes.
    expect(text).toMatch(/^EMDASH_ENCRYPTION_KEY=emdash_enc_v1_A{43}$/m);
    expect(text).toMatch(/^CF_ACCESS_AUDIENCE=[A-Za-z0-9._-]+$/m);
  });
});

describe("package.json", () => {
  const read = (file: string) =>
    readFileSync(fileURLToPath(new URL(`../../../${file}`, import.meta.url)), "utf-8");
  const pkg = JSON.parse(read("package.json")) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
    pnpm?: { minimumReleaseAgeExclude?: string[] };
  };

  it("EmDash is a dependency", () => {
    expect(pkg.dependencies).toHaveProperty("emdash");
    expect(pkg.dependencies).toHaveProperty("@emdash-cms/cloudflare");
  });

  it("pins every dependency and dev dependency to an exact version", () => {
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const [name, version] of Object.entries(all)) {
      expect(version, name).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
    }
  });

  it("never excludes EmDash, React or their types from the release-age rule (F3)", () => {
    const entries = [
      ...(pkg.pnpm?.minimumReleaseAgeExclude ?? []),
      ...[...read("pnpm-workspace.yaml").matchAll(/^\s*-\s*['"]?([^'"\s#]+)/gm)]
        .map((m) => m[1])
        .filter(() => /minimumReleaseAgeExclude:/.test(read("pnpm-workspace.yaml"))),
    ];
    const banned = /^(emdash|@emdash-cms\/.*|react|react-dom|@astrojs\/react|@types\/react.*)(@.*)?$/;
    for (const entry of entries) expect(entry).not.toMatch(banned);
    expect(read("pnpm-workspace.yaml")).not.toMatch(/^\s*minimumReleaseAgeExclude:[\s\S]*?(emdash|react)/m);
  });
});
