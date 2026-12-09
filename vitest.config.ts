/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { getViteConfig } from "astro/config";

const siteConfig = getViteConfig({
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts", "tests/component/**/*.test.ts"],
        },
      },
      {
        // The tests that run Don's shell scripts and the content:pull runner in a sandbox (scripts/operations,
        // scripts/setup, scripts/run-guarded.sh, scripts/content-pull.ts). They take about a minute, so CI runs them
        // only when a path they can read changed, and on every full-tier push to main (scripts/ci/changed-paths.ts,
        // script_tests). `vitest run` (pnpm test, verify) always runs them.
        extends: true,
        test: { name: "scripts", include: ["tests/scripts/**/*.test.ts"] },
      },
      {
        // The build tests read one production build of the site (tests/build/production-build.test.ts), so
        // they get a longer timeout than the rest.
        extends: true,
        test: {
          name: "build",
          include: ["tests/build/**/*.test.ts"],
          testTimeout: 180_000,
          hookTimeout: 180_000,
          // Each worker runs one Astro build at a time, and one build peaked at about 3.4 GB
          // (2026-12-02). With no cap Vitest started a worker per core and a local run ran the
          // machine out of memory; the cap of two stays so a second build file added here cannot
          // do that again, inside a CI runner's 16 GB (specs/053-emdash-install research.md R16;
          // config-files.test.ts holds the cap). Vitest refuses projects
          // with different worker caps in one group, so this project runs in a group of its own,
          // after the unit project.
          maxWorkers: 2,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});

const isCloudflarePlugin = (plugin: unknown): boolean =>
  /cloudflare/i.test((plugin as { name?: string } | null)?.name ?? "");

/** Plugins can be nested in arrays; flatten them one level at a time. */
const flatten = (plugins: unknown[]): unknown[] => plugins.flatMap((p) => (Array.isArray(p) ? flatten(p) : [p]));

// The Cloudflare adapter adds Vite plugins that resolve packages for workerd (a browser build of
// Sätteri, a Wasm import), which the Node test runner cannot load. The tests need the
// site's Markdown and content config, not the adapter, so they run without those plugins. The
// adapter itself is checked in tests/unit/site/config-files.test.ts and by the real build.
export default async (env: Parameters<typeof siteConfig>[0]) => {
  const config = await siteConfig(env);
  // `cloudflare:workers` exists only in the Worker. The prerender environment already stands in for it with an empty
  // module (astro.config.mjs, A5), and the tests do the same, so a module that reads `env` at request time (the
  // no-index decision, src/lib/site-environment.ts) loads under Node with nothing set, which is production. A test
  // that needs a value mocks the module (`vi.mock("cloudflare:workers")`).
  const workersStub = fileURLToPath(new URL("./src/lib/prerender/cloudflare-workers-stub.mjs", import.meta.url));
  const alias = { ...((config.resolve?.alias as Record<string, string> | undefined) ?? {}), "cloudflare:workers": workersStub };
  return { ...config, resolve: { ...config.resolve, alias }, plugins: flatten(config.plugins ?? []).filter((p) => !isCloudflarePlugin(p)) as typeof config.plugins };
};
