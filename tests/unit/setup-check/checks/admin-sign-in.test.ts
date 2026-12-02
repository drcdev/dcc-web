// Layer: unit. Setup item 24: one Admin on each content database, and media open to anonymous visitors.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/admin-sign-in.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom, expectRedacted } from "./test-helpers.ts";
import { CONTENT_ID, CONTENT_PREVIEW_ID, cmsContext } from "./cms-helpers.ts";

const databases = [
  { uuid: CONTENT_ID, name: "dcc-web-content", runningInRegion: "WNAM" },
  { uuid: CONTENT_PREVIEW_ID, name: "dcc-web-content-preview", runningInRegion: "WNAM" },
];
const ready = { tablesExist: true, setupComplete: true, userCount: 1, lowestRole: 50 };
const notFound = { status: 404, headers: {}, body: "" };
const accessRedirect = { status: 302, headers: { location: "https://team.cloudflareaccess.com/x" }, body: "" };

function run(opts: { state?: (uuid: string) => unknown; http?: unknown; env?: ReturnType<typeof envFrom>; dbs?: unknown } = {}) {
  const urls: string[] = [];
  const result = check(
    cmsContext({
      ...(opts.env ? { env: opts.env } : {}),
      cloudflare: {
        listD1Databases: async () => opts.dbs ?? databases,
        readEmdashSetupState: async (_a: string, uuid: string) => (opts.state ? opts.state(uuid) : ready),
      } as never,
      http: {
        get: async (url: string) => {
          urls.push(url);
          return opts.http ?? notFound;
        },
      } as never,
    }),
  );
  return result.then((r) => ({ r, urls }));
}

describe("checks/admin-sign-in (item 24)", () => {
  it("is complete when both databases have one Admin and the media probe is not redirected", async () => {
    const { r, urls } = await run();
    expect(r.status).toBe("complete");
    expect(r.id).toBe("admin-sign-in");
    expect(r.nextAction).toBeNull();
    expect(urls).toEqual(["https://www.doncoleman.ca/_emdash/api/media/file/setup-check-probe"]);
  });

  it("is missing and names the production database when setup is not complete there", async () => {
    const { r } = await run({
      state: (uuid) => (uuid === CONTENT_ID ? { ...ready, setupComplete: false, userCount: 0, lowestRole: null } : ready),
    });
    expect(r.status).toBe("missing");
    expect(r.details.join(" ")).toContain("dcc-web-content");
    expect(r.details.join(" ")).not.toContain("dcc-web-content-preview");
    expect(r.nextAction).toMatch(/\/_emdash\/admin/);
    expect(r.nextAction).toMatch(/sign in/i);
  });

  it("is missing when the preview database has no user, or more than one", async () => {
    const none = await run({ state: (u) => (u === CONTENT_PREVIEW_ID ? { ...ready, userCount: 0, lowestRole: null } : ready) });
    expect(none.r.status).toBe("missing");
    expect(none.r.details.join(" ")).toContain("dcc-web-content-preview");
    const two = await run({ state: () => ({ ...ready, userCount: 2 }) });
    expect(two.r.status).toBe("missing");
  });

  it("is missing when the one user is not an Admin", async () => {
    const { r } = await run({ state: () => ({ ...ready, lowestRole: 40 }) });
    expect(r.status).toBe("missing");
  });

  it("is missing when the media probe is sent to Access sign-in", async () => {
    const { r } = await run({ http: accessRedirect });
    expect(r.status).toBe("missing");
    expect(r.details.join(" ")).toMatch(/media/i);
  });

  it("is could-not-check when the tables do not exist yet", async () => {
    const { r } = await run({ state: () => ({ tablesExist: false, setupComplete: false, userCount: 0, lowestRole: null }) });
    expect(r.status).toBe("could-not-check");
    expect(r.reason).toMatch(/not been (served|set up)|no tables|has not/i);
  });

  it("is could-not-check when a database is not found", async () => {
    const { r } = await run({ dbs: [databases[0]] });
    expect(r.status).toBe("could-not-check");
  });

  it("is could-not-check without a token or an account ID", async () => {
    expect((await run({ env: envFrom({}) })).r.reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    expect((await run({ env: envFrom({ CLOUDFLARE_API_TOKEN: "x" }) })).r.reason).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
  });

  it("is could-not-check when the token lacks D1 Read, and names it", async () => {
    const result = await check(
      cmsContext({
        cloudflare: {
          listD1Databases: async () => databases,
          readEmdashSetupState: async () => {
            throw new ProviderAccessError("Cloudflare token lacks D1 Read read access (403): x");
          },
        } as never,
        http: { get: async () => notFound } as never,
      }),
    );
    expect(result.status).toBe("could-not-check");
    expect(result.reason).toMatch(/D1 Read/);
  });

  it("prints no email, token or account ID", async () => {
    const { r } = await run({ state: () => ({ ...ready, userCount: 3 }) });
    expectRedacted(r, ["cf-token-value", "acct-123", "@"]);
  });
});

describe("item 24's SQL (Principle VII)", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../../../../scripts/setup-check/providers/cloudflare.ts", import.meta.url)),
    "utf-8",
  );
  const constants = [...source.matchAll(/export const (EMDASH_\w+_SQL)\s*=\s*"([^"]*)"/g)];

  it("is two fixed SELECTs that read only value, role and a count", () => {
    expect(constants.map((m) => m[1])).toEqual(["EMDASH_SETUP_SQL", "EMDASH_USERS_SQL"]);
    const [setup, users] = constants.map((m) => m[2]!);
    expect(setup).toBe("SELECT value FROM options WHERE name = 'emdash:setup_complete'");
    expect(users).toBe("SELECT COUNT(*) AS n, MIN(role) AS low FROM users");
    for (const sql of [setup, users]) expect(sql).not.toMatch(/email|name\b.*FROM users|\*(?!\))/i);
  });
});
