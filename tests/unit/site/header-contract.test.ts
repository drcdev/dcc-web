// src/lib/header-contract.ts: the header contract as one plain object, shared by the middleware and the
// tests, and held equal to public/_headers (which Cloudflare's asset layer reads for static files) by the
// parity test below. Expected values come from the rules, never literals.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { headerRules, headersPath } from "../../helpers/headers";
import { HEADER_RULES, applyHeaderContract, headersFor } from "../../../src/lib/header-contract";

const rules = headerRules();
const star = () => rules.get("/*") ?? new Map<string, string>();
const get = (pattern: string, name: string) => rules.get(pattern)?.get(name) ?? "";

const ORIGIN = "https://www.doncoleman.ca";
const PREVIEW = "https://br-x-dcc-web.drc-dev.workers.dev";

describe("HEADER_RULES", () => {
  // The object is what the Worker applies to a rendered response; the file is what Cloudflare applies to a
  // static one. Written out in _headers format, the object is the file, byte for byte (Principle VII).
  it("is public/_headers, byte for byte", () => {
    const written = Object.entries(HEADER_RULES)
      .map(([pattern, headers]) => [pattern, ...Object.entries(headers).map(([n, v]) => `  ${n}: ${v}`)].join("\n"))
      .join("\n\n");
    expect(`${written}\n`).toBe(readFileSync(headersPath, "utf-8"));
  });
});

describe("headersFor", () => {
  it("gives a plain page exactly the /* rule", () => {
    for (const path of ["/", "/about/"]) {
      expect([...headersFor(new URL(path, ORIGIN), rules)]).toEqual([...star()]);
    }
  });

  // H1, FR-008: the feed and the writing sitemap move from static files to on-demand responses and keep
  // the contract the static files had, which is the /* rule alone.
  // FR-016 (slice 9): the writing sitemap address is now /sitemap.xml.
  it.each(["/writing/rss.xml", "/sitemap.xml", "/writing/a-post/", "/writing/all/2/", "/writing/topics/ai/"])(
    "gives the on-demand address %s exactly the /* rule (H1)",
    (path) => {
      expect([...headersFor(new URL(path, ORIGIN), rules)]).toEqual([...star()]);
    },
  );

  // H2: the page's own policy is a meta tag of hashes; the contract's header policy never allows inline code.
  it("never allows inline script or style in the contract's policy (H2)", () => {
    const csp = star().get("content-security-policy") ?? "";
    expect(csp).not.toBe("");
    expect(csp).not.toContain("'unsafe-inline'");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("adds the immutable Cache-Control under /_astro/", () => {
    const h = headersFor(new URL("/_astro/x.js", ORIGIN), rules);
    expect(h.get("cache-control")).toBe(get("/_astro/*", "cache-control"));
    expect(h.get("content-security-policy")).toBe(star().get("content-security-policy"));
  });

  it("joins both policies for an SVG", () => {
    const h = headersFor(new URL("/_astro/x.svg", ORIGIN), rules);
    expect(h.get("content-security-policy")).toBe(
      `${star().get("content-security-policy")}, ${get("/_astro/*.svg", "content-security-policy")}`,
    );
  });

  it("marks the question source noindex", () => {
    const h = headersFor(new URL("/writing/a-post/question-source.json", ORIGIN), rules);
    expect(h.get("x-robots-tag")).toBe(get("/writing/*/question-source.json", "x-robots-tag"));
  });

  it("matches the workers.dev host rule by host, and not the live domain", () => {
    const noindex = get("https://:worker.:subdomain.workers.dev/*", "x-robots-tag");
    expect(headersFor(new URL("/", PREVIEW), rules).get("x-robots-tag")).toBe(noindex);
    expect(headersFor(new URL("/", ORIGIN), rules).has("x-robots-tag")).toBe(false);
  });
});

describe("applyHeaderContract", () => {
  // A missing /_astro/ file keeps the no-store the 404 answer sets; the immutable rule is for a hit.
  it("leaves a 404's own cache-control alone and still adds the /* headers", () => {
    const miss = new Response("", { status: 404, headers: { "cache-control": "no-store" } });
    const out = applyHeaderContract(miss, new URL("/_astro/missing.js", ORIGIN), rules);
    expect(out.headers.get("cache-control")).toBe("no-store");
    expect(out.headers.get("x-frame-options")).toBe(get("/*", "x-frame-options"));
  });
});
