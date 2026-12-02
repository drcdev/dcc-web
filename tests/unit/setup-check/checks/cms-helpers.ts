// Fixtures shared by the content-management check tests (items 19 to 24). Not a test file.
import { vi } from "vitest";
import type { ProviderContext } from "../../../../scripts/setup-check/types.ts";
import { envFrom, fakeProviderContext, type FakeProviderOverrides } from "./test-helpers.ts";

export const ENV = { CLOUDFLARE_API_TOKEN: "cf-token-value", CLOUDFLARE_ACCOUNT_ID: "acct-123" };
export const CONTENT_ID = "33333333-3333-4333-8333-333333333333";
export const CONTENT_PREVIEW_ID = "44444444-4444-4444-8444-444444444444";
export const SESSION_ID = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1";
export const SESSION_PREVIEW_ID = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2";
export const CONFIG = { workerName: "dcc-web", previewWorkerName: "dcc-web-preview" };

export interface CmsIds {
  content: string;
  contentPreview: string;
  session: string;
  sessionPreview: string;
}

export const REAL_IDS: CmsIds = {
  content: CONTENT_ID,
  contentPreview: CONTENT_PREVIEW_ID,
  session: SESSION_ID,
  sessionPreview: SESSION_PREVIEW_ID,
};

export const PLACEHOLDER_CMS_IDS: CmsIds = {
  content: "00000000-0000-0000-0000-000000000001",
  contentPreview: "00000000-0000-0000-0000-000000000003",
  session: "00000000000000000000000000000002",
  sessionPreview: "00000000000000000000000000000004",
};

/** wrangler.jsonc text shaped like the real file (comments, trailing commas), CMS bindings only. */
export function wranglerCms(ids: CmsIds = REAL_IDS): string {
  return `{
  // comment with a "quoted" word
  "name": "dcc-web",
  "d1_databases": [
    { "binding": "DB", "database_name": "dcc-web", "database_id": "30fa05de-e60c-41c4-8ffc-684d891f6fc9", },
    { "binding": "CONTENT_DB", "database_name": "dcc-web-content", "database_id": "${ids.content}" }
  ],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "dcc-web-media" }],
  "kv_namespaces": [{ "binding": "SESSION", "id": "${ids.session}" }],
  "previews": {
    "d1_databases": [
      { "binding": "DB", "database_name": "dcc-web-preview", "database_id": "ab1b7308-0b0b-4b88-87dd-74e88b8dbef1" },
      { "binding": "CONTENT_DB", "database_name": "dcc-web-content-preview", "database_id": "${ids.contentPreview}" }
    ],
    "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "dcc-web-media-preview" }],
    "kv_namespaces": [{ "binding": "SESSION", "id": "${ids.sessionPreview}" }]
  }
}`;
}

export function cmsContext(overrides: FakeProviderOverrides = {}, opts: { wrangler?: string | null } = {}): ProviderContext {
  const wrangler = opts.wrangler === undefined ? wranglerCms() : opts.wrangler;
  return fakeProviderContext({
    ...overrides,
    env: overrides.env ?? envFrom(ENV),
    fs: {
      readJson: vi.fn(() => CONFIG) as never,
      readText: vi.fn((path: string) => (path === "wrangler.jsonc" ? wrangler : null)) as never,
      ...overrides.fs,
    },
  });
}
