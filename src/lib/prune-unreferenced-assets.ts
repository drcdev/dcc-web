// Removes built assets no built file refers to, from the production build only.
//
// A draft project is left out of the production build (no page, no index entry, no
// sitemap entry), but the content layer still loads and validates it, and Astro
// emits every image and clip a collection entry names, used or not. Without this
// step a draft's pictures and clips would sit in dist/ and be served. Pruning by
// reference, rather than by file name, cannot remove an asset a published page
// uses, even when a draft has a file of the same name (specs/009-portfolio, FR-073).
//
// Scripts and stylesheets are also kept when only the server code names them. The CMS admin
// page is rendered on request, so its entry scripts and stylesheets appear in no built page
// (issue #218: pruning them left the admin unable to load on production). Pictures and clips
// do not get this pass: the server code names every picture a collection entry imports, a
// draft's included, so counting those names would serve draft pictures. A page rendered on
// request that needs an imported picture would need this rule revisited.
// It runs as an Astro integration hook: docs.astro.build/en/reference/integrations-reference/#astrobuilddone
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { isProductionBuild } from "./build-mode.ts";

const TEXT = new Set([".html", ".css", ".js", ".mjs", ".json", ".xml", ".txt", ".svg", ".webmanifest"]);

function walk(dir: string, into: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, into);
    else into.push(path);
  }
  return into;
}

// The file types a page rendered on request loads by a name only the server code holds.
const CODE = new Set([".js", ".mjs", ".css"]);

const textOf = (files: string[]): string =>
  files
    .filter((path) => TEXT.has(extname(path).toLowerCase()))
    .map((path) => readFileSync(path, "utf-8"))
    .join("\n");

/**
 * Deletes files under `<dist>/_astro` that nothing refers to. A file is kept when its name
 * appears in a text file of `dist`, or, for a script or stylesheet, in a text file of
 * `serverDir` (the built server code). Returns the deleted paths.
 */
export function pruneUnreferencedAssets(dist: string, serverDir?: string): string[] {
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
    rmSync(path);
    removed.push(path);
  }
  return removed;
}

export function pruneDraftAssets(env: Readonly<Record<string, string | undefined>> = process.env): AstroIntegration {
  let serverDir: string | undefined;
  return {
    name: "prune-draft-assets",
    hooks: {
      "astro:config:done": ({ config }) => {
        serverDir = fileURLToPath(config.build.server);
      },
      "astro:build:done": ({ dir }) => {
        if (isProductionBuild(env)) pruneUnreferencedAssets(fileURLToPath(dir), serverDir);
      },
    },
  };
}
