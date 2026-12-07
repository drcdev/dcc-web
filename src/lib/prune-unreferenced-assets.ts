// Removes built assets no built file refers to, from the production build only.
//
// A draft page is left out of the production build, but the content layer still loads and validates
// it, and Astro emits every image a collection entry names, used or not. Without this step a
// draft's pictures would sit in dist/ and be served. Pruning by reference, rather than by file
// name, cannot remove an asset a published page uses, even when a draft has a file of the same
// name (specs/009-portfolio, FR-073).
//
// Scripts, stylesheets and font files are also kept when only the server code names them. The CMS admin
// page is rendered on request, so its entry scripts and stylesheets appear in no built page
// (issue #218: pruning them left the admin unable to load on production). Pictures and clips
// do not get this pass: the server code names every picture a collection entry imports, a
// draft's included, so counting those names would serve draft pictures. A page rendered on
// request that needs an imported picture would need this rule revisited.
//
// Pictures that a page drawn on request needs are the exception, kept by name: the home and About
// pages are rendered by the Worker (slice 8, research R10), and the image endpoint reads the
// original from the assets. They are the pictures those page files name and the pictures in
// src/assets (the portrait and the series art, which components draw). A content collection's
// other pictures, a draft page's among them, are still removed.
// It runs as an Astro integration hook: docs.astro.build/en/reference/integrations-reference/#astrobuilddone
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { isProductionBuild } from "./build-mode.ts";
import { ON_DEMAND_PAGES } from "./on-demand-pages.ts";

const TEXT = new Set([".html", ".css", ".js", ".mjs", ".json", ".xml", ".txt", ".svg", ".webmanifest"]);

function walk(dir: string, into: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, into);
    else into.push(path);
  }
  return into;
}

// The file types a page rendered on request loads by a name only the server code holds. Fonts are here since slice 9:
// no page is prerendered any more, so the font faces' addresses appear only in the server code, and pruning them
// left every page without its font on production.
const CODE = new Set([".js", ".mjs", ".css", ".woff2", ".woff"]);

const textOf = (files: string[]): string =>
  files
    .filter((path) => TEXT.has(extname(path).toLowerCase()))
    .map((path) => readFileSync(path, "utf-8"))
    .join("\n");

const PICTURE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;
const PICTURE_REFERENCE = /\.\/images\/[^\s)"'\]]+\.(?:png|jpe?g|webp|avif|gif|svg)/gi;

/**
 * The file names, without extension, of the pictures a page drawn on request needs: those named in
 * the page files `src/content/pages/<id>.mdx` (front matter and body) and every picture under
 * `src/assets/`. Built files are named `<stem>.<hash>.<ext>`.
 * @param srcDir absolute path of the site's `src` folder
 * @param pageIds ids of the pages drawn on request, such as `index` and `about`
 */
export function onDemandPictureStems(srcDir: string, pageIds: readonly string[]): string[] {
  const stems = new Set<string>();
  const stem = (path: string) => basename(path, extname(path));
  for (const id of pageIds) {
    for (const ext of [".mdx", ".md"]) {
      const file = join(srcDir, "content/pages", `${id}${ext}`);
      if (!existsSync(file)) continue;
      for (const match of readFileSync(file, "utf-8").matchAll(PICTURE_REFERENCE)) stems.add(stem(match[0]));
    }
  }
  const assets = join(srcDir, "assets");
  if (existsSync(assets)) for (const path of walk(assets)) if (PICTURE.test(path)) stems.add(stem(path));
  return [...stems];
}

/**
 * Deletes files under `<dist>/_astro` that nothing refers to. A file is kept when its name
 * appears in a text file of `dist`, or, for a script or stylesheet, in a text file of
 * `serverDir` (the built server code), or when its name starts with one of `keepStems` followed by a
 * dot (`about-feature.` keeps `about-feature.Ab12Cd34.webp` and its resized copies). Returns the
 * deleted paths.
 */
export function pruneUnreferencedAssets(dist: string, serverDir?: string, keepStems: readonly string[] = []): string[] {
  const files = walk(dist);
  const assetsDir = join(dist, "_astro");
  const text = textOf(files);
  const serverText = serverDir && existsSync(serverDir) ? textOf(walk(serverDir)) : "";
  const removed: string[] = [];
  for (const path of files) {
    if (!path.startsWith(`${assetsDir}/`)) continue;
    const name = path.slice(assetsDir.length + 1);
    if (text.includes(name)) continue;
    if (CODE.has(extname(name).toLowerCase()) && serverText.includes(name)) continue;
    if (keepStems.some((stem) => name.startsWith(`${stem}.`))) continue;
    rmSync(path);
    removed.push(path);
  }
  return removed;
}

export function pruneDraftAssets(env: Readonly<Record<string, string | undefined>> = process.env): AstroIntegration {
  let serverDir: string | undefined;
  let keepStems: string[] = [];
  return {
    name: "prune-draft-assets",
    hooks: {
      "astro:config:done": ({ config }) => {
        serverDir = fileURLToPath(config.build.server);
        keepStems = onDemandPictureStems(fileURLToPath(config.srcDir), [...ON_DEMAND_PAGES]);
      },
      "astro:build:done": ({ dir }) => {
        if (isProductionBuild(env)) pruneUnreferencedAssets(fileURLToPath(dir), serverDir, keepStems);
      },
    },
  };
}
