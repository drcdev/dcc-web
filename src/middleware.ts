// Applies the public/_headers contract (Security Baseline) to server-rendered responses, so an
// on-demand page carries the same headers a static page gets from Cloudflare's `_headers`.
// No route reaches the server-rendered path until a page opts out of prerendering (every page is
// prerendered in this slice), so on the real build this only runs while prerendering and returns
// the response untouched. `_headers` itself is read at build time with `?raw`: no `node:fs`
// in the Worker bundle.
import type { MiddlewareHandler } from "astro";
import contract from "../public/_headers?raw";
import { applyHeaderContract, parseHeaderRules } from "./lib/header-contract.ts";

const rules = parseHeaderRules(contract);

export const onRequest: MiddlewareHandler = async (context, next) => {
  const response = await next();
  if (context.isPrerendered) return response;
  return applyHeaderContract(response, context.url, rules);
};
