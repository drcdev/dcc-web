// The assessment's loader script and stylesheet reach only its own page, /interactive/wayfinder/, and the page's
// scripts are allowed by the page's own policy (contracts/post-rendering.md A5; slice 8 FR-008, FR-017;
// specs/037 SC-005). Only the real build shows what each built page references, across pages and with the
// policy Astro writes into each, so this is a build test.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildFixtureSite, type FixtureSiteResult } from "./fixture-site.ts";

let build: FixtureSiteResult;

beforeAll(async () => {
  build = await buildFixtureSite([], {});
  expect(build.ok, build.message).toBe(true);
}, 900_000);

afterAll(() => build?.cleanup());

const PAGE = "interactive/wayfinder/index.html";
const MARKER = "data-assessment";

/** The same-origin files a built page loads as scripts or stylesheets, as paths under dist. */
function assets(html: string): string[] {
  const urls = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="(\/_astro\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]!);
  return [...new Set(urls)];
}
const read = (url: string) => readFileSync(join(build.dist, url), "utf-8");

describe("assessment assets", () => {
  it("are referenced by the assessment page, which holds the form", () => {
    const html = build.read(PAGE);
    expect(html).toContain(`${MARKER}-form`);
    const loader = assets(html).filter((url) => url.endsWith(".js")).some((url) => read(url).includes(MARKER));
    const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].some((m) => m[1]!.includes(MARKER));
    expect(loader || inline, "a script of this page carries the assessment loader").toBe(true);
  });

  it("are absent from every other page", () => {
    for (const [path, html] of build.htmlFiles()) {
      if (path === PAGE) continue;
      expect(html, path).not.toContain(MARKER);
      for (const url of assets(html)) expect(read(url), `${path} loads ${url}`).not.toContain(`[${MARKER}`);
    }
  });

  it("are covered by the page's policy: every inline script's hash is in its script-src, and no handler or style attribute (FR-008)", () => {
    const html = build.read(PAGE);
    const policy = /<meta\s+http-equiv="content-security-policy"\s+content="([^"]*)"/i.exec(html)?.[1];
    expect(policy, "the page carries its policy").toBeTruthy();
    const scriptSrc = /script-src([^;]*)/.exec(policy!)?.[1] ?? "";
    const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
    expect(inlineScripts.length, "the page has an inline script to check, such as the theme script").toBeGreaterThan(0);
    for (const match of inlineScripts) {
      const hash = createHash("sha256").update(match[1]!).digest("base64");
      expect(scriptSrc, `inline script ${match[1]!.slice(0, 40)}`).toContain(`'sha256-${hash}'`);
    }
    expect(html).not.toMatch(/\son[a-z]+="/i);
    expect(html).not.toMatch(/<[a-z][^>]*\sstyle="/i);
  });
});
