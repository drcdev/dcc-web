// Shared types for the setup check (see specs/001-setup-walkthrough/data-model.md).
// Nothing here stores state; the registry and manifest are committed source and
// results are computed fresh on every run.

export type CheckStatus = "complete" | "missing" | "pending" | "could-not-check";

/** The raw result a per-item check function returns. */
export interface CheckResult {
  id: string;
  status: CheckStatus;
  /** One line, plain language. Never contains a secret value. */
  summary: string;
  /** Optional specifics, e.g. each missing ruleset rule or DNS record. */
  details: string[];
  /** Required when status !== 'complete' (FR-002, SC-003). */
  nextAction: string | null;
  /** e.g. "Step 4 of 8". */
  step: string;
  /** e.g. "docs/setup.md#dns-records-parity". */
  docs: string;
  /** For 'could-not-check': the access problem and how to fix it. */
  reason: string | null;
}

/** A CheckResult plus registry fields, as printed by the report (contracts/check-report.schema.json). */
export interface ReportResultEntry extends CheckResult {
  title: string;
  needsDon: boolean;
}

export interface CheckReportCounts {
  complete: number;
  missing: number;
  pending: number;
  couldNotCheck: number;
  total: number;
}

export interface CheckReport {
  generatedAt: string;
  /** true only when counts.complete === counts.total (FR-003). */
  ok: boolean;
  counts: CheckReportCounts;
  /** Registry order. */
  results: ReportResultEntry[];
}

export type ConstitutionPrinciple =
  | "I"
  | "II"
  | "III"
  | "IV"
  | "V"
  | "VI"
  | "VII"
  | "VIII"
  | "IX";

/** A provider reader bundle injected into every check function (test seam). */
export interface ProviderContext {
  github: GitHubReader;
  cloudflare: CloudflareReader;
  http: HttpReader;
  env: EnvReader;
  fs: RepoReader;
  now: () => Date;
}

/** One entry in the setup item registry (scripts/setup-check/items.ts). */
export interface SetupItem {
  id: string;
  order: number;
  title: string;
  purpose: string;
  where: string;
  confirmedBy: string;
  needsDon: boolean;
  principles: ConstitutionPrinciple[];
  secrets: string[];
  check: (ctx: ProviderContext) => Promise<CheckResult>;
}

export type SecretKind = "secret" | "variable";
export type SecretStore = "local-env" | "github-actions" | "cloudflare-worker" | "gh-keyring";

/** An entry in the secret/variable manifest (scripts/setup-check/secrets.ts). Values are never part of the model. */
export interface SecretRef {
  name: string;
  kind: SecretKind;
  store: SecretStore;
  purpose: string;
  permissions: string | null;
  usedBy: string[];
}

/** setup/config.json shape. */
export interface SetupConfig {
  owner: string;
  repo: string;
  machineAccount: string;
  workerName: string;
  zone: string;
  /** The account's public workers.dev subdomain, used to compute preview
   * origins (002-site-foundation contracts/site-origin.md). Public, never a
   * secret. Absent until it is read from the account (T023); previews then
   * fall back to the production origin. */
  workersSubdomain?: string;
}

/**
 * Thrown by a provider reader when it could not get the information it needs (a
 * provider or resolver is unreachable, a call timed out, or a credential is
 * absent, expired or lacks read access). Checks map this to `could-not-check`
 * with `reason` (never `complete` or silence — spec Story 1 scenario 4).
 */
export type ProviderAccessErrorKind = "tls" | "timeout" | "network";

export class ProviderAccessError extends Error {
  readonly reason: string;
  /** Set by the HTTP reader so a check can tell a certificate not yet issued (`tls`) from other failures. */
  readonly kind?: ProviderAccessErrorKind;

  constructor(reason: string, kind?: ProviderAccessErrorKind) {
    super(reason);
    this.name = "ProviderAccessError";
    this.reason = reason;
    this.kind = kind;
  }
}

// --- Reader interfaces (implemented in scripts/setup-check/providers/*.ts) ---
//
// Every method is read-only by construction: GitHub reads go through `gh api`
// with no mutating flags, Cloudflare reads use only list/get/verify SDK calls,
// DNS/HTTP readers only resolve names or issue GET/HEAD requests.

export interface GitHubReader {
  /** GET a GitHub REST API path (e.g. "repos/drcdev/dcc-web"). */
  api<T = unknown>(path: string): Promise<T>;
}

export interface CloudflareZone {
  id: string;
  name: string;
  status: string;
  plan?: string;
  nameServers: string[];
}

export interface CloudflareWorkerScript {
  id: string;
}

export interface CloudflareD1Database {
  uuid: string;
  name: string;
  /** The `running_in_region` value (e.g. "WNAM"). Undocumented in the API schema, so it is
   * `undefined` when Cloudflare does not return it (research R2); checks then fail closed. */
  runningInRegion?: string;
}

/** A Worker's Workers Builds settings. Build variable VALUES are never carried, only names. */
export interface CloudflareBuildSettings {
  productionDeployCommand: string | null;
  /** Whether builds of non-production branches run (Worker Previews). */
  previewsEnabled: boolean;
  previewsDeployCommand: string | null;
  productionVariableNames: string[];
  previewsVariableNames: string[];
}

export interface CloudflareEmailAddress {
  email: string;
  verified: string | null;
}

export interface CloudflareEmailRoutingSettings {
  enabled: boolean;
  /** "ready" when routing works; null when Cloudflare does not say. */
  status: string | null;
}

export interface CloudflareTurnstileWidget {
  name: string;
  domains: string[];
  mode: string;
}

export interface CloudflareR2Bucket {
  name: string;
  /** Lower-case location hint (e.g. "wnam") when Cloudflare reports one. */
  location?: string;
}

export interface CloudflareKvNamespace {
  id: string;
  title: string;
}

/** One policy of an Access application: its action and whether its Include rules name Everyone. No emails or other rule values are carried. */
export interface CloudflareAccessPolicy {
  /** "allow", "deny", "bypass" or "non_identity". */
  decision: string;
  includesEveryone: boolean;
}

/** An Access application as the setup check needs it. Policy rule values (emails and the like) are dropped. */
export interface CloudflareAccessApplication {
  name: string;
  /** e.g. "self_hosted". */
  type: string;
  /** Public destinations as `host/path` with no scheme (e.g. "www.doncoleman.ca/_emdash"). */
  uris: string[];
  policies: CloudflareAccessPolicy[];
}

export interface CloudflareReader {
  listZones(name: string): Promise<CloudflareZone[]>;
  getWorkerScript(accountId: string, scriptName: string): Promise<CloudflareWorkerScript | null>;
  /** The version id of the newest deployment of a Worker (`null` when it has none or does not exist). Returns the id only. */
  getLatestVersionId(accountId: string, scriptName: string): Promise<string | null>;
  /** D1 databases, optionally filtered by name. Drops everything except uuid, name and region. */
  listD1Databases(accountId: string, name?: string): Promise<CloudflareD1Database[]>;
  /** File names recorded in the database's `d1_migrations` table (`[]` when the table does not exist yet). Runs one fixed read-only SELECT. */
  listD1AppliedMigrations(accountId: string, databaseUuid: string): Promise<string[]>;
  /** Secret NAMES bound to a Worker (`[]` when the Worker does not exist). Values are never read. */
  listWorkerSecretNames(accountId: string, scriptName: string): Promise<string[]>;
  /** Cron expressions registered on a Worker (`[]` when the Worker does not exist). */
  listWorkerCrons(accountId: string, scriptName: string): Promise<string[]>;
  /** Names of the secrets in a Worker's Previews Base config (`[]` when it has none or the Worker does not exist). Values are never read. */
  listPreviewBaseSecretNames(accountId: string, scriptName: string): Promise<string[]>;
  /** Workers Builds settings of a Worker, production and previews apart (`null` when it has no build configuration). Drops every variable value. */
  getBuildSettings(accountId: string, scriptName: string): Promise<CloudflareBuildSettings | null>;
  /** Turnstile widgets by name, domains and mode. `sitekey` and `secret` are dropped. */
  listTurnstileWidgets(accountId: string): Promise<CloudflareTurnstileWidget[]>;
  /** Email Routing destination addresses: email and verified timestamp (null when unverified). */
  listEmailRoutingAddresses(accountId: string): Promise<CloudflareEmailAddress[]>;
  /** R2 buckets of the account: name and location only. */
  listR2Buckets(accountId: string): Promise<CloudflareR2Bucket[]>;
  /** Workers KV namespaces of the account: id and title only. */
  listKvNamespaces(accountId: string): Promise<CloudflareKvNamespace[]>;
  /** Access applications with their destinations and each policy's action; no policy rule values. */
  listAccessApplications(accountId: string): Promise<CloudflareAccessApplication[]>;
  /** Email Routing settings of one zone: whether it is enabled and its status. */
  getEmailRoutingSettings(zoneId: string): Promise<CloudflareEmailRoutingSettings>;
}

export interface HttpResponseSummary {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface HttpGetOptions {
  /** `manual` returns a redirect response as it is (status and raw `Location` header) instead of following it. Default `follow`. */
  redirect?: "follow" | "manual";
}

export interface HttpReader {
  get(url: string, options?: HttpGetOptions): Promise<HttpResponseSummary>;
  head(url: string): Promise<HttpResponseSummary>;
}

export interface EnvReader {
  /** Reads one variable by name from the gitignored `.env` file; never logs or returns it inside an error. */
  get(name: string): string | undefined;
  has(name: string): boolean;
}

export interface RepoReader {
  readText(relativePath: string): string | null;
  readJson<T = unknown>(relativePath: string): T | null;
  exists(relativePath: string): boolean;
  /** File names (not paths) directly inside a directory; `[]` when it does not exist. */
  listFiles(relativeDir: string): string[];
}
