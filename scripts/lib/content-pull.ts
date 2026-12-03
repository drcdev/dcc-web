// Pure parts of `pnpm content:pull`: argument parsing, the target guards, the step plan, the drop
// list and redaction. Erasable TypeScript only (Node type stripping runs it). No I/O here; the runner
// (scripts/content-pull.ts) executes the steps. Don runs content:pull; agents never run it against a
// deployed site.
import { parseArgs } from "node:util";

export type PullTarget = "local" | "preview";

export interface PullOptions {
  help: boolean;
  to?: PullTarget;
  reset: boolean;
  package?: string;
  previewUrl?: string;
  dryRun: boolean;
}

export interface Targets {
  productionUrl: string;
  production: { name: string; id: string };
  preview: { name: string; id: string };
}

export interface Step {
  id: string;
  tool: "wrangler" | "emdash" | "fs";
  /** Arguments after the tool name; the runner adds the `pnpm exec` prefix. */
  args: string[];
  writes: boolean;
  touches: string;
}

export interface MasterRow {
  type: string;
  name: string;
  sql?: string | null;
}

/** Where `astro dev` serves the local site. */
export const LOCAL_URL = "http://localhost:4321";
export const PACKAGE_DIR = ".cache/content-pull";

const PREVIEW_URL_PATTERN = /^https:\/\/[a-z0-9-]+-dcc-web\.[a-z0-9-]+\.workers\.dev\/?$/;
const NO_ENV = ["--env-file", "/dev/null"];

export const helpText = `Usage: pnpm content:pull --to <local|preview> [options]

Copies production content (entries, drafts, revisions and media) into local development or the
shared preview, using EmDash's own site export and site import. Don runs it, when he chooses and
never on a schedule; agents never run it against a deployed site.

Targets (production is only ever the source):
  --to local      the local astro dev site (${LOCAL_URL}); needs no token.
  --to preview    the shared preview. Needs --preview-url <https://...-dcc-web.<subdomain>.workers.dev>.
                  WARNING: a preview pull wipes whatever is being tested on the previews.

Options:
  --reset            Empty the target first (a package only goes into an empty site). Local: moves
                     .wrangler/state aside. Preview: records a Time Travel bookmark, then drops every
                     table after you type the database name. Finish setup and create a new Admin
                     token afterwards; users do not travel.
  --package <file>   Import this existing package instead of exporting from production.
  --preview-url <u>  The preview alias URL (required for --to preview).
  --dry-run          Print the steps with secrets redacted; make no call and no change.
  --help             Show this text.

Environment:
  EMDASH_TOKEN       Admin token for production and the preview (or use \`emdash login\`).
  EMDASH_HEADERS     Cloudflare Access headers, as scripts/migrate-content/cli.ts reads them.
`;

export function parsePullArgs(argv: string[]): PullOptions {
  const { values } = parseArgs({
    args: argv,
    allowPositionals: false,
    strict: true,
    options: {
      to: { type: "string" },
      reset: { type: "boolean", default: false },
      package: { type: "string" },
      "preview-url": { type: "string" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  const options: PullOptions = {
    help: values.help === true,
    reset: values.reset === true,
    dryRun: values["dry-run"] === true,
  };
  if (options.help) return options;

  if (values.to === undefined) throw new Error("--to is required: local or preview.");
  if (values.to !== "local" && values.to !== "preview") {
    throw new Error(`--to must be local or preview (got "${values.to}"); production is only the source.`);
  }
  options.to = values.to;
  if (values.package !== undefined) options.package = values.package;

  const previewUrl = values["preview-url"];
  if (options.to === "preview") {
    if (previewUrl === undefined) {
      throw new Error("--preview-url is required for --to preview (an https://*-dcc-web.<subdomain>.workers.dev alias).");
    }
    if (!PREVIEW_URL_PATTERN.test(previewUrl)) {
      throw new Error(
        `--preview-url must be a preview alias like https://<alias>-dcc-web.<subdomain>.workers.dev (got "${previewUrl}").`,
      );
    }
    options.previewUrl = previewUrl.replace(/\/$/, "");
  } else if (previewUrl !== undefined) {
    throw new Error("--preview-url only applies to --to preview.");
  }
  return options;
}

interface D1Entry {
  binding?: string;
  database_name?: string;
  database_id?: string;
}

function contentDb(entries: unknown, where: string): { name: string; id: string } {
  const found = Array.isArray(entries)
    ? (entries as D1Entry[]).find((e) => e.binding === "CONTENT_DB")
    : undefined;
  if (!found?.database_name || !found.database_id) {
    throw new Error(`wrangler.jsonc has no complete CONTENT_DB entry for ${where}.`);
  }
  return { name: found.database_name, id: found.database_id };
}

export function resolveTargets(config: unknown): Targets {
  const c = (config ?? {}) as {
    vars?: { EMDASH_SITE_URL?: string };
    d1_databases?: unknown;
    previews?: { d1_databases?: unknown };
  };
  const productionUrl = c.vars?.EMDASH_SITE_URL;
  if (!productionUrl) throw new Error("wrangler.jsonc has no vars.EMDASH_SITE_URL (the production URL).");
  const production = contentDb(c.d1_databases, "production");
  const preview = contentDb(c.previews?.d1_databases, "the preview");
  if (preview.name === production.name || preview.id === production.id) {
    throw new Error("The preview CONTENT_DB is the same as production's; refusing to continue.");
  }
  return { productionUrl, production, preview };
}

export function planSteps(options: PullOptions, targets: Targets, ctx: { stamp?: string } = {}): Step[] {
  if (!options.to) throw new Error("--to is required.");
  const stamp = ctx.stamp ?? "<UTC>";
  const pkg = options.package ?? `${PACKAGE_DIR}/${stamp}.emdash`;
  const targetUrl = options.to === "local" ? LOCAL_URL : options.previewUrl;
  if (!targetUrl) throw new Error("--preview-url is required for --to preview.");
  const db = targets.preview.name;
  const steps: Step[] = [];

  if (!options.package) {
    steps.push({
      id: "export",
      tool: "emdash",
      args: ["site", "export", "--url", targets.productionUrl, "--output", pkg],
      writes: false,
      touches: `reads production; writes ${pkg}`,
    });
  }
  if (options.reset && options.to === "local") {
    steps.push({
      id: "move-state",
      tool: "fs",
      args: ["move", ".wrangler/state", `${PACKAGE_DIR}/state-${stamp}`],
      writes: true,
      touches: "local .wrangler/state",
    });
  }
  if (options.reset && options.to === "preview") {
    steps.push(
      {
        id: "bookmark",
        tool: "wrangler",
        args: ["d1", "time-travel", "info", db, "--json", ...NO_ENV],
        writes: false,
        touches: `reads the Time Travel bookmark of preview database ${db}`,
      },
      {
        id: "list-tables",
        tool: "wrangler",
        args: [
          "d1",
          "execute",
          db,
          "--remote",
          "--json",
          "--command",
          "SELECT type, name, sql FROM sqlite_master",
          ...NO_ENV,
        ],
        writes: false,
        touches: `reads the schema of preview database ${db}`,
      },
      {
        id: "drop",
        tool: "wrangler",
        args: ["d1", "execute", db, "--remote", "--file", `${PACKAGE_DIR}/drop-${stamp}.sql`, ...NO_ENV],
        writes: true,
        touches: `drops every table in preview database ${db}`,
      },
    );
  }
  steps.push(
    {
      id: "analyze",
      tool: "emdash",
      args: ["site", "import", pkg, "--analyze", "--url", targetUrl],
      writes: false,
      touches: `reads ${options.to} site`,
    },
    {
      id: "confirm-import",
      tool: "emdash",
      args: ["site", "import", pkg, "--plan", "<digest>", "--confirm", "--url", targetUrl],
      writes: true,
      touches: `imports into the ${options.to} site`,
    },
  );
  return steps;
}

function quote(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export function dropStatements(rows: MasterRow[]): string[] {
  const kept = rows.filter((r) => !r.name.startsWith("sqlite_") && !r.name.startsWith("_cf_"));
  const virtual = kept
    .filter((r) => r.type === "table" && /^\s*CREATE\s+VIRTUAL\s+TABLE/i.test(r.sql ?? ""))
    .map((r) => r.name);
  const isShadow = (name: string) => virtual.some((v) => name.startsWith(`${v}_`));
  const names = (type: string) => kept.filter((r) => r.type === type).map((r) => r.name);
  const tables = names("table").filter((n) => virtual.includes(n) || !isShadow(n));
  return [
    "PRAGMA defer_foreign_keys = on;",
    ...names("trigger").map((n) => `DROP TRIGGER IF EXISTS ${quote(n)};`),
    ...names("view").map((n) => `DROP VIEW IF EXISTS ${quote(n)};`),
    ...tables.map((n) => `DROP TABLE IF EXISTS ${quote(n)};`),
  ];
}

export function redact(text: string, secrets: Array<string | undefined>): string {
  const list = secrets.filter((s): s is string => Boolean(s)).sort((a, b) => b.length - a.length);
  let out = text;
  for (const s of list) out = out.replaceAll(s, "[redacted]");
  return out;
}
