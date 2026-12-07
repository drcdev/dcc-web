// EmDash's `middleware.outer` (docs: the `middleware` option of the emdash integration). It wraps
// EmDash's whole request pipeline, so it sees the final response and can:
// - apply the public/_headers contract (Security Baseline) to a server-rendered public response,
//   so an on-demand page carries the same headers a static page gets from Cloudflare's `_headers`;
// - mark any request that carries `_preview` (a signed draft link, or a guess at one) private and never
//   stored: EmDash opts such a request out of the route cache and marks a draft response `private,
//   no-store`, and this adds `no-transform` (so Cloudflare injects nothing that could carry the link to
//   another service), carries `X-Robots-Tag: noindex` on every environment (FR-005a), and covers the not-found and listing answers a bad token gets (FR-002a, FR-015, C5);
// - add `X-Robots-Tag: noindex` to every response it handles unless SITE_ENVIRONMENT says production (FR-019);
// - remove `Server-Timing`, which EmDash adds with its query counts and which is not for visitors.
// A prerendered response and everything EmDash serves under /_emdash/ (the admin, its API and the media route)
// pass unchanged (an address there that no EmDash route serves gets the public not-found page and its headers): static pages get their headers from `_headers`, and EmDash sends its own policy
// for the admin. `_headers` is read at build time with `?raw`: no `node:fs` in the Worker bundle.
// This module imports no EmDash runtime (tests/unit/site/no-content-reads.test.ts).
import type { MiddlewareHandler } from "astro";
import contract from "../../public/_headers?raw";
import { applyHeaderContract, parseHeaderRules } from "./header-contract.ts";
import { isPreviewEnvironment } from "./site-environment.ts";
import { answerNotFound } from "./cms/failure.ts";
import { NOT_FOUND_ROUTES, isUnservedReservedAddress } from "../config/injected-routes.ts";

const rules = parseHeaderRules(contract);

export const onRequest: MiddlewareHandler = async (context, next) => {
  // A route EmDash or Astro adds that no spec makes public answers the site's not-found page, before EmDash's pipeline
  // runs it (053 FR-015, 055 FR-006a; src/config/injected-routes.ts). Matched by the route Astro resolved, so the slash
  // and no-slash forms of an address are one entry, and the answer then gets the same headers as any other not-found.
  // An address under /_emdash/ that no EmDash route serves resolved to the page catch-all; it gets the same answer, so
  // EmDash's sign-in check, which goes by the address, never answers it (053 L2; research R6).
  const notFound = NOT_FOUND_ROUTES.has(context.routePattern) || isUnservedReservedAddress(context.url.pathname, context.routePattern);
  const response = notFound ? await answerNotFound(context) : await next();
  if (context.isPrerendered) return response;
  if (!notFound && (context.url.pathname === "/_emdash" || context.url.pathname.startsWith("/_emdash/"))) return response;
  const result = applyHeaderContract(response, context.url, rules);
  result.headers.delete("server-timing");
  // Outside production every response asks search engines to skip it, whatever the host (FR-019, GI1, GI3).
  const isApi = context.url.pathname === "/api" || context.url.pathname.startsWith("/api/");
  if (!isApi && isPreviewEnvironment()) result.headers.set("x-robots-tag", "noindex");
  if (context.url.searchParams.has("_preview")) {
    // A signed draft link is never indexed, in production too (FR-005a).
    result.headers.set("x-robots-tag", "noindex");
    result.headers.set("cache-control", "private, no-store, no-transform");
    result.headers.set("cloudflare-cdn-cache-control", "no-store");
    result.headers.delete("cache-tag");
  }
  return result;
};
