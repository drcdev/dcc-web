import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { unstable_readConfig } from "wrangler";
import { defineConfig } from "vitest/config";

const root = path.join(import.meta.dirname, "..");
const configPath = path.join(root, "wrangler.jsonc");

type Named = { binding: string; database_name?: string };

/** The resolved config (top level only): previews are one Worker's isolated resources, not an `env` block. */
const config = unstable_readConfig({ config: configPath }) as ReturnType<typeof unstable_readConfig> & {
  previews?: { vars?: Record<string, string>; d1_databases?: Named[] };
};

/** database_name of the `DB` binding in a list of D1 bindings. */
function dbName(list: Named[] | undefined, where: string) {
  const name = list?.find((d) => d.binding === "DB")?.database_name;
  if (!name) throw new Error(`No DB binding in the ${where} config`);
  return name;
}

const productionDatabase = dbName(config.d1_databases, "production");
const previewDatabase = dbName(config.previews?.d1_databases, "previews");
// Every `previews.vars` entry, read from the config so the project cannot drift from what previews get.
const previewVars = config.previews?.vars ?? {};

// Own config so Vitest does not walk up to the repository's Vitest 5 config.
export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(root, "migrations"));

  function project(name: "production" | "preview", include: string[]) {
    return {
      plugins: [
        cloudflareTest({
          // No Cloudflare account access in tests: the `ai` binding is never reached (tests inject fakes).
          remoteBindings: false,
          // The tests run the API router directly: the site entry (wrangler.jsonc `main`) needs the
          // Astro build, which a Worker test does not have.
          main: "./src/index.ts",
          // Both projects load the top-level config; `preview` adds the `previews` variables on top.
          wrangler: { configPath: "../wrangler.jsonc" },
          miniflare: {
            bindings: {
              ...(name === "preview" ? previewVars : {}),
              TEST_MIGRATIONS: migrations,
              TURNSTILE_SECRET_KEY: "test-turnstile-secret",
              EXPECTED_ENVIRONMENT: name,
              EXPECTED_DATABASE_NAME: name === "preview" ? previewDatabase : productionDatabase,
              OTHER_DATABASE_NAME: name === "preview" ? productionDatabase : previewDatabase,
            },
          },
        }),
      ],
      test: {
        name,
        include,
        setupFiles: ["./test/setup.ts"],
      },
    };
  }

  return {
    test: {
      // `production` runs every test against the top-level config; `preview` reruns only the
      // environment-isolation test with the `previews` variables and database name (SC-006, FR-017, FR-024).
      projects: [
        project("production", ["test/**/*.test.ts"]),
        project("preview", ["test/environments.test.ts"]),
      ],
    },
  };
});
