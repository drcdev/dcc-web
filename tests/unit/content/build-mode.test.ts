// Unit tests for isProductionBuild: production is exactly a Cloudflare Workers Builds build of main, and a
// Workers Builds build with no readable branch counts as production (fail safe). Only the production build
// prunes unreferenced assets (src/lib/prune-unreferenced-assets.ts).
import { describe, expect, it } from "vitest";
import { isProductionBuild } from "../../../src/lib/build-mode.ts";

describe("isProductionBuild", () => {
  it("is true only on the Workers CI build of main", () => {
    expect(isProductionBuild({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" })).toBe(true);
  });

  it.each([undefined, "", "   "])(
    "fails safe: is true when Workers Builds gives no branch (%j), so unused assets are pruned",
    (branch) => {
      expect(isProductionBuild({ WORKERS_CI: "1", WORKERS_CI_BRANCH: branch })).toBe(true);
    },
  );

  it.each([
    ["locally", {}],
    ["on another branch", { WORKERS_CI: "1", WORKERS_CI_BRANCH: "009-portfolio" }],
    ["outside Workers CI", { WORKERS_CI_BRANCH: "main" }],
    ["with WORKERS_CI not 1", { WORKERS_CI: "0", WORKERS_CI_BRANCH: "main" }],
    ["with a different case", { WORKERS_CI: "1", WORKERS_CI_BRANCH: "Main" }],
  ])("is false %s", (_name, env) => {
    expect(isProductionBuild(env)).toBe(false);
  });

  // Carried over from the deleted includeDrafts() tests (tests/unit/site/build-mode.test.ts): the same cases from the other side.
  it.each(["008-blog", "feature/x", "Main", "main-2"])("is false on the preview branch %s", (branch) => {
    expect(isProductionBuild({ WORKERS_CI: "1", WORKERS_CI_BRANCH: branch })).toBe(false);
  });

  it.each(["0", "true", "", "yes"])("is false when WORKERS_CI is %j, not 1", (value) => {
    expect(isProductionBuild({ WORKERS_CI: value, WORKERS_CI_BRANCH: "main" })).toBe(false);
  });
});
