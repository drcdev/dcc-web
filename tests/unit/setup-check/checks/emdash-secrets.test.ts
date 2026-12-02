// Layer: unit. Setup item 22: the two CMS secret NAMES exist on dcc-web and in its Previews Base config.
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/emdash-secrets.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom, expectRedacted } from "./test-helpers.ts";
import { cmsContext } from "./cms-helpers.ts";

const BOTH = ["TURNSTILE_SECRET_KEY", "EMDASH_ENCRYPTION_KEY", "CF_ACCESS_AUDIENCE"];

function run(cloudflare: Record<string, unknown> = {}, env?: ReturnType<typeof envFrom>) {
  return check(
    cmsContext({
      ...(env ? { env } : {}),
      cloudflare: {
        getWorkerScript: async (_a: string, name: string) => ({ id: name }),
        listWorkerSecretNames: async () => BOTH,
        listPreviewBaseSecretNames: async () => BOTH,
        ...cloudflare,
      } as never,
    }),
  );
}

describe("checks/emdash-secrets (item 22)", () => {
  it("is complete when both names exist in both places", async () => {
    const result = await run();
    expect(result.status).toBe("complete");
    expect(result.id).toBe("emdash-secrets");
    expect(result.nextAction).toBeNull();
  });

  it("is missing when production lacks a name", async () => {
    const result = await run({ listWorkerSecretNames: async () => ["TURNSTILE_SECRET_KEY", "CF_ACCESS_AUDIENCE"] });
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toContain("EMDASH_ENCRYPTION_KEY");
    expect(result.nextAction).toMatch(/cms-resources\.sh/);
  });

  it("is missing when only the Previews Base config lacks a name", async () => {
    const result = await run({ listPreviewBaseSecretNames: async () => ["EMDASH_ENCRYPTION_KEY"] });
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/Previews Base/);
    expect(result.details.join(" ")).toContain("CF_ACCESS_AUDIENCE");
  });

  it("is missing when the Worker does not exist yet", async () => {
    const result = await run({ getWorkerScript: async () => null, listPreviewBaseSecretNames: async () => [] });
    expect(result.status).toBe("missing");
  });

  it("reads names only and never prints the token or account ID", async () => {
    expectRedacted(await run({ listWorkerSecretNames: async () => [] }), ["cf-token-value", "acct-123"]);
  });

  it("is could-not-check without a token or an account ID", async () => {
    expect((await run({}, envFrom({}))).reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    expect((await run({}, envFrom({ CLOUDFLARE_API_TOKEN: "x" }))).reason).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
  });

  it("is could-not-check when the token lacks Workers Scripts Read, and names it", async () => {
    const result = await run({
      listWorkerSecretNames: async () => {
        throw new ProviderAccessError("Cloudflare token lacks Workers Scripts: Read read access (403): x");
      },
    });
    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/Workers Scripts: Read/);
  });
});
