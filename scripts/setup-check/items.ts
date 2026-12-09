// The setup registry (data-model.md "SetupItem"). This is the single
// source of truth the setup check and
// docs link (`docsLink()`) all derive from. Each item's `check` field is
// wired to its real implementation under `scripts/setup-check/checks/`
// (Phase 3, User Story 1).
import type { ConstitutionPrinciple, ItemPhase, ProviderContext, SetupItem } from "./types.ts";
import { check as checkPreviewAccess } from "./checks/preview-access.ts";
import { check as checkContactBindings } from "./checks/contact-bindings.ts";
import { check as checkContactEmail } from "./checks/contact-email.ts";
import { check as checkLiveHosts } from "./checks/live-hosts.ts";
import { check as checkContentDatabase } from "./checks/content-database.ts";
import { check as checkMediaBucket } from "./checks/media-bucket.ts";
import { check as checkSessionStore } from "./checks/session-store.ts";
import { check as checkAdminAccess } from "./checks/admin-access.ts";

const checksById: Record<string, (ctx: ProviderContext) => ReturnType<SetupItem["check"]>> = {
  "preview-access": checkPreviewAccess,
  "contact-bindings": checkContactBindings,
  "contact-email": checkContactEmail,
  "live-hosts": checkLiveHosts,
  "content-database": checkContentDatabase,
  "media-bucket": checkMediaBucket,
  "session-store": checkSessionStore,
  "admin-access": checkAdminAccess,
};

interface ItemSeed {
  id: string;
  order: number;
  title: string;
  purpose: string;
  where: string;
  confirmedBy: string;
  needsDon: boolean;
  principles: ConstitutionPrinciple[];
  requirements: string[];
  secrets: string[];
  dependsOn: string[];
  phase: ItemPhase;
}

const seeds: ItemSeed[] = [
  {
    id: "preview-access",
    order: 1,
    title: "Preview sign-in",
    purpose:
      "Preview and version addresses of dcc-web on workers.dev answer only to Don and the CI service token, so they are never indexed or read by anyone else.",
    where:
      "Cloudflare dashboard -> Workers & Pages -> dcc-web -> Access -> Protect this Worker behind Access -> Previews only. Public/_headers still sends X-Robots-Tag: noindex on those hosts as a second layer.",
    confirmedBy:
      "An anonymous request to the newest dcc-web version address, and to the open pull request's preview address when there is one, is redirected to a cloudflareaccess.com sign-in page",
    needsDon: false,
    principles: ["VII"],
    requirements: ["FR-012"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "contact-bindings",
    order: 2,
    title: "Contact bindings present",
    purpose:
      "The contact form needs its Cloudflare pieces in place: the two D1 databases (for the critical thinking questions), the Turnstile widget, the Turnstile secret, the site key build variable and the production deploy that applies migrations.",
    where:
      "Five parts, each described in docs/setup.md: the D1 databases (created in Western North America, wnam), the Turnstile widget, the Turnstile secret on dcc-web and in its Previews Base config, the PUBLIC_TURNSTILE_SITE_KEY build variable, and the deploy commands (pnpm run deploy:production, and pnpm run deploy:preview for previews).",
    confirmedBy:
      "Both databases exist in WNAM and match wrangler.jsonc; the dcc-web contact widget is managed and covers www.doncoleman.ca (the main address) and the preview hostname; the TURNSTILE_SECRET_KEY name exists on dcc-web and in its Previews Base config (names only); PUBLIC_TURNSTILE_SITE_KEY exists in dcc-web's production and previews build variables; dcc-web deploys with pnpm run deploy:production, builds previews with pnpm run deploy:preview, has every migration applied and has no Cron Trigger registered",
    needsDon: true,
    principles: ["IV", "VI", "VIII"],
    requirements: ["FR-012", "FR-017", "FR-018", "FR-023", "FR-024", "FR-027a", "FR-028"],
    secrets: ["TURNSTILE_SECRET_KEY", "PUBLIC_TURNSTILE_SITE_KEY"],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "contact-email",
    order: 3,
    title: "Contact email",
    purpose:
      "The contact form emails each message to contact@doncoleman.ca through Cloudflare Email Routing, sending from contact-form@drc.dev. Routing must be on for drc.dev and the destination address verified before the first deploy that carries the email binding. There is no DNS change on doncoleman.ca.",
    where:
      "Cloudflare dashboard -> Email Routing -> Destination addresses: add contact@doncoleman.ca (if it is not there) and open the verification link in that mailbox. Cloudflare dashboard -> drc.dev -> Email -> Email Routing: confirm routing is enabled. Give the read-only token Account -> Email Routing Addresses: Read, and add the drc.dev zone to it with Zone: Read and Zone Settings: Read.",
    confirmedBy:
      "contact@doncoleman.ca is a verified destination address in the account, and the Cloudflare API reports Email Routing enabled and ready on the drc.dev zone.",
    needsDon: true,
    principles: ["IV", "VI", "VIII"],
    requirements: ["FR-016", "FR-016a"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "live-hosts",
    order: 4,
    title: "Live hosts",
    purpose:
      "The site's main address is www.doncoleman.ca: www serves the site, and the bare domain and http requests redirect to it permanently.",
    where:
      "Cloudflare dashboard, in one sitting after the pull request merges: the live swap steps in docs/setup.md#live-hosts.",
    confirmedBy:
      "https://www.doncoleman.ca serves / and /writing/?page=2 directly; http://www, https://doncoleman.ca and http://doncoleman.ca redirect there with 301s within the hop limits, keeping the path and query; the old Ghost address /drift/2025/self-contained-development-for-ghost-themes/ reaches its new page on www from both hosts; every HTTPS response from both hosts carries HSTS with includeSubDomains",
    needsDon: true,
    principles: ["IV", "IX"],
    requirements: ["FR-005", "FR-006", "FR-007", "FR-009", "SC-002", "SC-003"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "content-database",
    order: 5,
    title: "Content database",
    purpose:
      "The CMS keeps the site's content in its own D1 database, one for production and one for previews, so a preview can never touch live content. They sit in Western North America (wnam), the same region as the other databases.",
    where:
      "Run the guarded setup script scripts/setup/cms-resources.sh yourself (docs/setup.md#content-database), then copy the two database IDs it reports into wrangler.jsonc (CONTENT_DB at the top level and under previews).",
    confirmedBy:
      "D1 lists dcc-web-content and dcc-web-content-preview in WNAM, their IDs equal CONTENT_DB at the top level and under previews in wrangler.jsonc, and the two differ",
    needsDon: true,
    principles: ["IV", "V", "VIII"],
    requirements: ["FR-006", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "media-bucket",
    order: 6,
    title: "Media bucket",
    purpose: "Uploaded images and files live in an R2 bucket, one for production and one for previews.",
    where:
      "Created by the same guarded setup script (docs/setup.md#media-bucket). The bucket names are fixed in wrangler.jsonc, so nothing is copied back.",
    confirmedBy: "R2 lists dcc-web-media and dcc-web-media-preview, and they match MEDIA at the top level and under previews in wrangler.jsonc",
    needsDon: true,
    principles: ["IV", "V", "VIII"],
    requirements: ["FR-006", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "session-store",
    order: 7,
    title: "Session store",
    purpose: "The CMS keeps sign-in sessions in a Workers KV namespace, one for production and one for previews.",
    where:
      "Created by the same guarded setup script (docs/setup.md#session-store). Copy the two namespace IDs it reports into wrangler.jsonc (SESSION at the top level and under previews).",
    confirmedBy:
      "KV lists dcc-web-session and dcc-web-session-preview, their IDs equal SESSION at the top level and under previews in wrangler.jsonc, and the two differ",
    needsDon: true,
    principles: ["IV", "VI"],
    requirements: ["FR-006", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "admin-access",
    order: 8,
    title: "Admin sign-in rules",
    purpose:
      "Cloudflare Access puts a sign-in in front of the admin at www.doncoleman.ca/_emdash, and leaves the media path open so public pages can show images.",
    where:
      "Cloudflare dashboard, Zero Trust, Access controls, Applications: two self-hosted applications, dcc-web admin and dcc-web media (docs/setup.md#admin-access).",
    confirmedBy:
      "Access lists a self-hosted application on www.doncoleman.ca/_emdash with only Allow policies and one on www.doncoleman.ca/_emdash/api/media/file with a Bypass policy that includes Everyone, and an anonymous request for /_emdash/admin is redirected to cloudflareaccess.com (who the Allow policy admits is not read)",
    needsDon: true,
    principles: ["VII"],
    requirements: ["FR-009", "FR-010", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["preview-access"],
    phase: "before-merge",
  },
];

export const setupItems: SetupItem[] = seeds.map((seed) => {
  const check = checksById[seed.id];
  if (!check) {
    throw new Error(`No check implementation wired for setup item "${seed.id}"`);
  }
  return { ...seed, check };
});

export function getSetupItem(id: string): SetupItem | undefined {
  return setupItems.find((item) => item.id === id);
}
