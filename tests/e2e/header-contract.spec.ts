// The header contract on the two paths a response can take: a static page (Cloudflare's `_headers`
// on the asset layer) and a server-rendered page (src/lib/header-middleware.ts), on the fixture site (port
// 4322, the `sections` project). The unit tests (tests/unit/site/header-contract.test.ts and
// middleware.test.ts) cover the rules and the middleware as functions. This second layer exists
// because only the running adapter build shows that Astro runs the middleware on an on-demand
// response in workerd, that `_headers` does not also reach that response, and that the two paths
// end up equal on the wire. The unit tests cannot see the adapter or the asset layer.
// The probe page (tests/fixtures/server/header-probe.astro) is on the fixture site only.
import { test, expect } from "@playwright/test";
import { headerRules } from "../helpers/headers";

const contract = headerRules().get("/*")!;

test("a server-rendered page carries the same headers as a static page", async ({ request }) => {
  const staticResponse = await request.get("/sections/");
  const serverResponse = await request.get("/header-probe/");
  expect(staticResponse.status()).toBe(200);
  expect(serverResponse.status()).toBe(200);

  for (const [name, value] of contract) {
    if (name === "content-security-policy") continue;
    expect(serverResponse.headers()[name], `${name} on the server path`).toBe(value);
    expect(staticResponse.headers()[name], `${name} on the static path`).toBe(value);
  }

  // A static page carries its hash-built policy in a meta tag, so its header is the contract's alone.
  expect(staticResponse.headers()["content-security-policy"]).toBe(contract.get("content-security-policy"));

  // On the server path Astro's own CSP (hash-built) is a separate policy beside the contract's.
  const policies = (serverResponse.headers()["content-security-policy"] ?? "").split(",").map((p) => p.trim());
  expect(policies).toContain(contract.get("content-security-policy"));
  expect(policies.some((p) => /script-src[^;]*'sha(256|384|512)-/.test(p) && !p.includes("'unsafe-inline'"))).toBe(true);

  // EmDash's own query-count timing is not for visitors (M2): the outer middleware removes it from a
  // server-rendered public response, and a static page never had one.
  expect(serverResponse.headers()["server-timing"]).toBeUndefined();
  expect(staticResponse.headers()["server-timing"]).toBeUndefined();

  // localhost is not the preview host, so neither path is marked noindex.
  expect(staticResponse.headers()["x-robots-tag"]).toBeUndefined();
  expect(serverResponse.headers()["x-robots-tag"]).toBeUndefined();
});
