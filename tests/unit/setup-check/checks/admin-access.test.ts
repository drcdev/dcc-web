// Layer: unit. Setup item 23: the two Access applications in front of the admin and the media path.
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/admin-access.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom, expectRedacted } from "./test-helpers.ts";
import { cmsContext } from "./cms-helpers.ts";

const admin = {
  name: "dcc-web admin",
  type: "self_hosted",
  uris: ["www.doncoleman.ca/_emdash"],
  policies: [{ decision: "allow", includesEveryone: false }],
};
const media = {
  name: "dcc-web media",
  type: "self_hosted",
  uris: ["www.doncoleman.ca/_emdash/api/media/file"],
  policies: [{ decision: "bypass", includesEveryone: true }],
};
const accessRedirect = { status: 302, headers: { location: "https://team.cloudflareaccess.com/cdn-cgi/access/login/x" }, body: "" };

function run(opts: { apps?: unknown; http?: unknown; env?: ReturnType<typeof envFrom>; reader?: Record<string, unknown> } = {}) {
  return check(
    cmsContext({
      ...(opts.env ? { env: opts.env } : {}),
      cloudflare: { listAccessApplications: async () => opts.apps ?? [admin, media], ...opts.reader } as never,
      http: { get: async () => opts.http ?? accessRedirect } as never,
    }),
  );
}

describe("checks/admin-access (item 23)", () => {
  it("is complete when both applications are right and an anonymous visit is sent to sign-in", async () => {
    const result = await run();
    expect(result.status).toBe("complete");
    expect(result.id).toBe("admin-access");
    expect(result.nextAction).toBeNull();
  });

  it("asks for the admin page without following the redirect", async () => {
    let seen: { url: string; redirect?: string } | null = null;
    await check(
      cmsContext({
        cloudflare: { listAccessApplications: async () => [admin, media] } as never,
        http: {
          get: async (url: string, options?: { redirect?: string }) => {
            seen = { url, redirect: options?.redirect };
            return accessRedirect;
          },
        } as never,
      }),
    );
    expect(seen).toEqual({ url: "https://www.doncoleman.ca/_emdash/admin", redirect: "manual" });
  });

  it("is missing when the admin application is absent or on the wrong path", async () => {
    expect((await run({ apps: [media] })).status).toBe("missing");
    const wrong = await run({ apps: [{ ...admin, uris: ["www.doncoleman.ca/admin"] }, media] });
    expect(wrong.status).toBe("missing");
    expect(wrong.details.join(" ")).toContain("/_emdash");
  });

  it("is missing when the admin application's policy is not Allow, or it has none", async () => {
    const bypass = await run({ apps: [{ ...admin, policies: [{ decision: "bypass", includesEveryone: true }] }, media] });
    expect(bypass.status).toBe("missing");
    const none = await run({ apps: [{ ...admin, policies: [] }, media] });
    expect(none.status).toBe("missing");
  });

  it("is missing when the media application is absent, not Bypass, or not for Everyone", async () => {
    expect((await run({ apps: [admin] })).status).toBe("missing");
    const allow = await run({ apps: [admin, { ...media, policies: [{ decision: "allow", includesEveryone: false }] }] });
    expect(allow.status).toBe("missing");
    const notEveryone = await run({ apps: [admin, { ...media, policies: [{ decision: "bypass", includesEveryone: false }] }] });
    expect(notEveryone.status).toBe("missing");
  });

  it("is missing when an anonymous visit to the admin is not sent to Access", async () => {
    const result = await run({ http: { status: 200, headers: {}, body: "" } });
    expect(result.status).toBe("missing");
    expect(result.details.join(" ")).toMatch(/200/);
  });

  it("never prints an email address or the token", async () => {
    const result = await run({ apps: [{ ...admin, policies: [] }, media] });
    expectRedacted(result, ["cf-token-value", "acct-123", "@"]);
  });

  it("is could-not-check without a token or an account ID", async () => {
    expect((await run({ env: envFrom({}) })).reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    expect((await run({ env: envFrom({ CLOUDFLARE_API_TOKEN: "x" }) })).reason).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
  });

  it("is could-not-check when the token lacks the Access read permission, and names it", async () => {
    const result = await run({
      reader: {
        listAccessApplications: async () => {
          throw new ProviderAccessError("Cloudflare token lacks Access: Apps and Policies Read read access (403): x");
        },
      },
    });
    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/Access: Apps and Policies Read/);
    expect(result.nextAction).toMatch(/Access: Apps and Policies Read/);
  });

  it("is could-not-check when the live request fails", async () => {
    const result = await check(
      cmsContext({
        cloudflare: { listAccessApplications: async () => [admin, media] } as never,
        http: {
          get: async () => {
            throw new ProviderAccessError("network down");
          },
        } as never,
      }),
    );
    expect(result.status).toBe("could-not-check");
  });
});
