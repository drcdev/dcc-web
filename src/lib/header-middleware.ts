// EmDash's `middleware.outer` (docs: the `middleware` option of the emdash integration). It wraps
// EmDash's whole request pipeline, so it sees the final response and can:
// - apply the public/_headers contract (Security Baseline) to a server-rendered public response,
//   so an on-demand page carries the same headers a static page gets from Cloudflare's `_headers`;
// - remove `Server-Timing`, which EmDash adds with its query counts and which is not for visitors.
// A prerendered response and everything under /_emdash/ (the admin, its API and the media route)
// pass unchanged: static pages get their headers from `_headers`, and EmDash sends its own policy
// for the admin. `_headers` is read at build time with `?raw`: no `node:fs` in the Worker bundle.
// This module imports no EmDash runtime (tests/unit/site/no-content-reads.test.ts).
import type { MiddlewareHandler } from "astro";
import contract from "../../public/_headers?raw";
import { applyHeaderContract, parseHeaderRules } from "./header-contract.ts";

const rules = parseHeaderRules(contract);

export const onRequest: MiddlewareHandler = async (context, next) => {
  const response = await next();
  if (context.isPrerendered) return response;
  if (context.url.pathname === "/_emdash" || context.url.pathname.startsWith("/_emdash/")) return response;
  const result = applyHeaderContract(response, context.url, rules);
  result.headers.delete("server-timing");
  return result;
};
