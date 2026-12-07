// Which build is production: exactly a Cloudflare Workers Builds build of `main`, the same signal
// src/lib/site-origin.ts and scripts/deploy/preview.ts already use. Every other build (branch previews,
// `astro dev`, local builds, the GitHub Actions run, the Playwright servers) is not production.
// Only the production build prunes unreferenced assets (src/lib/prune-unreferenced-assets.ts).

export interface BuildEnv {
  WORKERS_CI?: string | undefined;
  WORKERS_CI_BRANCH?: string | undefined;
}

/**
 * Whether this is the production build. Fails safe: a Workers Builds build whose branch cannot be read
 * counts as production.
 */
export function isProductionBuild(env: BuildEnv): boolean {
  if (env.WORKERS_CI !== "1") return false;
  const branch = env.WORKERS_CI_BRANCH?.trim();
  if (!branch) return true;
  return branch === "main";
}
