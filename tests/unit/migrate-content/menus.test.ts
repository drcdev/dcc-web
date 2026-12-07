import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { mapMenus, writeMenus, type MenuClient, type MenuLinkSpec } from "../../../scripts/migrate-content/menus.ts";

let root: string;
let links: MenuLinkSpec[];

function put(path: string, lines: string[]): void {
	const file = join(root, path);
	mkdirSync(join(file, ".."), { recursive: true });
	writeFileSync(file, lines.join("\n"));
}
const nav = (location: string, position: number, label?: string) => [
	"nav:",
	`  location: ${location}`,
	`  position: ${position}`,
	...(label ? [`  label: ${label}`] : []),
];
const page = (title: string, extra: string[] = []) => ["---", `title: ${title}`, "description: D.", ...extra, "---", "", "Body.", ""];

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "menus-"));
	put("pages/index.mdx", page("Stand-in home", nav("header", 1, "Home")));
	put("pages/about.mdx", page("About", nav("header", 6)));
	put("pages/contact.mdx", page("Contact", nav("header", 7)));
	put("pages/work-with-me.mdx", page("Work with me", [...nav("header", 2), "visible: false", "draft: true"]));
	put("pages/privacy-policy.mdx", page("Privacy policy", nav("footer", 1)));
	put("pages/terms-of-use.mdx", page("Terms of use", nav("footer", 2)));
	put("pages/technology.mdx", page("Technology", nav("footer", 3)));
	put("pages/privacy/app.mdx", page("App privacy"));
	put("pages/writing.mdx", ["---", "title: Writing", ...nav("header", 4), "---", ""]);
	put("pages/projects.mdx", ["---", "title: Projects", ...nav("header", 5), "---", ""]);
	links = mapMenus(root);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

type Item = { label: string; type: string; customUrl?: string; referenceId?: string };

/** An in-memory stand-in for the menu calls the writer may use. */
function fakeMenus(existing: Record<string, Item[]> = { header: [], footer: [] }) {
	const menus = structuredClone(existing);
	const calls: string[] = [];
	const client: MenuClient = {
		async menu(name) {
			calls.push(`menu ${name}`);
			if (!menus[name]) throw new Error(`Menu not found: ${name}`);
			return { items: menus[name] };
		},
		async createMenuItem(name, input) {
			calls.push(`create ${name}`);
			menus[name].push({ label: input.label, type: input.type, customUrl: input.customUrl, referenceId: input.referenceId });
			return { id: `item${menus[name].length}` };
		},
	};
	return { client, menus, calls };
}

const ids = { index: "p-home", about: "p-about", contact: "p-contact", "privacy-policy": "p-priv", "terms-of-use": "p-terms", technology: "p-tech", "work-with-me": "p-wwm" };

describe("mapMenus", () => {
	it("reads the header and footer from the nav settings and the two landing files, in position order", () => {
		const labels = (menu: string) => links.filter((l) => l.menu === menu).map((l) => l.label);
		expect(labels("header")).toEqual(["Home", "Writing", "Projects", "About", "Contact"]);
		expect(labels("footer")).toEqual(["Privacy policy", "Terms of use", "Technology"]);
	});

	it("links pages by slug and the two landing pages by address, and leaves Work with me out", () => {
		expect(links.find((l) => l.label === "Home")).toMatchObject({ page: "index" });
		expect(links.find((l) => l.label === "About")).toMatchObject({ page: "about" });
		expect(links.find((l) => l.label === "Writing")).toMatchObject({ url: "/writing/" });
		expect(links.find((l) => l.label === "Projects")).toMatchObject({ url: "/projects/" });
		expect(links.some((l) => l.label === "Work with me")).toBe(false);
		expect(links.some((l) => l.label === "App privacy")).toBe(false);
	});
});

describe("writeMenus", () => {
	it("writes page links as type page with the entry id, and the landing links as custom", async () => {
		const fake = fakeMenus();
		const summary = await writeMenus(links, ids, fake.client);
		expect(summary.created).toHaveLength(8);
		expect(fake.menus.header).toEqual([
			expect.objectContaining({ label: "Home", type: "page", referenceId: "p-home" }),
			expect.objectContaining({ label: "Writing", type: "custom", customUrl: "/writing/" }),
			expect.objectContaining({ label: "Projects", type: "custom", customUrl: "/projects/" }),
			expect.objectContaining({ label: "About", type: "page", referenceId: "p-about" }),
			expect.objectContaining({ label: "Contact", type: "page", referenceId: "p-contact" }),
		]);
		expect(fake.menus.footer.map((i) => i.label)).toEqual(["Privacy policy", "Terms of use", "Technology"]);
	});

	it("sends the pages collection and a sort order with each page link", async () => {
		const sent: Array<Record<string, unknown>> = [];
		const fake = fakeMenus();
		const original = fake.client.createMenuItem;
		fake.client.createMenuItem = async (name, input) => {
			sent.push(input);
			return original(name, input);
		};
		await writeMenus(links, ids, fake.client);
		expect(sent[0]).toMatchObject({ type: "page", referenceCollection: "pages", referenceId: "p-home", label: "Home", sortOrder: 0 });
		expect(sent[1]).toMatchObject({ type: "custom", customUrl: "/writing/", sortOrder: 1 });
	});

	it("skips an item whose label and target already exist, reorders and deletes nothing, and a second run creates nothing", async () => {
		const fake = fakeMenus({ header: [{ label: "Home", type: "page", referenceId: "p-home" }, { label: "Zebra", type: "custom", customUrl: "/z/" }], footer: [] });
		const first = await writeMenus(links, ids, fake.client);
		expect(first.skipped).toEqual([{ menu: "header", label: "Home" }]);
		expect(fake.menus.header.map((i) => i.label)).toEqual(["Home", "Zebra", "Writing", "Projects", "About", "Contact"]);
		const before = JSON.stringify(fake.menus);
		const second = await writeMenus(links, ids, fake.client);
		expect(second.created).toEqual([]);
		expect(second.skipped).toHaveLength(8);
		expect(JSON.stringify(fake.menus)).toBe(before);
		expect(fake.calls.filter((c) => c.startsWith("create"))).toHaveLength(7);
	});

	it("stops when a menu is missing, before writing anything", async () => {
		const fake = fakeMenus({ header: [] });
		await expect(writeMenus(links, ids, fake.client)).rejects.toThrow(/footer/);
		expect(fake.calls.filter((c) => c.startsWith("create"))).toEqual([]);
	});

	it("an existing page item with the same label whose page id is no longer in the collection stops the step with a menu-stale error naming the menu and label and writes nothing (FR-020a)", async () => {
		const fake = fakeMenus({ header: [{ label: "Home", type: "page", referenceId: "p-deleted" }], footer: [] });
		await expect(writeMenus(links, ids, fake.client)).rejects.toThrow(/menu-stale.*header.*Home|menu-stale.*Home.*header/s);
		expect(fake.calls.filter((c) => c.startsWith("create"))).toEqual([]);
	});

	it("a new page item is created at its intended position in the menu's order, not at the end (FR-020a)", async () => {
		const sent: Array<{ label: string; sortOrder: number }> = [];
		const fake = fakeMenus({
			header: [
				{ label: "Writing", type: "custom", customUrl: "/writing/" },
				{ label: "Projects", type: "custom", customUrl: "/projects/" },
				{ label: "About", type: "page", referenceId: "p-about" },
				{ label: "Contact", type: "page", referenceId: "p-contact" },
			],
			footer: [],
		});
		const original = fake.client.createMenuItem;
		fake.client.createMenuItem = async (name, input) => {
			if (name === "header") sent.push({ label: input.label, sortOrder: input.sortOrder });
			return original(name, input);
		};
		await writeMenus(links, ids, fake.client);
		expect(sent).toEqual([{ label: "Home", sortOrder: 0 }]);
	});

	it("reports a page link whose page is not in the collection and writes nothing for it", async () => {
		const fake = fakeMenus();
		const without: Record<string, string> = { ...ids };
		delete without.about;
		const summary = await writeMenus(links, without, fake.client);
		expect(summary.report).toEqual([expect.objectContaining({ menu: "header", label: "About", kind: "page-missing" })]);
		expect(fake.menus.header.map((i) => i.label)).not.toContain("About");
	});
});
