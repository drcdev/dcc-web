/**
 * Idempotent draft writer for the content migration scripts (slices 8 to 11, deleted in slice 12).
 *
 * Takes the entries `mapEntries` returns and writes the ones whose slug is not yet in the target
 * collection, as drafts, matched by slug so a re-run creates and uploads nothing. It talks to EmDash
 * through `WriterClient`, a narrow slice of `EmDashClient` that has no way to publish, update,
 * schedule or delete, so the guarantee is in the type and not only in the code.
 */
import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import type { MappedEntry } from "./entries.ts";

type TermInfo = { id: string; slug: string; label: string };

/** What the writer may call. `EmDashClient` satisfies it. */
export interface WriterClient {
	list(collection: string, options?: { limit?: number; cursor?: string }): Promise<{
		items: Array<{ id: string; slug: string | null }>;
		nextCursor?: string;
	}>;
	create(
		collection: string,
		input: {
			data: Record<string, unknown>;
			slug?: string;
			status?: string;
			taxonomies?: Record<string, string[]>;
			references?: Record<string, string[]>;
		},
	): Promise<{ id: string }>;
	mediaUpload(
		file: Uint8Array | Blob,
		filename: string,
		options?: { alt?: string; caption?: string; contentType?: string },
	): Promise<{ id: string; url: string; width?: number; height?: number }>;
	terms(taxonomy: string, options?: { limit?: number; cursor?: string }): Promise<{
		items: Array<{ id: string; slug: string; label: string }>;
		nextCursor?: string;
	}>;
	/**
	 * The endpoint answers `{ term }`; the client's type says a bare term, so the writer takes either.
	 */
	createTerm(
		taxonomy: string,
		input: { slug: string; label: string },
	): Promise<TermInfo | { term: TermInfo }>;
}

/** What the media upload returns: the id, the address and the size EmDash measured. */
type Uploaded = { id: string; url: string; width?: number; height?: number };

export interface WriteOptions {
	/** Reads a local picture; defaults to the file system. */
	readFile?: (path: string) => Promise<Uint8Array>;
}

export interface SummaryReportLine {
	collection: string;
	slug: string;
	kind: string;
	message: string;
}

export interface WriteSummary {
	created: Array<{ collection: string; slug: string; id: string }>;
	skipped: Array<{ collection: string; slug: string }>;
	uploaded: number;
	termsCreated: number;
	report: SummaryReportLine[];
}

const CONTENT_TYPES: Record<string, string> = {
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".avif": "image/avif",
	".gif": "image/gif",
};

const slugify = (name: string): string =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

const titleCase = (slug: string): string => slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

type Blocks = Array<Record<string, unknown>>;

export async function writeEntries(
	entries: MappedEntry[],
	client: WriterClient,
	options: WriteOptions = {},
): Promise<WriteSummary> {
	const read = options.readFile ?? ((path: string) => readFile(path));
	const summary: WriteSummary = { created: [], skipped: [], uploaded: 0, termsCreated: 0, report: [] };

	// Slug to id per collection, loaded once and kept current as entries are created.
	const known = new Map<string, Map<string, string>>();
	async function idsIn(collection: string): Promise<Map<string, string>> {
		let ids = known.get(collection);
		if (!ids) {
			ids = new Map();
			let cursor: string | undefined;
			do {
				const page = await client.list(collection, { limit: 100, ...(cursor ? { cursor } : {}) });
				for (const item of page.items) if (item.slug) ids.set(item.slug, item.id);
				cursor = page.nextCursor;
			} while (cursor);
			known.set(collection, ids);
		}
		return ids;
	}

	// Terms per taxonomy, matched by slug or by label so a tag typed as a name finds its term.
	const termCache = new Map<string, Array<{ slug: string; label: string }>>();
	async function termSlug(taxonomy: string, raw: string): Promise<string> {
		let terms = termCache.get(taxonomy);
		if (!terms) {
			terms = [];
			let cursor: string | undefined;
			do {
				const page = await client.terms(taxonomy, { limit: 100, ...(cursor ? { cursor } : {}) });
				terms.push(...page.items);
				cursor = page.nextCursor;
			} while (cursor);
			termCache.set(taxonomy, terms);
		}
		const wanted = slugify(raw);
		const found = terms.find((t) => t.slug === raw || t.slug === wanted || t.label.toLowerCase() === raw.toLowerCase());
		if (found) return found.slug;
		const response = await client.createTerm(taxonomy, {
			slug: wanted,
			label: taxonomy === "category" ? titleCase(wanted) : raw,
		});
		const created = "term" in response ? response.term : response;
		terms.push(created);
		summary.termsCreated++;
		return created.slug;
	}

	// One upload per file in a run.
	const uploads = new Map<string, Uploaded>();
	async function upload(path: string, alt?: string, caption?: string): Promise<Uploaded> {
		const cached = uploads.get(path);
		if (cached) return cached;
		const item = await client.mediaUpload(await read(path), basename(path), {
			...(alt ? { alt } : {}),
			...(caption ? { caption } : {}),
			contentType: CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream",
		});
		summary.uploaded++;
		uploads.set(path, item);
		return item;
	}

	const note = (entry: MappedEntry, kind: string, message: string) =>
		summary.report.push({ collection: entry.collection, slug: entry.slug, kind, message });

	async function write(entry: MappedEntry): Promise<void> {
		const ids = await idsIn(entry.collection);
		if (ids.has(entry.slug)) {
			summary.skipped.push({ collection: entry.collection, slug: entry.slug });
			note(entry, "skipped", "already exists; left unchanged");
			return;
		}
		for (const line of entry.report) note(entry, line.kind, line.message);

		const data = structuredClone(entry.data);
		const dropped = new Set<string>();
		for (const image of entry.images) {
			if (extname(image.src).toLowerCase() === ".svg") {
				note(entry, "svg", `${image.field}: ${basename(image.src)} is an SVG; upload it by hand through the diagram field`);
				dropped.add(image.src);
				continue;
			}
			let item: Uploaded;
			try {
				item = await upload(image.src, image.alt, image.caption);
			} catch (error) {
				note(entry, "image-missing", `${image.field}: ${basename(image.src)} could not be uploaded (${(error as Error).message})`);
				dropped.add(image.src);
				continue;
			}
			// A picture inside a body field (content, content_after) is swapped in below, not stored as an image field.
			if (Array.isArray(data[image.field])) continue;
			data[image.field] = {
				provider: "local",
				id: item.id,
				src: item.url,
				...(image.alt ? { alt: image.alt } : {}),
				...(image.caption ? { caption: image.caption } : {}),
			};
		}
		// Body pictures: swap each local path for the uploaded url and media id, or drop what could not go up.
		for (const [field, value] of Object.entries(data)) {
			if (!Array.isArray(value)) continue;
			data[field] = (value as Blocks).flatMap((block) => {
				const asset = block._type === "image" ? (block.asset as { url?: string } | undefined) : undefined;
				const path = asset?.url;
				if (!path) return [block];
				if (dropped.has(path)) return [];
				const item = uploads.get(path);
				if (!item) return [block];
				// The upload measured the picture; EmDash does not do this for a picture inside a body field.
				const size = item.width && item.height ? { width: item.width, height: item.height } : {};
				if (!size.width) note(entry, "image-size", `${field}: ${basename(path)} came back with no width or height; set them in the admin`);
				return [{ ...block, ...size, asset: { url: item.url, _ref: item.id } }];
			});
		}

		const taxonomies: Record<string, string[]> = {};
		for (const [taxonomy, names] of Object.entries(entry.taxonomies)) {
			taxonomies[taxonomy] = [];
			for (const name of names) taxonomies[taxonomy].push(await termSlug(taxonomy, name));
		}

		const references: Record<string, string[]> = {};
		for (const relation of entry.relations) {
			const resolved: string[] = [];
			for (const target of relation.targets) {
				const id = (await idsIn(target.collection)).get(target.slug);
				if (id) resolved.push(id);
				else note(entry, "relation", `${relation.field}: ${target.collection}/${target.slug} not found; relation left out`);
			}
			if (resolved.length) references[relation.field] = resolved;
		}

		const created = await client.create(entry.collection, {
			slug: entry.slug,
			status: "draft",
			data,
			...(Object.keys(taxonomies).length ? { taxonomies } : {}),
			...(Object.keys(references).length ? { references } : {}),
		});
		ids.set(entry.slug, created.id);
		summary.created.push({ collection: entry.collection, slug: entry.slug, id: created.id });
	}

	// An entry waits for the entries in this run that it points at, so a relation resolves
	// whatever the order of the files. A cycle is written anyway and the relation is reported.
	let pending = [...entries];
	while (pending.length) {
		const waiting = new Set(pending.map((e) => `${e.collection}/${e.slug}`));
		const ready = pending.filter((e) =>
			e.relations.every((r) => r.targets.every((t) => !waiting.has(`${t.collection}/${t.slug}`) || (t.collection === e.collection && t.slug === e.slug))),
		);
		const batch = ready.length ? ready : [pending[0]];
		for (const entry of batch) await write(entry);
		pending = pending.filter((e) => !batch.includes(e));
	}
	return summary;
}
