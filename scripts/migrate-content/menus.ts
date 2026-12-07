/**
 * Menu writer for the page migration (spec 055, FR-012, FR-020a, research R10).
 *
 * Reads the `nav` settings of the page files and the two landing files (writing, projects) and
 * writes the header and footer menus through EmDash's menu items endpoint: a page as a `page` link
 * to its entry, a landing page as a `custom` link to its address. A page that is a draft or not
 * visible (Work with me) is not written. An item whose label and target already exist in the menu
 * is skipped, and nothing is reordered or deleted, so a second run creates nothing. A missing menu
 * stops the step before anything is written, and so does a page item whose label exists but whose
 * page is gone from the collection (a draft deleted and recreated): the old item is Don's to delete
 * (`menu-stale`, FR-020a). A new item takes the sort order of its place in the intended list. The menus are written after the pages, so an item
 * never names a page that is not there.
 */
import { join } from "node:path";
import { addressFromPath } from "../../src/lib/content/addresses.ts";
import { filesBelow, pageSlug, readMarkdown } from "./entries.ts";

export type MenuName = "header" | "footer";
const MENUS: readonly MenuName[] = ["header", "footer"];

export interface MenuLinkSpec {
	menu: MenuName;
	label: string;
	position: number;
	/** The slug of a page entry (a `page` link)... */
	page?: string;
	/** ...or an address (a `custom` link). */
	url?: string;
}

/** What the writer may call; `EmDashClient` plus its request method satisfy it through the CLI. */
export interface MenuClient {
	menu(name: string): Promise<{
		items: Array<{ label: string; type: string; customUrl?: string; referenceCollection?: string; referenceId?: string }>;
	}>;
	createMenuItem(
		name: string,
		input: {
			type: "page" | "custom";
			label: string;
			referenceCollection?: string;
			referenceId?: string;
			customUrl?: string;
			sortOrder: number;
		},
	): Promise<{ id?: string }>;
}

export interface MenuSummary {
	created: Array<{ menu: string; label: string }>;
	skipped: Array<{ menu: string; label: string }>;
	report: Array<{ menu: string; label: string; kind: string; message: string }>;
}

const LANDING = new Set(["writing", "projects"]);

/** The menu links the files describe, header then footer, each in position order. */
export function mapMenus(contentRoot: string): MenuLinkSpec[] {
	const dir = join(contentRoot, "pages");
	const links: Array<MenuLinkSpec & { order: string }> = [];
	for (const path of filesBelow(dir, true, /\.mdx?$/)) {
		const { front } = readMarkdown(join(dir, path));
		const nav = front.nav as { location?: string; position?: number; label?: string } | undefined;
		if (!nav || (nav.location !== "header" && nav.location !== "footer")) continue;
		if (front.draft === true || front.visible === false) continue;
		const label = String(nav.label ?? front.title);
		const base = { menu: nav.location, label, position: Number(nav.position ?? 0), order: path } as const;
		links.push(LANDING.has(path.replace(/\.mdx?$/, "")) ? { ...base, url: addressFromPath(path) } : { ...base, page: pageSlug(path) });
	}
	return MENUS.flatMap((menu) =>
		links
			.filter((l) => l.menu === menu)
			.sort((a, b) => a.position - b.position || a.order.localeCompare(b.order))
			.map((l) => ({ menu: l.menu, label: l.label, position: l.position, ...(l.page ? { page: l.page } : { url: l.url }) })),
	);
}

/**
 * Writes the links the menus do not hold yet. `pageIds` maps a page slug to its entry id.
 * Throws, before writing anything, when a menu does not exist.
 */
export async function writeMenus(
	links: readonly MenuLinkSpec[],
	pageIds: Readonly<Record<string, string>>,
	client: MenuClient,
): Promise<MenuSummary> {
	const summary: MenuSummary = { created: [], skipped: [], report: [] };
	const wanted = MENUS.filter((name) => links.some((l) => l.menu === name));
	const items = new Map<string, Array<Awaited<ReturnType<MenuClient["menu"]>>["items"][number]>>();
	for (const name of wanted) {
		try {
			items.set(name, [...(await client.menu(name)).items]);
		} catch (error) {
			throw new Error(
				`The ${name} menu could not be read (${(error as Error).message}). Nothing was written to any menu. The seed creates it; check the site before running again.`,
			);
		}
	}
	const known = new Set(Object.values(pageIds));
	for (const link of links) {
		if (!link.page) continue;
		const stale = (items.get(link.menu) ?? []).find(
			(i) => i.label === link.label && i.type === "page" && i.referenceId !== undefined && !known.has(i.referenceId),
		);
		if (stale) {
			throw new Error(
				`menu-stale: the ${link.menu} menu holds a "${link.label}" link to a page that is no longer in the pages collection. Nothing was written to any menu. Delete that menu link in the admin (Menus, ${link.menu}), then run again.`,
			);
		}
	}
	for (const link of links) {
		const existing = items.get(link.menu) ?? [];
		const id = link.page ? pageIds[link.page] : undefined;
		if (link.page && !id) {
			summary.report.push({
				menu: link.menu,
				label: link.label,
				kind: "page-missing",
				message: `the page "${link.page}" is not in the pages collection, so its menu link is not written`,
			});
			continue;
		}
		const present = existing.some(
			(i) => i.label === link.label && (link.page ? i.referenceId === id : i.customUrl === link.url),
		);
		if (present) {
			summary.skipped.push({ menu: link.menu, label: link.label });
			continue;
		}
		await client.createMenuItem(link.menu, {
			type: link.page ? "page" : "custom",
			label: link.label,
			...(link.page ? { referenceCollection: "pages", referenceId: id } : { customUrl: link.url }),
			sortOrder: links.filter((l) => l.menu === link.menu).indexOf(link),
		});
		existing.push({
			label: link.label,
			type: link.page ? "page" : "custom",
			...(link.page ? { referenceCollection: "pages", referenceId: id } : { customUrl: link.url }),
		});
		summary.created.push({ menu: link.menu, label: link.label });
	}
	return summary;
}
