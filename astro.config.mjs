// @ts-check
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, envField, fontProviders } from "astro/config";

import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import mdx from "@astrojs/mdx";
import { satteri } from "@astrojs/markdown-satteri";
import cloudflare from "@astrojs/cloudflare";
import { cacheCloudflare } from "@astrojs/cloudflare/cache";
import react from "@astrojs/react";
import emdash from "emdash/astro";

import { cacheRouteRules } from "./src/config/cache.ts";
import { emdashOptions } from "./src/lib/emdash-options.ts";
import { imageFolderCheck } from "./src/lib/content/images.ts";
import { pruneDraftAssets } from "./src/lib/prune-unreferenced-assets.ts";
import { INTER_UNICODE_RANGE, MONO_FALLBACK_STACK, SYSTEM_FONT_STACK } from "./src/lib/fonts/charset.ts";
import { unlistedPageAddresses } from "./src/lib/content/draft-pages.ts";
import { resolveSiteOrigin } from "./src/lib/site-origin.ts";
import { readingTimePlugin } from "./src/lib/markdown/markdown-reading-time.ts";
import { projectPartsPlugin } from "./src/lib/markdown/project-parts.ts";

// Astro evaluates this file before loading .env files, so the build's own
// address is resolved from process.env (set by Cloudflare Workers Builds) and
// the committed, public setup/config.json — never from import.meta.env
// (docs.astro.build/en/guides/environment-variables/#in-the-astro-config-file;
// specs/002-site-foundation/contracts/site-origin.md).
const setupConfigPath = fileURLToPath(new URL("./setup/config.json", import.meta.url));
const setupConfig = JSON.parse(readFileSync(setupConfigPath, "utf-8"));
const site = resolveSiteOrigin(process.env, setupConfig);

// Pages drawn on request: the home page, About and every page under /writing/. They are listed by
// sitemap-writing.xml, not by the sitemap integration, which also sees routes that are not prerendered.
const drawnOnRequest = (/** @type {string} */ pathname) =>
  pathname === "/" || pathname === "/about/" || pathname.startsWith("/writing/");

// Draft pages are built (notice and noindex) but left out of the sitemap, so the site does not
// point search engines at pages it asks them to skip. The filter gets only a URL, so the draft
// addresses are read here (docs.astro.build/en/guides/integrations-guide/sitemap/#filter).
const draftPages = unlistedPageAddresses(fileURLToPath(new URL("./src/content/pages/", import.meta.url)));

// The writing sitemap is drawn on request, so the sitemap integration cannot list it; its index names
// it instead (docs.astro.build/en/guides/integrations-guide/sitemap/#customsitemaps; specs/054 R6, FR-026).
const writingSitemaps = [new URL("/sitemap-writing.xml", site).href];

// The pre-paint theme script is rendered with is:inline (src/layouts/BaseLayout.astro),
// which Astro's CSP does not hash automatically, so its hash is computed here from
// the exact text that is rendered
// (docs.astro.build/en/reference/configuration-reference/#securitycspscriptdirectivehashes;
// research R8).
const themeInitSource = readFileSync(new URL("./src/scripts/theme-init.js", import.meta.url), "utf-8");
/** @type {`sha256-${string}`} */
const themeInitHash = `sha256-${createHash("sha256").update(themeInitSource).digest("base64")}`;
// The assessment page's pre-paint script (src/components/assessment/SelfAssessment.astro) is rendered the
// same way and hashed the same way.
const assessmentLinkInitSource = readFileSync(new URL("./src/scripts/assessment-link-init.js", import.meta.url), "utf-8");
/** @type {`sha256-${string}`} */
const assessmentLinkInitHash = `sha256-${createHash("sha256").update(assessmentLinkInitSource).digest("base64")}`;

// What the eight faces (four Inter, four JetBrains Mono) share: swap while loading, and the
// subset's unicode-range.
/** @type {{ display: "swap"; unicodeRange: [string, ...string[]] }} */
const subsetFace = { display: "swap", unicodeRange: [INTER_UNICODE_RANGE[0], ...INTER_UNICODE_RANGE.slice(1)] };

// https://astro.build/config
export default defineConfig({
  site,
  trailingSlash: "ignore",
  // Fail the build when two routes make the same URL (configuration reference, prerenderConflictBehavior).
  // The custom route check in the pages route still runs first, so its message names the files.
  prerenderConflictBehavior: "error",
  // Stylesheets are always files, never inlined. Astro puts the hashes of every inlined stylesheet in
  // the build into one list that every page's policy carries, so the CMS admin page's small inline
  // stylesheet would add its hash to every public page. No public page had an inlined stylesheet, so
  // public HTML is unchanged (docs.astro.build/en/reference/configuration-reference/#buildinlinestylesheets;
  // specs/053-emdash-install/spec.md FR-016, contracts/configuration.md A8).
  build: { inlineStylesheets: "never" },

  // Server output with the Cloudflare adapter. The routes that read posts are drawn on request (each
  // exports `prerender = false`); every other page is prerendered (`prerender = true`), so it is built
  // as a static page (Principle V). tests/unit/site/prerender.test.ts holds both lists.
  output: "server",
  // Sessions are on, as the adapter's default: EmDash's admin sessions live in the SESSION KV namespace
  // the adapter binds (docs.astro.build/en/guides/sessions/; docs.astro.build/en/guides/integrations-guide/cloudflare/#sessions).
  adapter: cloudflare({
    // The site's render-time code uses node:fs and the Sätteri processor, which fail in workerd.
    prerenderEnvironment: "node",
    // Images in pages drawn at build time are compiled by Sharp, as before. Images in pages drawn on
    // request (a post's pictures) are resized by the Images binding, which wrangler.jsonc declares as
    // IMAGES (docs.astro.build/en/guides/integrations-guide/cloudflare/#imageservice; specs/054 FR-009).
    imageService: { build: "compile", runtime: "cloudflare-binding" },
    // No local or CI build or preview opens a remote session for the `ai` binding, matching the Worker tests.
    remoteBindings: false,
  }),

  // Pages that show posts are drawn on request and kept in Cloudflare's cache for five minutes; EmDash
  // purges them on every publish (docs.astro.build/en/guides/caching/#adapter-cache-providers;
  // src/config/cache.ts; specs/054-posts-from-emdash research R2).
  cache: { provider: cacheCloudflare() },
  routeRules: cacheRouteRules(),

  // EmDash serves uploaded media from /_emdash/api/media/file/. The image service may resize files
  // from that route on the site's own host and on a preview's address, over https, and from nowhere
  // else (docs.astro.build/en/guides/images/#authorizing-remote-images).
  image: {
    remotePatterns: [
      { protocol: "https", hostname: "www.doncoleman.ca", pathname: "/_emdash/api/media/file/**" },
      { protocol: "https", hostname: "**.drc-dev.workers.dev", pathname: "/_emdash/api/media/file/**" },
    ],
  },

  vite: {
    plugins: [
      tailwindcss(),
      {
        // EmDash's modules import `cloudflare:workers` at the top level, which Node cannot load while
        // the pages are prerendered (`prerenderEnvironment: "node"`). A prerendered page never reads a
        // binding, so the prerender environment gets an empty stand-in; the built Worker gets the real
        // module. Astro's environments: docs.astro.build/en/reference/adapter-reference/ and the Vite
        // Environment API, which `applyToEnvironment` belongs to.
        name: "dcc-web:cloudflare-workers-prerender-stub",
        enforce: "pre",
        applyToEnvironment: (environment) => environment.name === "prerender",
        resolveId: {
          order: "pre",
          filter: { id: /^cloudflare:workers$/ },
          handler: () => fileURLToPath(new URL("./src/lib/prerender/cloudflare-workers-stub.mjs", import.meta.url)),
        },
      },
    ],
  },

  // Sätteri is Astro's default Markdown processor; it is named here only to add the reading-time plugin,
  // which stores `minutesRead` for project stories (docs.astro.build/en/recipes/reading-time/;
  // specs/008-blog/research.md R6), and the project parts plugin (specs/014-project-four-part-story/research.md R2).
  // Posts are drawn from EmDash's built-in renderers, so no Markdown on the site holds a post. Syntax
  // highlighting is off: a code fence in a page or project shows as plain code with no inline style, and the
  // content security policy below needs no 'unsafe-inline' for styles
  // (docs.astro.build/en/reference/configuration-reference/#markdownsyntaxhighlight; specs/054 FR-027).
  markdown: {
    processor: satteri({ mdastPlugins: [readingTimePlugin, projectPartsPlugin] }),
    syntaxHighlight: false,
  },

  // Self-hosted Inter through Astro's Fonts API: four committed subset files, hashed into
  // /_astro/fonts/ at build, preloaded by <Font /> in BaseLayout. The system stack is the fallback
  // and Astro adjusts the last generic entry's metrics so the swap does not shift the layout
  // (docs.astro.build/en/guides/fonts/; specs/018-self-hosted-fonts/research.md R1, R6).
  // JetBrains Mono is the second family, for code: same local provider, four committed subset
  // files, the same unicode-range, Tailwind's mono stack as fallback with optimized fallbacks.
  // It has no preload, so only pages that draw code fetch it
  // (docs.astro.build/en/guides/fonts/; feature 019 research R1, R3).
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Inter",
      cssVariable: "--font-inter",
      fallbacks: [...SYSTEM_FONT_STACK],
      optimizedFallbacks: true,
      options: {
        variants: [
          { weight: 400, style: "normal", src: ["./src/assets/fonts/Inter-Regular.woff2"], ...subsetFace },
          { weight: 400, style: "italic", src: ["./src/assets/fonts/Inter-Italic.woff2"], ...subsetFace },
          { weight: 700, style: "normal", src: ["./src/assets/fonts/Inter-Bold.woff2"], ...subsetFace },
          { weight: 700, style: "italic", src: ["./src/assets/fonts/Inter-BoldItalic.woff2"], ...subsetFace },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "JetBrains Mono",
      cssVariable: "--font-jetbrains-mono",
      fallbacks: [...MONO_FALLBACK_STACK],
      optimizedFallbacks: true,
      options: {
        variants: [
          { weight: 400, style: "normal", src: ["./src/assets/fonts/jetbrains-mono/JetBrainsMono-Regular.woff2"], ...subsetFace },
          { weight: 400, style: "italic", src: ["./src/assets/fonts/jetbrains-mono/JetBrainsMono-Italic.woff2"], ...subsetFace },
          { weight: 700, style: "normal", src: ["./src/assets/fonts/jetbrains-mono/JetBrainsMono-Bold.woff2"], ...subsetFace },
          { weight: 700, style: "italic", src: ["./src/assets/fonts/jetbrains-mono/JetBrainsMono-BoldItalic.woff2"], ...subsetFace },
        ],
      },
    },
  ],

  // Page content security policy, rendered by Astro as a <meta> tag with hashes
  // of every script and style it emits (docs.astro.build/en/reference/configuration-reference/#securitycsp;
  // contracts/http-responses.md; FR-024a, FR-024b). The closed allow-list is
  // the site itself plus the two Cloudflare Web Analytics hosts. Directives a
  // meta tag cannot carry (frame-ancestors) are sent by public/_headers.
  security: {
    csp: {
      scriptDirective: {
        resources: ["'self'", "https://static.cloudflareinsights.com"],
        hashes: [themeInitHash, assessmentLinkInitHash],
      },
      styleDirective: {
        resources: ["'self'"],
      },
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self' https://cloudflareinsights.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
    },
  },

  // The Turnstile site key is public by design. Workers Builds must set it (a
  // missing variable fails the build rather than shipping a test key); every
  // other build defaults to Cloudflare's always-pass test key
  // (docs.astro.build/en/guides/environment-variables/#type-safe-environment-variables;
  // specs/007-contact-form/research.md R6).
  //
  // The two Workers Builds variables that tell production from a preview build,
  // read by src/lib/build-mode.ts to decide whether draft projects are built
  // (specs/008-blog/research.md R3).
  env: {
    schema: {
      WORKERS_CI: envField.string({ context: "server", access: "public", optional: true }),
      WORKERS_CI_BRANCH: envField.string({ context: "server", access: "public", optional: true }),
      PUBLIC_TURNSTILE_SITE_KEY: envField.string({
        context: "client",
        access: "public",
        ...(process.env.WORKERS_CI === "1" ? {} : { default: "1x00000000000000000000AA" }),
      }),
    },
  },

  // The not-found page is not a public page (FR-017c, FR-018; research R9).
  // pruneDraftAssets drops what only a draft project used from the production build.
  integrations: [
    sitemap({
      customSitemaps: writingSitemaps,
      filter: (page) => {
        const { pathname } = new URL(page);
        // The per-post question source files are data for the questions API, not pages (specs/022).
        // EmDash's admin and editing routes under /_emdash/ are never pages to index.
        // The pages drawn on request are left out (slice 8, FR-026, R12); the assessment page is built and stays.
        return (
          !drawnOnRequest(pathname) &&
          !pathname.startsWith("/404") &&
          !pathname.startsWith("/_emdash/") &&
          !pathname.endsWith("/question-source.json") &&
          !draftPages.has(pathname)
        );
      },
    }),
    mdx(),
    // The admin is a React app; EmDash's islands need the renderer
    // (docs.astro.build/en/guides/integrations-guide/react/).
    react(),
    emdash(emdashOptions(setupConfig.accessTeamDomain)),
    // Fails the build for an image outside its entry's folder or one no entry uses (#201).
    imageFolderCheck(),
    pruneDraftAssets(process.env),
  ],
});
