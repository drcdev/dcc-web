// Read-only Cloudflare provider: the official `cloudflare` TypeScript SDK
// (Principle III), used only through list/get/verify calls — this module never
// calls a create/update/delete/edit/patch/put SDK method. The token is
// read-only by the scope Don creates it with (research R14); the SDK itself
// cannot tell us that scope, so a 401/403 is reported as a missing-access
// `could-not-check`, never assumed to be a scope problem specifically.
import Cloudflare from "cloudflare";
import { ProviderAccessError, type CloudflareAccessApplication, type CloudflareReader } from "../types.ts";
import { redact } from "../redact.ts";

/**
 * The only SQL this module ever sends. `listD1AppliedMigrations` has no parameter that can
 * carry SQL, so the D1 query endpoint is used strictly as a read of the migrations table.
 */
export const APPLIED_MIGRATIONS_SQL = "SELECT name FROM d1_migrations ORDER BY id";

/**
 * The two reads item 24 makes of a content database. Each is a fixed constant, so the D1 query
 * endpoint receives only these and `APPLIED_MIGRATIONS_SQL`. Neither names an email column: the
 * check reads a flag, a count and the lowest role (50 is Admin), never who the user is.
 */
export const EMDASH_SETUP_SQL = "SELECT value FROM options WHERE name = 'emdash:setup_complete'";
export const EMDASH_USERS_SQL = "SELECT COUNT(*) AS n, MIN(role) AS low FROM users";

function isNotFound(err: unknown): boolean {
  return (err as { status?: number } | undefined)?.status === 404;
}

/** Unwraps Cloudflare's `{ result }` envelope when the raw client returns it; otherwise the body itself. */
function unwrapResult(body: unknown): unknown {
  if (body && typeof body === "object" && !Array.isArray(body) && "result" in body) {
    return (body as { result: unknown }).result;
  }
  return body;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Public destinations as `host/path`, with no scheme and no trailing slash; the legacy `domain` field counts too. */
function accessUris(app: { domain?: unknown; destinations?: unknown }): string[] {
  const uris: unknown[] = [];
  if (Array.isArray(app.destinations)) {
    for (const d of app.destinations) {
      const dest = d as { type?: unknown; uri?: unknown };
      if (dest.type === undefined || dest.type === "public") uris.push(dest.uri);
    }
  }
  if (uris.length === 0) uris.push(app.domain);
  return uris
    .filter((u): u is string => typeof u === "string" && u.length > 0)
    .map((u) => u.replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase());
}

type RawPolicy = { decision?: unknown; include?: unknown };

function accessPolicies(policies: unknown): CloudflareAccessApplication["policies"] {
  if (!Array.isArray(policies)) return [];
  return (policies as RawPolicy[])
    .filter((p) => p && typeof p === "object")
    .map((p) => ({
      decision: typeof p.decision === "string" ? p.decision : "",
      // Only whether an `everyone` rule is present: the values of any email rule are never read.
      includesEveryone: Array.isArray(p.include) && p.include.some((rule) => rule && typeof rule === "object" && "everyone" in rule),
    }));
}

export interface CloudflareReaderOptions {
  token: string;
  /** Injectable for tests; defaults to a real `cloudflare` SDK client using `token`. */
  client?: Cloudflare;
}

function classifyCloudflareError(err: unknown, token: string, permissionHint: string): ProviderAccessError {
  const status = (err as { status?: number } | undefined)?.status;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const message = redact(rawMessage, [token]);

  if (status === 401) {
    return new ProviderAccessError(
      `Cloudflare rejected the API token (401). Create or update it in .env (${message})`,
    );
  }
  if (status === 403) {
    return new ProviderAccessError(
      `Cloudflare token lacks ${permissionHint} read access (403): ${message}`,
    );
  }
  if (status === 429) {
    return new ProviderAccessError(`Cloudflare rate-limited the request (429): ${message}`);
  }
  if (typeof status === "number" && status >= 500) {
    return new ProviderAccessError(`Cloudflare had a server error (${status}): ${message}`);
  }
  return new ProviderAccessError(`Cloudflare request failed: ${message}`);
}

export function createCloudflareReader(options: CloudflareReaderOptions): CloudflareReader {
  const client = options.client ?? new Cloudflare({ apiToken: options.token });
  const token = options.token;

  async function guarded<T>(permissionHint: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      throw classifyCloudflareError(err, token, permissionHint);
    }
  }

  return {
    async verifyToken() {
      return guarded("token", async () => {
        const result = await client.user.tokens.verify();
        return { status: (result as { status?: string }).status ?? "unknown" };
      });
    },

    async getZone(zoneId: string) {
      return guarded("Zone: Read", async () => {
        const zone = await client.zones.get({ zone_id: zoneId });
        const z = zone as unknown as {
          id: string;
          name: string;
          status: string;
          name_servers?: string[];
          plan?: { name?: string };
        };
        return {
          id: z.id,
          name: z.name,
          status: z.status,
          plan: z.plan?.name,
          nameServers: z.name_servers ?? [],
        };
      });
    },

    async listZones(name: string) {
      return guarded("Zone: Read", async () => {
        const zones: Array<{ id: string; name: string; status: string; name_servers?: string[] }> = [];
        for await (const zone of client.zones.list({ name })) {
          zones.push(zone as never);
        }
        return zones.map((z) => ({ id: z.id, name: z.name, status: z.status, nameServers: z.name_servers ?? [] }));
      });
    },

    async listDnsRecords(zoneId: string) {
      return guarded("DNS: Read", async () => {
        const records: Array<{
          type?: string;
          name?: string;
          content?: string;
          priority?: number;
          ttl?: number;
          proxied?: boolean;
        }> = [];
        for await (const record of client.dns.records.list({ zone_id: zoneId })) {
          records.push(record as never);
        }
        return records.map((r) => ({
          type: r.type ?? "",
          name: r.name ?? "",
          content: r.content ?? "",
          priority: r.priority ?? null,
          ttl: r.ttl ?? 1,
          proxied: r.proxied ?? false,
        }));
      });
    },

    async getWorkerScript(accountId: string, scriptName: string) {
      return guarded("Workers Scripts: Read", async () => {
        try {
          await client.workers.scripts.get(scriptName, { account_id: accountId });
          return { id: scriptName };
        } catch (err) {
          if ((err as { status?: number } | undefined)?.status === 404) {
            return null;
          }
          throw err;
        }
      });
    },

    async getWorkersSubdomain(accountId: string) {
      return guarded("Workers Scripts: Read", async () => {
        const result = await client.workers.subdomains.get({ account_id: accountId });
        const r = result as unknown as { subdomain?: string | null; enabled?: boolean };
        return { subdomain: r.subdomain ?? null, enabled: r.enabled ?? Boolean(r.subdomain) };
      });
    },

    async getLatestVersionId(accountId: string, scriptName: string) {
      return guarded("Workers Scripts: Read", async () => {
        try {
          const body = await client.get<unknown>(`/accounts/${accountId}/workers/scripts/${scriptName}/deployments`);
          const deployments = (unwrapResult(body) as { deployments?: Array<Record<string, unknown>> } | null)?.deployments;
          // Newest first. Of a deployment's versions, the one taking the most traffic.
          const versions = (deployments?.[0]?.versions ?? []) as Array<{ version_id?: unknown; percentage?: unknown }>;
          let best: { id: string; percentage: number } | null = null;
          for (const v of versions) {
            if (typeof v.version_id !== "string") continue;
            const percentage = typeof v.percentage === "number" ? v.percentage : 0;
            if (!best || percentage > best.percentage) best = { id: v.version_id, percentage };
          }
          return best?.id ?? null;
        } catch (err) {
          if (isNotFound(err)) return null;
          throw err;
        }
      });
    },

    async listWebAnalyticsSites(accountId: string) {
      return guarded("Account Settings Read", async () => {
        const sites: Array<{
          site_tag?: string;
          host?: string;
          auto_install?: boolean;
          ruleset?: { zone_name?: string };
        }> = [];
        for await (const site of client.rum.siteInfo.list({ account_id: accountId })) {
          sites.push(site as never);
        }
        return sites.map((s) => ({
          siteTag: s.site_tag ?? "",
          host: s.host ?? null,
          autoInstall: Boolean(s.auto_install),
          zoneName: s.ruleset?.zone_name ?? null,
        }));
      });
    },

    async listD1Databases(accountId: string, name?: string) {
      return guarded("D1: Read", async () => {
        type Raw = { uuid?: string; name?: string; running_in_region?: string };
        const databases: Raw[] = [];
        for await (const database of client.d1.database.list({ account_id: accountId, ...(name ? { name } : {}) })) {
          databases.push(database as never);
        }
        const result = [];
        for (const d of databases) {
          const uuid = d.uuid ?? "";
          let region = d.running_in_region;
          if (region === undefined && uuid) {
            // The list response may omit the (undocumented) region; ask for the single database.
            const detail = (await client.d1.database.get(uuid, { account_id: accountId })) as unknown as Raw;
            region = detail?.running_in_region;
          }
          result.push({
            uuid,
            name: d.name ?? "",
            runningInRegion: typeof region === "string" ? region : undefined,
          });
        }
        return result;
      });
    },

    async listD1AppliedMigrations(accountId: string, databaseUuid: string) {
      return guarded("D1: Read", async () => {
        const names: string[] = [];
        try {
          for await (const page of client.d1.database.query(databaseUuid, {
            account_id: accountId,
            sql: APPLIED_MIGRATIONS_SQL,
          })) {
            for (const row of (page as unknown as { results?: Array<{ name?: unknown }> }).results ?? []) {
              if (typeof row.name === "string") names.push(row.name);
            }
          }
        } catch (err) {
          // A database nobody has migrated yet has no d1_migrations table: nothing applied.
          if (/no such table/i.test(err instanceof Error ? err.message : String(err))) return [];
          throw err;
        }
        return names;
      });
    },

    async listWorkerSecretNames(accountId: string, scriptName: string) {
      return guarded("Workers Scripts: Read", async () => {
        const names: string[] = [];
        try {
          for await (const secret of client.workers.scripts.secrets.list(scriptName, { account_id: accountId })) {
            const name = (secret as { name?: unknown }).name;
            if (typeof name === "string") names.push(name);
          }
        } catch (err) {
          if (isNotFound(err)) return [];
          throw err;
        }
        return names;
      });
    },

    async listWorkerCrons(accountId: string, scriptName: string) {
      return guarded("Workers Scripts: Read", async () => {
        try {
          const result = await client.workers.scripts.schedules.get(scriptName, { account_id: accountId });
          return ((result as { schedules?: Array<{ cron?: unknown }> }).schedules ?? [])
            .map((s) => s.cron)
            .filter((c): c is string => typeof c === "string");
        } catch (err) {
          if (isNotFound(err)) return [];
          throw err;
        }
      });
    },

    async listPreviewBaseSecretNames(accountId: string, scriptName: string) {
      return guarded("Workers Scripts: Read", async () => {
        try {
          const body = await client.get<unknown>(`/accounts/${accountId}/workers/workers/${scriptName}`);
          const env = (unwrapResult(body) as { previews_base_config?: { env?: unknown } } | null)?.previews_base_config?.env;
          if (!env || typeof env !== "object") return [];
          // Names of secret entries only: a secret's value is never in the answer, and a plain entry's is not read.
          return Object.entries(env as Record<string, { type?: unknown }>)
            .filter(([, entry]) => entry?.type === "secret_text")
            .map(([name]) => name);
        } catch (err) {
          if (isNotFound(err)) return [];
          throw err;
        }
      });
    },

    async getBuildSettings(accountId: string, scriptName: string) {
      return guarded("Workers Builds Configuration: Read", async () => {
        let tag: string | undefined;
        for await (const script of client.workers.scripts.list({ account_id: accountId })) {
          const s = script as { id?: string; tag?: string };
          if (s.id === scriptName) {
            tag = s.tag;
            break;
          }
        }
        if (!tag) return null;
        let body: unknown;
        try {
          body = await client.get<unknown>(`/accounts/${accountId}/builds/workers/${tag}`);
        } catch (err) {
          if (isNotFound(err)) return null;
          throw err;
        }
        const settings = unwrapResult(body) as {
          previews_enabled?: unknown;
          production_settings?: { deploy_command?: unknown; environment_variables?: unknown };
          previews_base_config?: { deploy_command?: unknown; environment_variables?: unknown };
        } | null;
        if (!settings || typeof settings !== "object") return null;
        // Variable keys only: the value of a variable is never read out of the response.
        const names = (variables: unknown) =>
          variables && typeof variables === "object" ? Object.keys(variables) : [];
        return {
          productionDeployCommand: stringOrNull(settings.production_settings?.deploy_command),
          previewsEnabled: settings.previews_enabled === true,
          previewsDeployCommand: stringOrNull(settings.previews_base_config?.deploy_command),
          productionVariableNames: names(settings.production_settings?.environment_variables),
          previewsVariableNames: names(settings.previews_base_config?.environment_variables),
        };
      });
    },

    async listR2Buckets(accountId: string) {
      return guarded("Workers R2 Storage Read", async () => {
        const result = (await client.r2.buckets.list({ account_id: accountId })) as { buckets?: Array<{ name?: string; location?: string }> };
        return (result.buckets ?? []).map((b) => ({
          name: b.name ?? "",
          ...(typeof b.location === "string" ? { location: b.location.toLowerCase() } : {}),
        }));
      });
    },

    async listKvNamespaces(accountId: string) {
      return guarded("Workers KV Storage Read", async () => {
        const namespaces: Array<{ id?: string; title?: string }> = [];
        for await (const namespace of client.kv.namespaces.list({ account_id: accountId })) {
          namespaces.push(namespace as never);
        }
        return namespaces.map((n) => ({ id: n.id ?? "", title: n.title ?? "" }));
      });
    },

    async listAccessApplications(accountId: string) {
      return guarded("Access: Apps and Policies Read", async () => {
        const apps: Array<{ name?: string; type?: string; domain?: unknown; destinations?: unknown; policies?: unknown }> = [];
        for await (const app of client.zeroTrust.access.applications.list({ account_id: accountId })) {
          apps.push(app as never);
        }
        return apps.map((a) => ({
          name: a.name ?? "",
          type: a.type ?? "",
          uris: accessUris(a),
          policies: accessPolicies(a.policies),
        }));
      });
    },

    async readEmdashSetupState(accountId: string, databaseUuid: string) {
      return guarded("D1 Read", async () => {
        const collect = async (pages: AsyncIterable<unknown>): Promise<Array<Record<string, unknown>>> => {
          const out: Array<Record<string, unknown>> = [];
          for await (const page of pages) {
            out.push(...((page as { results?: Array<Record<string, unknown>> }).results ?? []));
          }
          return out;
        };
        try {
          const setup = await collect(client.d1.database.query(databaseUuid, { account_id: accountId, sql: EMDASH_SETUP_SQL }));
          const users = await collect(client.d1.database.query(databaseUuid, { account_id: accountId, sql: EMDASH_USERS_SQL }));
          const raw = setup[0]?.value;
          const setupComplete = raw === "true" || raw === true || raw === 1;
          const count = users[0]?.n;
          const low = users[0]?.low;
          return {
            tablesExist: true,
            setupComplete,
            userCount: typeof count === "number" ? count : 0,
            lowestRole: typeof low === "number" ? low : null,
          };
        } catch (err) {
          // A database EmDash has never served has no options or users table.
          if (/no such table/i.test(err instanceof Error ? err.message : String(err))) {
            return { tablesExist: false, setupComplete: false, userCount: 0, lowestRole: null };
          }
          throw err;
        }
      });
    },

    async listTurnstileWidgets(accountId: string) {
      return guarded("Turnstile Sites: Read", async () => {
        const widgets: Array<{ name?: string; domains?: unknown; mode?: string }> = [];
        for await (const widget of client.turnstile.widgets.list({ account_id: accountId })) {
          widgets.push(widget as never);
        }
        // Only name, domains and mode: `sitekey` and `secret` are dropped here.
        return widgets.map((w) => ({
          name: w.name ?? "",
          domains: stringList(w.domains),
          mode: w.mode ?? "",
        }));
      });
    },

    async listEmailRoutingAddresses(accountId: string) {
      return guarded("Email Routing Addresses: Read", async () => {
        const addresses: Array<{ email?: string; verified?: unknown }> = [];
        for await (const address of client.emailRouting.addresses.list({ account_id: accountId })) {
          addresses.push(address as never);
        }
        // Only the address and whether it is verified: the tag and id are dropped.
        return addresses.map((a) => ({ email: a.email ?? "", verified: stringOrNull(a.verified) }));
      });
    },

    async getEmailRoutingSettings(zoneId: string) {
      return guarded("Zone Settings: Read", async () => {
        const settings = (await client.emailRouting.get({ zone_id: zoneId })) as { enabled?: unknown; status?: unknown };
        // Only whether routing is on and its status: the tag, id and dates are dropped.
        return { enabled: settings.enabled === true, status: stringOrNull(settings.status) };
      });
    },
  };
}
