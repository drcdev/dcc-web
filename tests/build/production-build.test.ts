// The one production build (a Workers Builds build of `main`, built with the repository's own wrangler.jsonc) and
// everything only its output shows (specs/057-last-content-from-emdash T016, contracts/removal-and-tooling.md PB1 to
// PB3; slice 8 research R10; slice 9 GW3, GW4, FR-006a; T060c G12; T115 GW1, GW2; FR-024a). It holds the rows of the
// three build test files that preceded it (local-site, on-demand-routes, production-build), run against one build
// instead of five, so the project does the work once (issue #225).
//   - PB1: the build builds.
//   - PB2: every file under dist/client/_astro/ is named by a client file or by the server code. A name the server
//     holds only as an inlined-SVG declaration (`createSvgComponent({ "meta": { "src": ... } })`) or in the
//     manifest's list of every built file does not count, because neither one makes a page request the file
//     (research R9: the six icon SVG files were the case).
//   - PB3: every /_astro/<name> the server code names exists under dist/client/_astro/.
//   - fonts: the eight faces, emitted byte for byte from the sources, named by the server code, with no stray file.
//   - on-request routes: no page is a built file, and no route reaches `node:fs` or Sätteri beyond the renderer's one.
//   - the routes the build gets from integrations (GW4), the redirects (G12), `_headers`, and the deploy config.
// Source-only halves of these rows live in the unit project (tests/unit/site/headers.test.ts, prerender.test.ts,
// fixture-site-content.test.ts). A Workers Builds preview build is the PR's own preview deploy (scripts/site-check).
// The wrangler.jsonc override: the copied site holds no `worker/` package, so the custom entry (`"main"`) is dropped
// and the adapter's own entry is built; the assets rules and every environment block are the repository's, unchanged.
// The build peaks at about 3.5 GB.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filesUnder } from "../helpers/files.ts";
import { buildSite, builtFiles, type SiteBuildResult } from "./site-build.ts";

let site: SiteBuildResult;
let server: string;

beforeAll(async () => {
  // Workers Builds sets WORKERS_CI; the helper supplies the Turnstile test key the build then requires.
  const wrangler = readFileSync(fileURLToPath(new URL("../../wrangler.jsonc", import.meta.url)), "utf-8").replace('"main": "./src/worker.ts",', "");
  site = await buildSite({ env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, overrides: { "wrangler.jsonc": wrangler } });
  server = resolve(site.root, "dist/server");
}, 900_000);

afterAll(() => site?.cleanup());

/** Where a built file's name can legitimately appear as text: the client's own files. */
const CLIENT_TEXT = [".html", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".xml", ".webmanifest"];

/** The server code's text: every `.mjs` under dist/server. */
function serverText(): string {
  return builtFiles(server, [".mjs"])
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

/** The server entry and every chunk, as one text. */
function entryText(): string {
  return (
    readFileSync(join(server, "entry.mjs"), "utf-8") +
    filesUnder(join(server, "chunks"))
      .filter((f) => f.endsWith(".mjs"))
      .map((f) => readFileSync(f, "utf-8"))
      .join("\n")
  );
}

/** The specifiers a built module imports: static `import`/`export ... from` and `import("...")` with a literal. */
function importsOf(file: string): string[] {
  const text = readFileSync(file, "utf-8");
  const staticOnes = [...text.matchAll(/(?:^|[;}\n])\s*(?:import|export)\s*(?:[^'";]*?\s*from\s*)?["']([^"']+)["']/g)].map((m) => m[1]!);
  const dynamicOnes = [...text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]!);
  return [...staticOnes, ...dynamicOnes];
}

/** Every built module a route's entry reaches through its imports, as absolute paths. */
function reach(entry: string): Set<string> {
  const files = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    // The server entry holds the route table, which names every page of the site. A request never
    // loads another route's chunk because of it, so it is the edge of what one route reaches.
    if (/\["src\/pages\//.test(readFileSync(file, "utf-8"))) continue;
    for (const spec of importsOf(file)) {
      if (!spec.startsWith(".")) continue;
      const next = resolve(dirname(file), spec);
      if (existsSync(next)) queue.push(next);
    }
  }
  return files;
}

/**
 * The built entry of `src/pages/<name>.astro` or `.ts`, or undefined when the route has none in the server bundle.
 * The server entry lists every route as `["src/pages/index.astro", _page12]` with `var _page12 = () => import("./index_abc.mjs")`.
 */
function entryOf(name: string): string | undefined {
  for (const file of filesUnder(join(server, "chunks")).filter((path) => path.endsWith(".mjs"))) {
    const text = readFileSync(file, "utf-8");
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const slot = new RegExp(`\\["src/pages/${escaped}\\.(?:astro|ts)",\\s*(_page\\d+)\\]`).exec(text)?.[1];
    if (!slot) continue;
    const target = new RegExp(`var ${slot} = \\(\\) => import\\("([^"]+)"\\)`).exec(text)?.[1];
    if (target) return resolve(dirname(file), target);
  }
  return undefined;
}

/** The `fs` or Sätteri imports a route reaches, each with the built file that holds it. */
function offenders(name: string): { spec: string; file: string }[] {
  const entry = entryOf(name);
  expect(entry, `src/pages/${name} has a built entry in dist/server`).toBeDefined();
  const found: { spec: string; file: string }[] = [];
  for (const file of reach(entry!)) {
    for (const spec of importsOf(file)) {
      if (/^(node:)?fs(\/|$)/.test(spec) || /satteri/i.test(spec)) found.push({ spec, file });
    }
  }
  return found;
}

// The one allowed import. EmDash's own Portable Text renderer is bundled with postcss (through its HTML sanitizer),
// and rolldown turns postcss's CommonJS `require("fs")` into `import * as m from "fs"` under the marker below. Post
// pages draw the same renderer and have run on the Worker since slice 8 (`nodejs_compat` provides `fs`; postcss
// reads it only for source maps, which the sanitizer never asks for). Anything else, including `node:fs` or the same
// `fs` imported from a file with no such marker, still fails. The bundler names the shared renderer chunk after the
// first entry that imports it: `prose_*` while the post page led, `EntryBody_*` since the catch-all draws bodies.
const isRendererFs = ({ spec, file }: { spec: string; file: string }) =>
  spec === "fs" && /^(?:prose|EntryBody)_.+\.mjs$/.test(basename(file)) && readFileSync(file, "utf-8").includes("// builtin:esm-external-require-fs");

describe("the production build (Workers Builds, main)", () => {
  const assets = () => resolve(site.dist, "_astro");

  // PB1
  it("builds", () => {
    expect(site.message).toBe("");
    expect(site.ok).toBe(true);
  });

  // PB2
  it("emits no file under _astro that nothing names", () => {
    const clientText = builtFiles(site.dist, CLIENT_TEXT)
      .map((path) => readFileSync(path, "utf-8"))
      .join("\n");
    const namedByServer = names(serverText().replace(SVG_DECLARATION, ""), PLAIN_NAME);
    const unused = builtFiles(assets(), [""])
      .filter((path) => !path.endsWith(".map"))
      .map((path) => relative(assets(), path))
      .filter((name) => !clientText.includes(name.split("/").at(-1)!) && !namedByServer.has(name));
    expect(unused).toEqual([]);
  });

  // PB3
  it("emits every file the server code names", () => {
    const named = names(serverText(), ANY_NAME);
    expect(named.size).toBeGreaterThan(0);
    expect([...named].filter((name) => !existsSync(resolve(assets(), name)))).toEqual([]);
  });

  it("emits every file a page drawn on request can load, except an inlined SVG and a content entry's picture", () => {
    // Every page the Worker draws loads its stylesheets, scripts, fonts and pictures by names only the server code
    // holds, and no preview or test server runs the production-only prune step, so only this build shows what it
    // removed. Two kinds may go, and only these: an SVG imported as a component (drawn inline as <svg>, its file
    // never requested) and a picture a content entry names. Names in string literals only (the bundler writes double
    // quotes; a doc comment's example in single quotes is no reference).
    const texts = filesUnder(server).filter((path) => /\.(mjs|js|json)$/.test(path)).map((path) => readFileSync(path, "utf-8"));
    const named = new Set(texts.flatMap((text) => [...text.matchAll(/"\/_astro\/([\w./-]+\.\w+)/g)].map((m) => m[1]!)));
    expect(named.size).toBeGreaterThan(20);
    // The declaration the bundler writes for an imported asset, in whichever chunk holds it (the source path is
    // relative to the folder the build ran in, which is under .cache/): `// <source>?astroContentImageFlag` (content
    // pictures only), then `var x = createImageAsset({ "src": "/_astro/<name>"`, or createSvgComponent.
    const declaration = (name: string): { kind?: string; source?: string } => {
      for (const text of texts) {
        for (let at = text.indexOf(`"/_astro/${name}"`); at !== -1; at = text.indexOf(`"/_astro/${name}"`, at + 1)) {
          const before = text.slice(Math.max(0, at - 400), at);
          const kind = /\b(createSvgComponent|createImageAsset)\(\{[^}]*$/.exec(before)?.[1];
          if (kind) return { kind, source: [...before.matchAll(/\/\/ (\S+?)\?astroContentImageFlag/g)].at(-1)?.[1] };
        }
      }
      return {};
    };
    const unexpected: string[] = [];
    for (const name of named) {
      if (existsSync(join(site.dist, "_astro", name))) continue;
      const { kind, source } = declaration(name);
      const contentPicture = kind === "createImageAsset" && source !== undefined && /(^|\/)src\/content\//.test(source);
      if (kind === "createSvgComponent" || contentPicture) continue;
      unexpected.push(source ? `${name} (${source})` : name);
    }
    expect(unexpected, "files the server code names that the production build removed").toEqual([]);
  });

  it("keeps the EmDash admin's entry scripts and styles", () => {
    const named = [...names(serverText(), ANY_NAME)];
    const admin = named.filter((name) => /^(admin|client)\.[\w-]+\.(css|js)$/.test(name));
    expect(admin.some((name) => name.endsWith(".css"))).toBe(true);
    expect(admin.some((name) => name.endsWith(".js"))).toBe(true);
    expect(admin.filter((name) => !existsSync(resolve(assets(), name)))).toEqual([]);
  });

  it("keeps the pictures the pages draw from src/assets", () => {
    // What the pages need from the assets: src/assets, which the components draw (the portrait and the series art).
    const wanted = new Set<string>();
    for (const path of filesUnder(join(site.root, "src/assets"))) {
      if (/\.(png|jpe?g|webp|avif|gif)$/i.test(path)) wanted.add(basename(path, extname(path)));
    }
    expect(wanted.size).toBeGreaterThanOrEqual(2);
    const built = readdirSync(assets());
    expect([...wanted].filter((stem) => !built.some((name) => name.startsWith(`${stem}.`)))).toEqual([]);
  });
});

describe("self-hosted fonts in the build", () => {
  // Layer build: only the real `astro build` shows the hashed output (F09; FR-004, FR-015).
  it("emits exactly eight hashed woff2 files, identical to the sources, named by the server code, and no other font file (M09)", () => {
    const fontsDir = join(site.dist, "_astro", "fonts");
    const emitted = readdirSync(fontsDir).sort();
    expect(emitted).toHaveLength(8);
    for (const name of emitted) expect(name).toMatch(/^[0-9a-f]+\.woff2$/);
    const sources = ["src/assets/fonts", "src/assets/fonts/jetbrains-mono"].flatMap((dir) =>
      readdirSync(dir)
        .filter((n) => n.endsWith(".woff2"))
        .map((n) => readFileSync(join(dir, n))),
    );
    const outputs = emitted.map((n) => readFileSync(join(fontsDir, n)));
    expect(sources).toHaveLength(8);
    for (const source of sources) expect(outputs.some((o) => o.equals(source))).toBe(true);
    const named = names(serverText(), ANY_NAME);
    for (const name of emitted) expect(named.has(`fonts/${name}`), name).toBe(true);
    const stray = filesUnder(site.dist).filter((f) => /\.(woff2?|ttf|otf|eot)$/i.test(f) && !f.startsWith(fontsDir));
    expect(stray).toEqual([]);
  });
});

// Every public page is drawn on request (slice 8, research R10; slice 9, GW3, R13). The Worker must draw them without
// modules that use `node:fs` or the Sätteri Markdown processor, neither of which runs in workerd. Only the real
// `astro build` shows what the bundler pulled in and what `dist/client` holds. A route with no built entry fails on the
// assertion that it has one (it is still prerendered or does not exist), not on a thrown error.
describe("every public page on request (slice 9, GW3, R13)", () => {
  it("the allowance is narrow: the post page's offenders are exactly the renderer's one `fs`", () => {
    const post = offenders("writing/[slug]");
    expect(post.length).toBeGreaterThan(0);
    expect(post.filter((entry) => !isRendererFs(entry)), "post page offenders other than the renderer's fs").toEqual([]);
    expect([...new Set(post.map((entry) => entry.spec))]).toEqual(["fs"]);
  });

  it("the Projects page imports no node:fs and no Sätteri module", () => {
    expect(reach(entryOf("projects/index")!).size).toBeGreaterThan(1);
    expect(offenders("projects/index"), "bare imports reached from projects/index").toEqual([]);
  });

  it("a project story imports no node:fs and no Sätteri module beyond the renderer's one `fs`", () => {
    expect(reach(entryOf("projects/[slug]")!).size).toBeGreaterThan(1);
    expect(offenders("projects/[slug]").filter((entry) => !isRendererFs(entry)), "bare imports reached from projects/[slug]").toEqual([]);
  });

  it.each(["[...slug]", "404", "500", "interactive/wayfinder", "sitemap.xml", "robots.txt"])(
    "%s is in the server bundle and reaches no node:fs and no Sätteri module beyond the renderer's one `fs`",
    (name) => {
      const found = offenders(name)
        .filter((entry) => !isRendererFs(entry))
        .map(({ spec, file }) => `${spec} in ${basename(file)}`);
      expect(found, `fs or Sätteri imports reached from ${name}`).toEqual([]);
    },
  );

  it("dist holds no prerendered home, About, Projects page or project story", () => {
    expect(existsSync(join(site.dist, "index.html"))).toBe(false);
    expect(existsSync(join(site.dist, "about/index.html"))).toBe(false);
    expect(existsSync(join(site.dist, "projects/index.html"))).toBe(false);
    const stories = existsSync(join(site.dist, "projects"))
      ? readdirSync(join(site.dist, "projects"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
      : [];
    expect(stories, "prerendered project story folders").toEqual([]);
  });

  it("GW3: dist/client holds no .html page", () => {
    const html = filesUnder(site.dist).filter((path) => path.endsWith(".html")).map((path) => path.slice(site.dist.length + 1));
    expect(html).toEqual([]);
  });

  // The main address is `www`, so no text file of the build, client or server, names the bare domain (spec 034 FR-003,
  // SC-001). The sitemap and robots are drawn on request (their addresses are G9 and G11 in
  // tests/e2e/chrome-seeded.spec.ts), so the scan reads what the build still holds.
  it("names no bare-domain address in any text file of the build", () => {
    const binary = /\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|eot|mp4|webm|pdf|wasm)$/i;
    const files = [...filesUnder(site.dist), ...filesUnder(server)].filter((path) => !binary.test(path));
    expect(files.length).toBeGreaterThan(0);
    const named = files.filter((path) => readFileSync(path, "utf-8").includes("//doncoleman.ca")).map((path) => basename(path));
    expect(named).toEqual([]);
  });

  // A page that signs a preview link for any draft, or inserts a media record, must never ship to production or to a
  // preview deploy (FR-015, T061; issue #244; slice 11 T082). The source-only halves are in tests/unit/site.
  it("FR-006a: the fixture-only routes are absent from the production build", () => {
    const entry = entryText();
    for (const route of ["preview-link", "media-record", "empty-listing-probe"]) expect(entry, route).not.toMatch(new RegExp(`src/pages/${route}`));
  });
});

// Slice 9 (053 FR-015, 055 FR-006a, research R6): with no `not_found_handling`, every route in the build answers on
// the public site unless the site stops it. Each route EmDash, the adapter or Astro adds outside /_emdash/ (where
// Access stands) must be classified in src/config/injected-routes.ts, as served or answered not-found, so a new EmDash
// version that injects a route nobody has classified fails here. Only the real build's route manifest shows them.
describe("routes the build gets from integrations and Astro (053 FR-015, FR-006a)", () => {
  /** Every route in the built manifest with its origin: `project` for src/pages and redirects, else `external` or `internal`. */
  function manifestRoutes(): { route: string; origin: string }[] {
    const routes: { route: string; origin: string }[] = [];
    for (const file of filesUnder(join(server, "chunks")).filter((path) => path.endsWith(".mjs"))) {
      const text = readFileSync(file, "utf-8");
      if (!text.includes('"routeData":')) continue;
      for (const part of text.split('"routeData":').slice(1)) {
        const route = /"route":"([^"]*)"/.exec(part)?.[1];
        const origin = /"origin":"([a-z]+)"/.exec(part)?.[1];
        if (route && origin) routes.push({ route, origin });
      }
    }
    return routes;
  }

  it("GW4: classifies every injected route outside /_emdash/, and names none the build lacks", async () => {
    const { INJECTED_ROUTES, PAGE_CATCH_ALL_ROUTE } = await import("../../src/config/injected-routes.ts");
    const routes = manifestRoutes();
    // The catch-all the header middleware names (053 L2, R6: an unserved /_emdash/ address that resolves to it answers
    // the not-found page) is the build's own catch-all route, so renaming the page route without the constant fails here.
    expect(routes.some((r) => r.route === PAGE_CATCH_ALL_ROUTE && r.origin === "project"), "the manifest was read").toBe(true);
    const injected = [...new Set(routes.filter((r) => r.origin !== "project" && !r.route.startsWith("/_emdash/")).map((r) => r.route))].sort();
    expect(injected).toEqual(Object.keys(INJECTED_ROUTES).sort());
  });

  it("leaves EmDash's own sitemap and robots routes out, because the site defines its own", () => {
    const external = manifestRoutes().filter((r) => r.origin !== "project").map((r) => r.route);
    for (const route of ["/sitemap.xml", "/sitemap-[collection].xml", "/robots.txt"]) expect(external, route).not.toContain(route);
  });
});

// T060c (FR-018, G12): the adapter writes the configured redirects to dist/client/_redirects, and in production the asset
// layer answers them before the Worker runs (research R9, "What T050 found"). So the file must send every exact source
// line of the old public/_redirects exactly where it went, slash and no-slash, and hold no splat line: Astro turned a
// `[...page]` redirect into `/writing/topics/drift/* /writing/drift/*/index.html`, which is not the old `:splat`. The two
// splat sources are on-request routes (src/lib/topic-redirects.ts).
describe("the redirects the asset layer answers (T060c, G12)", () => {
  it("are exactly the old file's exact source lines, with no splat line", async () => {
    const { REDIRECT_LINES } = await import("../fixtures/redirect-lines.ts");
    const lines = readFileSync(join(site.dist, "_redirects"), "utf-8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"))
      .map((line) => line.split(/\s+/).join(" "));
    // Each exact source in both slash forms. The old file listed `/writing/topics/<series>` without the slash only, and its
    // slash form went through the splat with an empty rest to the same `/writing/<series>/`, which is what the file says.
    const both = (source: string) => [source.replace(/\/$/, ""), source.endsWith("/") ? source : `${source}/`];
    const expected = new Set(
      REDIRECT_LINES.filter((line) => !line.source.endsWith("*")).flatMap((line) => both(line.source).map((source) => `${source} ${line.destination} ${line.status}`)),
    );
    expect([...lines].sort()).toEqual([...expected].sort());
  });
});

// T115 (FR-019, FR-014, GW1, GW2): what only the real production build and the deploy config it writes show. The
// preview no-index rule and the header contract for static files live in public/_headers and must reach the asset
// layer unchanged; the Worker runs first for exactly the API, the admin and the image endpoint, and no
// `not_found_handling` lets the asset layer answer a missing address ahead of the Worker.
describe("the production output the deploy reads (T115, FR-019, GW1, GW2)", () => {
  it("dist/client/_headers is public/_headers byte for byte", () => {
    const source = readFileSync(resolve(site.root, "public/_headers"));
    const built = readFileSync(join(site.dist, "_headers"));
    expect(built.equals(source)).toBe(true);
  });

  it("runs the Worker first for exactly /api/*, /_emdash/* and /_image and has no not_found_handling, at the top level and in every env", () => {
    type Assets = { run_worker_first?: unknown; not_found_handling?: unknown };
    const generated = JSON.parse(readFileSync(resolve(site.root, "dist/server/wrangler.json"), "utf-8")) as { assets?: Assets; env?: Record<string, { assets?: Assets }> };
    expect(generated.assets).toBeDefined();
    expect([...(generated.assets!.run_worker_first as string[])].sort()).toEqual(["/_emdash/*", "/_image", "/api/*"]);
    expect(generated.assets).not.toHaveProperty("not_found_handling");
    for (const [name, block] of Object.entries(generated.env ?? {})) {
      if (block.assets === undefined) continue;
      expect([...(block.assets.run_worker_first as string[])].sort(), `env.${name}`).toEqual(["/_emdash/*", "/_image", "/api/*"]);
      expect(block.assets, `env.${name}`).not.toHaveProperty("not_found_handling");
    }
  });
});
