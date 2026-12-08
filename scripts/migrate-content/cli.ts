/**
 * Command line for the content migration scripts (slices 8 to 11, deleted in slice 12).
 *
 * Don runs this, with his own EmDash token, against the site that is being moved in each slice.
 * Agents never run it against a deployed site (roadmap decision 14); under `astro dev` it is
 * exercised with `--dev-bypass`, which needs no token.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { EmDashClient } from "emdash/client";
import { customHeadersInterceptor, parseHeaderStrings } from "emdash/client/cf-access";
import { collectionOrder, mapEntries, type EmDashCollection } from "./entries.ts";
import { mapMenus, writeMenus, type MenuClient } from "./menus.ts";
import type { PageCounts } from "./entries.ts";
import { comparePage, writeEntries, type PageComparison, type WriterClient } from "./write.ts";

export interface CliOptions {
	collections: EmDashCollection[];
	contentRoot: string;
	dryRun: boolean;
	devBypass: boolean;
	help: boolean;
}

export const helpText = `Usage: node scripts/migrate-content/cli.ts [options]

Reads the content files and writes each entry to EmDash as a draft, matched by slug: an entry that
already exists is left alone, so a re-run creates and uploads nothing. Nothing is published,
updated, scheduled or deleted. With the pages collection it then writes the header and footer
menus (an item whose label and target exist is skipped) and prints, for each page, the counts of
paragraphs, headings, list items, links, pictures and table rows in the file against the entry.

Who runs it: Don, with his own token, against production in slices 8 to 11. Agents run it only with
--dry-run, or with --dev-bypass against a local astro dev. It is deleted in slice 12.

Options:
  --collection <name>   posts, projects, pages, career_steps, reading_paths or now. Repeatable.
                        Default: all six.
  --content-root <dir>  Where the content files are. Default: src/content.
  --dry-run             Map the files and print the report. Writes nothing; needs no environment.
  --dev-bypass          Use EmDash's dev bypass instead of a token. Local astro dev only; the
                        EMDASH_URL must be a loopback address.
  --help                Show this text.

Environment:
  EMDASH_URL      Base URL of the EmDash site (required unless --dry-run).
  EMDASH_TOKEN    API token (required unless --dry-run or --dev-bypass). Never printed.
  EMDASH_HEADERS  Optional Cloudflare Access service-token headers, one "Name: Value" per line.

The report is printed and written to .cache/migrate-content/report.json.
`;

/** Whether `--dev-bypass` may target this URL: only a loopback host (a local astro dev). */
export function isLoopbackUrl(url: string): boolean {
	return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
}

export function parseCliArgs(argv: string[]): CliOptions {
	const { values } = parseArgs({
		args: argv,
		strict: true,
		options: {
			collection: { type: "string", multiple: true },
			"content-root": { type: "string" },
			"dry-run": { type: "boolean" },
			"dev-bypass": { type: "boolean" },
			help: { type: "boolean" },
		},
	});
	const collections = (values.collection ?? []).map((name) => {
		if (!(collectionOrder as readonly string[]).includes(name)) {
			throw new Error(`Unknown collection "${name}". Choose from ${collectionOrder.join(", ")}.`);
		}
		return name as EmDashCollection;
	});
	return {
		collections,
		contentRoot: values["content-root"] ?? "src/content",
		dryRun: values["dry-run"] ?? false,
		devBypass: values["dev-bypass"] ?? false,
		help: values.help ?? false,
	};
}

/** What `run` talks to; tests give it fakes, `main` gives it the real client. */
export interface Clients {
	writer: WriterClient;
	menus?: MenuClient;
}

export interface RunDeps {
	env: Record<string, string | undefined>;
	print: (line: string) => void;
	save: (file: string, text: string) => void;
	makeClients?: (settings: { baseUrl: string; token?: string; devBypass: boolean; headers: Record<string, string> }) => Clients;
}

function realClients(settings: { baseUrl: string; token?: string; devBypass: boolean; headers: Record<string, string> }): Clients {
	const client = new EmDashClient({
		baseUrl: settings.baseUrl,
		...(settings.devBypass ? { devBypass: true } : { token: settings.token }),
		...(Object.keys(settings.headers).length ? { interceptors: [customHeadersInterceptor(settings.headers)] } : {}),
	});
	const raw = client as unknown as { request(method: string, path: string, body?: unknown): Promise<unknown> };
	return {
		writer: client as WriterClient,
		menus: {
			menu: (name) => client.menu(name),
			createMenuItem: async (name, input) => {
				const created = (await raw.request("POST", `/menus/${encodeURIComponent(name)}/items`, input)) as { id?: string } | undefined;
				return { id: created?.id };
			},
		},
	};
}

function secretsOf(env: RunDeps["env"], headers: Record<string, string>): string[] {
	const found = [env.EMDASH_TOKEN, ...Object.values(headers)];
	if (env.EMDASH_URL && !isLoopbackUrl(env.EMDASH_URL)) found.push(env.EMDASH_URL, new URL(env.EMDASH_URL).host);
	return found.filter((value): value is string => typeof value === "string" && value.length >= 4);
}

/** Replaces every secret, longest first, in what is printed or saved (FR-020a). */
export function redact(text: string, secrets: readonly string[]): string {
	let out = text;
	for (const secret of [...secrets].sort((a, b) => b.length - a.length)) out = out.split(secret).join("[redacted]");
	return out;
}

export async function run(argv: string[], deps: RunDeps): Promise<{ failed: boolean }> {
	const options = parseCliArgs(argv);
	if (options.help) {
		deps.print(helpText.trimEnd());
		return { failed: false };
	}
	const { env } = deps;
	const headers = parseHeaderStrings((env.EMDASH_HEADERS ?? "").split("\n").map((l) => l.trim()).filter(Boolean));
	const secrets = secretsOf(env, headers);
	const out = (line: string) => deps.print(redact(line, secrets));

	const collections = options.collections.length ? options.collections : collectionOrder;
	const entries = mapEntries(options.contentRoot, collections);
	const counts: Record<string, number> = {};
	for (const entry of entries) counts[entry.collection] = (counts[entry.collection] ?? 0) + 1;
	const writesMenus = collections.includes("pages");
	const links = writesMenus ? mapMenus(options.contentRoot) : [];

	let result: { report: unknown[]; errors?: unknown[]; [key: string]: unknown };
	let failed = false;
	const pageLines: string[] = [];
	const menuLines: string[] = [];
	if (options.dryRun) {
		const pages = entries.flatMap((e) => {
			const compared = comparePage(e, e.data, e.images.filter((i) => !Array.isArray(e.data[i.field])).length);
			return compared ? [{ ...compared.page, errors: compared.errors }] : [];
		});
		result = {
			dryRun: true,
			mapped: counts,
			menus: links,
			pages,
			report: entries.flatMap((e) => e.report.map((r) => ({ collection: e.collection, slug: e.slug, ...r }))),
		};
		for (const page of pages) pageLines.push(...describePage(page));
	} else {
		const baseUrl = env.EMDASH_URL;
		if (!baseUrl) throw new Error("EMDASH_URL is not set.");
		const token = env.EMDASH_TOKEN;
		if (options.devBypass) {
			if (!isLoopbackUrl(baseUrl)) {
				throw new Error("--dev-bypass works only against a local astro dev (a loopback EMDASH_URL).");
			}
		} else if (!token) {
			throw new Error("EMDASH_TOKEN is not set.");
		}
		const clients = (deps.makeClients ?? realClients)({ baseUrl, token, devBypass: options.devBypass, headers });
		const summary = await writeEntries(entries, clients.writer);
		let menus: Awaited<ReturnType<typeof writeMenus>> | undefined;
		// A run that stopped on a thrown error writes no menu: the pages the menus point at may not all exist.
		if (links.length && !summary.stopped) {
			if (!clients.menus) throw new Error("No menu client.");
			const pageIds: Record<string, string> = {};
			for (const [key, id] of Object.entries(summary.ids)) if (key.startsWith("pages/")) pageIds[key.slice("pages/".length)] = id;
			menus = await writeMenus(links, pageIds, clients.menus);
			for (const line of menus.report) {
				summary.report.push({ collection: "menus", slug: `${line.menu}/${line.label}`, kind: line.kind, message: line.message });
				summary.errors.push({ collection: "menus", slug: `${line.menu}/${line.label}`, kind: line.kind, message: line.message });
			}
			menuLines.push(`Menus: created ${menus.created.length}, skipped ${menus.skipped.length}.`);
		}
		failed = summary.errors.length > 0;
		result = { dryRun: false, mapped: counts, ...summary, ...(menus ? { menus } : {}) };
		for (const page of summary.pages) pageLines.push(...describePage(page));
	}

	const file = ".cache/migrate-content/report.json";
	deps.save(file, redact(`${JSON.stringify(result, null, "\t")}\n`, secrets));
	const r = result as { stopped?: boolean; report: unknown[]; errors?: Array<{ collection: string; slug: string; kind: string; message: string }>; created?: Array<{ collection: string; slug: string }>; skipped?: unknown[]; uploaded?: number; termsCreated?: number };
	out(`Mapped: ${JSON.stringify(counts)}`);
	if (!options.dryRun) {
		out(`Created ${r.created?.length}, skipped ${r.skipped?.length}, uploaded ${r.uploaded}, terms created ${r.termsCreated}.`);
	}
	if (r.stopped) out(`Created before the error: ${r.created?.length ? r.created.map((c) => `${c.collection}/${c.slug}`).join(", ") : "nothing"}`);
	for (const line of menuLines) out(line);
	for (const line of pageLines) out(line);
	for (const e of r.errors ?? []) out(`ERROR [${e.kind}] ${e.collection}/${e.slug}: ${e.message}`);
	out(`${r.report.length} report lines written to ${file}`);
	if (failed) out(`${r.errors?.length} error(s): the round must stop here, fix the cause and run again.`);
	return { failed };
}

type PageLine = PageComparison & { errors?: string[] };

function describePage(page: PageLine): string[] {
	const show = (c: PageCounts) => `paragraphs ${c.paragraphs}, headings ${c.headings}, list items ${c.listItems}, links ${c.links}, pictures ${c.pictures}, table rows ${c.tableRows}`;
	return [
		`Page ${page.slug}:`,
		`  file:  ${show(page.file)}`,
		`  entry: ${show(page.entry)}`,
		...page.differences.map((d) => `  difference, ${d.metric} ${d.file} to ${d.entry}: ${d.reason}`),
		...(page.errors ?? []).map((e) => `  UNEXPLAINED ${e}`),
	];
}

async function main(): Promise<void> {
	const { failed } = await run(process.argv.slice(2), {
		env: process.env,
		print: (line) => console.log(line),
		save: (file, text) => {
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, text);
		},
	});
	if (failed) process.exitCode = 1;
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
