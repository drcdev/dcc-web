// Valid HTML on every scanned address (issue #263, W3). Layer: seeded e2e on the fixture server, the only place the
// real templates draw real entries. Request-only: the served HTML is the same at every width and theme, so each
// address is fetched and validated once, with no browser page. The address list is the axe scan's own
// (addresses.ts): every sitemap address, plus the addresses outside it.
import { test, expect } from "@playwright/test";
import { FIXTURE_SITE } from "./templates.ts";
import { OUTSIDE_SITEMAP, sitemapPaths } from "./addresses.ts";
import { htmlErrors } from "../helpers/html-validity.ts";

const SLICES = 4;

for (let slice = 0; slice < SLICES; slice += 1) {
  test(`slice ${slice + 1} of ${SLICES}: the served HTML of every sitemap address in this slice is valid`, async ({ request }) => {
    const paths = (await sitemapPaths(request)).filter((_, index) => index % SLICES === slice);
    for (const address of paths) {
      await test.step(address, async () => {
        const response = await request.get(`${FIXTURE_SITE}${address}`);
        expect.soft(response.status(), `${address}: status`).toBe(200);
        expect.soft(await htmlErrors(await response.text()), `${address}: html-validate`).toEqual([]);
      });
    }
  });
}

test("the served HTML of every address outside the sitemap is valid", async ({ request }) => {
  for (const outside of OUTSIDE_SITEMAP) {
    const address = typeof outside.address === "string" ? outside.address : await outside.address(request);
    await test.step(`${outside.name}: ${address}`, async () => {
      const response = await request.get(address.startsWith("http") ? address : `${FIXTURE_SITE}${address}`);
      if (outside.expected.status !== undefined) {
        expect.soft(response.status(), `${address}: status`).toBe(outside.expected.status);
      }
      expect.soft(await htmlErrors(await response.text()), `${address}: html-validate`).toEqual([]);
    });
  }
});
