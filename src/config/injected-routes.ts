// Every route the build gets from an integration (EmDash, the Cloudflare adapter) or from Astro itself outside
// /_emdash/, classified (specs/055-pages-from-emdash research R6; 053 FR-015; 055 FR-006a). Since slice 9 the asset
// config has no `not_found_handling`, so every address with no static file reaches the Worker and any route in the
// build answers on the public site unless the site stops it. Routes under /_emdash/ are the admin, behind Cloudflare
// Access (Principle VIII), and are not listed. tests/build/on-demand-routes.test.ts compares this list with the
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
export type InjectedRouteClass = "served" | "not-found";

export const INJECTED_ROUTES: Readonly<Record<string, InjectedRouteClass>> = {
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
