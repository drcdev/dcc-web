// The options passed to EmDash in astro.config.mjs, kept here so a test can read them: the
// integration keeps what it was given private (specs/053-emdash-install/contracts/configuration.md
// A3). Imported by astro.config.mjs and by no route (N1).
//
// Everything optional is off, because this site's CMS is one admin, no plugins and no visitor
// features (constitution Principles III, IV and VI):
// - `mcp`, `coEditing`, `registry`: no MCP endpoint, no co-editing, no plugin registry.
// - `toolbar`, `fonts`, `imagePlaceholders`: nothing the CMS adds to a public page. The blurhash
//   placeholders and the admin web fonts would add inline styles and requests that the site's
//   content security policy and font budget do not allow.
// - no `plugins`, `sandboxed` or `sandboxRunner`: no plugin and no sandbox.
// - no `siteUrl`: the origin comes from the `EMDASH_SITE_URL` variable, which a preview sets for itself.
import { access, d1, r2 } from "@emdash-cms/cloudflare";

/** The Access role given to a person Access admits who has no EmDash account yet: Subscriber. */
const DEFAULT_ROLE = 10;

export function emdashOptions(accessTeamDomain: string) {
  return {
    database: d1({ binding: "CONTENT_DB" }),
    storage: r2({ binding: "MEDIA" }),
    // The admin and its API sit behind Cloudflare Access, and EmDash checks the Access token on
    // every admin request. The audience tag is a Worker secret read at run time.
    auth: access({ teamDomain: accessTeamDomain, audienceEnvVar: "CF_ACCESS_AUDIENCE", defaultRole: DEFAULT_ROLE }),
    mcp: false,
    coEditing: false,
    registry: false as const,
    toolbar: false as const,
    fonts: false as const,
    imagePlaceholders: false,
    // English only: the other admin language catalogs add about 9 MB to the Worker upload.
    admin: { locales: ["en"] },
    // The update notice names a release only once it is as old as pnpm's release-age rule allows.
    updateCheck: { minimumReleaseAge: "24h" },
    // Runs around EmDash's whole pipeline, so it can set the header contract on every
    // server-rendered public response and strip what EmDash adds (src/lib/header-middleware.ts).
    middleware: { outer: "./src/lib/header-middleware.ts" },
  };
}
