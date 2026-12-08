import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { countMarkdown, mapEntries, type MappedEntry } from "../../../scripts/migrate-content/entries.ts";

const fixtures = resolve(import.meta.dirname, "../../fixtures");
const skipBroken = { filter: (source: string) => !source.includes("/broken") };

let root: string;
let entries: MappedEntry[];

function write(path: string, text: string): void {
	const file = join(root, path);
	mkdirSync(join(file, ".."), { recursive: true });
	writeFileSync(file, text);
}

const find = (collection: string, slug: string): MappedEntry => {
	const entry = entries.find((e) => e.collection === collection && e.slug === slug);
	if (!entry) throw new Error(`no ${collection}/${slug}`);
	return entry;
};

beforeAll(() => {
	// A content root laid out like src/content/, from the fixtures (never the real content).
	root = mkdtempSync(join(tmpdir(), "entries-"));
	cpSync(join(fixtures, "migrate-content/posts/valid"), join(root, "posts"), { recursive: true });
	cpSync(join(fixtures, "migrate-content/posts/images"), join(root, "posts/images"), { recursive: true });
	cpSync(join(fixtures, "migrate-content/pages"), join(root, "pages"), { recursive: true, ...skipBroken });
	cpSync(join(fixtures, "migrate-content/career"), join(root, "career"), { recursive: true });
	cpSync(join(fixtures, "migrate-content/reading-paths"), join(root, "reading-paths"), { recursive: true, ...skipBroken });
	cpSync(join(fixtures, "migrate-content/now"), join(root, "now"), { recursive: true });

	write(
		"posts/with-image.mdx",
		"---\ntitle: With image\nsummary: A post with a body picture.\ndate: 2026-01-02\ntopics: [drift]\n---\n\n![A box](./images/box.png)\n\n![Remote](https://example.com/r.png)\n",
	);
	write(
		"pages/index.mdx",
		[
			"---",
			"title: Home",
			"description: The home page.",
			"intro:",
			"  photo:",
			"    src: ./images/home/me.png",
			"    alt: A portrait",
			"  name: Fixture Person",
			"  tagline: A tagline.",
			"  bio: A bio.",
			"  cta:",
			"    label: Read",
			"    href: /writing/",
			"  secondaryCta:",
			"    label: Talk",
			"    href: /contact/",
			"---",
			"",
			"Welcome.",
			"",
		].join("\n"),
	);
	write(
		"pages/about.mdx",
		[
			"---",
			"title: About",
			"description: About the fixture person.",
			"nav:",
			"  location: header",
			"  position: 6",
			"draft: false",
			"---",
			"",
			"Before the timeline.",
			"",
			"<CareerTimeline />",
			"",
			"After the timeline.",
			"",
		].join("\n"),
	);
	write("pages/contact.mdx", "---\ntitle: Contact\ndescription: Contact page.\n---\n\nWrite to me.\n");

	const body = (extra = "") =>
		`\n## Problem\n\nWhat was wrong.\n\n## Options\n\nThe routes.\n\n## Build\n\nHow it went.\n${extra}`;
	write(
		"projects/alpha.mdx",
		[
			"---",
			"title: Alpha",
			"problem: Say the problem in one sentence.",
			"description: About Alpha.",
			"themes: [AI integration, Automation, macOS]",
			"status: experiment",
			"date: 2025-06-01",
			"visual:",
			"  kind: image",
			"  src: ./images/alpha/first.png",
			"  alt: A screenshot of Alpha.",
			"  description: A screenshot of Alpha.",
			"image:",
			"  src: ./images/alpha/share.png",
			"  alt: A sharing image",
			"demo:",
			"  href: https://demo.example.com/alpha",
			"  title: Alpha demo",
			"source: https://github.com/example/alpha",
			"visuals:",
			"  first:",
			"    kind: image",
			"    src: ./images/alpha/first.png",
			"    alt: The first photo",
			"    part: problem",
			"  second:",
			"    kind: image",
			"    src: ./images/alpha/second.png",
			"    alt: The second photo",
			"    part: problem",
			"  noalt:",
			"    kind: image",
			"    src: ./images/alpha/noalt.png",
			"    part: options",
			"  loose:",
			"    kind: image",
			"    src: ./images/alpha/loose.png",
			"    alt: Not in any part",
			"  lessons:",
			"    kind: image",
			"    src: ./images/alpha/lessons.png",
			"    alt: Lessons photo",
			"    part: lessons",
			"  architecture:",
			"    kind: diagram",
			"    src: ./images/alpha/architecture.svg",
			"    alt: Boxes",
			"    description: Boxes joined by arrows.",
			"    part: build",
			"draft: false",
			"---",
			body(),
		].join("\n"),
	);
	write(
		"projects/beta-old.mdx",
		[
			"---",
			"title: Beta old",
			"problem: Beta's problem.",
			"description: About Beta.",
			"themes: [Automation]",
			"status: retired",
			"date: 2024-01-01",
			"standIn:",
			"  href: https://example.com/beta-old",
			"  label: Beta old stand-in",
			"replacedBy:",
			"  project: gamma-new",
			"draft: false",
			"---",
			body(),
		].join("\n"),
	);
	write(
		"projects/gamma-new.mdx",
		"---\ntitle: Gamma new\nproblem: Gamma's problem.\ndescription: About Gamma.\nstatus: active\ndate: 2025-01-01\ndraft: false\n---\n" + body(),
	);
	write("projects/_template.mdx", "---\ntitle: Template\ndraft: true\n---\n" + body());
	write("projects/draft-one.mdx", "---\ntitle: Draft one\ndraft: true\n---\n" + body());

	entries = mapEntries(root);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("mapEntries", () => {
	it("maps every collection and makes every entry a draft", () => {
		expect(new Set(entries.map((e) => e.collection))).toEqual(
			new Set(["posts", "projects", "pages", "career_steps", "reading_paths", "now"]),
		);
		expect(entries.every((e) => e.status === "draft")).toBe(true);
		expect(entries.every((e) => !("draft" in e.data) && !("visible" in e.data))).toBe(true);
	});

	it("can map one collection only", () => {
		expect(new Set(mapEntries(root, ["now"]).map((e) => e.collection))).toEqual(new Set(["now"]));
	});

	it("maps a post: topics become categories, dates become ISO text", () => {
		const post = find("posts", "series-drift");
		expect(post.taxonomies).toEqual({ category: ["drift", "agentic-ai"] });
		expect(post.data).toMatchObject({
			title: "A Drift series post",
			summary: "A post tagged with the Drift series, used by the build tests.",
			date: "2026-08-27T00:00:00.000Z",
		});
		expect(post.data).not.toHaveProperty("topics");
		expect(Array.isArray(post.data.content)).toBe(true);
	});

	it("skips a post file marked draft (the retired sample post) and keeps the others", () => {
		const slugs = entries.filter((e) => e.collection === "posts").map((e) => e.slug);
		expect(slugs).not.toContain("draft");
		expect(slugs).toContain("published");
		expect(find("posts", "published").report).toEqual([]);
	});

	it("collects body pictures and leaves remote ones alone", () => {
		const post = find("posts", "with-image");
		const local = join(root, "posts/images/box.png");
		expect(post.images).toEqual([expect.objectContaining({ field: "content", src: local })]);
		const blocks = post.data.content as Array<{ _type: string; asset?: { url: string } }>;
		expect(blocks.filter((b) => b._type === "image").map((b) => b.asset?.url)).toEqual([
			local,
			"https://example.com/r.png",
		]);
	});

	it("maps a project's status, themes, links and pictures", () => {
		const project = find("projects", "alpha");
		expect(project.data).toMatchObject({
			title: "Alpha",
			project_status: "experiment",
			demo_url: "https://demo.example.com/alpha",
			demo_title: "Alpha demo",
			source_url: "https://github.com/example/alpha",
			list_image_description: "A screenshot of Alpha.",
			date: "2025-06-01T00:00:00.000Z",
		});
		expect(project.data).not.toHaveProperty("status");
		expect(project.data).not.toHaveProperty("themes");
		expect(project.data).not.toHaveProperty("visuals");
		expect(project.taxonomies).toEqual({ tag: ["AI integration", "Automation", "macOS"] });
		expect(project.images).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ field: "list_image", alt: "A screenshot of Alpha." }),
				expect.objectContaining({ field: "share_image", alt: "A sharing image" }),
			]),
		);
	});

	it("skips _template and draft project files", () => {
		const slugs = entries.filter((e) => e.collection === "projects").map((e) => e.slug);
		expect(slugs).toEqual(["alpha", "beta-old", "gamma-new"]);
	});

	it("places each photo right after its part's heading, in visuals order, with alt and no caption", () => {
		const project = find("projects", "alpha");
		const blocks = project.data.content as Array<{ _type: string; style?: string; children?: Array<{ text: string }>; asset?: { url: string }; alt?: string; caption?: string }>;
		const heading = (b: (typeof blocks)[number]) => (b.style === "h2" ? b.children?.[0].text : undefined);
		const at = blocks.findIndex((b) => heading(b) === "Problem");
		const first = join(root, "projects/images/alpha/first.png");
		const second = join(root, "projects/images/alpha/second.png");
		expect(blocks[at + 1]).toMatchObject({ _type: "image", asset: { url: first }, alt: "The first photo" });
		expect(blocks[at + 2]).toMatchObject({ _type: "image", asset: { url: second }, alt: "The second photo" });
		expect(blocks[at + 1]).not.toHaveProperty("caption");
		expect(blocks[at + 3]._type).toBe("block");
		const options = blocks.findIndex((b) => heading(b) === "Options");
		expect(blocks[options + 1]).toMatchObject({ _type: "image", asset: { url: join(root, "projects/images/alpha/noalt.png") } });
		expect(blocks[options + 1]).not.toHaveProperty("alt");
		expect(project.images.filter((i) => i.field === "content").slice(0, 2)).toEqual([
			expect.objectContaining({ src: first, alt: "The first photo" }),
			expect.objectContaining({ src: second, alt: "The second photo" }),
		]);
		expect(project.images.filter((i) => i.field === "content").every((i) => !("caption" in i))).toBe(true);
	});

	it("reports a diagram with its part and description, and does not place it", () => {
		const project = find("projects", "alpha");
		const line = project.report.find((r) => r.kind === "diagram");
		expect(line?.message).toContain("architecture.svg");
		expect(line?.message).toContain("Build");
		expect(line?.message).toContain("Boxes joined by arrows.");
		expect(project.images.some((i) => i.src.endsWith("architecture.svg") && i.field === "content")).toBe(false);
	});

	it("reports a visual that has no part, or whose part heading is missing, and does not place it", () => {
		const project = find("projects", "alpha");
		const lines = project.report.filter((r) => r.kind === "visual-unplaced");
		expect(lines.map((l) => l.message).join("\n")).toMatch(/loose\.png[^\n]*no part/);
		expect(lines.map((l) => l.message).join("\n")).toMatch(/lessons\.png[^\n]*Lessons/);
		expect(project.images.some((i) => i.src.endsWith("loose.png") && i.field === "content")).toBe(false);
	});

	it("reports a placed picture that has no alt text", () => {
		const project = find("projects", "alpha");
		expect(project.report.some((r) => r.kind === "image-alt" && r.message.includes("noalt.png"))).toBe(true);
	});

	it("maps a stand-in link and links a replacement by slug whatever the read order", () => {
		expect(find("projects", "beta-old").data).toMatchObject({
			stand_in_url: "https://example.com/beta-old",
			stand_in_label: "Beta old stand-in",
		});
		// beta-old is read before gamma-new, the project that replaces it.
		expect(entries.map((e) => e.slug).indexOf("beta-old")).toBeLessThan(entries.map((e) => e.slug).indexOf("gamma-new"));
		expect(find("projects", "beta-old").relations).toEqual([
			{ field: "replaced_by", relation: "project_replacement", targets: [{ collection: "projects", slug: "gamma-new" }] },
		]);
		expect(find("projects", "gamma-new").relations).toEqual([]);
	});

	it("maps a page's address, template and share and feature pictures", () => {
		const page = find("pages", "sections");
		expect(page.data).toMatchObject({ path: "/sections/", template: "default" });
		expect(page.images).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ field: "share_image", alt: "A plain blue-grey rectangle used as a sharing image" }),
				expect.objectContaining({ field: "feature_image", caption: "A caption under the feature image" }),
			]),
		);
		expect(find("pages", "contact").data).toMatchObject({ path: "/contact/", template: "contact" });
	});

	it("maps the home page's introduction to the intro fields", () => {
		const home = find("pages", "index");
		expect(home.data).toMatchObject({
			path: "/",
			template: "home",
			intro_name: "Fixture Person",
			intro_tagline: "A tagline.",
			intro_bio: "A bio.",
			intro_link_label: "Read",
			intro_link_url: "/writing/",
			intro_second_link_label: "Talk",
			intro_second_link_url: "/contact/",
		});
		expect(home.images).toEqual([expect.objectContaining({ field: "intro_photo", alt: "A portrait" })]);
	});

	it("splits About's body at the career timeline and reports its menu entry", () => {
		const about = find("pages", "about");
		expect(about.data.template).toBe("about");
		const text = (key: string) =>
			(about.data[key] as Array<{ children?: Array<{ text: string }> }>).flatMap((b) => b.children?.map((c) => c.text) ?? []);
		expect(text("content")).toEqual(["Before the timeline."]);
		expect(text("content_after")).toEqual(["After the timeline."]);
		expect(about.report).toEqual([expect.objectContaining({ kind: "nav", message: expect.stringContaining("header") })]);
	});

	it("maps a career step's lists, awards and related posts", () => {
		const step = find("career_steps", "02-second-role");
		expect(step.data).toMatchObject({
			role: "Team Lead",
			next_move: "Running a team showed me how much I liked designing systems.",
			achievements: [{ item: "Cut the monthly report time in half." }, { item: "Moved the team to weekly releases." }],
			leadership: [{ item: "Mentored two new hires into lead roles." }],
			awards: [{ name: "Community Recognition", year: 2016, link: "https://example.com/recognition" }],
		});
		expect(step.data).not.toHaveProperty("nextMove");
		expect(step.relations).toEqual([
			{
				field: "related_posts",
				relation: "career_posts",
				targets: [
					{ collection: "posts", slug: "every-part" },
					{ collection: "posts", slug: "fixture-old-address" },
					{ collection: "posts", slug: "fixture-draft" },
				],
			},
		]);
		expect(find("career_steps", "01-first-role").data).toMatchObject({ volunteer: true });
	});

	it("maps a reading path's items", () => {
		expect(find("reading_paths", "fixture-path-one").data).toMatchObject({
			title: "Fixture path one",
			position: 1,
			items: [
				{ kind: "post", entry: "fixture-post-02" },
				{ kind: "post", entry: "fixture-old-address" },
				{ kind: "post", entry: "fixture-missing-post" },
				{ kind: "post", entry: "every-part" },
			],
		});
	});

	// The fixture's link sits in the middle of its sentence, a shape FR-018a reports and does not split.
	it("keeps a Now body whose link is in the middle whole, with the label empty and a now-link report", () => {
		const now = find("now", "now");
		expect(now.data).toMatchObject({
			updated: "2026-01-15T00:00:00.000Z",
			working_on: "Fixture work in progress on the test site.",
			open_to: "Fixture note: open to a [conversation](/contact/) about the tests.",
		});
		expect(now.data).not.toHaveProperty("open_to_link_label");
		expect(now.report.filter((line) => line.kind === "now-link")).toHaveLength(1);
		expect(now.data).not.toHaveProperty("workingOn");
	});

	it("drops a trailing link from the open-to sentence", () => {
		const other = mkdtempSync(join(tmpdir(), "entries-now-"));
		try {
			mkdirSync(join(other, "now"));
			writeFileSync(
				join(other, "now/now.mdx"),
				"---\nupdated: 2026-01-15\nworkingOn: a\nreading: b\nmbaResearch: c\naiExperiments: d\n---\n\nI am open to talks. [Get in touch](/contact/).\n",
			);
			const [now] = mapEntries(other);
			expect(now.data).toMatchObject({ open_to: "I am open to talks.", open_to_link_label: "Get in touch" });
		} finally {
			rmSync(other, { recursive: true, force: true });
		}
	});

	// FR-018a: the Now split takes a body whose last sentence ends in one link to /contact/. Any other shape is
	// reported (now-link), the whole body is kept as the sentence and the label is left empty for Don to fill in.
	describe("a Now body of another shape (FR-018a)", () => {
		const nowOf = (body: string) => {
			const other = mkdtempSync(join(tmpdir(), "entries-now-shape-"));
			try {
				mkdirSync(join(other, "now"));
				writeFileSync(
					join(other, "now/now.mdx"),
					`---\nupdated: 2026-01-15\nworkingOn: a\nreading: b\nmbaResearch: c\naiExperiments: d\n---\n\n${body}\n`,
				);
				return mapEntries(other, ["now"])[0]!;
			} finally {
				rmSync(other, { recursive: true, force: true });
			}
		};
		const cases: Array<[string, string, string[]]> = [
			["more than one link", "Open to [talks](/contact/) and [mentoring](/contact/).", ["Open to", "talks", "mentoring"]],
			["text after the link", "Open to talks. [Get in touch](/contact/) on Fridays.", ["Open to talks.", "on Fridays."]],
			["a link in the middle", "I am [open](/contact/) to talks.", ["I am", "open", "to talks."]],
			["a last link that does not go to /contact/", "Open to talks. [Elsewhere](https://example.com/x).", ["Open to talks."]],
		];
		for (const [name, body, words] of cases) {
			it(`${name}: reported, the whole body is the sentence and the label is empty`, () => {
				const now = nowOf(body);
				expect(now.report.filter((line) => line.kind === "now-link")).toHaveLength(1);
				expect(String(now.data.open_to_link_label ?? "")).toBe("");
				for (const word of words) expect(String(now.data.open_to)).toContain(word);
			});
		}

		it("a body with no link is reported, kept as the sentence, with the label empty", () => {
			const now = nowOf("Open to talks and mentoring.");
			expect(now.report.map((line) => line.kind)).toEqual(["now-link"]);
			expect(now.data.open_to).toBe("Open to talks and mentoring.");
			expect(String(now.data.open_to_link_label ?? "")).toBe("");
		});

		it("a body that ends in one link to /contact/ is split and not reported", () => {
			const now = nowOf("Open to talks. [Get in touch](/contact/).");
			expect(now.report).toEqual([]);
			expect(now.data).toMatchObject({ open_to: "Open to talks.", open_to_link_label: "Get in touch" });
		});
	});

	it("reports an award link that is not https, and keeps it as given (award-link)", () => {
		const other = mkdtempSync(join(tmpdir(), "entries-award-"));
		try {
			mkdirSync(join(other, "career"));
			for (const [file, href] of [["01-http.yaml", "http://example.com/insecure"], ["02-https.yaml", "https://example.com/secure"]]) {
				writeFileSync(
					join(other, "career", file),
					`role: R\norganization: O\nstart: "2020-01"\nawards:\n  - name: An Award\n    year: 2020\n    href: ${href}\n`,
				);
			}
			const [insecure, secure] = mapEntries(other, ["career_steps"]);
			expect(insecure!.report.filter((line) => line.kind === "award-link")).toHaveLength(1);
			expect(insecure!.report.find((line) => line.kind === "award-link")?.message).toContain("An Award");
			expect(insecure!.data.awards).toEqual([{ name: "An Award", year: 2020, link: "http://example.com/insecure" }]);
			expect(secure!.report.filter((line) => line.kind === "award-link")).toEqual([]);
		} finally {
			rmSync(other, { recursive: true, force: true });
		}
	});

	it("maps nothing from a content root with no collection folders", () => {
		const empty = mkdtempSync(join(tmpdir(), "entries-empty-"));
		try {
			expect(mapEntries(empty)).toEqual([]);
		} finally {
			rmSync(empty, { recursive: true, force: true });
		}
	});
});

// Page shapes (spec 055, FR-012, FR-013): the files here are small stand-ins written for the test,
// laid out like the real pages, so no real content is read.
describe("mapEntries: page shapes", () => {
	let pagesRoot: string;
	let pages: MappedEntry[];
	const page = (slug: string): MappedEntry => {
		const found = pages.find((e) => e.collection === "pages" && e.slug === slug);
		if (!found) throw new Error(`no page ${slug}`);
		return found;
	};
	const textOf = (blocks: unknown): string[] =>
		(blocks as Array<{ children?: Array<{ text: string }> }>).map((b) => (b.children ?? []).map((c) => c.text).join(""));
	const front = (extra: string[] = []) => ["---", "title: T", "description: D.", ...extra, "---", ""];
	const put = (path: string, lines: string[]) => {
		const file = join(pagesRoot, path);
		mkdirSync(join(file, ".."), { recursive: true });
		writeFileSync(file, lines.join("\n"));
	};

	beforeAll(() => {
		pagesRoot = mkdtempSync(join(tmpdir(), "page-shapes-"));
		put("pages/index.mdx", [
			...front(["intro:", "  photo:", "    src: ../../assets/me.jpg", "    alt: A portrait", "  name: Fixture Person", "nav:", "  location: header", "  position: 1", "  label: Home"]),
			"<Now />",
			"",
			"<StartHere />",
			"",
			"<RecentWriting />",
			"",
		]);
		put("pages/about.mdx", [
			...front(["featureImage:", "  src: ./images/about/feature.webp", "  alt: A feature picture", "nav:", "  location: header", "  position: 6"]),
			"Opening paragraph with a [link](/writing/).",
			"",
			"## About me",
			"",
			"- One",
			"- Two",
			"",
			"<CareerTimeline />",
			"",
			"### Recognition",
			"",
			"<SideImage>",
			"",
			"![First award, on a forest background](./images/about/first.png)",
			"",
			"First award text.",
			"",
			"</SideImage>",
			"",
			"<SideImage>",
			"",
			"![Second award](./images/about/second.png)",
			"",
			"[Second award headline](https://example.com/second)",
			"",
			"</SideImage>",
			"",
			"<SideImage>",
			"",
			"![Third profile](./images/about/third.png)",
			"",
			"Third profile: [the interview](https://example.com/third)",
			"",
			"</SideImage>",
			"",
			"## About the writing",
			"",
			"Closing words.",
			"",
		]);
		put("pages/work-with-me.mdx", [
			...front(["nav:", "  location: header", "  position: 2", "visible: false", "draft: true"]),
			"<Lead>",
			"I am taking invitations now.",
			"</Lead>",
			"",
			"## Speaking topics",
			"",
			"A topic.",
			"",
			'<CallToAction label="Get in touch" href="/contact/">',
			"",
			"Tell me about your event.",
			"",
			"</CallToAction>",
			"",
		]);
		put("pages/contact.mdx", [
			...front(["nav:", "  location: header", "  position: 7"]),
			"<ContactForm>",
			'<div slot="note">',
			"",
			"I welcome conversations.",
			"",
			"I reply within a few days.",
			"",
			"Vancouver Island, BC",
			"",
			"</div>",
			"",
			'What you type here is emailed to me. The <a href="/privacy-policy/" target="_blank" rel="noopener">privacy policy<span class="sr-only"> (opens in a new tab)</span></a> explains it.',
			"",
			"</ContactForm>",
			"",
		]);
		put("pages/privacy/app.mdx", [...front(), "Nested body.", ""]);
		put("pages/live.mdx", [...front(["draft: false", "visible: true"]), "Live.", ""]);
		put("pages/hidden.mdx", [...front(["draft: false", "visible: false"]), "Hidden.", ""]);
		put("pages/drafted.mdx", [...front(["draft: true"]), "Drafted.", ""]);
		put("pages/both.mdx", [...front(["draft: true", "visible: false"]), "Both.", ""]);
		put("pages/odd.mdx", [...front(), "Before.", "", "<Mystery kind=\"x\" />", "", "After.", ""]);
		pages = mapEntries(pagesRoot, ["pages"]);
	});

	afterAll(() => rmSync(pagesRoot, { recursive: true, force: true }));

	it("writes the home body empty and reports the three widgets as placed by the home template", () => {
		const home = page("index");
		expect(home.data.content).toEqual([]);
		const placed = home.report.filter((r) => r.kind === "placed-by-template").map((r) => r.message);
		for (const name of ["Now", "StartHere", "RecentWriting"]) {
			expect(placed.some((m) => m.includes(name) && m.includes("home template"))).toBe(true);
		}
		expect(home.report.filter((r) => r.kind === "component")).toEqual([]);
	});

	it("splits About at the timeline and turns each Recognition entry into a picture, then its text and link", () => {
		const about = page("about");
		expect(textOf(about.data.content)).toEqual(["Opening paragraph with a link.", "About me", "One", "Two"]);
		const after = about.data.content_after as Array<{ _type: string; style?: string; markDefs?: Array<{ href?: string }>; alt?: string }>;
		expect(after.map((b) => (b._type === "image" ? "image" : b.style))).toEqual([
			"h3", "image", "normal", "image", "normal", "image", "normal", "h2", "normal",
		]);
		expect(textOf(after).filter((t) => t)).toEqual([
			"Recognition",
			"First award text.",
			"Second award headline",
			"Third profile: the interview",
			"About the writing",
			"Closing words.",
		]);
		expect(after[4].markDefs).toEqual([expect.objectContaining({ href: "https://example.com/second" })]);
		expect(about.report.filter((r) => r.kind === "component")).toEqual([]);
	});

	it("keeps the alt text each file gives every picture, in the entry's data and in what is uploaded (FR-013)", () => {
		const about = page("about");
		expect(about.images.map((i) => [i.field, i.alt])).toEqual([
			["feature_image", "A feature picture"],
			["content_after", "First award, on a forest background"],
			["content_after", "Second award"],
			["content_after", "Third profile"],
		]);
		const bodyAlts = (about.data.content_after as Array<{ _type: string; alt?: string }>).filter((b) => b._type === "image").map((b) => b.alt);
		expect(bodyAlts).toEqual(["First award, on a forest background", "Second award", "Third profile"]);
		expect(page("index").images).toEqual([expect.objectContaining({ field: "intro_photo", alt: "A portrait" })]);
	});

	it("writes Work with me's Lead as the first paragraph and its call to action as a paragraph then a Get in touch link", () => {
		const wwm = page("work-with-me");
		expect(wwm.status).toBe("draft");
		const blocks = wwm.data.content as Array<{ style?: string; markDefs?: Array<{ href?: string }> }>;
		const text = textOf(blocks);
		expect(text[0]).toBe("I am taking invitations now.");
		expect(text.slice(-2)).toEqual(["Tell me about your event.", "Get in touch"]);
		expect(blocks.at(-1)?.markDefs).toEqual([expect.objectContaining({ href: "/contact/" })]);
		expect(wwm.report.filter((r) => r.kind === "component")).toEqual([]);
	});

	it("moves Contact's note into contact_note with a blank line between paragraphs and drops the privacy sentence", () => {
		const contact = page("contact");
		expect(contact.data.contact_note).toBe("I welcome conversations.\n\nI reply within a few days.\n\nVancouver Island, BC");
		expect(JSON.stringify(contact.data.content)).not.toContain("privacy");
		expect(JSON.stringify(contact.data)).not.toContain("emailed to me");
	});

	it("maps a nested page to a joined slug and its own address", () => {
		expect(page("privacy-app").data).toMatchObject({ path: "/privacy/app/", template: "default" });
	});

	it("writes every draft and visible combination as a draft (FR-012)", () => {
		for (const slug of ["live", "hidden", "drafted", "both", "work-with-me"]) {
			expect(page(slug).status).toBe("draft");
			expect(page(slug).data).not.toHaveProperty("draft");
			expect(page(slug).data).not.toHaveProperty("visible");
		}
		expect(page("live").report.filter((r) => r.kind === "draft" || r.kind === "visible")).toEqual([]);
		expect(page("hidden").report.map((r) => r.kind)).toEqual(["visible"]);
		expect(page("drafted").report.map((r) => r.kind)).toEqual(["draft"]);
		expect(page("both").report.map((r) => r.kind).sort()).toEqual(["draft", "visible"]);
	});

	it("names a construct it cannot map in the report and keeps the rest", () => {
		const odd = page("odd");
		expect(odd.report).toEqual([expect.objectContaining({ kind: "component", message: expect.stringContaining("Mystery") })]);
		expect(textOf(odd.data.content)).toEqual(["Before.", "After."]);
	});

	it("counts the file's paragraphs, headings, list items, links and pictures, and names the changes that make the entry differ", () => {
		expect(page("about").pageReport?.file).toEqual({ paragraphs: 5, headings: 3, listItems: 2, links: 3, pictures: 4, tableRows: 0 });
		expect(page("about").pageReport?.accepted).toEqual([]);
		expect(page("index").pageReport?.file).toEqual({ paragraphs: 0, headings: 0, listItems: 0, links: 0, pictures: 1, tableRows: 0 });
		expect(page("work-with-me").pageReport?.accepted).toEqual([
			expect.objectContaining({ metric: "paragraphs", delta: 1, reason: expect.stringContaining("Work with me") }),
			expect.objectContaining({ metric: "links", delta: 1, reason: expect.stringContaining("Get in touch") }),
		]);
		expect(page("contact").pageReport?.file).toMatchObject({ paragraphs: 4, links: 1 });
		expect(page("contact").pageReport?.accepted).toEqual([
			expect.objectContaining({ metric: "paragraphs", delta: -1, reason: expect.stringContaining("privacy") }),
			expect.objectContaining({ metric: "links", delta: -1, reason: expect.stringContaining("privacy") }),
		]);
	});
});

describe("countMarkdown: table rows (SC-002, FR-012)", () => {
	it("counts the rows of a Markdown table, not its `| --- |` line", () => {
		const text = "Intro.\n\n| Service | Purpose |\n| --- | --- |\n| A | one |\n| B | two |\n| C | three |\n\nAfter.\n";
		const counts = countMarkdown(text);
		expect(counts.tableRows).toBe(4);
		expect(counts.paragraphs).toBe(2);
	});

	it("counts two tables together and a page with none as zero", () => {
		expect(countMarkdown("| a |\n|:---:|\n| b |\n\ntext\n\n| c |\n| - |\n| d |\n").tableRows).toBe(4);
		expect(countMarkdown("No table here.\n").tableRows).toBe(0);
	});
});
