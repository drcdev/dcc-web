// The site's menus as links the shell draws (slice 9; data-model.md sections 2 and 3; research R1, R2;
// contracts/public-routes.md GM1 to GM6). EmDash's own menu reader gives each item's address; an item that points
// at a page comes back as `/pages/<slug>`, and is mapped to that published page's `path` through one page-list
// read, however many links there are (FR-006). An item whose page is not published is left out (GM2). Order and
// labels are EmDash's; target, title and class settings are ignored (GM6). Any read that fails throws, so the
// route answers the error page and never a shell with a missing menu (GM5).
import { getEmDashCollection, getMenuWithCacheHint } from "emdash";
import { readSiteSettings, type SiteSettingsView } from "./site-settings.ts";
import { readWidgetText, widgetAreas, type WidgetText } from "./widget-text.ts";

export interface MenuLink {
  label: string;
  href: string;
  external: boolean;
}

export interface SiteNavigation {
  header: MenuLink[];
  footer: MenuLink[];
  /** The `home-buttons` menu; present only when the caller asked for it (the home template). */
  homeButtons?: MenuLink[];
  /** The site settings (name, description, social links, share image), resolved with per-setting code fallbacks. */
  site?: SiteSettingsView;
  /** The footer note widget (spec 067); absent when the area holds no usable text or the caller left it out. */
  footerNote?: WidgetText;
}

export interface NavigationRead {
  navigation: SiteNavigation;
  cacheHint: { tags: string[] };
}

interface MenuItemLike {
  label: string;
  url: string;
  children?: MenuItemLike[];
}

const PAGE_ADDRESS = /^\/pages\/([^/?#]+)\/?$/;

/** An item and its children, flat, parent first. */
function flatten(items: readonly MenuItemLike[]): MenuItemLike[] {
  return items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
}

function linksOf(items: readonly MenuItemLike[], pathBySlug: ReadonlyMap<string, string>): MenuLink[] {
  return flatten(items).flatMap((item) => {
    const url = typeof item.url === "string" ? item.url : "";
    const page = PAGE_ADDRESS.exec(url);
    if (page) {
      const path = pathBySlug.get(decodeURIComponent(page[1]!));
      return path ? [{ label: item.label, href: path, external: false }] : [];
    }
    if (url === "") return [];
    return [{ label: item.label, href: url, external: /^https:\/\//.test(url) }];
  });
}

/** Header and footer, ready to draw, with the cache hint naming what they read. The home template also asks for `home-buttons`; the error page passes `footerNote: false` so it reads no widget. */
export async function getSiteNavigation(options: { homeButtons?: boolean; footerNote?: boolean } = {}): Promise<NavigationRead> {
  const [header, footer, home, list, settings, note] = await Promise.all([
    getMenuWithCacheHint("header"),
    getMenuWithCacheHint("footer"),
    options.homeButtons ? getMenuWithCacheHint("home-buttons") : Promise.resolve(undefined),
    getEmDashCollection("pages", { status: "published" }),
    readSiteSettings(),
    options.footerNote === false ? Promise.resolve(undefined) : readWidgetText(widgetAreas.footerNote),
  ]);
  if (list.error) throw list.error;
  const pathBySlug = new Map<string, string>();
  for (const entry of list.entries as unknown as Array<{ id: string; data: Record<string, unknown> }>) {
    const path = entry.data?.path;
    if (typeof path === "string" && path !== "") pathBySlug.set(entry.id, path);
  }
  const items = (menu: typeof header) => ((menu.data?.items ?? []) as unknown as MenuItemLike[]);
  const navigation: SiteNavigation = { header: linksOf(items(header), pathBySlug), footer: linksOf(items(footer), pathBySlug), site: settings.settings };
  const tags = ["emdash:menu:header", "emdash:menu:footer", "pages", ...settings.cacheHint.tags, ...(header.cacheHint.tags ?? []), ...(footer.cacheHint.tags ?? [])];
  if (note) {
    navigation.footerNote = note.text;
    tags.push(`emdash:widget-area:${widgetAreas.footerNote}`, ...note.cacheHint.tags);
  }
  if (home) {
    navigation.homeButtons = linksOf(items(home), pathBySlug);
    tags.push("emdash:menu:home-buttons", ...(home.cacheHint.tags ?? []));
  }
  return { navigation, cacheHint: { tags: [...new Set(tags)] } };
}
