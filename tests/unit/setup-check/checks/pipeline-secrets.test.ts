import { setupItems } from "../../../../scripts/setup-check/items.ts";
import { describe, expect, it, vi } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/pipeline-secrets.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { fakeProviderContext, loadFixture } from "./test-helpers.ts";

const CONFIG = { owner: "drcdev", repo: "dcc-web" };

const NAMES = ["CF_ACCESS_CLIENT_ID", "CF_ACCESS_CLIENT_SECRET"];
const named = (names: string[]) => ({ total_count: names.length, secrets: names.map((name) => ({ name })) });

function githubApi(secrets: unknown, variables: unknown, dependabot: unknown = named(NAMES)) {
  return vi.fn(async (path: string) => {
    if (path.endsWith("/actions/secrets")) return secrets;
    if (path.endsWith("/actions/variables")) return variables;
    if (path.endsWith("/dependabot/secrets")) return dependabot;
    throw new Error(`unexpected path: ${path}`);
  }) as never;
}

const noVariables = () => loadFixture("github", "actions-variables-empty");

function ctxWith(api: never) {
  return fakeProviderContext({ fs: { readJson: (() => CONFIG) as never }, github: { api } });
}

describe("checks/pipeline-secrets", () => {
  it("is complete when both stores hold exactly the two Access token names", async () => {
    const result = await check(ctxWith(githubApi(named(NAMES), noVariables())));

    expect(result.status).toBe("complete");
    expect(result.step).toBe(`Step 13 of ${setupItems.length}`);
    expect(result.docs).toBe("docs/setup.md#pipeline-secrets");
  });

  it("is missing when an Actions secret is absent", async () => {
    const result = await check(ctxWith(githubApi(named(["CF_ACCESS_CLIENT_ID"]), noVariables())));

    expect(result.status).toBe("missing");
    expect(result.details).toContain("missing secret: CF_ACCESS_CLIENT_SECRET");
  });

  it("is missing when an undocumented Actions secret exists", async () => {
    const result = await check(ctxWith(githubApi(named([...NAMES, "SOME_UNDOCUMENTED_SECRET"]), noVariables())));

    expect(result.status).toBe("missing");
    expect(result.details).toContain("extra secret: SOME_UNDOCUMENTED_SECRET");
  });

  it("is missing when a Dependabot secret is absent or extra", async () => {
    const lacking = await check(ctxWith(githubApi(named(NAMES), noVariables(), named(["CF_ACCESS_CLIENT_ID"]))));
    expect(lacking.status).toBe("missing");
    expect(lacking.details).toContain("missing Dependabot secret: CF_ACCESS_CLIENT_SECRET");

    const extra = await check(ctxWith(githubApi(named(NAMES), noVariables(), named([...NAMES, "OTHER"]))));
    expect(extra.status).toBe("missing");
    expect(extra.details).toContain("extra Dependabot secret: OTHER");
  });

  it("is missing when an undocumented variable exists", async () => {
    const result = await check(
      ctxWith(githubApi(named(NAMES), { total_count: 1, variables: [{ name: "SOME_UNDOCUMENTED_VAR" }] })),
    );

    expect(result.status).toBe("missing");
    expect(result.details).toContain("extra variable: SOME_UNDOCUMENTED_VAR");
  });

  it("is could-not-check when the gh api call fails", async () => {
    const ctx = fakeProviderContext({
      fs: { readJson: (() => CONFIG) as never },
      github: {
        api: async () => {
          throw new ProviderAccessError("gh is not signed in as Don; run gh auth login and try again");
        },
      },
    });

    const result = await check(ctx);

    expect(result.status).toBe("could-not-check");
  });
});
