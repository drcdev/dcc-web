import { setupItems } from "../../../../scripts/setup-check/items.ts";
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/preview-access.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { fakeProviderContext, envFrom } from "./test-helpers.ts";

const CONFIG = {
  owner: "drcdev",
  repo: "dcc-web",
  zone: "doncoleman.ca",
  workerName: "dcc-web",
  workersSubdomain: "drc-dev",
};
const ENV = { CLOUDFLARE_API_TOKEN: "cf-token-value", CLOUDFLARE_ACCOUNT_ID: "acct-123" };
const VERSION_URL = "https://f4baefbc-dcc-web.drc-dev.workers.dev/";
const PREVIEW_URL = "https://chore-demo-dcc-web.drc-dev.workers.dev/";

type Get = (
  url: string,
  options?: { redirect?: string },
) => Promise<{ status: number; headers: Record<string, string>; body: string }>;

function ctxWith(get: Get, opts: { env?: Record<string, string>; prs?: unknown[] | Error; versionId?: string | null } = {}) {
  return fakeProviderContext({
    env: envFrom(opts.env ?? ENV),
    fs: { readJson: (() => CONFIG) as never },
    cloudflare: { getLatestVersionId: (async () => (opts.versionId === undefined ? "f4baefbc-1111-2222-3333-444444444444" : opts.versionId)) as never },
    github: {
      api: (async () => {
        if (opts.prs instanceof Error) throw opts.prs;
        return opts.prs ?? [];
      }) as never,
    },
    http: { get: get as never },
  });
}

const toAccess = {
  status: 302,
  headers: { location: "https://drc-dev.cloudflareaccess.com/cdn-cgi/access/login/x" },
  body: "",
};
const open = { status: 200, headers: {}, body: "" };
const PR = [{ head: { ref: "chore/demo" } }];

describe("checks/preview-access", () => {
  it("is complete when the version address and the open pull request's preview both redirect to Access", async () => {
    const seen: Array<[string, string | undefined]> = [];
    const result = await check(
      ctxWith(async (url, options) => {
        seen.push([url, options?.redirect]);
        return toAccess;
      }, { prs: PR }),
    );

    expect(result.status).toBe("complete");
    expect(result.summary).not.toMatch(/no open pull request/i);
    expect(result.summary).toMatch(/open pull request's preview/i);
    expect(result.step).toBe(`Step 14 of ${setupItems.length}`);
    expect(result.docs).toBe("docs/setup.md#preview-access");
    expect(seen).toEqual([
      [VERSION_URL, "manual"],
      [PREVIEW_URL, "manual"],
    ]);
  });

  it("is missing and lists the address and status when the version address answers 200", async () => {
    const result = await check(ctxWith(async (url) => (url === VERSION_URL ? open : toAccess), { prs: PR }));

    expect(result.status).toBe("missing");
    expect(result.details).toEqual([`${VERSION_URL} answered 200`]);
    expect(result.nextAction).toBe(
      "Turn on Access for dcc-web: Workers & Pages > dcc-web > Access > Protect this Worker behind Access > Previews only",
    );
  });

  it("is missing when a redirect goes somewhere other than Access", async () => {
    const result = await check(
      ctxWith(async () => ({ status: 302, headers: { location: "https://evil.example/" }, body: "" })),
    );

    expect(result.status).toBe("missing");
    expect(result.details).toHaveLength(1);
  });

  it("is missing when an address answers 200 even with a Location header to Access", async () => {
    const result = await check(
      ctxWith(async () => ({ status: 200, headers: { location: toAccess.headers.location }, body: "" })),
    );

    expect(result.status).toBe("missing");
    expect(result.details).toEqual([`${VERSION_URL} answered 200`]);
  });

  it.each(["https://evilcloudflareaccess.com/login", "https://cloudflareaccess.com.example.org/login"])(
    "is missing when the redirect host is a look-alike (%s)",
    async (location) => {
      const result = await check(ctxWith(async () => ({ status: 302, headers: { location }, body: "" })));

      expect(result.status).toBe("missing");
    },
  );

  it("is could-not-check when CLOUDFLARE_ACCOUNT_ID is absent but the token is present", async () => {
    const result = await check(ctxWith(async () => toAccess, { env: { CLOUDFLARE_API_TOKEN: "cf-token-value" } }));

    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
  });

  it("checks the version address only when no pull request is open, and says the preview was not checked", async () => {
    const seen: string[] = [];
    const result = await check(
      ctxWith(async (url) => {
        seen.push(url);
        return toAccess;
      }),
    );

    expect(seen).toEqual([VERSION_URL]);
    expect(result.status).toBe("complete");
    expect(result.summary).toMatch(/no open pull request/i);
  });

  it("is could-not-check without the Cloudflare credentials", async () => {
    const result = await check(ctxWith(async () => toAccess, { env: {} }));

    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/CLOUDFLARE_API_TOKEN/);
  });

  it("is could-not-check when no deployed version can be found", async () => {
    const result = await check(ctxWith(async () => toAccess, { versionId: null }));

    expect(result.status).toBe("could-not-check");
  });

  it("is could-not-check when an address cannot be reached", async () => {
    const result = await check(
      ctxWith(async () => {
        throw new ProviderAccessError("timed out");
      }),
    );

    expect(result.status).toBe("could-not-check");
  });

  it("is could-not-check when workersSubdomain is not in setup/config.json", async () => {
    const ctx = fakeProviderContext({
      env: envFrom(ENV),
      fs: { readJson: (() => ({ ...CONFIG, workersSubdomain: undefined })) as never },
    });
    const result = await check(ctx);

    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/workersSubdomain/);
  });
});
