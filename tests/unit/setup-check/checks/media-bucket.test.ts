// Layer: unit. Setup item 20: the two media buckets exist and match wrangler.jsonc.
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/media-bucket.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom } from "./test-helpers.ts";
import { cmsContext } from "./cms-helpers.ts";

const buckets = [{ name: "dcc-web-media" }, { name: "dcc-web-media-preview" }, { name: "something-else" }];

function run(list: unknown = buckets, opts: { wrangler?: string | null } = {}) {
  return check(cmsContext({ cloudflare: { listR2Buckets: async () => list } as never }, opts));
}

describe("checks/media-bucket (item 20)", () => {
  it("is complete when both buckets exist", async () => {
    const result = await run();
    expect(result.status).toBe("complete");
    expect(result.id).toBe("media-bucket");
    expect(result.nextAction).toBeNull();
  });

  it("is missing when a bucket is absent, naming it", async () => {
    const result = await run([{ name: "dcc-web-media" }]);
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toContain("dcc-web-media-preview");
    expect(result.nextAction).toMatch(/dcc-web-media/);
    expect(result.nextAction).toMatch(/dashboard/);
    expect(result.nextAction).not.toMatch(/cms-resources/);
  });

  it("is missing when wrangler.jsonc names a different bucket", async () => {
    const wrangler = `{ "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "other" }], "previews": { "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "dcc-web-media-preview" }] } }`;
    const result = await run(buckets, { wrangler });
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/wrangler\.jsonc/);
  });

  it("is could-not-check without a token or account ID", async () => {
    expect((await check(cmsContext({ env: envFrom({}) }))).reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    expect((await check(cmsContext({ env: envFrom({ CLOUDFLARE_API_TOKEN: "x" }) }))).reason).toMatch(
      /CLOUDFLARE_ACCOUNT_ID/,
    );
  });

  it("is could-not-check when wrangler.jsonc cannot be read", async () => {
    expect((await run(buckets, { wrangler: null })).status).toBe("could-not-check");
  });

  it("is could-not-check when the token lacks the R2 read permission, and names it", async () => {
    const result = await check(
      cmsContext({
        cloudflare: {
          listR2Buckets: async () => {
            throw new ProviderAccessError("Cloudflare token lacks Workers R2 Storage Read read access (403): x");
          },
        } as never,
      }),
    );
    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/Workers R2 Storage Read/);
    expect(result.nextAction).toMatch(/Workers R2 Storage Read/);
  });
});
