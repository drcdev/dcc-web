// The header contract on the two paths a response can take: a file the asset layer answers (Cloudflare's
// `_headers`) and a server-rendered page (src/lib/header-middleware.ts). The unit tests
// (tests/unit/site/header-contract.test.ts and middleware.test.ts) cover the rules and the middleware as
// functions. This second layer exists because only the running adapter build shows that Astro runs the middleware
// on an on-demand response in workerd, that `_headers` does not also reach that response, and that the two paths
// end up equal on the wire. The unit tests cannot see the adapter or the asset layer.
// Since slice 9 (spec 055 FR-011, GW3) no public page is prerendered, so there is no static page to compare with.
// The asset path is a real static file that still ships (`public/og-default.png`, answered by the asset layer on
// the repository's own server, port 4321, which has the `assets` binding); the server path is the probe page
// (tests/fixtures/server/header-probe.astro) on the fixture site (port 4322, the `sections` project), which has
// none. The headers that apply to both must be equal; the CSP is held on the server page against the contract.
import { test, expect } from "@playwright/test";
import { headerRules } from "../helpers/headers";

const contract = headerRules().get("/*")!;

// The repository's own server (playwright.config.ts, first web server): it has the asset layer and `_headers`.
const ASSET_SERVER = "http://127.0.0.1:4321";

test("a server-rendered page carries the same headers as a file the asset layer answers", async ({ request }) => {
  const staticResponse = await request.get(`${ASSET_SERVER}/og-default.png`);
  const serverResponse = await request.get("/header-probe/");
  expect(staticResponse.status()).toBe(200);
  expect(serverResponse.status()).toBe(200);

  for (const [name, value] of contract) {
    if (name === "content-security-policy") continue;
    expect(serverResponse.headers()[name], `${name} on the server path`).toBe(value);
    expect(staticResponse.headers()[name], `${name} on the static path`).toBe(value);
  }

  // A file the asset layer answers carries the contract's policy alone.
  expect(staticResponse.headers()["content-security-policy"]).toBe(contract.get("content-security-policy"));

  // On the server path Astro's own CSP (hash-built) is a separate policy beside the contract's: the contract's
  // policy is one of them, and another allows scripts only by hash, never `'unsafe-inline'`.
  const policies = (serverResponse.headers()["content-security-policy"] ?? "").split(",").map((p) => p.trim());
  expect(policies).toContain(contract.get("content-security-policy"));
  expect(policies.some((p) => /script-src[^;]*'sha(256|384|512)-/.test(p) && !p.includes("'unsafe-inline'"))).toBe(true);

  // EmDash's own query-count timing is not for visitors (M2): the outer middleware removes it from a
  // server-rendered public response, and the asset layer never had one.
  expect(serverResponse.headers()["server-timing"]).toBeUndefined();
  expect(staticResponse.headers()["server-timing"]).toBeUndefined();

  // localhost is not the preview host, so neither path is marked noindex.
  expect(staticResponse.headers()["x-robots-tag"]).toBeUndefined();
  expect(serverResponse.headers()["x-robots-tag"]).toBeUndefined();
});
