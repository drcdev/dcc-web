/**
 * The model step of Don's page migration round (spec 055, FR-015, research R8 and R10).
 *
 * One change to a deployed EmDash site that its seed cannot make, because the seed runs only on a
 * fresh database: the `pages` collection's `path` field gets the new rule, which also refuses
 * addresses under `interactive`, `500` and `pages` (the list is PAGE_RESERVED_SEGMENTS in
 * src/lib/content-model.ts; seed/seed.json holds the same rule and a test holds them equal).
 *
 * The trap (slice 10, R8): the field update API requires the `validation` key and stores whatever it
 * is given, so `null` or a part of the rule would silently erase the rule. So the step reads the
 * stored rule and goes on only if it is one of the two earlier committed rules (listed below with
 * the commit each came from) or already the new one; it sends the WHOLE new rule, reads the field
 * again and stops the round if the read-back is not exactly the new rule. It never sends `required`,
 * `unique` or a label. It is safe to run again: a rule that is already the new one is left alone.
 *
 * Don runs it through scripts/operations/migrate-pages.sh. Agents run it only with --dev-bypass
 * against a local astro dev. It prints no token and no header value.
 *
 *   node scripts/operations/page-model.ts [--dev-bypass]
 * Environment: EMDASH_URL, EMDASH_TOKEN (not with --dev-bypass), EMDASH_HEADERS (Cloudflare Access).
 */
import { parseArgs } from "node:util";

import { PAGE_PATH } from "../../src/lib/content-model.ts";

const FIELD_PATH = "/schema/collections/pages/fields/path";

/** The rule the live field must hold when this step has run: the one in seed/seed.json. */
export const NEW_RULE: Record<string, unknown> = { pattern: PAGE_PATH.source };

/**
 * The two earlier committed rules a live database may still hold, each with where it came from.
 * Slice 8 changed the committed model only, so a database may still hold slice 6's rule.
 */
export const OLD_RULES: Array<{ rule: Record<string, unknown>; source: string }> = [
	{
		rule: { pattern: String.raw`^\/(?!(?:writing|projects|api|files|404)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$` },
		source: "slice 6, commit aeddbb98 (seed/seed.json)",
	},
	{
		rule: { pattern: String.raw`^\/(?!(?:writing|projects|interactive|api|files|404)(?:\/|$))(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$` },
		source: "slice 8, commit 2f32aa34 (seed/seed.json)",
	},
];

/** What the step needs from EmDash: one JSON request against /_emdash/api, returning `data`. */
export interface ModelApi {
	request(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<unknown>;
}

export interface PageModelResult {
	path: "changed" | "already set";
	pattern: string;
	/** Which earlier rule was replaced, when it changed. */
	replaced?: string;
}

/** A failure with a message written for Don, saying what is and is not changed. */
export class ModelError extends Error {}

function sameRule(a: unknown, b: unknown): boolean {
	return canonical(a) === canonical(b);
}

function canonical(value: unknown): string {
	if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	const entries = Object.entries(value as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y));
	return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

async function readRule(api: ModelApi): Promise<unknown> {
	const response = (await api.request("GET", FIELD_PATH)) as { item?: unknown } | null;
	const field = ((response?.item ?? response) ?? {}) as { validation?: unknown };
	return field.validation === undefined ? null : field.validation;
}

export async function applyPageModel(api: ModelApi): Promise<PageModelResult> {
	const stored = await readRule(api);
	if (sameRule(stored, NEW_RULE)) return { path: "already set", pattern: PAGE_PATH.source };

	const known = OLD_RULES.find((old) => sameRule(stored, old.rule));
	if (!known) {
		throw new ModelError(
			`The path field's stored rule is not one this step knows. Nothing was changed. It found: ${JSON.stringify(stored)}. ` +
				`Known earlier rules: ${OLD_RULES.map((o) => o.source).join("; ")}. Look at the rule in the admin (Content model, Pages, Path) before anything else.`,
		);
	}

	await api.request("PUT", FIELD_PATH, { validation: NEW_RULE });

	const readBack = await readRule(api);
	if (!sameRule(readBack, NEW_RULE)) {
		throw new ModelError(
			`The read-back of the path field's rule is not the new rule (found ${JSON.stringify(readBack)}): the update ${readBack === null ? "dropped the rule" : "stored something else"}. ` +
				`The round stops. Put the rule back: send a PUT with validation ${JSON.stringify(NEW_RULE)} to ${FIELD_PATH}.`,
		);
	}
	return { path: "changed", pattern: PAGE_PATH.source, replaced: known.source };
}

export interface RunOptions {
	argv: string[];
	env: Record<string, string | undefined>;
	write: (text: string) => void;
	makeApi?: (settings: { baseUrl: string; token?: string; devBypass: boolean; headers: Record<string, string> }) => ModelApi;
}

async function defaultApi(settings: { baseUrl: string; token?: string; devBypass: boolean; headers: Record<string, string> }): Promise<ModelApi> {
	const { EmDashClient } = await import("emdash/client");
	const { customHeadersInterceptor } = await import("emdash/client/cf-access");
	const client = new EmDashClient({
		baseUrl: settings.baseUrl,
		...(settings.devBypass ? { devBypass: true } : { token: settings.token }),
		...(Object.keys(settings.headers).length ? { interceptors: [customHeadersInterceptor(settings.headers)] } : {}),
	}) as unknown as { request: ModelApi["request"] };
	return { request: (method, path, body) => client.request(method, path, body) };
}

function parseHeaders(text: string | undefined): Record<string, string> {
	const headers: Record<string, string> = {};
	for (const line of (text ?? "").split("\n")) {
		const at = line.indexOf(":");
		if (at < 1) continue;
		const name = line.slice(0, at).trim();
		const value = line.slice(at + 1).trim();
		if (name && value) headers[name] = value;
	}
	return headers;
}

/** Runs the step; returns the exit code. Everything printed goes through `write`. */
export async function runPageModelStep(options: RunOptions): Promise<number> {
	const { env, write } = options;
	try {
		const { values } = parseArgs({ args: options.argv, strict: true, options: { "dev-bypass": { type: "boolean" } } });
		const devBypass = values["dev-bypass"] ?? false;
		const baseUrl = env.EMDASH_URL;
		if (!baseUrl) throw new ModelError("EMDASH_URL is not set.");
		if (devBypass) {
			if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseUrl).hostname)) {
				throw new ModelError("--dev-bypass works only against a local astro dev (a loopback EMDASH_URL).");
			}
		} else if (!env.EMDASH_TOKEN) {
			throw new ModelError("EMDASH_TOKEN is not set.");
		}
		const settings = { baseUrl, token: env.EMDASH_TOKEN, devBypass, headers: parseHeaders(env.EMDASH_HEADERS) };
		const api = options.makeApi ? options.makeApi(settings) : await defaultApi(settings);
		const result = await applyPageModel(api);
		write(
			result.path === "changed"
				? `Path rule: changed (replaced the ${result.replaced}; read back equal to seed/seed.json).\n`
				: "Path rule: already set (equal to seed/seed.json; nothing changed).\n",
		);
		return 0;
	} catch (error) {
		write(`Model step failed: ${error instanceof Error ? error.message : String(error)}\n`);
		return 1;
	}
}

if (import.meta.main) {
	process.exitCode = await runPageModelStep({
		argv: process.argv.slice(2),
		env: process.env,
		write: (text) => void process.stdout.write(text),
	});
}
