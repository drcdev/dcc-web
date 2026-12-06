// STUB (slice 9, T007): Phase 3 replaces the body (data-model.md section 3).
export interface MenuLink {
  label: string;
  href: string;
  external: boolean;
}

export interface SiteNavigation {
  header: MenuLink[];
  footer: MenuLink[];
}

export interface NavigationRead {
  navigation: SiteNavigation;
  cacheHint: { tags: string[] };
}

export async function getSiteNavigation(): Promise<NavigationRead> {
  return { navigation: { header: [], footer: [] }, cacheHint: { tags: [] } };
}
