// Every public page is drawn on request (slice 8, research R10; slice 9). The Worker must draw them without
// modules that use `node:fs` or the
// Sätteri Markdown processor, neither of which runs in workerd. Only the real `astro build` shows
// what the bundler pulled in and what the production-only prune step removed, so this is a build
// test (Development Workflow, test placement). One production build (a Workers Builds build of
// `main`) is read three ways: the Worker chunks each route imports, the pictures the server code
// names, and the files `dist` holds.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basename, dirname, extname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import { prepareFixtureSite } from "../../scripts/build-fixture-site.ts";
import { filesUnder } from "../helpers/files.ts";
import { buildSite, type SiteBuildResult } from "./site-build.ts";

let site: SiteBuildResult;
let server: string;

beforeAll(async () => {
  site = await buildSite({ mode: "build", env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" } });
  server = resolve(site.root, "dist/server");
}, 280_000);
afterAll(() => site?.cleanup());

/** The specifiers a built module imports: static `import`/`export ... from` and `import("...")` with a literal. */
function importsOf(file: string): string[] {
  const text = readFileSync(file, "utf-8");
  const staticOnes = [...text.matchAll(/(?:^|[;}\n])\s*(?:import|export)\s*(?:[^'";]*?\s*from\s*)?["']([^"']+)["']/g)].map((m) => m[1]!);
  const dynamicOnes = [...text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]!);
  return [...staticOnes, ...dynamicOnes];
}

/** Every built module a route's entry reaches through its imports, as absolute paths, and the bare specifiers met on the way. */
function reach(entry: string): { files: Set<string>; bare: Set<string> } {
  const files = new Set<string>();
  const bare = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    // The server entry holds the route table, which names every page of the site. A request never
    // loads another route's chunk because of it, so it is the edge of what one route reaches.
    if (/\["src\/pages\//.test(readFileSync(file, "utf-8"))) continue;
    for (const spec of importsOf(file)) {
      if (spec.startsWith(".")) {
        const next = resolve(dirname(file), spec);
        if (existsSync(next)) queue.push(next);
      } else bare.add(spec);
    }
  }
  return { files, bare };
}

/**
 * The built entry module of a route. The server entry lists every route as
 * `["src/pages/index.astro", _page12]` with `var _page12 = () => import("./index_abc.mjs")`.
 */
function routeEntry(name: string): string {
  const chunks = join(server, "chunks");
  for (const file of filesUnder(chunks).filter((path) => path.endsWith(".mjs"))) {
    const text = readFileSync(file, "utf-8");
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const slot = new RegExp(`\\["src/pages/${escaped}\\.astro",\\s*(_page\\d+)\\]`).exec(text)?.[1];
    if (!slot) continue;
    const target = new RegExp(`var ${slot} = \\(\\) => import\\("([^"]+)"\\)`).exec(text)?.[1];
    if (target) return resolve(dirname(file), target);
  }
  throw new Error(`no built entry for src/pages/${name}.astro under dist/server`);
}

describe("home and About on request (R10)", () => {
  it("builds", () => {
    expect(site.ok, site.message).toBe(true);
  });

  // Row (a), the Worker chunks of `index` and `about`, is gone: those two route files were replaced by the catch-all
  // (slice 9), and the `[...slug]` row of "every public page on request" below holds the same check for it.

  it("(b) the pictures the pages draw survive the production-only prune step", () => {
    // What the pages need from the assets: src/assets, which the components draw (the portrait and the series art).
    // The server code names more than these (every collection entry's pictures), and the prune step must go on
    // removing those.
    const wanted = new Set<string>();
    for (const path of filesUnder(join(site.root, "src/assets"))) {
      if (/\.(png|jpe?g|webp|avif|gif)$/i.test(path)) wanted.add(basename(path, extname(path)));
    }
    expect(wanted.size).toBeGreaterThanOrEqual(2);
    const built = readdirSync(join(site.dist, "_astro"));
    expect([...wanted].filter((stem) => !built.some((name) => name.startsWith(`${stem}.`)))).toEqual([]);
  });

  it("(d) the production-only prune step removes no file a page drawn on request can load", () => {
    // Every page the Worker draws loads its stylesheets, scripts, fonts and pictures by names only
    // the server code holds, and no preview or test server runs the prune step, so only this build
    // shows what it removed. Astro writes every file the server code names, so a named file missing
    // from dist is one the prune step removed. Two kinds may go, and only these: an SVG imported as
    // a component (drawn inline as <svg>, its file never requested) and a picture a content entry
    // names (a collection entry's own picture; no page file names one since slice 9). A stylesheet, script, font or any other
    // picture that goes would break a page on production alone.
    // Names in string literals only (the bundler writes double quotes; a doc comment's example in single quotes is no reference).
    const texts = filesUnder(server).filter((path) => /\.(mjs|js|json)$/.test(path)).map((path) => readFileSync(path, "utf-8"));
    const named = new Set(texts.flatMap((text) => [...text.matchAll(/"\/_astro\/([\w./-]+\.\w+)/g)].map((m) => m[1]!)));
    expect(named.size).toBeGreaterThan(20);
    // The declaration the bundler writes for an imported asset, in whichever chunk holds it (the source path
    // is relative to the folder the build ran in, which for this fixture site is under .cache/):
    // `// <source>?astroContentImageFlag` (content pictures only), then `var x = createImageAsset({ "src": "/_astro/<name>"`, or createSvgComponent.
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

  it("(c) dist holds no prerendered home or About page", () => {
    expect(existsSync(join(site.dist, "index.html"))).toBe(false);
    expect(existsSync(join(site.dist, "about/index.html"))).toBe(false);
  });
});

// The Projects page and each project story are drawn on request from EmDash (slice 10, research R12).
describe("Projects page and project stories on request (slice 10, R12)", () => {
  const offending = (specs: Iterable<string>) => [...specs].filter((spec) => /^(node:)?fs(\/|$)/.test(spec) || /satteri/i.test(spec));

  /** The `fs` or Sätteri imports a route reaches, each with the built file that holds it. */
  function offenders(name: string): { spec: string; file: string }[] {
    const found: { spec: string; file: string }[] = [];
    for (const file of reach(routeEntry(name)).files) {
      for (const spec of offending(importsOf(file))) found.push({ spec, file });
    }
    return found;
  }

  // The one allowed import. EmDash's own Portable Text renderer is bundled with postcss (through its HTML
  // sanitizer), and rolldown turns postcss's CommonJS `require("fs")` into `import * as m from "fs"` under the
  // marker below. Post pages draw the same renderer and have run on the Worker since slice 8 (`nodejs_compat`
  // provides `fs`; postcss reads it only for source maps, which the sanitizer never asks for). Anything else,
  // including `node:fs` or the same `fs` imported from a file with no such marker, still fails.
  const isRendererFs = ({ spec, file }: { spec: string; file: string }) =>
    spec === "fs" && /^(?:prose|EntryBody)_.+\.mjs$/.test(basename(file)) && readFileSync(file, "utf-8").includes("// builtin:esm-external-require-fs");

  it("the allowance is narrow: the post page's offenders are exactly the renderer's one `fs`", () => {
    const post = offenders("writing/[slug]");
    expect(post.length).toBeGreaterThan(0);
    expect(post.filter((entry) => !isRendererFs(entry)), "post page offenders other than the renderer's fs").toEqual([]);
    expect([...new Set(post.map((entry) => entry.spec))]).toEqual(["fs"]);
  });

  it("the Projects page imports no node:fs and no Sätteri module", () => {
    expect(reach(routeEntry("projects/index")).files.size).toBeGreaterThan(1);
    expect(offenders("projects/index"), "bare imports reached from projects/index").toEqual([]);
  });

  it("a project story imports no node:fs and no Sätteri module beyond the renderer's one `fs`", () => {
    expect(reach(routeEntry("projects/[slug]")).files.size).toBeGreaterThan(1);
    expect(offenders("projects/[slug]").filter((entry) => !isRendererFs(entry)), "bare imports reached from projects/[slug]").toEqual([]);
  });

  it("dist holds no prerendered Projects page and no prerendered story", () => {
    expect(existsSync(join(site.dist, "projects/index.html"))).toBe(false);
    const stories = existsSync(join(site.dist, "projects"))
      ? readdirSync(join(site.dist, "projects"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
      : [];
    expect(stories, "prerendered project story folders").toEqual([]);
  });
});

// The signed-link page the seeded tests call exists in the fixture build only (FR-015, T061): a page that
// signs a preview link for any draft must never ship to production or to a preview deploy.
describe("the fixture-only preview-link route (FR-015)", () => {
  it("is not in the production build: no route entry and no source page", () => {
    const entry = readFileSync(join(server, "entry.mjs"), "utf-8") + filesUnder(join(server, "chunks")).filter((f) => f.endsWith(".mjs")).map((f) => readFileSync(f, "utf-8")).join("\n");
    expect(entry).not.toMatch(/src\/pages\/preview-link/);
    expect(existsSync(fileURLToPath(new URL("../../src/pages/preview-link.ts", import.meta.url)))).toBe(false);
    // The page that inserts the media record for the seeded unsized picture (issue #244) is fixture-only too.
    expect(entry).not.toMatch(/src\/pages\/media-record/);
    expect(existsSync(fileURLToPath(new URL("../../src/pages/media-record.ts", import.meta.url)))).toBe(false);
    // The empty-listing probe (slice 11, T082) renders the real listing components with no posts, for the browser scan: fixture-only too.
    expect(entry).not.toMatch(/src\/pages\/empty-listing-probe/);
    expect(existsSync(fileURLToPath(new URL("../../src/pages/empty-listing-probe.astro", import.meta.url)))).toBe(false);
  });

  it("is copied into the fixture build", () => {
    const root = mkdtempSync(join(tmpdir(), "preview-link-"));
    try {
      prepareFixtureSite(root);
      expect(existsSync(join(root, "src/pages/preview-link.ts"))).toBe(true);
      expect(existsSync(join(root, "src/pages/media-record.ts"))).toBe(true);
      expect(existsSync(join(root, "src/pages/empty-listing-probe.astro"))).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

// Pages, menus and the shell on request (slice 9, specs/055-pages-from-emdash; research R6, R7, R13; contracts GW3).
// No public page is prerendered any more, so the catch-all, the 404, the 500, the assessment page, the sitemap and
// robots all run in the Worker and must not pull in `node:fs` or Sätteri beyond the one renderer allowance slice
// 10 pinned. Only the real `astro build` shows what the bundler reached and what `dist/client` holds, so this is a
// build test. A route with no built entry fails on the assertion that it has one (it is still prerendered or does
// not exist), not on a thrown error.
describe("every public page on request (slice 9, GW3, R13)", () => {
  /** The built entry of `src/pages/<name>.astro` or `.ts`, or undefined when the route has none in the server bundle. */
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

  // The bundler names the shared renderer chunk after the first entry that imports it: `prose_*` while the post page
  // led, `EntryBody_*` since the catch-all draws bodies (slice 9). The marker line below is what makes it the renderer.
  const isRendererFs = (spec: string, file: string) =>
    spec === "fs" && /^(?:prose|EntryBody)_.+\.mjs$/.test(basename(file)) && readFileSync(file, "utf-8").includes("// builtin:esm-external-require-fs");

  it.each(["[...slug]", "404", "500", "interactive/wayfinder", "sitemap.xml", "robots.txt"])("%s is in the server bundle and reaches no node:fs and no Sätteri module beyond the renderer's one `fs`", (name) => {
    const entry = entryOf(name);
    expect(entry, `src/pages/${name} has a built entry in dist/server`).toBeDefined();
    const found: string[] = [];
    for (const file of reach(entry!).files) {
      for (const spec of importsOf(file)) {
        if ((/^(node:)?fs(\/|$)/.test(spec) || /satteri/i.test(spec)) && !isRendererFs(spec, file)) found.push(`${spec} in ${basename(file)}`);
      }
    }
    expect(found, `fs or Sätteri imports reached from ${name}`).toEqual([]);
  });

  it("GW3: dist/client holds no .html page", () => {
    const html = filesUnder(site.dist).filter((path) => path.endsWith(".html")).map((path) => path.slice(site.dist.length + 1));
    expect(html).toEqual([]);
  });

  // Moved from the removed indexing.test.ts (slice 9, FR-024; spec 034 FR-003, SC-001): the main address is
  // `www`, so no text file of the build, client or server, names the bare domain. The old row scanned the built
  // HTML, sitemap and robots; those are drawn on request now (their addresses are G9 and G11 in
  // tests/e2e/chrome-seeded.spec.ts), so the scan reads what the build still holds.
  it("names no bare-domain address in any text file of the build", () => {
    const binary = /\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|eot|mp4|webm|pdf|wasm)$/i;
    const files = [...filesUnder(site.dist), ...filesUnder(server)].filter((path) => !binary.test(path));
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((path) => readFileSync(path, "utf-8").includes("//doncoleman.ca")).map((path) => basename(path));
    expect(offenders).toEqual([]);
  });

  it("adds no route file under src/pages/_emdash", () => {
    expect(existsSync(fileURLToPath(new URL("../../src/pages/_emdash", import.meta.url)))).toBe(false);
  });

  it("FR-006a: the fixture-only routes are absent from the production build", () => {
    const entry = readFileSync(join(server, "entry.mjs"), "utf-8") + filesUnder(join(server, "chunks")).filter((f) => f.endsWith(".mjs")).map((f) => readFileSync(f, "utf-8")).join("\n");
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

});

// The fixture builds above use a config with no `assets` rules (scripts/build-fixture-site.ts), so what the adapter
// writes from the repository's own wrangler.jsonc needs a build of its own: the real file is written into a second
// temporary site, and the deploy config that build leaves in dist/server is what a deploy reads.
describe("the deploy config the adapter writes from wrangler.jsonc (T115, GW1, GW2)", () => {
  let real: SiteBuildResult;
  beforeAll(async () => {
    // The copied site holds no `worker/` package, so the custom entry is dropped and the adapter's own entry is built;
    // the assets rules and every environment block are the repository's, unchanged.
    const text = readFileSync(fileURLToPath(new URL("../../wrangler.jsonc", import.meta.url)), "utf-8").replace('"main": "./src/worker.ts",', "");
    real = await buildSite({ mode: "build", env: { WORKERS_CI: "1", WORKERS_CI_BRANCH: "main" }, overrides: { "wrangler.jsonc": text } });
  }, 280_000);
  afterAll(() => real?.cleanup());

  it("runs the Worker first for exactly /api/*, /_emdash/* and /_image and has no not_found_handling, at the top level and in every env", () => {
    expect(real.ok, real.message).toBe(true);
    type Assets = { run_worker_first?: unknown; not_found_handling?: unknown };
    const generated = JSON.parse(readFileSync(resolve(real.root, "dist/server/wrangler.json"), "utf-8")) as { assets?: Assets; env?: Record<string, { assets?: Assets }> };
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
