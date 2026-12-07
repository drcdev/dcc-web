// The production build removes built assets that nothing refers to, so a draft's pictures are
// never served (specs/009-portfolio, FR-073). Scripts and stylesheets that only the server code
// names must stay: the CMS admin page is rendered on request, and its entry files are named
// nowhere else (issue #218). The production build in tests/build/drafts.test.ts checks the same
// rule on a real build.
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { onDemandPictureStems, pruneUnreferencedAssets } from "../../../src/lib/prune-unreferenced-assets.ts";

let root: string;
let client: string;
let server: string;

const write = (path: string, text = "x") => {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const kept = (name: string) => existsSync(join(client, "_astro", name));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "prune-"));
  client = join(root, "client");
  server = join(root, "server");
  write(join(client, "index.html"), '<link rel="stylesheet" href="/_astro/pages.aaaa.css"><img src="/_astro/hero.bbbb.webp">');
  write(join(client, "_astro/pages.aaaa.css"));
  write(join(client, "_astro/hero.bbbb.webp"));
  write(join(client, "_astro/admin.cccc.css"));
  write(join(client, "_astro/client.dddd.js"));
  write(join(client, "_astro/draft-only.eeee.png"));
  write(join(client, "_astro/orphan.ffff.js"));
  write(
    join(server, "chunks/entry.mjs"),
    'const styles = ["/_astro/admin.cccc.css"]; const renderer = "/_astro/client.dddd.js"; const image = { src: "/_astro/draft-only.eeee.png" };',
  );
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("pruneUnreferencedAssets", () => {
  it("keeps a script and a stylesheet that only the server code names", () => {
    pruneUnreferencedAssets(client, server);
    expect(kept("admin.cccc.css")).toBe(true);
    expect(kept("client.dddd.js")).toBe(true);
  });

  // Slice 9: no page is prerendered, so a font face's address is named only by the server code.
  it("keeps a font file that only the server code names", () => {
    write(join(client, "_astro/fonts/aabbccdd.woff2"));
    write(join(server, "chunks/fonts.mjs"), 'const face = "/_astro/fonts/aabbccdd.woff2";');
    pruneUnreferencedAssets(client, server);
    expect(kept("fonts/aabbccdd.woff2")).toBe(true);
  });

  it("still removes a picture that only the server code names, so a draft's picture is never served", () => {
    const removed = pruneUnreferencedAssets(client, server);
    expect(kept("draft-only.eeee.png")).toBe(false);
    expect(removed).toContain(join(client, "_astro/draft-only.eeee.png"));
  });

  it("keeps what a built page names and removes a script nothing names", () => {
    pruneUnreferencedAssets(client, server);
    expect(kept("pages.aaaa.css")).toBe(true);
    expect(kept("hero.bbbb.webp")).toBe(true);
    expect(kept("orphan.ffff.js")).toBe(false);
  });

  it("keeps the pictures a page drawn on request needs, found by name, and still removes the others", () => {
    write(join(client, "_astro/about-feature.1111aaaa.webp"));
    write(join(client, "_astro/about-feature.1111aaaa_Z1x2y3.webp"));
    write(join(client, "_astro/about-feature-other.2222bbbb.webp"));
    const removed = pruneUnreferencedAssets(client, server, ["about-feature"]);
    expect(kept("about-feature.1111aaaa.webp")).toBe(true);
    expect(kept("about-feature.1111aaaa_Z1x2y3.webp")).toBe(true);
    expect(kept("about-feature-other.2222bbbb.webp")).toBe(false);
    expect(kept("draft-only.eeee.png")).toBe(false);
    expect(removed).toContain(join(client, "_astro/draft-only.eeee.png"));
  });

  it("works without a server folder, as a build with no server code has none", () => {
    pruneUnreferencedAssets(client, join(root, "missing"));
    expect(kept("pages.aaaa.css")).toBe(true);
    expect(kept("admin.cccc.css")).toBe(false);
  });
});

describe("onDemandPictureStems", () => {
  it("lists the pictures the on-demand page files name and the pictures in src/assets, never a content collection's others", () => {
    const src = join(root, "src");
    write(join(src, "content/pages/about.mdx"), "---\nfeatureImage:\n  src: ./images/about/about-feature.webp\n---\n![alt](./images/about/award.png)\n");
    write(join(src, "content/pages/index.mdx"), "Hello\n");
    write(join(src, "content/pages/other.mdx"), "![alt](./images/other/not-on-demand.png)\n");
    write(join(src, "content/pages/images/p/draft.png"));
    write(join(src, "assets/portrait.jpg"));
    write(join(src, "assets/series/drift.png"));
    write(join(src, "assets/fonts/Inter.woff2"));
    expect(onDemandPictureStems(src, ["index", "about"]).sort()).toEqual(["about-feature", "award", "drift", "portrait"]);
  });
});
