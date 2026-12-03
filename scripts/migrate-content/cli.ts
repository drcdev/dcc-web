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
import { customHeadersInterceptor, resolveCustomHeaders } from "emdash/client/cf-access";
import { collectionOrder, mapEntries, type EmDashCollection } from "./entries.ts";
import { writeEntries, type WriterClient } from "./write.ts";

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
updated, scheduled or deleted.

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

async function main(): Promise<void> {
	const options = parseCliArgs(process.argv.slice(2));
	if (options.help) {
		process.stdout.write(helpText);
		return;
	}
	const entries = mapEntries(options.contentRoot, options.collections.length ? options.collections : collectionOrder);
	const counts: Record<string, number> = {};
	for (const entry of entries) counts[entry.collection] = (counts[entry.collection] ?? 0) + 1;

	let result: unknown;
	if (options.dryRun) {
		result = {
			dryRun: true,
			mapped: counts,
			report: entries.flatMap((e) => e.report.map((r) => ({ collection: e.collection, slug: e.slug, ...r }))),
		};
	} else {
		const baseUrl = process.env.EMDASH_URL;
		if (!baseUrl) throw new Error("EMDASH_URL is not set.");
		const token = process.env.EMDASH_TOKEN;
		if (options.devBypass) {
			if (!isLoopbackUrl(baseUrl)) {
				throw new Error("--dev-bypass works only against a local astro dev (a loopback EMDASH_URL).");
			}
		} else if (!token) {
			throw new Error("EMDASH_TOKEN is not set.");
		}
		const headers = resolveCustomHeaders();
		const client = new EmDashClient({
			baseUrl,
			...(options.devBypass ? { devBypass: true } : { token }),
			...(Object.keys(headers).length ? { interceptors: [customHeadersInterceptor(headers)] } : {}),
		});
		const summary = await writeEntries(entries, client as WriterClient);
		result = { dryRun: false, mapped: counts, ...summary };
	}

	const file = ".cache/migrate-content/report.json";
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, `${JSON.stringify(result, null, "\t")}\n`);
	const r = result as { report: unknown[]; created?: unknown[]; skipped?: unknown[]; uploaded?: number; termsCreated?: number };
	console.log(`Mapped: ${JSON.stringify(counts)}`);
	if (!options.dryRun) {
		console.log(
			`Created ${r.created?.length}, skipped ${r.skipped?.length}, uploaded ${r.uploaded}, terms created ${r.termsCreated}.`,
		);
	}
	console.log(`${r.report.length} report lines written to ${file}`);
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
