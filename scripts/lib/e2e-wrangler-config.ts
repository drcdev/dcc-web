import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Pure transform from the build's generated Worker config (dist/server/wrangler.json, which the
// Cloudflare adapter writes) to the Worker config that `wrangler dev` uses under Playwright. The
// generated config has the same keys as wrangler.jsonc, so the transform is the same. It drops three keys, at the top level and in every environment, and
// the top-level `previews` block as a whole:
// - `$schema`, which only editors read.
// - `ai`, because wrangler runs an `ai` binding through a remote proxy session that needs a
//   Cloudflare login, and a CI or Docker run has none (specs/022 research R12 fallback).
// - `routes`, because `wrangler dev` infers its origin host from the first route and rewrites
//   request URLs to it, which would fail the contact API's same-origin check against the local
//   127.0.0.1 origin the E2E suite uses.
// - `previews` (whole block), because local `wrangler dev` never runs a Worker Preview and the
//   block's `ai` binding would need the remote proxy.
const DROPPED_KEYS = ["$schema", "ai", "routes"] as const;

function withoutDropped(scope: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...scope };
  for (const key of DROPPED_KEYS) delete copy[key];
  return copy;
}

export function toE2eWranglerConfig(config: Record<string, unknown>): Record<string, unknown> {
  const result = withoutDropped(config);
  delete result.previews;
  if (config.env && typeof config.env === "object") {
    result.env = Object.fromEntries(
      Object.entries(config.env as Record<string, Record<string, unknown>>).map(([name, env]) => [
        name,
        withoutDropped(env),
      ]),
    );
  }
  return result;
}

/**
 * Where the E2E config is read from and written to. The output sits next to the generated config,
 * because Wrangler resolves `main` (entry.mjs), `assets.directory` (../client) and `migrations_dir`
 * (../../migrations) from the config's own directory.
 */
export function e2eConfigPaths(root: URL): { input: string; output: string } {
  return {
    input: fileURLToPath(new URL("dist/server/wrangler.json", root)),
    output: fileURLToPath(new URL("dist/server/wrangler.e2e.json", root)),
  };
}

/** Writes the E2E config from the built site's generated config; throws when there is no build. */
export function generateE2eConfig(root: URL): void {
  const { input, output } = e2eConfigPaths(root);
  if (!existsSync(input)) throw new Error("Run `pnpm run build` first: the E2E server serves the built Worker.");
  const config = JSON.parse(readFileSync(input, "utf8")) as Record<string, unknown>;
  writeFileSync(output, `${JSON.stringify(toE2eWranglerConfig(config), null, 2)}\n`);
}
