// Layer: unit. Setup item 19: the two content databases exist in WNAM and match wrangler.jsonc.
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/content-database.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom } from "./test-helpers.ts";
import { CONTENT_ID, CONTENT_PREVIEW_ID, PLACEHOLDER_CMS_IDS, cmsContext, wranglerCms } from "./cms-helpers.ts";

const databases = [
  { uuid: CONTENT_ID, name: "dcc-web-content", runningInRegion: "WNAM" },
  { uuid: CONTENT_PREVIEW_ID, name: "dcc-web-content-preview", runningInRegion: "WNAM" },
];

function run(list: unknown = databases, opts: { wrangler?: string | null } = {}) {
  return check(
    cmsContext({ cloudflare: { listD1Databases: async () => list } as never }, opts),
  );
}

describe("checks/content-database (item 19)", () => {
  it("is complete when both databases exist in WNAM with the committed IDs", async () => {
    const result = await run();
    expect(result.status).toBe("complete");
    expect(result.id).toBe("content-database");
    expect(result.docs).toBe("docs/setup.md#content-database");
    expect(result.nextAction).toBeNull();
  });

  it("is missing when a database does not exist, naming it", async () => {
    const result = await run([databases[0]]);
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toContain("dcc-web-content-preview");
    expect(result.nextAction).toMatch(/dcc-web-content/);
    expect(result.nextAction).toMatch(/dashboard/);
    expect(result.nextAction).not.toMatch(/cms-resources/);
  });

  it("is missing when an ID does not match wrangler.jsonc", async () => {
    const result = await run([{ ...databases[0], uuid: "99999999-9999-4999-8999-999999999999" }, databases[1]]);
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/does not match/);
  });

  it("is missing while wrangler.jsonc still holds a placeholder ID", async () => {
    const result = await run(databases, { wrangler: wranglerCms(PLACEHOLDER_CMS_IDS) });
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/placeholder/);
  });

  it("is missing when a database is not in WNAM or the region is not reported", async () => {
    const wrongRegion = await run([{ ...databases[0], runningInRegion: "WEUR" }, databases[1]]);
    expect(wrongRegion.status).toBe("missing");
    const unknown = await run([{ ...databases[0], runningInRegion: undefined }, databases[1]]);
    expect(unknown.status).toBe("missing");
  });

  it("is missing when the two IDs are the same", async () => {
    const same = wranglerCms({ ...PLACEHOLDER_CMS_IDS, content: CONTENT_ID, contentPreview: CONTENT_ID });
    const result = await run(
      [databases[0], { ...databases[1], uuid: CONTENT_ID }],
      { wrangler: same },
    );
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/same/);
  });

  it("is could-not-check without an API token or an account ID", async () => {
    const noToken = await check(cmsContext({ env: envFrom({}) }));
    expect(noToken.status).toBe("could-not-check");
    expect(noToken.reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    const noAccount = await check(cmsContext({ env: envFrom({ CLOUDFLARE_API_TOKEN: "x" }) }));
    expect(noAccount.reason).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
  });

  it("is could-not-check when wrangler.jsonc cannot be read", async () => {
    expect((await run(databases, { wrangler: null })).status).toBe("could-not-check");
  });

  it("is could-not-check when the token lacks D1 Read, naming it", async () => {
    const result = await check(
      cmsContext({
        cloudflare: {
          listD1Databases: async () => {
            throw new ProviderAccessError("Cloudflare token lacks D1 Read read access (403): x");
          },
        } as never,
      }),
    );
    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/D1 Read/);
  });
});
