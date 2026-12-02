/// <reference types="vitest/config" />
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
        // Build tests run a full Astro build of a fixture site, so they get a
        // longer timeout than the rest.
        extends: true,
        test: {
          name: "build",
          include: ["tests/build/**/*.test.ts"],
          testTimeout: 180_000,
          hookTimeout: 180_000,
          // Each worker runs one Astro build at a time, and one fixture build peaked at about
          // 3.4 GB (2026-12-02). With no cap Vitest started a worker per core and a local run
          // ran the machine out of memory; two workers keep the project near 7 GB, inside a CI
          // runner's 16 GB (specs/053-emdash-install research.md R16). Vitest refuses projects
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
// Sätteri, a Wasm import of Shiki), which the Node test runner cannot load. The tests need the
// site's Markdown and content config, not the adapter, so they run without those plugins. The
// adapter itself is checked in tests/unit/site/config-files.test.ts and by the real build.
export default async (env: Parameters<typeof siteConfig>[0]) => {
  const config = await siteConfig(env);
  return { ...config, plugins: flatten(config.plugins ?? []).filter((p) => !isCloudflarePlugin(p)) as typeof config.plugins };
};
