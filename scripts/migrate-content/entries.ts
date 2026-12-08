/**
 * Entry mapping for the content migration scripts (slices 8 to 11, deleted in slice 12).
 *
 * Reads a content root laid out like `src/content/` and maps every file to the entry shape the
 * writer (`write.ts`) sends to EmDash, by the "From files" table in `docs/content-model.md`. Front
 * matter is read with Astro's own `parseFrontmatter` and `js-yaml`, as `tests/helpers/content.ts`
 * reads it, and addresses come from `src/lib/content/addresses.ts`, so the scripts and the site
 * cannot disagree on a slug. Bodies go through `convertBody`. Everything written is a draft;
 * what cannot be carried over is returned in each entry's `report`.
 */
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import type { PortableTextBlock } from "emdash/client";
import { addressFromPath, idFromPath, slugFromPath, slugFromPostPath } from "../../src/lib/content/addresses.ts";
import { convertBody } from "./body.ts";

const fromAstro = createRequire(createRequire(import.meta.url).resolve("astro/package.json"));
const { parseFrontmatter } = fromAstro("@astrojs/internal-helpers/frontmatter") as {
	parseFrontmatter: (code: string) => { frontmatter: Record<string, unknown>; content: string };
};
const { load: parseYaml } = fromAstro("js-yaml") as { load: (text: string) => unknown };

export type EmDashCollection = "posts" | "projects" | "pages" | "career_steps" | "reading_paths" | "now";

export const collectionOrder: readonly EmDashCollection[] = [
	"posts",
	"projects",
	"pages",
	"career_steps",
	"reading_paths",
	"now",
];

export interface MappedImage {
	/** The entry field the picture belongs to (`content` for a picture in the body). */
	field: string;
	/** Absolute path of the local file. The body's block carries the same path until it is uploaded. */
	src: string;
	alt?: string;
	caption?: string;
}

export interface MappedRelation {
	field: string;
	relation: string;
	targets: Array<{ collection: EmDashCollection; slug: string }>;
}

export interface MappedReport {
	kind: string;
	message: string;
}

/** What a page holds, counted the same way in the file and in the entry (spec 055, FR-012, SC-002). */
export interface PageCounts {
	paragraphs: number;
	headings: number;
	listItems: number;
	links: number;
	pictures: number;
	/** Rows of every table, the header row included and a `| --- |` line not. */
	tableRows: number;
}

export const countMetrics: ReadonlyArray<keyof PageCounts> = ["paragraphs", "headings", "listItems", "links", "pictures", "tableRows"];

/** A difference between the file and the entry that FR-012 accepts, and the change that accounts for it. */
export interface AcceptedChange {
	metric: keyof PageCounts;
	/** Entry minus file. */
	delta: number;
	reason: string;
}

export interface PageReport {
	file: PageCounts;
	accepted: AcceptedChange[];
}

export interface MappedEntry {
	collection: EmDashCollection;
	slug: string;
	status: "draft";
	data: Record<string, unknown>;
	/** Term slugs (categories) or names (tags) by taxonomy name. */
	taxonomies: Record<string, string[]>;
	images: MappedImage[];
	relations: MappedRelation[];
	report: MappedReport[];
	/** Pages only: the file's counts and the changes that make the entry differ from them. */
	pageReport?: PageReport;
}

// Front matter is untyped YAML that the site's own schemas validate, so it is read loosely here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

const REMOTE = /^(?:[a-z][a-z0-9+.-]*:|\/)/i;

function toValue(value: unknown): unknown {
	return value instanceof Date ? value.toISOString() : value;
}

function put(data: Record<string, unknown>, key: string, value: unknown): void {
	if (value !== undefined && value !== null && value !== "") data[key] = toValue(value);
}

/** Files below `dir` as paths relative to it, sorted, with `_*` files and `images/` folders left out. */
export function filesBelow(dir: string, recursive: boolean, pattern: RegExp): string[] {
	if (!existsSync(dir)) return [];
	const found: string[] = [];
	const walk = (current: string) => {
		for (const name of readdirSync(current).sort()) {
			const full = join(current, name);
			if (statSync(full).isDirectory()) {
				if (recursive && name !== "images") walk(full);
			} else if (pattern.test(name) && !name.startsWith("_")) {
				found.push(relative(dir, full).split(sep).join("/"));
			}
		}
	};
	walk(dir);
	return found;
}

function blank(collection: EmDashCollection, slug: string): MappedEntry {
	return { collection, slug, status: "draft", data: {}, taxonomies: {}, images: [], relations: [], report: [] };
}

/** Converts a body into `data[field]`, collecting local pictures and the conversion report. */
function convertInto(
	entry: MappedEntry,
	field: string,
	body: string,
	file: string,
	lineOffset = 0,
): PortableTextBlock[] {
	const { blocks, report } = convertBody(body, {
		resolveImage: (href, alt) => {
			if (REMOTE.test(href)) return { url: href };
			const src = resolve(dirname(file), href);
			entry.images.push({ field, src, ...(alt ? { alt } : {}) });
			return { url: src };
		},
	});
	for (const line of report) {
		entry.report.push({ kind: line.kind, message: `${field}, line ${line.line + lineOffset}: ${line.message}` });
	}
	entry.data[field] = blocks;
	return blocks;
}

function addImage(entry: MappedEntry, field: string, file: string, image: Raw | undefined): void {
	if (!image?.src) return;
	entry.images.push({
		field,
		src: resolve(dirname(file), String(image.src)),
		...(image.alt ? { alt: String(image.alt) } : {}),
		...(image.caption ? { caption: String(image.caption) } : {}),
	});
}

function flags(entry: MappedEntry, front: Raw): void {
	if (front.draft === true) {
		entry.report.push({ kind: "draft", message: "draft: true in the file; written as a draft like every entry" });
	}
	if (front.visible === false) {
		entry.report.push({
			kind: "visible",
			message: "visible: false in the file; written as a draft, so publish it only when the page should show",
		});
	}
}

export function readMarkdown(file: string): { front: Raw; body: string } {
	const { frontmatter, content } = parseFrontmatter(readFileSync(file, "utf-8"));
	return { front: frontmatter, body: content };
}

function readYaml(file: string): Raw {
	return (parseYaml(readFileSync(file, "utf-8")) ?? {}) as Raw;
}

function mapPosts(root: string): MappedEntry[] {
	const dir = join(root, "posts");
	const posts = filesBelow(dir, false, /\.mdx?$/).flatMap((path) => {
		const file = join(dir, path);
		const read = readMarkdown(file);
		// A post file marked draft is the retired sample post: it is not migrated (spec 054, FR-022).
		return read.front.draft === true ? [] : [{ path, file, ...read }];
	});
	return posts.map(({ path, file, front, body }) => {
		const entry = blank("posts", slugFromPostPath(path));
		for (const key of ["title", "summary", "date", "updated", "featured"]) put(entry.data, key, front[key]);
		addImage(entry, "feature_image", file, front.featureImage);
		if (Array.isArray(front.topics) && front.topics.length) entry.taxonomies.category = front.topics.map(String);
		flags(entry, front);
		convertInto(entry, "content", body, file);
		return entry;
	});
}

const PARTS: Record<string, string> = { problem: "Problem", options: "Options", build: "Build", lessons: "Lessons" };

/**
 * Places each photo of a project's `visuals` right after the heading of the part it names, in the
 * order the file lists them, with its alt text and no caption (spec 056, FR-009). A diagram (an SVG)
 * is reported for Don to upload by hand through the entry's `diagram` field; a picture with no part,
 * or whose part has no heading in the body, is reported and not placed.
 */
function placeVisuals(entry: MappedEntry, blocks: PortableTextBlock[], file: string, visuals: Raw): void {
	const inserted = new Map<number, number>();
	for (const [name, visual] of Object.entries(visuals)) {
		if (!visual?.src) continue;
		const src = resolve(dirname(file), String(visual.src));
		const label = basename(src);
		const part = typeof visual.part === "string" ? PARTS[visual.part] : undefined;
		if (visual.kind === "diagram" || extname(src).toLowerCase() === ".svg") {
			entry.report.push({
				kind: "diagram",
				message: `${name}: ${label} is a diagram; upload it by hand through the diagram field and place it in ${part ?? "its"} part${visual.description ? `, description: ${visual.description}` : ""}`,
			});
			continue;
		}
		if (!visual.part) {
			entry.report.push({ kind: "visual-unplaced", message: `${name}: ${label} has no part, so it is not placed` });
			continue;
		}
		const heading = part ? blocks.findIndex((b) => b._type === "block" && b.style === "h2" && blockText(b) === part) : -1;
		if (heading < 0) {
			entry.report.push({ kind: "visual-unplaced", message: `${name}: ${label} names the part ${part ?? visual.part}, which has no heading in the body, so it is not placed` });
			continue;
		}
		const alt = visual.alt ? String(visual.alt) : "";
		if (!alt) entry.report.push({ kind: "image-alt", message: `${name}: ${label} has no alt text; add it in the admin` });
		const offset = inserted.get(heading) ?? 0;
		blocks.splice(heading + 1 + offset, 0, {
			_type: "image",
			_key: `visual-${name}`,
			asset: { url: src },
			...(alt ? { alt } : {}),
		} as PortableTextBlock);
		inserted.set(heading, offset + 1);
		entry.images.push({ field: "content", src, ...(alt ? { alt } : {}) });
	}
}

function blockText(block: PortableTextBlock): string {
	const children = (block as { children?: Array<{ text?: string }> }).children ?? [];
	return children.map((c) => c.text ?? "").join("").trim();
}

function mapProjects(root: string): MappedEntry[] {
	const dir = join(root, "projects");
	const projects = filesBelow(dir, false, /\.mdx?$/).flatMap((path) => {
		const file = join(dir, path);
		const read = readMarkdown(file);
		// A project file marked draft (the template, or one not ready) is not migrated (spec 056, FR-015).
		return read.front.draft === true ? [] : [{ path, file, ...read }];
	});
	return projects.map(({ path, file, front, body }) => {
		const entry = blank("projects", slugFromPath(path));
		for (const key of ["title", "problem", "description", "date", "invitation"]) put(entry.data, key, front[key]);
		put(entry.data, "project_status", front.status);
		put(entry.data, "demo_url", front.demo?.href);
		put(entry.data, "demo_title", front.demo?.title);
		put(entry.data, "stand_in_url", front.standIn?.href);
		put(entry.data, "stand_in_label", front.standIn?.label);
		put(entry.data, "source_url", front.source);
		addImage(entry, "list_image", file, front.visual);
		put(entry.data, "list_image_description", front.visual?.description);
		addImage(entry, "share_image", file, front.image);
		if (Array.isArray(front.themes) && front.themes.length) entry.taxonomies.tag = front.themes.map(String);
		const replaced = front.replacedBy as Raw | undefined;
		if (replaced?.project) {
			entry.relations.push({
				field: "replaced_by",
				relation: "project_replacement",
				targets: [{ collection: "projects", slug: String(replaced.project) }],
			});
		}
		put(entry.data, "replaced_by_name", replaced?.name);
		put(entry.data, "replaced_by_url", replaced?.href);
		flags(entry, front);
		const blocks = convertInto(entry, "content", body, file);
		placeVisuals(entry, blocks, file, (front.visuals as Raw | undefined) ?? {});
		return entry;
	});
}

const TIMELINE = /^[ \t]*<CareerTimeline\s*\/>[ \t]*$/m;

const emptyCounts = (): PageCounts => ({ paragraphs: 0, headings: 0, listItems: 0, links: 0, pictures: 0, tableRows: 0 });
const TAG_LINE = /^\s*<\/?[A-Za-z][\w.]*\b[^>]*>\s*$/;
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_DIVIDER = /^\s*\|[\s:|-]*-[\s:|-]*\|\s*$/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const MD_IMAGE = /!\[[^\]]*\]\([^)]*\)/g;
const MD_LINK = /(?<!!)\[[^\]]*\]\([^)]*\)|<a\s|<https?:\/\/[^>\s]+>/g;

/**
 * Counts the paragraphs, headings, list items, links, pictures and table rows in Markdown or MDX text, by lines
 * and without the converter, so the count of a file does not share a mistake with the entry written
 * from it. Component and HTML tag lines, imports, code fences and rules count for nothing; a
 * paragraph that holds only a picture is a picture.
 */
export function countMarkdown(text: string): PageCounts {
	const counts = emptyCounts();
	let fence: string | undefined;
	let block: string[] = [];
	const flush = () => {
		if (!block.length) return;
		const joined = block.join(" ");
		block = [];
		if (joined.replace(MD_IMAGE, "").trim() !== "") counts.paragraphs++;
	};
	for (const line of text.split("\n")) {
		const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line);
		if (fence) {
			if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = undefined;
			continue;
		}
		if (fenceMatch) {
			flush();
			fence = fenceMatch[1];
			continue;
		}
		if (TABLE_ROW.test(line)) {
			flush();
			if (!TABLE_DIVIDER.test(line)) counts.tableRows++;
			continue;
		}
		if (line.trim() === "" || TAG_LINE.test(line) || /^\s*import\s/.test(line) || RULE.test(line)) {
			flush();
			continue;
		}
		const bare = line.replace(/`[^`]*`/g, "");
		counts.pictures += bare.match(MD_IMAGE)?.length ?? 0;
		counts.links += bare.match(MD_LINK)?.length ?? 0;
		if (/^#{1,6}\s/.test(line)) {
			flush();
			counts.headings++;
		} else if (LIST_ITEM.test(line)) {
			flush();
			counts.listItems++;
		} else {
			block.push(bare.replace(/^\s*>\s?/, ""));
		}
	}
	flush();
	return counts;
}

const HOME_WIDGETS = new Set(["Now", "StartHere", "RecentWriting"]);

interface ShapedBody {
	body: string;
	/** Contact's note, paragraphs joined by a blank line. */
	note?: string;
	accepted: AcceptedChange[];
}

/**
 * Rewrites the site's page components into plain Markdown before the converter sees them (FR-012):
 * the home widgets are dropped (the home template places them), `SideImage` and `Lead` lose their
 * wrapper and keep their contents, `CallToAction` keeps its text and adds its link as a paragraph,
 * and the contact form's note leaves the body for `contact_note` while its privacy sentence is
 * dropped (the contact template owns it). Line numbers are kept as far as possible, so the
 * converter's report still points at the file.
 */
function shapePageBody(body: string, entry: MappedEntry): ShapedBody {
	const out: string[] = [];
	const note: string[] = [];
	const dropped: string[] = [];
	const accepted: AcceptedChange[] = [];
	const said = new Set<string>();
	const tell = (key: string, kind: string, message: string) => {
		if (said.has(key)) return;
		said.add(key);
		entry.report.push({ kind, message });
	};
	let fence: string | undefined;
	let form = false;
	let inNote = false;
	let cta: { label: string; href: string } | undefined;

	for (const line of body.split("\n")) {
		const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line);
		if (fence) {
			if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = undefined;
			out.push(line);
			continue;
		}
		if (fenceMatch) {
			fence = fenceMatch[1];
			out.push(line);
			continue;
		}
		const tag = /^\s*<(\/?)([A-Z][A-Za-z0-9]*)\b([^>]*?)(\/?)>\s*$/.exec(line);
		if (tag && HOME_WIDGETS.has(tag[2]) && tag[1] === "") {
			tell(tag[2], "placed-by-template", `<${tag[2]} /> is placed by the home template, so it is not written into the body`);
			out.push("");
			continue;
		}
		if (tag && (tag[2] === "SideImage" || tag[2] === "Lead")) {
			tell(
				tag[2],
				"component-changed",
				tag[2] === "SideImage"
					? "SideImage: each becomes an ordinary picture followed by its text and link (FR-012)"
					: "Lead: its paragraph becomes the first ordinary paragraph (FR-012)",
			);
			out.push("");
			continue;
		}
		if (tag && tag[2] === "CallToAction") {
			if (tag[1] === "") {
				const attrs = tag[3];
				cta = {
					label: /\blabel="([^"]*)"/.exec(attrs)?.[1] ?? "Get in touch",
					href: /\bhref="([^"]*)"/.exec(attrs)?.[1] ?? "/contact/",
				};
				out.push("");
			} else {
				const link = cta ?? { label: "Get in touch", href: "/contact/" };
				out.push("", `[${link.label}](${link.href})`, "");
				tell("CallToAction", "component-changed", `CallToAction: its text stays a paragraph and its button becomes a "${link.label}" link to ${link.href} (FR-012)`);
				accepted.push(
					{ metric: "paragraphs", delta: 1, reason: `Work with me: the call to action's button becomes a paragraph holding the "${link.label}" link (FR-012)` },
					{ metric: "links", delta: 1, reason: `Work with me: the "${link.label}" link to ${link.href} is added after the call to action's text (FR-012)` },
				);
				cta = undefined;
			}
			continue;
		}
		if (tag && tag[2] === "ContactForm") {
			form = tag[1] === "";
			out.push("");
			continue;
		}
		if (form) {
			if (/^\s*<div\b[^>]*\bslot="note"[^>]*>\s*$/.test(line)) {
				inNote = true;
				out.push("");
				continue;
			}
			if (inNote && /^\s*<\/div>\s*$/.test(line)) {
				inNote = false;
				out.push("");
				continue;
			}
			if (inNote) note.push(line);
			else dropped.push(line);
			out.push("");
			continue;
		}
		out.push(line);
	}

	const gone = countMarkdown(dropped.join("\n"));
	if (gone.paragraphs || gone.links) {
		tell("privacy", "moved-to-template", "the privacy sentence is not written into the body: the contact template draws it (FR-012)");
		if (gone.paragraphs) accepted.push({ metric: "paragraphs", delta: -gone.paragraphs, reason: "Contact: the privacy sentence moves into the contact template (FR-012)" });
		if (gone.links) accepted.push({ metric: "links", delta: -gone.links, reason: "Contact: the privacy link moves into the contact template (FR-012)" });
	}
	const paragraphs = note.join("\n").split(/\n[ \t]*\n/).map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean).join(" ")).filter(Boolean);
	return { body: out.join("\n"), ...(paragraphs.length ? { note: paragraphs.join("\n\n") } : {}), accepted };
}

function mapPages(root: string): MappedEntry[] {
	const dir = join(root, "pages");
	const landing = new Set(["writing", "projects"]);
	return filesBelow(dir, true, /\.mdx?$/)
		.filter((path) => !landing.has(path.replace(/\.mdx?$/, "")))
		.map((path) => {
			const file = join(dir, path);
			const { front, body } = readMarkdown(file);
			const address = addressFromPath(path);
			const entry = blank("pages", pageSlug(path));
			put(entry.data, "title", front.title);
			put(entry.data, "description", front.description);
			entry.data.path = address;
			entry.data.template =
				address === "/" ? "home" : address === "/about/" ? "about" : address === "/contact/" ? "contact" : "default";
			addImage(entry, "share_image", file, front.image);
			addImage(entry, "feature_image", file, front.featureImage);
			const intro = front.intro as Raw | undefined;
			if (intro) {
				addImage(entry, "intro_photo", file, intro.photo);
				put(entry.data, "intro_name", intro.name);
				put(entry.data, "intro_tagline", intro.tagline);
				put(entry.data, "intro_bio", intro.bio);
				put(entry.data, "intro_link_label", intro.cta?.label);
				put(entry.data, "intro_link_url", intro.cta?.href);
				put(entry.data, "intro_second_link_label", intro.secondaryCta?.label);
				put(entry.data, "intro_second_link_url", intro.secondaryCta?.href);
			}
			const nav = front.nav as Raw | undefined;
			if (nav) {
				entry.report.push({
					kind: "nav",
					message: `menu ${nav.location}, position ${nav.position}${nav.label ? `, label "${nav.label}"` : ""}: written to the menu after the pages`,
				});
			}
			flags(entry, front);

			const file_ = countMarkdown(body);
			for (const key of ["image", "featureImage"]) if (front[key]?.src) file_.pictures++;
			if (intro?.photo?.src) file_.pictures++;

			const shaped = shapePageBody(body, entry);
			if (shaped.note) entry.data.contact_note = shaped.note;
			const split = address === "/about/" ? TIMELINE.exec(shaped.body) : null;
			if (split) {
				const before = shaped.body.slice(0, split.index);
				const after = shaped.body.slice(split.index + split[0].length);
				convertInto(entry, "content", before, file);
				convertInto(entry, "content_after", after, file, before.split("\n").length - 1);
			} else {
				convertInto(entry, "content", shaped.body, file);
			}
			entry.pageReport = { file: file_, accepted: shaped.accepted };
			return entry;
		});
}

/** The entry slug of a page file: its path without the extension, folders joined by hyphens. */
export function pageSlug(path: string): string {
	return idFromPath(path).replaceAll("/", "-");
}

function mapCareer(root: string): MappedEntry[] {
	const dir = join(root, "career");
	return filesBelow(dir, false, /\.ya?ml$/).map((path) => {
		const raw = readYaml(join(dir, path));
		const entry = blank("career_steps", path.replace(/\.ya?ml$/, ""));
		for (const key of ["role", "organization", "start", "end", "scope", "decision", "changed", "wish", "volunteer"]) {
			put(entry.data, key, raw[key]);
		}
		put(entry.data, "next_move", raw.nextMove);
		for (const key of ["achievements", "leadership"]) {
			if (Array.isArray(raw[key])) entry.data[key] = raw[key].map((item: unknown) => ({ item: String(item) }));
		}
		if (Array.isArray(raw.awards)) {
			entry.data.awards = raw.awards.map((award: Raw) => ({
				name: String(award.name),
				year: Number(award.year),
				...(award.href ? { link: String(award.href) } : {}),
			}));
			for (const award of raw.awards as Raw[]) {
				if (award.href && !/^https:\/\//i.test(String(award.href))) {
					entry.report.push({ kind: "award-link", message: `${award.name}: the link ${award.href} is not https; kept as given, check it in the admin` });
				}
			}
		}
		if (Array.isArray(raw.posts) && raw.posts.length) {
			entry.relations.push({
				field: "related_posts",
				relation: "career_posts",
				targets: raw.posts.map((slug: unknown) => ({ collection: "posts" as const, slug: String(slug) })),
			});
		}
		return entry;
	});
}

function mapReadingPaths(root: string): MappedEntry[] {
	const dir = join(root, "reading-paths");
	return filesBelow(dir, false, /\.ya?ml$/).map((path) => {
		const raw = readYaml(join(dir, path));
		const entry = blank("reading_paths", path.replace(/\.ya?ml$/, ""));
		for (const key of ["title", "description", "position"]) put(entry.data, key, raw[key]);
		if (Array.isArray(raw.items)) {
			entry.data.items = raw.items.map((item: Raw) =>
				item.post !== undefined ? { kind: "post", entry: String(item.post) } : { kind: "project", entry: String(item.project) },
			);
		}
		return entry;
	});
}

const LINK = /\[([^\]]+)\]\(([^)\s]+)[^)]*\)/;

function mapNow(root: string): MappedEntry[] {
	const dir = join(root, "now");
	return filesBelow(dir, false, /\.mdx?$/).map((path) => {
		const { front, body } = readMarkdown(join(dir, path));
		const entry = blank("now", path.replace(/\.mdx?$/, ""));
		put(entry.data, "updated", front.updated);
		put(entry.data, "working_on", front.workingOn);
		put(entry.data, "reading", front.reading);
		put(entry.data, "mba_research", front.mbaResearch);
		put(entry.data, "ai_experiments", front.aiExperiments);
		const text = body.trim();
		// FR-018a: the split takes a body whose last sentence ends in exactly one link, to /contact/. Any
		// other shape is reported, the whole body is kept as the sentence and the label is left empty.
		const links = [...text.matchAll(new RegExp(LINK.source, "g"))];
		const link = links[0];
		const trailing = link && text.slice(link.index + link[0].length).replace(/^[\s.]*$/, "") === "";
		if (links.length === 1 && link && trailing && link[2] === "/contact/") {
			put(entry.data, "open_to_link_label", link[1]);
			entry.data.open_to = text.slice(0, link.index).trim();
		} else {
			entry.data.open_to = text;
			entry.report.push({
				kind: "now-link",
				message: links.length
					? "the body does not end in one link to /contact/, so the whole body is the sentence and open_to_link_label is empty; set the label in the admin"
					: "the body has no link, so open_to_link_label is empty",
			});
		}
		return entry;
	});
}

const mappers: Record<EmDashCollection, (root: string) => MappedEntry[]> = {
	posts: mapPosts,
	projects: mapProjects,
	pages: mapPages,
	career_steps: mapCareer,
	reading_paths: mapReadingPaths,
	now: mapNow,
};

/** Maps the entries of the named collections (all six by default) under `contentRoot`. */
export function mapEntries(contentRoot: string, collections: readonly EmDashCollection[] = collectionOrder): MappedEntry[] {
	const root = resolve(contentRoot);
	return collectionOrder.filter((name) => collections.includes(name)).flatMap((name) => mappers[name](root));
}
