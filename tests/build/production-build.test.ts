// What a production build (Workers Builds, main) and a preview build (another branch) show of the real build
// (specs/057-last-content-from-emdash, T016; contracts/removal-and-tooling.md PB1 to PB3; FR-024a). It replaces
// tests/build/drafts.test.ts: draft files are gone with the file content, and the asset pruning step they guarded is
// gone too, so the build itself must emit no file that nothing loads, and must emit every file the server code names.
//   - PB1: both builds build.
//   - PB2: every file under dist/client/_astro/ is named by a client file or by the server code. A name the server
//     holds only as an inlined-SVG declaration (`createSvgComponent({ "meta": { "src": ... } })`) or in the
//     manifest's list of every built file does not count, because neither one makes a page request the file
//     (research R9: the six icon SVG files were the case).
//   - PB3: every /_astro/<name> the server code names exists under dist/client/_astro/; the eight font faces and
//     the EmDash admin's entry scripts and styles are named cases (the old prune step deleted the admin's, PR #234).
// PB4 (fonts, `_headers`) stays in local-site.test.ts and PB5 (no node:fs on the on-request routes) in
// on-demand-routes.test.ts. The builds run one after the other: each peaks at about 3.5 GB.
import { existsSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildSite, builtFiles, type SiteBuildResult } from "./site-build.ts";

const builds: Record<string, SiteBuildResult> = {};

beforeAll(async () => {
  // Workers Builds sets WORKERS_CI; the helper supplies the Turnstile test key the build then requires.
  builds.production = await buildSite({ env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" } });
  builds.preview = await buildSite({ env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "some-branch" } });
}, 900_000);

afterAll(() => {
  for (const build of Object.values(builds)) build.cleanup();
});

/** Where a built file's name can legitimately appear as text: the client's own files. */
const CLIENT_TEXT = [".html", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".xml", ".webmanifest"];

/** The server code's text: every `.mjs` under dist/server. */
function serverText(build: SiteBuildResult): string {
  return builtFiles(build.server, [".mjs"])
    .map((path) => readFileSync(path, "utf-8"))
    .join("\n");
}

/**
 * A `/_astro/<name>` address, name only, in any form the server code holds it (plain or JSON-escaped). A built name
 * is hashed (`github.BcJ_i724.svg`) or sits under `fonts/`; a bare `/_astro/image.png` in a library's own text (an
 * example in a comment) is no file the build emits, so it is not matched.
 */
const ANY_NAME = /\/_astro\/((?:fonts\/[\w-]+|[\w@.-]+\.[\w-]{8})\.\w+)/g;
/** The names the server code uses as an address in code: a plain-quoted string, not an escaped manifest entry. */
const PLAIN_NAME = /(?<!\\)"\/_astro\/((?:fonts\/[\w-]+|[\w@.-]+\.[\w-]{8})\.\w+)"/g;
/** An inlined-SVG declaration's `src`: it names the file but no page requests it. */
const SVG_DECLARATION = /createSvgComponent\(\{\s*"meta":\s*\{\s*"src":\s*"[^"]*"/g;

function names(text: string, pattern: RegExp): Set<string> {
  return new Set([...text.matchAll(pattern)].map((match) => match[1]!));
}

describe("a production build (Workers Builds, main)", () => {
  const build = () => builds.production!;
  const assets = () => resolve(build().dist, "_astro");

  // PB1
  it("builds", () => {
    expect(build().message).toBe("");
  });

  // PB2
  it("emits no file under _astro that nothing names", () => {
    const clientText = builtFiles(build().dist, CLIENT_TEXT)
      .map((path) => readFileSync(path, "utf-8"))
      .join("\n");
    const namedByServer = names(serverText(build()).replace(SVG_DECLARATION, ""), PLAIN_NAME);
    const unused = builtFiles(assets(), [""])
      .filter((path) => !path.endsWith(".map"))
      .map((path) => relative(assets(), path))
      .filter((name) => !clientText.includes(name.split("/").at(-1)!) && !namedByServer.has(name));
    expect(unused).toEqual([]);
  });

  // PB3
  it("emits every file the server code names", () => {
    const named = names(serverText(build()), ANY_NAME);
    expect(named.size).toBeGreaterThan(0);
    expect([...named].filter((name) => !existsSync(resolve(assets(), name)))).toEqual([]);
  });

  it("keeps the eight font faces", () => {
    const faces = builtFiles(resolve(assets(), "fonts"), [".woff2"]);
    expect(faces).toHaveLength(8);
    const named = names(serverText(build()), ANY_NAME);
    for (const face of faces) expect(named.has(`fonts/${face.split("/").at(-1)}`)).toBe(true);
  });

  it("keeps the EmDash admin's entry scripts and styles", () => {
    const named = [...names(serverText(build()), ANY_NAME)];
    const admin = named.filter((name) => /^(admin|client)\.[\w-]+\.(css|js)$/.test(name));
    expect(admin.some((name) => name.endsWith(".css"))).toBe(true);
    expect(admin.some((name) => name.endsWith(".js"))).toBe(true);
    expect(admin.filter((name) => !existsSync(resolve(assets(), name)))).toEqual([]);
  });
});

// PB1
describe("a preview build (Workers Builds, another branch)", () => {
  it("builds", () => {
    expect(builds.preview!.message).toBe("");
  });
});
