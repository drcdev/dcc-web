import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

import { isLoopbackUrl, parseCliArgs, run } from "../../../scripts/migrate-content/cli.ts";
import type { MappedEntry } from "../../../scripts/migrate-content/entries.ts";
import { writeEntries, type WriterClient } from "../../../scripts/migrate-content/write.ts";

/** An in-memory stand-in for the slice of EmDashClient the writer may use. */
function fakeClient() {
	const calls: string[] = [];
	const entries = new Map<string, { id: string; slug: string; status: string; data: Record<string, unknown> }>();
	const terms = new Map<string, Array<{ id: string; slug: string; label: string }>>();
	const created: Array<{ collection: string; input: Record<string, unknown> }> = [];
	const uploads: Array<{ filename: string; alt?: string; caption?: string }> = [];
	let n = 0;
	const client: WriterClient = {
		async list(collection) {
			calls.push("list");
			return {
				items: [...entries.entries()]
					.filter(([key]) => key.startsWith(`${collection}/`))
					.map(([, item]) => ({ id: item.id, slug: item.slug })),
			};
		},
		async create(collection, input) {
			calls.push("create");
			created.push({ collection, input });
			const id = `id${++n}`;
			entries.set(`${collection}/${input.slug}`, { id, slug: String(input.slug), status: String(input.status), data: input.data });
			return { id };
		},
		async mediaUpload(_file, filename, options) {
			calls.push("mediaUpload");
			uploads.push({ filename, ...options });
			return { id: `media${++n}`, url: `/_emdash/api/media/file/${filename}`, width: 640, height: 480 };
		},
		async terms(taxonomy) {
			calls.push("terms");
			return { items: terms.get(taxonomy) ?? [] };
		},
		async createTerm(taxonomy, input) {
			calls.push("createTerm");
			const term = { id: `t${++n}`, slug: input.slug, label: input.label };
			terms.set(taxonomy, [...(terms.get(taxonomy) ?? []), term]);
			// EmDash's term endpoint wraps the new term: the client hands back { term }, not the term.
			return { term };
		},
	};
	return { client, calls, entries, terms, created, uploads };
}

function entry(collection: MappedEntry["collection"], slug: string, extra: Partial<MappedEntry> = {}): MappedEntry {
	return { collection, slug, status: "draft", data: { title: slug }, taxonomies: {}, images: [], relations: [], report: [], ...extra };
}

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "write-"));
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, "a.png"), "png");
	writeFileSync(join(dir, "b.svg"), "<svg/>");
});

describe("writeEntries", () => {
	it("creates every entry as a draft and never calls a publish-like method", async () => {
		const fake = fakeClient();
		const summary = await writeEntries([entry("posts", "one"), entry("pages", "two")], fake.client);
		expect(summary.created).toHaveLength(2);
		expect(fake.created.map((c) => c.input.status)).toEqual(["draft", "draft"]);
		const allowed = new Set(["list", "create", "mediaUpload", "terms", "createTerm"]);
		expect(fake.calls.filter((c) => !allowed.has(c))).toEqual([]);
		expect(Object.keys(fake.client).sort()).toEqual([...allowed].sort());
	});

	it("a second run creates and uploads nothing, and leaves the existing entry unchanged", async () => {
		const fake = fakeClient();
		const withImage = entry("posts", "one", {
			images: [{ field: "feature_image", src: join(dir, "a.png"), alt: "An A" }],
			taxonomies: { category: ["ai"], tag: ["Local first"] },
		});
		await writeEntries([withImage], fake.client);
		const snapshot = JSON.stringify([...fake.entries.entries()]);
		const termsBefore = JSON.stringify([...fake.terms.entries()]);
		const before = fake.calls.length;
		const second = await writeEntries([withImage], fake.client);
		expect(second.created).toEqual([]);
		expect(second.skipped).toEqual([{ collection: "posts", slug: "one" }]);
		expect(second.uploaded).toBe(0);
		expect(second.termsCreated).toBe(0);
		expect(fake.calls.slice(before).filter((c) => ["create", "mediaUpload", "createTerm"].includes(c))).toEqual([]);
		expect(JSON.stringify([...fake.entries.entries()])).toBe(snapshot);
		expect(JSON.stringify([...fake.terms.entries()])).toBe(termsBefore);
	});

	it("uploads a field image with its alt text and links the media id", async () => {
		const fake = fakeClient();
		await writeEntries(
			[entry("posts", "one", { images: [{ field: "feature_image", src: join(dir, "a.png"), alt: "An A", caption: "Cap" }] })],
			fake.client,
		);
		expect(fake.uploads).toEqual([{ filename: "a.png", alt: "An A", caption: "Cap", contentType: "image/png" }]);
		const data = fake.created[0].input.data as Record<string, { id?: string; src?: string; alt?: string }>;
		expect(data.feature_image.id).toMatch(/^media/);
		expect(data.feature_image.alt).toBe("An A");
	});

	it("leaves a second body field (content_after) as blocks when its picture is uploaded", async () => {
		const fake = fakeClient();
		const path = join(dir, "a.png");
		const after = [{ _type: "image", asset: { url: path }, alt: "x" }];
		await writeEntries(
			[entry("pages", "p", { data: { content: [], content_after: after }, images: [{ field: "content_after", src: path, alt: "x" }] })],
			fake.client,
		);
		const data = fake.created[0].input.data as { content_after: typeof after };
		expect(Array.isArray(data.content_after)).toBe(true);
		expect(data.content_after[0].asset).toMatchObject({ url: "/_emdash/api/media/file/a.png" });
	});

	it("swaps a body picture's local path for the uploaded url and media id, and uploads a file once", async () => {
		const fake = fakeClient();
		const path = join(dir, "a.png");
		const body = [{ _type: "image", asset: { url: path }, alt: "x" }];
		await writeEntries(
			[
				entry("posts", "one", { data: { content: body }, images: [{ field: "content", src: path, alt: "x" }] }),
				entry("posts", "two", { data: { content: structuredClone(body) }, images: [{ field: "content", src: path, alt: "x" }] }),
			],
			fake.client,
		);
		expect(fake.uploads).toHaveLength(1);
		const first = ((fake.created[0].input.data as { content: typeof body }).content)[0];
		expect(first.asset).toMatchObject({ url: "/_emdash/api/media/file/a.png", _ref: expect.stringMatching(/^media/) });
	});

	it("writes the width and height the upload returned onto a body picture", async () => {
		const fake = fakeClient();
		const path = join(dir, "a.png");
		const body = [{ _type: "image", asset: { url: path }, alt: "x" }];
		await writeEntries(
			[entry("posts", "one", { data: { content: body }, images: [{ field: "content", src: path, alt: "x" }] })],
			fake.client,
		);
		const first = ((fake.created[0].input.data as { content: typeof body }).content)[0];
		expect(first).toMatchObject({ width: 640, height: 480 });
	});

	it("reports a body picture whose upload returned no width or height, and still writes it", async () => {
		const fake = fakeClient();
		const measured = fake.client.mediaUpload;
		fake.client.mediaUpload = async (...args) => {
			const { id, url } = await measured(...args);
			return { id, url };
		};
		const path = join(dir, "a.png");
		const body = [{ _type: "image", asset: { url: path }, alt: "x" }];
		const summary = await writeEntries(
			[entry("projects", "p", { data: { content: body }, images: [{ field: "content", src: path, alt: "x" }] })],
			fake.client,
		);
		expect(summary.report.some((r) => r.slug === "p" && r.kind === "image-size" && r.message.includes("a.png"))).toBe(true);
		expect(summary.created).toHaveLength(1);
	});

	it("keeps several photos of one part in the order the entry gives them", async () => {
		const fake = fakeClient();
		writeFileSync(join(dir, "c.png"), "png");
		const a = join(dir, "a.png");
		const c = join(dir, "c.png");
		const body = [
			{ _type: "block", style: "h2" },
			{ _type: "image", asset: { url: c }, alt: "c" },
			{ _type: "image", asset: { url: a }, alt: "a" },
		];
		await writeEntries(
			[entry("projects", "p", { data: { content: body }, images: [{ field: "content", src: c, alt: "c" }, { field: "content", src: a, alt: "a" }] })],
			fake.client,
		);
		const out = (fake.created[0].input.data as { content: Array<{ asset?: { url: string } }> }).content;
		expect(out.map((b) => b.asset?.url)).toEqual([undefined, "/_emdash/api/media/file/c.png", "/_emdash/api/media/file/a.png"]);
	});

	it("reuses a Tag that already exists, by slug or by label, and creates a new one once for two projects", async () => {
		const fake = fakeClient();
		fake.terms.set("tag", [{ id: "t0", slug: "automation", label: "Automation" }]);
		const summary = await writeEntries(
			[
				entry("projects", "one", { taxonomies: { tag: ["Automation", "macOS"] } }),
				entry("projects", "two", { taxonomies: { tag: ["automation", "macOS"] } }),
			],
			fake.client,
		);
		expect(summary.termsCreated).toBe(1);
		expect(fake.created.map((c) => c.input.taxonomies)).toEqual([{ tag: ["automation", "macos"] }, { tag: ["automation", "macos"] }]);
	});

	it("reports an SVG for hand upload and does not upload it", async () => {
		const fake = fakeClient();
		const summary = await writeEntries(
			[entry("projects", "p", { images: [{ field: "diagram", src: join(dir, "b.svg") }] })],
			fake.client,
		);
		expect(fake.uploads).toEqual([]);
		expect(summary.report.some((r) => r.slug === "p" && /svg/i.test(r.message))).toBe(true);
		expect(summary.created).toHaveLength(1);
	});

	it("finds or creates terms, passing slugs through the create call", async () => {
		const fake = fakeClient();
		fake.terms.set("category", [{ id: "c1", slug: "ai", label: "AI" }]);
		const summary = await writeEntries(
			[entry("posts", "one", { taxonomies: { category: ["ai", "data-platforms"], tag: ["Local first"] } })],
			fake.client,
		);
		expect(summary.termsCreated).toBe(2);
		expect(fake.terms.get("category")?.map((t) => t.slug)).toEqual(["ai", "data-platforms"]);
		expect(fake.terms.get("tag")).toMatchObject([{ slug: "local-first", label: "Local first" }]);
		expect(fake.created[0].input.taxonomies).toEqual({ category: ["ai", "data-platforms"], tag: ["local-first"] });
	});

	it("resolves relations within one run, whatever the order, and across runs", async () => {
		const fake = fakeClient();
		const retired = entry("projects", "old", {
			relations: [{ field: "replaced_by", relation: "project_replacement", targets: [{ collection: "projects", slug: "new" }] }],
		});
		await writeEntries([retired, entry("projects", "new")], fake.client);
		const oldCreate = fake.created.find((c) => c.input.slug === "old");
		const newId = fake.entries.get("projects/new")?.id;
		expect(oldCreate?.input.references).toEqual({ replaced_by: [newId] });

		// A later run: the target exists from before, the new entry points at it.
		const step = entry("career_steps", "s", {
			relations: [{ field: "related_posts", relation: "career_posts", targets: [{ collection: "posts", slug: "p" }] }],
		});
		await writeEntries([entry("posts", "p")], fake.client);
		await writeEntries([step], fake.client);
		const stepCreate = fake.created.find((c) => c.input.slug === "s");
		expect(stepCreate?.input.references).toEqual({ related_posts: [fake.entries.get("posts/p")?.id] });
	});

	it("reports an unresolved relation and leaves it out", async () => {
		const fake = fakeClient();
		const summary = await writeEntries(
			[entry("career_steps", "s", { relations: [{ field: "related_posts", relation: "career_posts", targets: [{ collection: "posts", slug: "missing" }] }] })],
			fake.client,
		);
		expect(fake.created[0].input.references).toBeUndefined();
		expect(summary.report.some((r) => /missing/.test(r.message))).toBe(true);
	});

	// FR-018a: a reading path's items are resolved against the posts and projects on the target; a missing target is
	// reported (path-item), never dropped silently, and the item stays in the draft for Don to repair.
	it("reports a reading-path item whose target is missing, and keeps the item", async () => {
		const fake = fakeClient();
		await writeEntries([entry("posts", "p"), entry("projects", "proj")], fake.client);
		const items = [
			{ kind: "post", entry: "p" },
			{ kind: "post", entry: "gone-post" },
			{ kind: "project", entry: "proj" },
			{ kind: "project", entry: "gone-project" },
		];
		const summary = await writeEntries([entry("reading_paths", "start-here", { data: { title: "Start here", items } })], fake.client);
		const lines = summary.report.filter((line) => line.kind === "path-item");
		expect(lines.map((line) => line.slug)).toEqual(["start-here", "start-here"]);
		expect(lines[0]!.message).toContain("gone-post");
		expect(lines[1]!.message).toContain("gone-project");
		expect(summary.errors).toEqual([]);
		const created = fake.created.find((c) => c.input.slug === "start-here");
		expect((created?.input.data as { items: unknown[] }).items).toEqual(items);
	});

	it("reports nothing for a reading path whose items all exist", async () => {
		const fake = fakeClient();
		await writeEntries([entry("posts", "p")], fake.client);
		const summary = await writeEntries(
			[entry("reading_paths", "ok", { data: { title: "Ok", items: [{ kind: "post", entry: "p" }] } })],
			fake.client,
		);
		expect(summary.report.filter((line) => line.kind === "path-item")).toEqual([]);
	});

	it("a second run over career steps, reading paths and Now creates and uploads nothing (FR-019a)", async () => {
		const fake = fakeClient();
		const batch = [
			entry("posts", "p"),
			entry("career_steps", "s", {
				images: [],
				relations: [{ field: "related_posts", relation: "career_posts", targets: [{ collection: "posts", slug: "p" }] }],
			}),
			entry("reading_paths", "r", { data: { title: "R", items: [{ kind: "post", entry: "p" }] } }),
			entry("now", "now", { data: { open_to: "Open.", open_to_link_label: "Talk" } }),
		];
		await writeEntries(batch, fake.client);
		const snapshot = JSON.stringify([...fake.entries.entries()]);
		const before = fake.calls.length;
		const second = await writeEntries(batch, fake.client);
		expect(second.created).toEqual([]);
		expect(second.skipped.map((s) => `${s.collection}/${s.slug}`).sort()).toEqual(["career_steps/s", "now/now", "posts/p", "reading_paths/r"]);
		expect(second.uploaded).toBe(0);
		expect(fake.calls.slice(before).filter((c) => ["create", "mediaUpload", "createTerm"].includes(c))).toEqual([]);
		expect(JSON.stringify([...fake.entries.entries()])).toBe(snapshot);
	});

	it("carries the entry's own conversion report into the summary", async () => {
		const fake = fakeClient();
		const summary = await writeEntries([entry("posts", "one", { report: [{ kind: "component", message: "dropped" }] })], fake.client);
		expect(summary.report).toContainEqual({ collection: "posts", slug: "one", kind: "component", message: "dropped" });
	});
});

describe("parseCliArgs", () => {
	it("defaults", () => {
		expect(parseCliArgs([])).toEqual({ collections: [], contentRoot: "src/content", dryRun: false, devBypass: false, help: false });
	});
	it("reads repeatable collections and flags", () => {
		expect(parseCliArgs(["--collection", "posts", "--collection", "now", "--content-root", "x", "--dry-run", "--dev-bypass"])).toEqual({
			collections: ["posts", "now"],
			contentRoot: "x",
			dryRun: true,
			devBypass: true,
			help: false,
		});
	});
	it("rejects an unknown collection and an unknown flag", () => {
		expect(() => parseCliArgs(["--collection", "bogus"])).toThrow(/bogus/);
		expect(() => parseCliArgs(["--publish"])).toThrow();
	});
	it("knows --help", () => {
		expect(parseCliArgs(["--help"]).help).toBe(true);
	});
});

describe("isLoopbackUrl", () => {
	it("accepts the loopback hosts", () => {
		for (const url of ["http://localhost:4321", "http://127.0.0.1:4321", "http://[::1]:4321"]) {
			expect(isLoopbackUrl(url)).toBe(true);
		}
	});
	it("refuses a public host", () => {
		expect(isLoopbackUrl("http://example.com")).toBe(false);
	});
});

// Page writing (spec 055, FR-012, FR-013, FR-020a, SC-002).
const span = (text: string) => ({ _type: "span", text });
const para = (text: string, href?: string) => ({
	_type: "block",
	style: "normal",
	children: [span(text)],
	...(href ? { markDefs: [{ _type: "link", _key: "k", href }] } : {}),
});
const heading = (text: string) => ({ _type: "block", style: "h2", children: [span(text)] });
const item = (text: string) => ({ _type: "block", style: "normal", listItem: "bullet", children: [span(text)] });
const counts = (c: Partial<Record<"paragraphs" | "headings" | "listItems" | "links" | "pictures" | "tableRows", number>> = {}) => ({
	paragraphs: 0,
	headings: 0,
	listItems: 0,
	links: 0,
	pictures: 0,
	tableRows: 0,
	...c,
});

describe("writeEntries: pages", () => {
	it("skips a page that is already there and says so, and creates only drafts", async () => {
		const fake = fakeClient();
		const a = entry("pages", "about", { data: { title: "About", content: [] } });
		await writeEntries([a], fake.client);
		const second = await writeEntries([a, entry("pages", "contact", { data: { title: "Contact" } })], fake.client);
		expect(second.skipped).toEqual([{ collection: "pages", slug: "about" }]);
		expect(second.report).toContainEqual(expect.objectContaining({ slug: "about", kind: "skipped", message: expect.stringContaining("left unchanged") }));
		expect(fake.created.map((c) => c.input.status)).toEqual(["draft", "draft"]);
		expect(second.ids["pages/about"]).toBe(fake.entries.get("pages/about")?.id);
		expect(second.ids["pages/contact"]).toBe(fake.entries.get("pages/contact")?.id);
	});

	it("stores width and height with a picture that sits in a field", async () => {
		const fake = fakeClient();
		await writeEntries(
			[entry("pages", "p", { images: [{ field: "feature_image", src: join(dir, "a.png"), alt: "An A" }] })],
			fake.client,
		);
		const data = fake.created[0].input.data as Record<string, Record<string, unknown>>;
		expect(data.feature_image).toMatchObject({ alt: "An A", width: 640, height: 480 });
	});

	it("reports an upload that fails as an error, and writes the page without that picture", async () => {
		const fake = fakeClient();
		fake.client.mediaUpload = async () => {
			throw new Error("upload refused");
		};
		const path = join(dir, "a.png");
		const summary = await writeEntries(
			[
				entry("pages", "p", {
					data: { title: "p", content: [para("Words."), { _type: "image", asset: { url: path }, alt: "x" }] },
					images: [{ field: "content", src: path, alt: "x" }],
				}),
			],
			fake.client,
		);
		expect(summary.errors).toEqual([expect.objectContaining({ slug: "p", kind: "image-missing", message: expect.stringContaining("upload refused") })]);
		expect(summary.created).toHaveLength(1);
		const written = (fake.created[0].input.data as { content: Array<{ _type: string }> }).content;
		expect(written.map((b) => b._type)).toEqual(["block"]);
	});

	it("gives a per-page report of the counts in the file and in the entry, with no difference when they agree", async () => {
		const fake = fakeClient();
		const summary = await writeEntries(
			[
				entry("pages", "about", {
					data: { title: "About", content: [para("One", "/a/"), heading("H"), item("i1"), item("i2")], content_after: [para("Two")] },
					pageReport: { file: counts({ paragraphs: 2, headings: 1, listItems: 2, links: 1 }), accepted: [] },
				}),
			],
			fake.client,
		);
		expect(summary.pages).toEqual([
			{
				slug: "about",
				file: counts({ paragraphs: 2, headings: 1, listItems: 2, links: 1 }),
				entry: counts({ paragraphs: 2, headings: 1, listItems: 2, links: 1 }),
				differences: [],
			},
		]);
		expect(summary.errors).toEqual([]);
		expect(summary.report).toContainEqual(expect.objectContaining({ slug: "about", kind: "counts", message: expect.stringContaining("paragraphs 2") }));
	});

	it("counts a picture in a field as well as in a body, and a contact note paragraph as a paragraph", async () => {
		const fake = fakeClient();
		const path = join(dir, "a.png");
		const summary = await writeEntries(
			[
				entry("pages", "c", {
					data: { title: "c", contact_note: "One.\n\nTwo.\n\nThree.", content: [{ _type: "image", asset: { url: path }, alt: "x" }] },
					images: [{ field: "feature_image", src: path, alt: "f" }, { field: "content", src: path, alt: "x" }],
					pageReport: { file: counts({ paragraphs: 3, pictures: 2 }), accepted: [] },
				}),
			],
			fake.client,
		);
		expect(summary.pages[0].entry).toEqual(counts({ paragraphs: 3, pictures: 2 }));
	});

	it("names each accepted difference with the change that accounts for it", async () => {
		const fake = fakeClient();
		const summary = await writeEntries(
			[
				entry("pages", "contact", {
					data: { title: "Contact", contact_note: "One.\n\nTwo." },
					pageReport: {
						file: counts({ paragraphs: 3, links: 1 }),
						accepted: [
							{ metric: "paragraphs", delta: -1, reason: "Contact: the privacy sentence moved into the contact template" },
							{ metric: "links", delta: -1, reason: "Contact: the privacy link moved into the contact template" },
						],
					},
				}),
			],
			fake.client,
		);
		expect(summary.pages[0].differences).toEqual([
			{ metric: "paragraphs", file: 3, entry: 2, reason: "Contact: the privacy sentence moved into the contact template" },
			{ metric: "links", file: 1, entry: 0, reason: "Contact: the privacy link moved into the contact template" },
		]);
		expect(summary.errors).toEqual([]);
		expect(summary.report.filter((r) => r.kind === "count-difference")).toHaveLength(2);
	});

	it("counts the rows of each table block in the entry", async () => {
		const fake = fakeClient();
		const row = { cells: [{ content: [span("x")] }] };
		const table = { _type: "table", hasHeaderRow: true, rows: [row, row, row, row] };
		const summary = await writeEntries(
			[entry("pages", "technology", { data: { title: "T", content: [para("One"), table, { ...table, rows: [row] }] }, pageReport: { file: counts({ paragraphs: 1, tableRows: 5 }), accepted: [] } })],
			fake.client,
		);
		expect(summary.pages[0].entry).toEqual(counts({ paragraphs: 1, tableRows: 5 }));
		expect(summary.errors).toEqual([]);
	});

	it("a table with fewer rows in the entry than in the file is an unexplained difference in the report", async () => {
		const fake = fakeClient();
		const row = { cells: [{ content: [span("x")] }] };
		const summary = await writeEntries(
			[entry("pages", "technology", { data: { title: "T", content: [para("One"), { _type: "table", rows: [row, row] }] }, pageReport: { file: counts({ paragraphs: 1, tableRows: 4 }), accepted: [] } })],
			fake.client,
		);
		expect(summary.errors.map((e) => e.kind)).toEqual(["count-mismatch"]);
		expect(summary.errors[0].message).toMatch(/tableRows.*4.*2/);
		expect(summary.pages[0].file.tableRows).toBe(4);
	});

	it("makes a lost paragraph or link visible as an error that no accepted change explains", async () => {
		const fake = fakeClient();
		const summary = await writeEntries(
			[entry("pages", "about", { data: { title: "About", content: [para("One")] }, pageReport: { file: counts({ paragraphs: 2, links: 1 }), accepted: [] } })],
			fake.client,
		);
		expect(summary.errors.map((e) => e.kind)).toEqual(["count-mismatch", "count-mismatch"]);
		expect(summary.errors[0].message).toMatch(/paragraphs.*2.*1/);
		expect(summary.created).toHaveLength(1);
	});
});

describe("run: nothing secret is printed or saved (FR-020a)", () => {
	const secrets = ["tok-secret-12345", "id-abc-777", "sec-xyz-888", "preview-alias-dcc-web.example.workers.dev"];

	it("keeps the token, the Access values and the preview address out of every line and the saved report", async () => {
		const printed: string[] = [];
		const saved: string[] = [];
		const fake = fakeClient();
		fake.client.mediaUpload = async () => {
			throw new Error(`fetch https://${secrets[3]}/_emdash/api/media failed with token ${secrets[0]} and ${secrets[1]} ${secrets[2]}`);
		};
		const path = join(dir, "a.png");
		const root = join(dir, "content");
		mkdirSync(join(root, "pages"), { recursive: true });
		writeFileSync(join(root, "pages", "about.mdx"), "---\ntitle: About\ndescription: D.\nfeatureImage:\n  src: ./a.png\n  alt: A\n---\n\nBody.\n");
		writeFileSync(join(root, "pages", "a.png"), "png");
		void path;
		await run(["--collection", "pages", "--content-root", root], {
			env: {
				EMDASH_URL: `https://${secrets[3]}`,
				EMDASH_TOKEN: secrets[0],
				EMDASH_HEADERS: `CF-Access-Client-Id: ${secrets[1]}\nCF-Access-Client-Secret: ${secrets[2]}`,
			},
			print: (line) => printed.push(line),
			save: (_file, text) => saved.push(text),
			makeClients: () => ({ writer: fake.client, menus: undefined }),
		});
		const everything = [...printed, ...saved].join("\n");
		expect(everything).toContain("pages/about");
		expect(everything).toContain("image-missing");
		for (const secret of secrets) expect(everything).not.toContain(secret);
	});

	it("sets a failing exit code when the run has an error", async () => {
		const fake = fakeClient();
		fake.client.mediaUpload = async () => {
			throw new Error("no");
		};
		const root = join(dir, "content2");
		mkdirSync(join(root, "pages"), { recursive: true });
		writeFileSync(join(root, "pages", "about.mdx"), "---\ntitle: About\ndescription: D.\nfeatureImage:\n  src: ./a.png\n  alt: A\n---\n\nBody.\n");
		writeFileSync(join(root, "pages", "a.png"), "png");
		const result = await run(["--collection", "pages", "--content-root", root], {
			env: { EMDASH_URL: "https://x.example.com", EMDASH_TOKEN: "t" },
			print: () => {},
			save: () => {},
			makeClients: () => ({ writer: fake.client, menus: undefined }),
		});
		expect(result.failed).toBe(true);
	});
});

// A round that stops part way says what it created before the error (spec 057 FR-019a, T083).
describe("run: a create that throws part way", () => {
	it("reports failure, names each entry created before the error and the error, and saves the created list", async () => {
		const printed: string[] = [];
		const saved: Record<string, string> = {};
		const fake = fakeClient();
		const realCreate = fake.client.create;
		let calls = 0;
		fake.client.create = async (collection, input) => {
			if (++calls === 2) throw new Error("the second create broke");
			return realCreate(collection, input);
		};
		const root = join(dir, "content3");
		mkdirSync(join(root, "pages"), { recursive: true });
		for (const name of ["one", "two", "three"]) {
			writeFileSync(join(root, "pages", `${name}.mdx`), `---\ntitle: ${name}\ndescription: D.\n---\n\nBody.\n`);
		}
		const result = await run(["--collection", "pages", "--content-root", root], {
			env: { EMDASH_URL: "https://x.example.com", EMDASH_TOKEN: "tok-not-printed" },
			print: (line) => printed.push(line),
			save: (file, text) => {
				saved[file] = text;
			},
			makeClients: () => ({ writer: fake.client, menus: undefined }),
		});
		expect(result.failed).toBe(true);
		const text = printed.join("\n");
		expect(text).toMatch(/Created before the error: pages\/\w+/);
		expect(text).toContain("the second create broke");
		expect(text).toMatch(/Created 1, skipped 0/);
		expect(calls).toBe(2);
		const report = JSON.parse(saved[".cache/migrate-content/report.json"]!) as { created: Array<{ collection: string; slug: string }> };
		expect(report.created).toHaveLength(1);
		expect(report.created[0]!.collection).toBe("pages");
	});
});
