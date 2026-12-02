import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accessFetcher,
  checkRunName,
  readAccessToken,
  run,
  verifyAccess,
  waitForPreview,
  type CheckRun,
} from "../../../scripts/site-check/preview.ts";
import type { FetchResult } from "../../../scripts/site-check/crawl.ts";

const ID = "id-value-123.access";
const SECRET = "secret-value-456";
const ORIGIN = "https://br-042-sample-feature-dcc-web.drc-dev.workers.dev";

const SHA = "abc123";

function deps(runs: Array<CheckRun | null>) {
  let t = 0;
  let i = 0;
  const sleeps: number[] = [];
  return {
    sleeps,
    d: {
      getCheckRuns: async () => {
        const r = runs[Math.min(i++, runs.length - 1)];
        return r ? [r] : [];
      },
      sleep: async (ms: number) => {
        sleeps.push(ms);
        t += ms;
      },
      now: () => t,
      sha: SHA,
    },
  };
}

describe("waitForPreview", () => {
  it("continues on a successful check run", async () => {
    const { d } = deps([{ status: "completed", conclusion: "success", details_url: "u" }]);
    await expect(waitForPreview(d)).resolves.toBeUndefined();
  });

  it("polls every 20 seconds until completed", async () => {
    const { d, sleeps } = deps([
      null,
      { status: "in_progress", conclusion: null, details_url: "u" },
      { status: "completed", conclusion: "success", details_url: "u" },
    ]);
    await waitForPreview(d);
    expect(sleeps).toEqual([20_000, 20_000]);
  });

  it("fails with the contract message on any other conclusion", async () => {
    const { d } = deps([{ status: "completed", conclusion: "failure", details_url: "https://d/1" }]);
    await expect(waitForPreview(d)).rejects.toThrow(
      "The preview build for abc123 finished as failure; see https://d/1.",
    );
    const { d: d2 } = deps([{ status: "completed", conclusion: "cancelled", details_url: "https://d/2" }]);
    await expect(waitForPreview(d2)).rejects.toThrow("finished as cancelled");
  });

  it("fails closed when no check run appears within 20 minutes", async () => {
    const { d } = deps([null]);
    await expect(waitForPreview(d)).rejects.toThrow(
      'No "Workers Builds: dcc-web" check run appeared for abc123 within 20 minutes. Re-run this job once the preview build has reported.',
    );
  });

  it("fails closed when the run never completes", async () => {
    const { d } = deps([{ status: "in_progress", conclusion: null, details_url: "u" }]);
    await expect(waitForPreview(d)).rejects.toThrow(/within 20 minutes/);
  });

  it("fails closed when the API is unreachable", async () => {
    const d = {
      getCheckRuns: async () => {
        throw new Error("network down");
      },
      sleep: async () => {},
      now: () => 0,
      sha: SHA,
    };
    await expect(waitForPreview(d)).rejects.toThrow();
  });
});

describe("checkRunName", () => {
  it("names the Workers Builds check run after the production Worker", () => {
    expect(checkRunName({ workerName: "dcc-web" })).toBe("Workers Builds: dcc-web");
  });
});

describe("readAccessToken", () => {
  it("returns both values", () => {
    expect(readAccessToken({ CF_ACCESS_CLIENT_ID: ID, CF_ACCESS_CLIENT_SECRET: SECRET })).toEqual({ id: ID, secret: SECRET });
  });
  it("names the missing variable, never a value", () => {
    for (const env of [
      { CF_ACCESS_CLIENT_SECRET: SECRET },
      { CF_ACCESS_CLIENT_ID: ID },
      { CF_ACCESS_CLIENT_ID: "", CF_ACCESS_CLIENT_SECRET: SECRET },
      {},
    ]) {
      let message = "";
      try {
        readAccessToken(env);
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).toMatch(/CF_ACCESS_CLIENT_(ID|SECRET)/);
      expect(message).toContain("The Access service token is not available to this run.");
      expect(message).toContain("docs/setup.md#pipeline-secrets");
      expect(message).not.toContain(ID);
      expect(message).not.toContain(SECRET);
    }
  });
});

function recordingFetch() {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const impl = async (url: string, init?: { headers?: Record<string, string> }): Promise<FetchResult> => {
    calls.push({ url, headers: { ...(init?.headers ?? {}) } });
    return { status: 200, headers: {}, body: "", location: null };
  };
  return { calls, impl };
}

describe("accessFetcher", () => {
  const token = { id: ID, secret: SECRET };

  it("sends the two Access headers to the preview origin", async () => {
    const { calls, impl } = recordingFetch();
    await accessFetcher(ORIGIN, token, impl)(`${ORIGIN}/projects/`);
    expect(calls[0].headers).toEqual({ "CF-Access-Client-Id": ID, "CF-Access-Client-Secret": SECRET });
  });

  it("sends neither header to any other origin", async () => {
    const { calls, impl } = recordingFetch();
    const f = accessFetcher(ORIGIN, token, impl);
    await f("https://team.cloudflareaccess.com/cdn-cgi/access/login");
    await f("https://other-dcc-web.drc-dev.workers.dev/");
    await f("http://br-042-sample-feature-dcc-web.drc-dev.workers.dev/");
    await f("https://example.com/");
    for (const c of calls) expect(c.headers).toEqual({});
  });
});

describe("verifyAccess", () => {
  const ok: FetchResult = { status: 200, headers: {}, body: "", location: null };
  const refused = "Access did not accept the service token";

  it("passes on a 200 from the preview root", async () => {
    await expect(verifyAccess(ORIGIN, async () => ok)).resolves.toBeUndefined();
  });
  it("fails on a redirect to the Access sign-in host without following it", async () => {
    const urls: string[] = [];
    await expect(
      verifyAccess(ORIGIN, async (u) => {
        urls.push(u);
        return { status: 302, headers: {}, body: "", location: "https://team.cloudflareaccess.com/cdn-cgi/access/login/x?kid=1" };
      }),
    ).rejects.toThrow(refused);
    expect(urls).toEqual([`${ORIGIN}/`]);
  });
  it("fails on 401 and 403", async () => {
    for (const status of [401, 403]) {
      await expect(verifyAccess(ORIGIN, async () => ({ ...ok, status }))).rejects.toThrow(refused);
    }
  });
});

describe("run", () => {
  afterEach(() => vi.restoreAllMocks());

  const env = {
    GITHUB_TOKEN: "gh-token-xyz",
    GITHUB_REPOSITORY: "drcdev/dcc-web",
    HEAD_SHA: "abc123",
    HEAD_REF: "042-sample-feature",
  };

  it("fails at once, naming the variable, when a secret is missing; no request is made", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((m: string) => void errors.push(String(m)));
    const code = await run({ ...env, CF_ACCESS_CLIENT_ID: ID });
    expect(code).toBe(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    const out = errors.join("\n");
    expect(out).toContain("CF_ACCESS_CLIENT_SECRET");
    expect(out).not.toContain(ID);
    expect(out).not.toContain("gh-token-xyz");
  });
});
