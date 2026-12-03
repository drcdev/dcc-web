// Shared helpers for the content management items (19 to 24). Read-only and names-only: nothing
// here returns a secret value, an email address or a token.
import type { CheckResult, ProviderContext } from "../types.ts";
import { stripJsonc } from "../../lib/jsonc.ts";
import { isCheckResult, requireCloudflareAccess, wranglerUnreadable } from "./contact-shared.ts";
import type { ItemLabel } from "./shared.ts";

export { isCheckResult };

export const SCRIPT = "scripts/setup/cms-resources.sh";
export const DATABASE_NAMES = { production: "dcc-web-content", preview: "dcc-web-content-preview" } as const;
export const BUCKET_NAMES = { production: "dcc-web-media", preview: "dcc-web-media-preview" } as const;
export const NAMESPACE_TITLES = { production: "dcc-web-session", preview: "dcc-web-session-preview" } as const;
export const CMS_SECRET_NAMES = ["EMDASH_ENCRYPTION_KEY", "CF_ACCESS_AUDIENCE"] as const;

/** The permission names Cloudflare's API token documentation uses (read 2026-12-02). */
export const PERMISSION_R2 = "Workers R2 Storage Read";
export const PERMISSION_KV = "Workers KV Storage Read";
export const PERMISSION_ACCESS = "Access: Apps and Policies Read";

/** Production site host and the admin paths the Access applications cover. */
export const SITE_HOST = "www.doncoleman.ca";

interface Binding {
  binding?: string;
  database_name?: string;
  database_id?: string;
  bucket_name?: string;
  id?: string;
}

interface Bindings {
  d1_databases?: Binding[];
  r2_buckets?: Binding[];
  kv_namespaces?: Binding[];
}

export interface CmsResourceConfig {
  /** What wrangler.jsonc names: the D1 name, the R2 bucket name, or "" for KV (it names no title). */
  name: string;
  /** The ID wrangler.jsonc holds ("" for R2, which has none). */
  id: string;
  /** True for the all-zero stand-in IDs used until the resources exist. */
  placeholder: boolean;
}

export interface CmsConfig {
  database: { production: CmsResourceConfig; preview: CmsResourceConfig };
  bucket: { production: CmsResourceConfig; preview: CmsResourceConfig };
  session: { production: CmsResourceConfig; preview: CmsResourceConfig };
}

/** An ID is a placeholder when it is empty or all zeros but the last digit (UUID or 32-hex form). */
export function isPlaceholder(id: string): boolean {
  return id === "" || /^0{31}[0-9]$/.test(id.replace(/-/g, ""));
}

function pick(list: Binding[] | undefined, binding: string): Binding | undefined {
  return list?.find((b) => b.binding === binding);
}

function resource(entry: Binding | undefined, fallbackName: string, idKey: "database_id" | "id" | null): CmsResourceConfig {
  const id = idKey ? (entry?.[idKey] ?? "") : "";
  return { name: entry?.database_name ?? entry?.bucket_name ?? fallbackName, id, placeholder: idKey ? isPlaceholder(id) : false };
}

/** The CMS bindings in wrangler.jsonc, top level (production) and `previews`; null when unreadable. */
export function readCmsConfig(ctx: ProviderContext): CmsConfig | null {
  const text = ctx.fs.readText("wrangler.jsonc");
  if (text === null) return null;
  let parsed: Bindings & { previews?: Bindings };
  try {
    parsed = JSON.parse(stripJsonc(text)) as Bindings & { previews?: Bindings };
  } catch {
    return null;
  }
  const prod = parsed;
  const prev = parsed.previews ?? {};
  return {
    database: {
      production: resource(pick(prod.d1_databases, "CONTENT_DB"), DATABASE_NAMES.production, "database_id"),
      preview: resource(pick(prev.d1_databases, "CONTENT_DB"), DATABASE_NAMES.preview, "database_id"),
    },
    bucket: {
      production: resource(pick(prod.r2_buckets, "MEDIA"), BUCKET_NAMES.production, null),
      preview: resource(pick(prev.r2_buckets, "MEDIA"), BUCKET_NAMES.preview, null),
    },
    session: {
      production: resource(pick(prod.kv_namespaces, "SESSION"), NAMESPACE_TITLES.production, "id"),
      preview: resource(pick(prev.kv_namespaces, "SESSION"), NAMESPACE_TITLES.preview, "id"),
    },
  };
}

export type CmsGate = { accountId: string; config: CmsConfig } | CheckResult;

/** The account ID and the parsed bindings, or the could-not-check result to return. */
export function requireCms(ctx: ProviderContext, item: ItemLabel, summary: string): CmsGate {
  const access = requireCloudflareAccess(ctx, item, summary);
  if (isCheckResult(access)) return access;
  const config = readCmsConfig(ctx);
  if (!config) return wranglerUnreadable(item, summary);
  return { accountId: access.accountId, config };
}

export function workerName(ctx: ProviderContext): string {
  return ctx.fs.readJson<{ workerName?: string }>("setup/config.json")?.workerName ?? "dcc-web";
}

/** True when a response is a redirect to a `*.cloudflareaccess.com` sign-in page. */
export function redirectsToAccess(response: { status: number; headers: Record<string, string> }): boolean {
  if (response.status < 300 || response.status >= 400) return false;
  const location = response.headers.location ?? response.headers.Location;
  if (typeof location !== "string") return false;
  try {
    const host = new URL(location).hostname;
    return host === "cloudflareaccess.com" || host.endsWith(".cloudflareaccess.com");
  } catch {
    return false;
  }
}
