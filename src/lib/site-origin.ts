// Non-main branches are served by Worker Previews on the production Worker, at
// <alias>-<worker>.<subdomain>.workers.dev (docs/operations.md#workers-builds).
// Pure resolver for the address a build is served from (contracts/site-origin.md,
// specs/002-site-foundation/research.md R2). Called from astro.config.mjs (which
// reads process.env, not import.meta.env — Astro's config file runs before
// .env files are loaded) and from scripts/deploy/preview.ts, so the site's
// `site` value and the preview upload's alias always agree.

/**
 * Used whenever the served address cannot be determined (spec Assumptions), and the production
 * address. It is the www host since spec 034, which supersedes 011 FR-010a (the bare domain).
 */
export const FALLBACK_ORIGIN = "https://www.doncoleman.ca";

export interface SiteOriginEnv {
  WORKERS_CI?: string | undefined;
  WORKERS_CI_BRANCH?: string | undefined;
}

export interface SiteOriginConfig {
  workerName: string;
  workersSubdomain?: string;
}

const DNS_LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
/** The Worker that serves previews, and whose name bounds the alias. */
export const PREVIEW_SERVING_WORKER_NAME = "dcc-web";
/** Cloudflare alias rule: alias + "-" + worker name must be <= 63 characters. */
const MAX_ALIAS_LENGTH = 63 - `-${PREVIEW_SERVING_WORKER_NAME}`.length;

/**
 * Derives a Cloudflare Workers preview alias from a branch name: lowercase,
 * collapse every run of non-alphanumeric characters to one dash, trim leading
 * and trailing dashes, prefix `br-` when the result would not start with a
 * letter, and truncate to the length Cloudflare allows. Returns `null` when no
 * alias can be produced (contracts/site-origin.md).
 */
export function previewAlias(branch: string): string | null {
  let slug = branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (slug.length === 0) return null;

  if (!/^[a-z]/.test(slug)) {
    slug = `br-${slug}`;
  }

  if (slug.length > MAX_ALIAS_LENGTH) {
    slug = slug.slice(0, MAX_ALIAS_LENGTH).replace(/-+$/, "");
  }

  return slug.length === 0 ? null : slug;
}

function isValidHost(host: unknown): host is string {
  return typeof host === "string" && host.length > 0;
}

/**
 * The preview address of a branch on the Worker that serves previews, or `null` when the branch
 * has no usable alias or the config has no usable Worker name or subdomain. The build's `site`
 * and the CI crawl both call this, so they cannot drift.
 */
export function previewOrigin(branch: string, config: SiteOriginConfig): string | null {
  if (!isValidHost(config.workerName)) return null;
  if (!isValidHost(config.workersSubdomain) || !DNS_LABEL_PATTERN.test(config.workersSubdomain)) {
    return null;
  }
  const alias = previewAlias(branch);
  if (!alias) return null;
  return `https://${alias}-${config.workerName}.${config.workersSubdomain}.workers.dev`;
}

/**
 * Resolves the origin a build should treat as its own served address, per the
 * resolution table in contracts/site-origin.md. Always falls back to
 * `FALLBACK_ORIGIN` rather than guessing.
 */
export function resolveSiteOrigin(env: SiteOriginEnv, config: SiteOriginConfig): string {
  if (env.WORKERS_CI !== "1") return FALLBACK_ORIGIN;
  if (!isValidHost(config.workerName)) return FALLBACK_ORIGIN;

  const branch = env.WORKERS_CI_BRANCH;
  if (!branch) return FALLBACK_ORIGIN;

  if (branch === "main") return FALLBACK_ORIGIN;

  return previewOrigin(branch, config) ?? FALLBACK_ORIGIN;
}
