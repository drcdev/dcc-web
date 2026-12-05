// The page files that have a route of their own and are drawn on request, not prerendered by the
// pages route (slice 8, research R10). A plain list with no imports, so the build configuration, the
// asset pruning step and the routes can all read it.
export const ON_DEMAND_PAGES: ReadonlySet<string> = new Set(["index", "about"]);
