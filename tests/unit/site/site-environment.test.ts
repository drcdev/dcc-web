// `isPreviewEnvironment()` (slice 9, FR-019, GI1, GI3; research R11): decided per request from the Worker's
// environment, never from build variables. Only an unset or empty SITE_ENVIRONMENT is production; every other
// value, a misspelling included, fails safe to no-index. Layer: unit.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockEnv } = vi.hoisted(() => ({ mockEnv: {} as Record<string, string | undefined> }));
vi.mock("cloudflare:workers", () => ({ env: mockEnv }));

const { isPreviewEnvironment } = await import("../../../src/lib/site-environment.ts");

beforeEach(() => {
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
});

describe("isPreviewEnvironment", () => {
  it.each([undefined, ""])("is false when SITE_ENVIRONMENT is %j (production)", (value) => {
    if (value !== undefined) mockEnv.SITE_ENVIRONMENT = value;
    expect(isPreviewEnvironment()).toBe(false);
  });

  it.each(["preview", "previw", "Production", "0", " "])("is true for the non-empty value %j (fails safe)", (value) => {
    mockEnv.SITE_ENVIRONMENT = value;
    expect(isPreviewEnvironment()).toBe(true);
  });

  it("ignores the build variables: WORKERS_CI and WORKERS_CI_BRANCH decide nothing", () => {
    mockEnv.WORKERS_CI = "1";
    mockEnv.WORKERS_CI_BRANCH = "042-sample-feature";
    expect(isPreviewEnvironment()).toBe(false);
  });
});
