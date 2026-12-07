// Crawler instructions, drawn on request so the Sitemap line names the host being served (slice 9, FR-017;
// research R12). It allows all crawling: a Disallow rule would hide the X-Robots-Tag and robots-meta noindex
// signal from crawlers. No cache tag: nothing it says changes with content.
import type { APIRoute } from "astro";

export const prerender = false;

export const GET: APIRoute = ({ url }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${url.origin}/sitemap.xml\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
