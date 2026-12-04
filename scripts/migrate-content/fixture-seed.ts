/**
 * SUPERSEDED (slice 8, T088): `seed/fixtures.json` has been edited by hand since the one run, so running this
 * again would not reproduce it. Its inputs (`tests/fixtures/posts`, `FIXTURE_POSTS`, `generateFixturePosts`) go in
 * T091, so delete this file there or in slice 12; do not repair it.
 *
 * Generator for the fixture seed (`seed/fixtures.json`) and the pictures it names
 * (`tests/fixtures/seed/media/`). Run once, by hand, with
 * `node scripts/migrate-content/fixture-seed.ts`, then commit the output and edit it by hand from
 * there; it is not part of the gate. Deleted with the rest of `scripts/migrate-content/` in slice 12.
 *
 * It lays the fixture files the fixture site uses (the generated posts, the fixture posts, projects,
 * pages, career steps, reading paths and Now entry, and `tests/fixtures/seed/built-in-blocks.md`)
 * out like `src/content/` in a scratch folder, maps them with `mapEntries` (the converter the
 * migration scripts use) and turns the result into a whole seed: `seed/seed.json`'s model plus
 * content. Every picture becomes a file the fixture site serves itself under `/fixture-media/`,
 * because `$media.file` does not load under workerd and `$media.url` refuses loopback addresses;
 * image fields take the value shape EmDash writes for an external picture.
 */
import { cpSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { FIXTURE_PAGES, FIXTURE_POSTS, generateFixturePosts } from "../build-fixture-site.ts";
import { collectionOrder, mapEntries, type EmDashCollection, type MappedEntry } from "./entries.ts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const fixtures = resolve(repoRoot, "tests/fixtures");

export const MEDIA_URL = "/fixture-media/";
export const MEDIA_DIR = resolve(fixtures, "seed/media");

interface SeedEntry {
	id: string;
	slug: string;
	status: "published" | "draft";
	data: Record<string, unknown>;
	taxonomies?: Record<string, string[]>;
}
interface SeedTerm {
	slug: string;
	label: string;
}
export interface FixtureSeed {
	taxonomies: Array<{ name: string; terms?: SeedTerm[]; [key: string]: unknown }>;
	content: Record<string, SeedEntry[]>;
	[key: string]: unknown;
}

const copyFilter = { recursive: true, filter: (source: string) => !source.endsWith(".DS_Store") };

/** Lays the fixture files out like `src/content/` in `root`. */
export function layOutFixtureContent(root: string): void {
	rmSync(root, { recursive: true, force: true });
	const posts = resolve(root, "posts");
	mkdirSync(resolve(posts, "images"), { recursive: true });
	for (const post of generateFixturePosts()) {
		writeFileSync(resolve(posts, `${post.slug}.mdx`), post.source);
		mkdirSync(resolve(posts, "images", post.slug), { recursive: true });
		writeFileSync(resolve(posts, "images", post.slug, post.image.name), post.image.data);
	}
	cpSync(resolve(fixtures, "posts/images"), resolve(posts, "images"), copyFilter);
	for (const name of FIXTURE_POSTS) copyFileSync(resolve(fixtures, "posts/valid", name), resolve(posts, name));
	copyFileSync(resolve(fixtures, "seed/built-in-blocks.md"), resolve(posts, "built-in-blocks.md"));
	mkdirSync(resolve(root, "assets"), { recursive: true });
	copyFileSync(resolve(fixtures, "assets/sample.png"), resolve(root, "assets/sample.png"));

	const projects = resolve(root, "projects");
	mkdirSync(projects, { recursive: true });
	for (const name of readdirSync(resolve(fixtures, "projects")).filter((file) => file.endsWith(".mdx"))) {
		copyFileSync(resolve(fixtures, "projects", name), resolve(projects, name));
	}
	cpSync(resolve(fixtures, "projects/images"), resolve(projects, "images"), copyFilter);

	const pages = resolve(root, "pages");
	mkdirSync(pages, { recursive: true });
	for (const name of FIXTURE_PAGES) copyFileSync(resolve(fixtures, "pages", name), resolve(pages, name));
	cpSync(resolve(fixtures, "pages/images"), resolve(pages, "images"), copyFilter);

	for (const [from, to] of [["career/valid", "career"], ["reading-paths", "reading-paths"]] as const) {
		mkdirSync(resolve(root, to), { recursive: true });
		for (const name of readdirSync(resolve(fixtures, from)).filter((file) => file.endsWith(".yaml"))) {
			copyFileSync(resolve(fixtures, from, name), resolve(root, to, name));
		}
	}
	mkdirSync(resolve(root, "now"), { recursive: true });
	copyFileSync(resolve(fixtures, "now/now.mdx"), resolve(root, "now/now.mdx"));
}

const slugify = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const titleCase = (slug: string): string => slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** A picture's name under `/fixture-media/`: its path in the content root, without the `images/` folder. */
function mediaName(root: string, src: string): string {
	return relative(root, src).split(sep).filter((part) => part !== "images").join("/");
}

/** Builds the seed from content laid out in `contentRoot`; `media` maps each picture name to its source file. */
export function buildFixtureSeed(contentRoot: string): { seed: FixtureSeed; media: Map<string, string> } {
	const model = JSON.parse(readFileSync(resolve(repoRoot, "seed/seed.json"), "utf-8")) as FixtureSeed;
	const root = resolve(contentRoot);
	const media = new Map<string, string>();
	const mapped = mapEntries(root);
	const idOf = (collection: EmDashCollection, slug: string) => `${collection}:${slug}`;
	const known = new Set(mapped.map((entry) => idOf(entry.collection, entry.slug)));
	const terms: Record<string, Map<string, SeedTerm>> = { category: new Map(), tag: new Map() };

	const toEntry = (entry: MappedEntry): SeedEntry => {
		const data = structuredClone(entry.data);
		const local = new Map<string, string>();
		for (const image of entry.images) {
			const name = mediaName(root, image.src);
			media.set(name, image.src);
			local.set(image.src, `${MEDIA_URL}${name}`);
			if (Array.isArray(data[image.field])) continue; // a picture in a body field is swapped in below
			data[image.field] = {
				provider: "external",
				id: `fixture-media-${slugify(name)}`,
				src: `${MEDIA_URL}${name}`,
				...(image.alt ? { alt: image.alt } : {}),
				...(image.caption ? { caption: image.caption } : {}),
			};
		}
		for (const [key, value] of Object.entries(data)) {
			if (!Array.isArray(value)) continue;
			data[key] = (value as Array<Record<string, unknown>>).map((block) => {
				const asset = block._type === "image" ? (block.asset as { url?: string } | undefined) : undefined;
				const url = asset?.url ? local.get(asset.url) : undefined;
				return url ? { ...block, asset: { url } } : block;
			});
		}
		for (const relation of entry.relations) {
			const refs = relation.targets.map((target) => {
				const id = idOf(target.collection, target.slug);
				if (!known.has(id)) throw new Error(`${entry.collection}/${entry.slug}: ${relation.field} names ${id}, which is not in the fixtures`);
				return `$ref:${id}`;
			});
			data[relation.field] = refs.length === 1 ? refs[0] : refs;
		}
		const taxonomies: Record<string, string[]> = {};
		for (const [taxonomy, names] of Object.entries(entry.taxonomies)) {
			taxonomies[taxonomy] = names.map((name) => {
				const slug = slugify(name);
				terms[taxonomy]!.set(slug, { slug, label: taxonomy === "category" ? titleCase(slug) : name });
				return slug;
			});
		}
		return {
			id: idOf(entry.collection, entry.slug),
			slug: entry.slug,
			status: entry.report.some((line) => line.kind === "draft") ? "draft" : "published",
			data,
			...(Object.keys(taxonomies).length ? { taxonomies } : {}),
		};
	};

	// EmDash resolves a `$ref` only to an entry applied earlier, so an entry follows the ones it points at in its own collection.
	const content: Record<string, SeedEntry[]> = {};
	for (const collection of collectionOrder) {
		const entries = mapped.filter((entry) => entry.collection === collection);
		const ordered: MappedEntry[] = [];
		const pending = [...entries];
		while (pending.length) {
			const index = pending.findIndex((entry) =>
				entry.relations.every((r) => r.targets.every((t) => t.collection !== collection || t.slug === entry.slug || ordered.some((o) => o.slug === t.slug))),
			);
			ordered.push(...pending.splice(index === -1 ? 0 : index, 1));
		}
		content[collection] = ordered.map(toEntry);
	}

	const taxonomies = model.taxonomies.map((taxonomy) => ({
		...taxonomy,
		terms: [...(terms[taxonomy.name]?.values() ?? [])].sort((a, b) => a.slug.localeCompare(b.slug)),
	}));
	return { seed: { ...model, taxonomies, content }, media };
}

function main(): void {
	const scratch = resolve(repoRoot, ".cache/fixture-seed-content");
	layOutFixtureContent(scratch);
	const { seed, media } = buildFixtureSeed(scratch);
	rmSync(MEDIA_DIR, { recursive: true, force: true });
	for (const [name, source] of media) {
		const target = resolve(MEDIA_DIR, name);
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(source, target);
	}
	writeFileSync(resolve(repoRoot, "seed/fixtures.json"), `${JSON.stringify(seed, null, 2)}\n`);
	rmSync(scratch, { recursive: true, force: true });
	const counts = Object.entries(seed.content).map(([name, entries]) => `${name} ${entries.length}`).join(", ");
	console.log(`seed/fixtures.json written: ${counts}; ${media.size} pictures in ${relative(repoRoot, MEDIA_DIR)}`);
	if (!existsSync(MEDIA_DIR)) throw new Error("no pictures were written");
}

if (import.meta.main) main();
