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
import { countMetrics, type MappedEntry, type PageCounts } from "./entries.ts";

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

/** One page's counts in the file and in the entry, and each difference with the change that accounts for it. */
export interface PageComparison {
	slug: string;
	file: PageCounts;
	entry: PageCounts;
	differences: Array<{ metric: keyof PageCounts; file: number; entry: number; reason: string }>;
}

export interface WriteSummary {
	created: Array<{ collection: string; slug: string; id: string }>;
	skipped: Array<{ collection: string; slug: string }>;
	uploaded: number;
	termsCreated: number;
	report: SummaryReportLine[];
	/** What stops the round: a picture that did not upload, a count no accepted change explains. Also in `report`. */
	errors: SummaryReportLine[];
	/** Per page, the counts of the file against the entry (SC-002). */
	pages: PageComparison[];
	/** True when a write threw and the run stopped there; `created` holds what was written before it. */
	stopped?: boolean;
	/** Entry id by `collection/slug`, for every collection the run looked at. */
	ids: Record<string, string>;
}

/** Counts the entry-side of a page from the data that is written (or, in a dry run, mapped). */
export function countEntryData(data: Record<string, unknown>, fieldPictures: number): PageCounts {
	const counts: PageCounts = { paragraphs: 0, headings: 0, listItems: 0, links: 0, pictures: fieldPictures, tableRows: 0 };
	for (const value of Object.values(data)) {
		if (!Array.isArray(value)) continue;
		for (const block of value as Blocks) {
			if (block._type === "image") {
				counts.pictures++;
			} else if (block._type === "table") {
				counts.tableRows += Array.isArray(block.rows) ? block.rows.length : 0;
			} else if (block._type === "block") {
				const style = String(block.style ?? "normal");
				if (/^h[1-6]$/.test(style)) counts.headings++;
				else if (block.listItem) counts.listItems++;
				else counts.paragraphs++;
				counts.links += ((block.markDefs as Array<{ _type?: string }> | undefined) ?? []).filter((d) => d._type === "link").length;
			}
		}
	}
	if (typeof data.contact_note === "string") {
		const parts = data.contact_note.split(/\n[ \t]*\n/).filter((p) => p.trim() !== "");
		counts.paragraphs += parts.length;
	}
	return counts;
}

/**
 * Compares a page's file counts with its entry counts. A difference that the accepted changes of
 * FR-012 explain exactly is named with its reason; any other difference is an error (SC-002).
 */
export function comparePage(entry: MappedEntry, data: Record<string, unknown>, fieldPictures: number): { page: PageComparison; errors: string[] } | undefined {
	if (!entry.pageReport) return undefined;
	const file = entry.pageReport.file;
	const counted = countEntryData(data, fieldPictures);
	const page: PageComparison = { slug: entry.slug, file, entry: counted, differences: [] };
	const errors: string[] = [];
	for (const metric of countMetrics) {
		const actual = counted[metric] - file[metric];
		if (actual === 0) continue;
		const accepted = entry.pageReport.accepted.filter((a) => a.metric === metric);
		const expected = accepted.reduce((sum, a) => sum + a.delta, 0);
		if (expected === actual) {
			page.differences.push({ metric, file: file[metric], entry: counted[metric], reason: accepted.map((a) => a.reason).join("; ") });
		} else {
			errors.push(
				`${metric}: the file has ${file[metric]} and the entry has ${counted[metric]}${expected ? `, and the accepted changes explain ${expected > 0 ? "+" : ""}${expected}` : ", and no accepted change explains it"}`,
			);
		}
	}
	return { page, errors };
}

/** Counts the picture fields (`{ provider: "local", ... }`) in written data. */
function pictureFields(data: Record<string, unknown>): number {
	return Object.values(data).filter((v) => v && typeof v === "object" && !Array.isArray(v) && (v as { provider?: string }).provider === "local").length;
}

const describeCounts = (c: PageCounts): string =>
	`paragraphs ${c.paragraphs}, headings ${c.headings}, list items ${c.listItems}, links ${c.links}, pictures ${c.pictures}, table rows ${c.tableRows}`;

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
	const summary: WriteSummary = { created: [], skipped: [], uploaded: 0, termsCreated: 0, report: [], errors: [], pages: [], ids: {} };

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
	const fail = (entry: MappedEntry, kind: string, message: string) => {
		note(entry, kind, message);
		summary.errors.push({ collection: entry.collection, slug: entry.slug, kind, message });
	};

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
				fail(entry, "image-missing", `${image.field}: ${basename(image.src)} could not be uploaded (${(error as Error).message})`);
				dropped.add(image.src);
				continue;
			}
			// A picture inside a body field (content, content_after) is swapped in below, not stored as an image field.
			if (Array.isArray(data[image.field])) continue;
			data[image.field] = {
				provider: "local",
				id: item.id,
				src: item.url,
				...(item.width && item.height ? { width: item.width, height: item.height } : {}),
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

		// A reading path's items point at posts and projects by slug. A missing target is reported and the item stays.
		if (entry.collection === "reading_paths" && Array.isArray(data.items)) {
			for (const item of data.items as Array<{ kind?: string; entry?: string }>) {
				const target = item.kind === "project" ? "projects" : "posts";
				if (item.entry && !(await idsIn(target)).has(item.entry)) {
					note(entry, "path-item", `item ${target}/${item.entry} not found on the target; the item is kept, so repair it in the draft`);
				}
			}
		}

		const compared = comparePage(entry, data, pictureFields(data));
		if (compared) {
			summary.pages.push(compared.page);
			note(entry, "counts", `file: ${describeCounts(compared.page.file)}; entry: ${describeCounts(compared.page.entry)}`);
			for (const d of compared.page.differences) {
				note(entry, "count-difference", `${d.metric}: file ${d.file}, entry ${d.entry}: ${d.reason}`);
			}
			for (const message of compared.errors) fail(entry, "count-mismatch", message);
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
		for (const entry of batch) {
			try {
				await write(entry);
			} catch (error) {
				// Stop at the first error and keep what was created, so the caller can list it (spec 057 FR-019a).
				fail(entry, "create-failed", `the run stopped here: ${(error as Error).message}`);
				summary.stopped = true;
				return finish();
			}
		}
		pending = pending.filter((e) => !batch.includes(e));
	}
	return finish();

	function finish(): WriteSummary {
		for (const [collection, ids] of known) for (const [slug, id] of ids) summary.ids[`${collection}/${slug}`] = id;
		return summary;
	}
}
