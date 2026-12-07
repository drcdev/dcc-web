// The shape of a navigation item and the social links (data-model.md NavigationItem; FR-005, FR-006). The header
// and footer menus are not listed here: they come from EmDash (src/lib/cms/navigation.ts, slice 9).

export interface NavigationItem {
  /** Plain-language link text (or accessible name, for icon links). */
  label: string;
  /** Internal addresses start and end with `/`; external ones use `https://`. */
  href: string;
  kind: "primary" | "footer" | "social";
  /** Page-sourced items only: the place in the menu, from 1. Unique within a menu. */
  position?: number;
  /** Page-sourced items only: the page file that defines the entry, for error messages. */
  source?: string;
}

export const socialNavigation: readonly NavigationItem[] = [
  { label: "GitHub", href: "https://github.com/drcdev", kind: "social" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/drcdev", kind: "social" },
];
