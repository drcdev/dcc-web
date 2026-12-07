// `src/pages/robots.txt.ts` (slice 9, FR-017; contracts/public-routes.md G11): the body is exact and its Sitemap
// line names the host being served, so a preview never advertises production's sitemap and www advertises its own.
// Layer: unit; the route is a plain function of the request address.
import { describe, expect, it } from "vitest";
import { GET } from "../../../src/pages/robots.txt.ts";

const answer = (origin: string) => GET({ url: new URL(`${origin}/robots.txt`) } as never) as Promise<Response> | Response;

describe("robots.txt", () => {
  for (const origin of ["https://br-x-dcc-web.drc-dev.workers.dev", "https://www.doncoleman.ca"]) {
    it(`on ${origin} allows everything and names that origin's sitemap, with nothing else`, async () => {
      const response = await answer(origin);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
      const body = await response.text();
      expect(body).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
      expect(body).not.toMatch(/disallow/i);
    });
  }
});
