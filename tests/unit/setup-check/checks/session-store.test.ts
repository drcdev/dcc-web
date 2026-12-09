// Layer: unit. Setup item 21: the two session KV namespaces exist and match wrangler.jsonc.
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/session-store.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom } from "./test-helpers.ts";
import { PLACEHOLDER_CMS_IDS, SESSION_ID, SESSION_PREVIEW_ID, cmsContext, wranglerCms } from "./cms-helpers.ts";

const namespaces = [
  { id: SESSION_ID, title: "dcc-web-session" },
  { id: SESSION_PREVIEW_ID, title: "dcc-web-session-preview" },
];

function run(list: unknown = namespaces, opts: { wrangler?: string | null } = {}) {
  return check(cmsContext({ cloudflare: { listKvNamespaces: async () => list } as never }, opts));
}

describe("checks/session-store (item 21)", () => {
  it("is complete when both namespaces exist with the committed IDs", async () => {
    const result = await run();
    expect(result.status).toBe("complete");
    expect(result.id).toBe("session-store");
    expect(result.nextAction).toBeNull();
  });

  it("is missing when a namespace is absent, naming it", async () => {
    const result = await run([namespaces[0]]);
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toContain("dcc-web-session-preview");
  });

  it("is missing when an ID does not match, or is still a placeholder", async () => {
    const mismatch = await run([{ ...namespaces[0], id: "cccccccccccccccccccccccccccccccc" }, namespaces[1]]);
    expect(mismatch.status).toBe("missing");
    expect(mismatch.details.join(" ")).toMatch(/does not match/);
    expect(mismatch.nextAction).toMatch(/dcc-web-session/);
    expect(mismatch.nextAction).toMatch(/dashboard/);
    expect(mismatch.nextAction).not.toMatch(/cms-resources/);
    const placeholder = await run(namespaces, { wrangler: wranglerCms(PLACEHOLDER_CMS_IDS) });
    expect(placeholder.status).toBe("missing");
    expect(placeholder.details.join(" ")).toMatch(/placeholder/);
  });

  it("is missing when the two IDs are the same", async () => {
    const same = wranglerCms({ ...PLACEHOLDER_CMS_IDS, session: SESSION_ID, sessionPreview: SESSION_ID });
    const result = await run([namespaces[0], { id: SESSION_ID, title: "dcc-web-session-preview" }], { wrangler: same });
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/same/);
  });

  it("is could-not-check without a token, an account ID or a readable wrangler.jsonc", async () => {
    expect((await check(cmsContext({ env: envFrom({}) }))).reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    expect((await check(cmsContext({ env: envFrom({ CLOUDFLARE_API_TOKEN: "x" }) }))).reason).toMatch(
      /CLOUDFLARE_ACCOUNT_ID/,
    );
    expect((await run(namespaces, { wrangler: null })).status).toBe("could-not-check");
  });

  it("is could-not-check when the token lacks the KV read permission, and names it", async () => {
    const result = await check(
      cmsContext({
        cloudflare: {
          listKvNamespaces: async () => {
            throw new ProviderAccessError("Cloudflare token lacks Workers KV Storage Read read access (403): x");
          },
        } as never,
      }),
    );
    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/Workers KV Storage Read/);
    expect(result.nextAction).toMatch(/Workers KV Storage Read/);
  });
});
