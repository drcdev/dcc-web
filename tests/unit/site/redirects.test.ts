// The redirect lines (formerly public/_redirects, removed in slice 9 T050; the lines now come from
// tests/fixtures/redirect-lines.ts, the copy made before the file was removed) (spec 013 contracts/writing-pages.md "Redirects"; research R3; FR-008a):
// the old series topic addresses answer 301 and land on the short series address. Cloudflare
// reads the file top to bottom and uses the first rule that matches; a static rule matches the
// exact path and a trailing `*` takes the rest of the path as `:splat`.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GHOST_PROBE } from "../../../scripts/setup-check/checks/live-hosts.ts";
import { REDIRECT_LINES } from "../../fixtures/redirect-lines.ts";
import { redirects as redirectConfig } from "../../../src/config/redirects.ts";
import { TOPIC_FORWARD_SERIES, topicForwardTarget } from "../../../src/lib/topic-redirects.ts";

// The pages EmDash holds are not files any more (slice 9, FR-026); the fixture seed holds the same addresses a redirect
// target names (`/`, `/about/`, `/contact/`, and the rest).
const seedPages = (
  JSON.parse(readFileSync(fileURLToPath(new URL("../../../seed/fixtures.json", import.meta.url)), "utf-8")) as {
    content: { pages: { data: { path: string } }[] };
  }
).content.pages.map((entry) => entry.data.path);

interface Rule {
  from: string;
  to: string;
  status: number;
}

function rules(): Rule[] {
  return REDIRECT_LINES.map((line) => ({ from: line.source, to: line.destination, status: line.status }));
}

/** The first matching rule's response for a request path, or undefined when no rule matches. */
function resolve(path: string): { status: number; location: string } | undefined {
  for (const rule of rules()) {
    if (rule.from.endsWith("*")) {
      const prefix = rule.from.slice(0, -1);
      if (path.startsWith(prefix)) {
        return { status: rule.status, location: rule.to.replace(":splat", path.slice(prefix.length)) };
      }
    } else if (path === rule.from) {
      return { status: rule.status, location: rule.to };
    }
  }
  return undefined;
}

/** A rule for an old Ghost address: not a series topic address and not an app privacy address. */
const isGhost = (rule: Rule): boolean => !rule.from.startsWith("/writing/topics/") && !rule.from.startsWith("/projects/");
const withSlash = (path: string): string => (path.endsWith("/") ? path : `${path}/`);
const withoutSlash = (path: string): string => path.replace(/\/$/, "");

describe("the redirect lines (formerly public/_redirects)", () => {
  it.each(["drift", "convergence"])("sends the old %s topic addresses to the short series address with 301", (id) => {
    const expected: Array<[string, string]> = [
      [`/writing/topics/${id}`, `/writing/${id}/`],
      [`/writing/topics/${id}/`, `/writing/${id}/`],
      [`/writing/topics/${id}/2/`, `/writing/${id}/2/`],
      [`/writing/topics/${id}/99/`, `/writing/${id}/99/`],
    ];
    for (const [request, location] of expected) {
      expect(resolve(request), request).toEqual({ status: 301, location });
    }
  });

  // The app store listing for Tempo points at the first drc.dev's
  // per-project privacy addresses, which the project story route cannot serve.
  it.each(["tempo"])("sends the old %s privacy address to the app's privacy page with 301", (slug) => {
    for (const request of [`/projects/${slug}/privacy`, `/projects/${slug}/privacy/`]) {
      expect(resolve(request), request).toEqual({ status: 301, location: `/privacy/${slug}/` });
    }
  });

  // Spec 030: the old Ghost pages and topic pages land on the built page that replaced them.
  it.each([
    ["/drift/", "/writing/drift/"],
    ["/convergence/", "/writing/convergence/"],
    ["/news/", "/writing/"],
    ["/contact-thank-you/", "/contact/"],
    ["/cookie-policy/", "/privacy-policy/"],
  ])("sends the old Ghost address %s to %s with 301, with and without the slash", (from, to) => {
    for (const request of [withSlash(from), withoutSlash(from)]) {
      expect(resolve(request), request).toEqual({ status: 301, location: to });
    }
  });

  // Posts live in EmDash, so whether a target post is published is not a file fact. The address
  // comparison against production (specs/054 FR-025, the `compare` mode of scripts/site-check) proves that
  // each old address still reaches its post after the switch.
  it("sends each old Ghost post address to its post under /writing/, with the same slug", () => {
    const postRules = rules().filter((r) => /^\/(drift|convergence|news)\/\d{4}\/[^/]+\/?$/.test(r.from));
    expect(postRules.length).toBeGreaterThan(0);
    for (const rule of postRules) {
      expect(rule.status).toBe(301);
      expect(rule.to, rule.from).toMatch(/^\/writing\/[a-z0-9-]+\/$/);
      const slug = rule.from.replace(/\/$/, "").split("/").pop();
      expect(rule.to).toBe(`/writing/${slug}/`);
    }
  });

  it("lists every Ghost source in both slash forms with the same built target", () => {
    const ghost = rules().filter(isGhost);
    expect(ghost.length).toBeGreaterThan(0);
    const built = new Set<string>([
      ...seedPages,
      "/writing/",
      "/writing/drift/",
      "/writing/convergence/",
    ]);
    for (const rule of ghost) {
      expect(resolve(withSlash(rule.from)), rule.from).toEqual({ status: 301, location: rule.to });
      expect(resolve(withoutSlash(rule.from)), rule.from).toEqual({ status: 301, location: rule.to });
      expect(rule.to, rule.from).toMatch(/\/$/);
      expect(rule.from).not.toContain("*");
      expect(built.has(rule.to) || /^\/writing\/[a-z0-9-]+\/$/.test(rule.to), `${rule.from} -> ${rule.to}`).toBe(true);
    }
  });

  it("does not touch any other address", () => {
    for (const path of [
      "/tag/x/",
      "/author/x/",
      "/rss/",
      "/ghost/",
      "/drift/2025/x/",
      "/news/2024/x/",
      "/topic/x/",
      "/privacy-policy/",
      "/contact/",
      "/writing/",
      "/writing/topics/agentic-ai/",
      "/writing/topics/drifting/",
      "/writing/drift/",
      "/writing/convergence/2/",
      "/writing/all/",
      "/projects/tempo/",
      "/projects/focus-pocus/privacy/",
      "/privacy/tempo/",
    ]) {
      expect(resolve(path), path).toBeUndefined();
    }
  });

  it("has only 301 rules with an absolute-path source and a built-address target", () => {
    const all = rules();
    expect(all.length).toBeGreaterThan(0);
    for (const rule of all) {
      expect(rule.status).toBe(301);
      expect(rule.from).toMatch(
        /^\/(writing\/topics\/|projects\/[a-z0-9-]+\/privacy\/?$|(drift|convergence|news)(\/|$)|contact-thank-you|cookie-policy)/,
      );
      expect(rule.to).toMatch(/^\/(writing\/|privacy\/[a-z0-9-]+\/|contact\/|privacy-policy\/)/);
    }
  });

  // The merged Work with me page removes /services/ and /speaking/ with no redirect (FR-007, SC-003).
  it("has no rule for the removed Services and Speaking addresses", () => {
    for (const rule of rules()) {
      expect(rule.from, rule.from).not.toMatch(/^\/(services|speaking)/);
    }
  });

  it("has no loop: no target is itself redirected", () => {
    for (const rule of rules()) {
      const target = rule.to.replace(":splat", "");
      expect(resolve(target), `${rule.from} -> ${rule.to}`).toBeUndefined();
      expect(resolve(`${target}2/`), `${rule.from} -> ${rule.to}`).toBeUndefined();
    }
  });

  it("stays under Cloudflare's limits (100 static and 100 dynamic rules, 1000 characters per line)", () => {
    const all = rules();
    expect(all.filter((r) => !r.from.includes("*")).length).toBeLessThanOrEqual(100);
    expect(all.filter((r) => r.from.includes("*")).length).toBeLessThanOrEqual(100);
    for (const rule of all) expect(`${rule.from} ${rule.to} ${rule.status}`.length).toBeLessThan(1000);
  });

  // Spec 034 FR-004, FR-009: the setup check's Ghost probe relies on this mapping staying as it is.
  it("keeps the Ghost address the setup check probes as a 301 to its mapped page, with and without the trailing slash", () => {
    for (const request of [withSlash(GHOST_PROBE.from), withoutSlash(GHOST_PROBE.from)]) {
      expect(resolve(request), request).toEqual({ status: 301, location: GHOST_PROBE.to });
    }
  });
});

// Slice 9 (FR-018, G12; data-model.md section 4; research R9): the same redirects as Astro `redirects` in
// src/config/redirects.ts. The reference list is tests/fixtures/redirect-lines.ts, a test-data copy of
// public/_redirects made before that file is deleted, so the module cannot drift from today's answers. One entry
// covers the slash and no-slash forms because `trailingSlash` is `ignore`; a `*` splat becomes `[...page]`, the parameter name of the target route src/pages/writing/<series>/[...page].astro (a different name leaves the destination unfilled, found in T050).
describe("src/config/redirects.ts (G12)", () => {
  const key = (source: string) => source.replace(/\/\*$/, "/[...page]").replace(/(.)\/$/, "$1");
  const destination = (to: string) => to.replace(":splat", "[...page]");
  const entries = Object.entries(redirectConfig).map(([from, to]) => ({
    from,
    status: typeof to === "string" ? 301 : to.status,
    to: typeof to === "string" ? to : to.destination,
  }));
  const find = (from: string) => entries.find((entry) => entry.from === from);

  // Changed row (T060c): Astro's rest parameter drops a trailing slash, so the two splat lines are answered by the
  // on-request routes of src/lib/topic-redirects.ts, not by config entries; "the served target" below holds every
  // line's exact target, splat lines included.
  const exactLines = REDIRECT_LINES.filter((line) => !line.source.endsWith("*"));
  const splatLines = REDIRECT_LINES.filter((line) => line.source.endsWith("*"));

  it("has an entry for every source line of today's file but the splat lines, answering 301 with the same destination", () => {
    expect(exactLines.length).toBeGreaterThan(0);
    for (const line of exactLines) {
      const entry = find(key(line.source));
      expect(entry, `${line.source} (as ${key(line.source)})`).toBeDefined();
      expect(entry?.status, line.source).toBe(line.status);
      expect(entry?.to, line.source).toBe(destination(line.destination));
    }
  });

  it("has no entry beyond those lines, one entry for each slash pair", () => {
    expect(entries.map((entry) => entry.from).sort()).toEqual([...new Set(exactLines.map((line) => key(line.source)))].sort());
  });

  it("answers the two splat sources by a topic forward route each, not by a config entry", () => {
    expect(splatLines.map((line) => line.source)).toEqual(["/writing/topics/drift/*", "/writing/topics/convergence/*"]);
    expect([...TOPIC_FORWARD_SERIES].sort()).toEqual(splatLines.map((line) => line.source.split("/")[3]).sort());
    expect(entries.filter((entry) => entry.from.includes("[")), "no dynamic config entry").toEqual([]);
  });

  it("sends /projects/tempo/privacy to /privacy/tempo/", () => {
    expect(find("/projects/tempo/privacy")).toMatchObject({ status: 301, to: "/privacy/tempo/" });
  });

  it("has no loop and no query-string source", () => {
    const sources = new Set(entries.map((entry) => entry.from));
    for (const entry of entries) {
      expect(entry.from, entry.from).not.toContain("?");
      const target = entry.to.replace("[...page]", "x");
      expect(sources.has(target.replace(/(.)\/$/, "$1")), `${entry.from} -> ${entry.to}`).toBe(false);
    }
  });
});

// T060c (FR-018, FR-021, G12): the address each old line's request is sent to now must be exactly the one
// public/_redirects sent, trailing slash included. Expected targets come from the old file's lines
// (tests/fixtures/redirect-lines.ts, read with Cloudflare's first-match and `:splat` rules above). The served target
// is modelled from the site's own parts in Astro's order: a static config entry (one per slash pair, `trailingSlash`
// is `ignore`), then the topic forward routes (src/pages/writing/topics/<series>/[...page].ts), then a dynamic config
// entry filled as Astro fills a rest parameter, which has no trailing slash. tests/e2e/chrome-seeded.spec.ts G12 asks
// the seeded server the same addresses.
describe("the served target of every old line (T060c)", () => {
  const entries = Object.entries(redirectConfig).map(([from, to]) => ({
    from,
    status: typeof to === "string" ? 301 : to.status,
    to: typeof to === "string" ? to : to.destination,
  }));

  function served(pathname: string): { status: number; location: string } | undefined {
    const bare = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
    const exact = entries.find((entry) => entry.from === bare);
    if (exact) return { status: exact.status, location: exact.to };
    for (const series of TOPIC_FORWARD_SERIES) {
      if (pathname.startsWith(`/writing/topics/${series}/`)) return { status: 301, location: topicForwardTarget(series, pathname) };
    }
    for (const entry of entries.filter((e) => e.from.endsWith("/[...page]"))) {
      const prefix = entry.from.slice(0, -"[...page]".length);
      if (pathname.startsWith(prefix)) {
        return { status: entry.status, location: entry.to.replace("[...page]", pathname.slice(prefix.length).replace(/\/$/, "")) };
      }
    }
    return undefined;
  }

  const RESTS = ["", "2", "2/", "99/", "rest/of/it", "rest/of/it/"];
  const requests = REDIRECT_LINES.flatMap((line) =>
    line.source.endsWith("*") ? RESTS.map((rest) => line.source.slice(0, -1) + rest) : [line.source],
  );

  it.each(requests)("%s is sent exactly where the old file sent it", (request) => {
    const expected = resolve(request);
    expect(expected, "the old file answers it").toBeDefined();
    expect(served(request)).toEqual(expected);
  });

  it("covers every line, in both slash forms for the exact sources", () => {
    expect(requests.length).toBe(REDIRECT_LINES.filter((l) => !l.source.endsWith("*")).length + 2 * RESTS.length);
    for (const line of REDIRECT_LINES.filter((l) => !l.source.endsWith("*"))) {
      const other = line.source.endsWith("/") ? line.source.slice(0, -1) : `${line.source}/`;
      expect(requests, line.source).toContain(other);
    }
  });
});
