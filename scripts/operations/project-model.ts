/**
 * The model step of Don's project migration round (spec 056, research R8 and R9).
 *
 * Two changes to a deployed EmDash site that its seed cannot make, because the seed runs only on a
 * fresh database:
 *   1. The Problem field's label states the rule: "Problem: one sentence, at most 140 characters,
 *      ending in . ? or !". EmDash has no help text for a content field, so the label is the place.
 *   2. The reusable `project-story` section (four headings and an empty comparison table), read from
 *      the `sections` entry in seed/seed.json and created only when it is absent.
 *
 * The trap (R8): the field update API requires the `validation` key and stores whatever it is given.
 * Sending `null` or a part of the rule would silently drop the 140-character limit and the
 * one-sentence pattern. So the step reads the stored rule, refuses to go on unless it is the rule it
 * expects, sends it back unchanged with the new label, reads the field again and fails if the label
 * is not the new one or the rule is not exactly as before. It never sends `required`. It is safe to
 * run again: a label that is already the new one is left alone, and a section that exists is never
 * touched.
 *
 * Don runs it through scripts/operations/migrate-projects.sh. Agents run it only with --dev-bypass
 * against a local astro dev. It prints no token and no header value.
 *
 *   node scripts/operations/project-model.ts [--dev-bypass]
 * Environment: EMDASH_URL, EMDASH_TOKEN (not with --dev-bypass), EMDASH_HEADERS (Cloudflare Access).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

export const NEW_LABEL = "Problem: one sentence, at most 140 characters, ending in . ? or !";
const FIELD_PATH = "/schema/collections/projects/fields/problem";
const SECTION_SLUG = "project-story";
const MAX_LENGTH = 140;

/** What the step needs from EmDash: one JSON request against /_emdash/api, returning `data`. */
export interface ModelApi {
	request(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<unknown>;
}

export interface ModelResult {
	label: "changed" | "already set";
	maxLength: number;
	pattern: string;
	section: "created" | "present";
}

type Validation = Record<string, unknown>;

/** A failure with a message written for Don, saying what is and is not changed. */
export class ModelError extends Error {}

function unwrapField(response: unknown): { label?: unknown; validation?: unknown } {
	const item = (response as { item?: unknown } | null)?.item ?? response;
	return (item ?? {}) as { label?: unknown; validation?: unknown };
}

async function readField(api: ModelApi): Promise<{ label: unknown; validation: Validation | null }> {
	const field = unwrapField(await api.request("GET", FIELD_PATH));
	const validation = field.validation && typeof field.validation === "object" ? (field.validation as Validation) : null;
	return { label: field.label, validation };
}

function checkRule(validation: Validation | null, when: "stored" | "read back", before?: Validation): { maxLength: number; pattern: string } {
	if (!validation) {
		throw new ModelError(
			when === "stored"
				? "The Problem field has no validation rule stored, so the 140-character limit and the one-sentence pattern are already missing. Nothing was changed. Restore the rule first (docs/operations.md)."
				: "The read-back shows the Problem field with no validation rule: the update dropped the 140-character limit and the one-sentence pattern. The label may have changed. Restore the rule with the stored values before anything else.",
		);
	}
	if (validation.maxLength !== MAX_LENGTH) {
		throw new ModelError(
			`The Problem field's ${when} maxLength is ${JSON.stringify(validation.maxLength)}, not ${MAX_LENGTH}.${when === "stored" ? " Nothing was changed." : " The update altered the limit; restore it."}`,
		);
	}
	if (typeof validation.pattern !== "string" || validation.pattern === "") {
		throw new ModelError(
			`The Problem field's ${when} rule has no pattern.${when === "stored" ? " Nothing was changed." : " The update dropped the one-sentence pattern; restore it."}`,
		);
	}
	if (before && JSON.stringify(sorted(before)) !== JSON.stringify(sorted(validation))) {
		throw new ModelError(
			"The Problem field's rule after the update is not as before (maxLength and pattern, or another key, differ). Restore the stored rule.",
		);
	}
	return { maxLength: MAX_LENGTH, pattern: validation.pattern };
}

function sorted(value: Validation): Array<[string, unknown]> {
	return Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
}

async function applyLabel(api: ModelApi): Promise<Omit<ModelResult, "section">> {
	const stored = await readField(api);
	const rule = checkRule(stored.validation, "stored");
	if (stored.label === NEW_LABEL) return { label: "already set", ...rule };

	await api.request("PUT", FIELD_PATH, { label: NEW_LABEL, validation: stored.validation });

	const after = await readField(api);
	if (after.label !== NEW_LABEL) {
		throw new ModelError(`The Problem field's label reads ${JSON.stringify(after.label)} after the update, not the new label.`);
	}
	const readBack = checkRule(after.validation, "read back", stored.validation ?? undefined);
	return { label: "changed", ...readBack };
}

async function applySection(api: ModelApi, seedSection: Record<string, unknown>): Promise<ModelResult["section"]> {
	try {
		await api.request("GET", `/sections/${SECTION_SLUG}`);
		return "present";
	} catch (error) {
		if ((error as { status?: number }).status !== 404) throw error;
	}
	await api.request("POST", "/sections", {
		slug: seedSection.slug,
		title: seedSection.title,
		...(seedSection.description ? { description: seedSection.description } : {}),
		...(seedSection.keywords ? { keywords: seedSection.keywords } : {}),
		content: seedSection.content,
		source: "user",
	});
	await api.request("GET", `/sections/${SECTION_SLUG}`);
	return "created";
}

export async function applyProjectModel(api: ModelApi, seedSection: Record<string, unknown>): Promise<ModelResult> {
	const label = await applyLabel(api);
	const section = await applySection(api, seedSection);
	return { ...label, section };
}

function readSeedSection(root: string): Record<string, unknown> {
	const seed = JSON.parse(readFileSync(join(root, "seed", "seed.json"), "utf8")) as { sections?: Array<Record<string, unknown>> };
	const found = seed.sections?.find((s) => s.slug === SECTION_SLUG);
	if (!found) throw new ModelError(`seed/seed.json has no "${SECTION_SLUG}" section to create.`);
	return found;
}

export interface RunOptions {
	argv: string[];
	env: Record<string, string | undefined>;
	write: (text: string) => void;
	makeApi?: (settings: { baseUrl: string; token?: string; devBypass: boolean; headers: Record<string, string> }) => ModelApi;
	seedRoot?: string;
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
export async function runModelStep(options: RunOptions): Promise<number> {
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
		const root = options.seedRoot ?? join(import.meta.dirname, "..", "..");
		const result = await applyProjectModel(api, readSeedSection(root));
		write(`Label: ${result.label} (read back: maxLength ${result.maxLength}, pattern unchanged).\n`);
		write(`Section: ${result.section} (${SECTION_SLUG}).\n`);
		return 0;
	} catch (error) {
		write(`Model step failed: ${error instanceof Error ? error.message : String(error)}\n`);
		return 1;
	}
}

if (import.meta.main) {
	process.exitCode = await runModelStep({
		argv: process.argv.slice(2),
		env: process.env,
		write: (text) => void process.stdout.write(text),
	});
}
