// Every route the build gets from an integration (EmDash, the Cloudflare adapter) or from Astro itself outside
// /_emdash/, classified (specs/055-pages-from-emdash research R6; 053 FR-015; 055 FR-006a). Since slice 9 the asset
// config has no `not_found_handling`, so every address with no static file reaches the Worker and any route in the
// build answers on the public site unless the site stops it. Routes under /_emdash/ are the admin, behind Cloudflare
// Access (Principle VII), and are not listed. tests/build/production-build.test.ts compares this list with the
// built route manifest, so a route a new EmDash or Astro version adds fails the build tests until it is classified
// here. EmDash's sitemap, per-collection sitemaps and robots routes are not in the build: EmDash leaves them out
// because the site defines its own (src/pages/sitemap.xml.ts, sitemap-[collection].xml.ts, robots.txt.ts).
//
// - `served`: a route a spec makes public. `/_image` is the image endpoint pages drawn on request use
//   (054 FR-009, contracts/public-routes.md W5; `run_worker_first` names it).
// - `not-found`: no spec makes it public, so it answers the site's not-found page, as any unknown address does
//   (src/lib/header-middleware.ts). The two OAuth discovery documents describe EmDash's MCP endpoint, which this site
//   turns off (`mcp: false`), and EmDash injects them whatever that setting is; Astro's server-island route serves
//   deferred components and the site has none.
//
// Under /_emdash/ the same rule applies to addresses no EmDash route serves (research R6, "Addresses under /_emdash/
// that no EmDash route serves"). The page catch-all matches every address no other route serves, those under a
// reserved system prefix included, and EmDash's sign-in check goes by the address, not the route, so before the page
// could answer it would refuse an unserved /_emdash/api/ address with 401 (053 L2 requires 404 for
// `/_emdash/api/mcp`). An address under a prefix in RESERVED_PREFIXES that resolved to the catch-all therefore answers
// the site's not-found page too, before EmDash's pipeline runs; every route EmDash serves there is left to EmDash and
// to Access.
import { seriesIds, seriesRoutePattern } from "./topics.ts";

export type InjectedRouteClass = "served" | "not-found";

// The `series-pages` integration (astro.config.mjs) injects src/routes/writing-series.astro once per series id, so the
// public series listings are served routes named from the same list as the integration.
const SERIES_ROUTES: Record<string, InjectedRouteClass> = Object.fromEntries(seriesIds.map((id) => [seriesRoutePattern(id), "served"]));

export const INJECTED_ROUTES: Readonly<Record<string, InjectedRouteClass>> = {
  ...SERIES_ROUTES,
  "/_image": "served",
  "/_server-islands/[name]": "not-found",
  "/.well-known/oauth-protected-resource": "not-found",
  "/.well-known/oauth-authorization-server/_emdash": "not-found",
};

/** The route patterns answered with the site's not-found page, matched against `context.routePattern`. */
export const NOT_FOUND_ROUTES: ReadonlySet<string> = new Set(
  Object.entries(INJECTED_ROUTES)
    .filter(([, kind]) => kind === "not-found")
    .map(([route]) => route),
);

/** The site's page catch-all (src/pages/[...slug].astro), as `context.routePattern` names it. */
export const PAGE_CATCH_ALL_ROUTE = "/[...slug]";

/** Address prefixes that belong to a system's own routes and never to a page (EmDash's admin and API). */
export const RESERVED_PREFIXES: readonly string[] = ["/_emdash"];

/** Whether an address under a reserved prefix resolved to the page catch-all, so no route of that system serves it. */
export function isUnservedReservedAddress(pathname: string, routePattern: string): boolean {
  return routePattern === PAGE_CATCH_ALL_ROUTE && RESERVED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
