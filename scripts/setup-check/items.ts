// The setup registry (data-model.md "SetupItem"). This is the single
// source of truth the setup check, the `/setup-walkthrough` skill and
// `docs/setup.md` (drift-tested) all derive from. Each item's `check` field is
// wired to its real implementation under `scripts/setup-check/checks/`
// (Phase 3, User Story 1).
import type { ConstitutionPrinciple, ItemPhase, ProviderContext, SetupItem } from "./types.ts";
import { check as checkLocalTools } from "./checks/local-tools.ts";
import { check as checkLocalCredentials } from "./checks/local-credentials.ts";
import { check as checkCloudflareZone } from "./checks/cloudflare-zone.ts";
import { check as checkDnsRecordsParity } from "./checks/dns-records-parity.ts";
import { check as checkCloudflareWorker } from "./checks/cloudflare-worker.ts";
import { check as checkGithubMachineAccount } from "./checks/github-machine-account.ts";
import { check as checkGithubSecretScanning } from "./checks/github-secret-scanning.ts";
import { check as checkWorkersBuilds } from "./checks/workers-builds.ts";
import { check as checkGithubCiWorkflow } from "./checks/github-ci-workflow.ts";
import { check as checkGithubCodeowners } from "./checks/github-codeowners.ts";
import { check as checkGithubMainProtection } from "./checks/github-main-protection.ts";
import { check as checkPipelineSecrets } from "./checks/pipeline-secrets.ts";
import { check as checkPreviewAccess } from "./checks/preview-access.ts";
import { check as checkWebAnalytics } from "./checks/web-analytics.ts";
import { check as checkContactBindings } from "./checks/contact-bindings.ts";
import { check as checkContactEmail } from "./checks/contact-email.ts";
import { check as checkLiveHosts } from "./checks/live-hosts.ts";
import { check as checkMailRecords } from "./checks/mail-records.ts";
import { check as checkContentDatabase } from "./checks/content-database.ts";
import { check as checkMediaBucket } from "./checks/media-bucket.ts";
import { check as checkSessionStore } from "./checks/session-store.ts";
import { check as checkEmdashSecrets } from "./checks/emdash-secrets.ts";
import { check as checkAdminAccess } from "./checks/admin-access.ts";
import { check as checkAdminSignIn } from "./checks/admin-sign-in.ts";

const checksById: Record<string, (ctx: ProviderContext) => ReturnType<SetupItem["check"]>> = {
  "local-tools": checkLocalTools,
  "local-credentials": checkLocalCredentials,
  "cloudflare-zone": checkCloudflareZone,
  "dns-records-parity": checkDnsRecordsParity,
  "cloudflare-worker": checkCloudflareWorker,
  "github-machine-account": checkGithubMachineAccount,
  "github-secret-scanning": checkGithubSecretScanning,
  "workers-builds": checkWorkersBuilds,
  "github-ci-workflow": checkGithubCiWorkflow,
  "github-codeowners": checkGithubCodeowners,
  "github-main-protection": checkGithubMainProtection,
  "pipeline-secrets": checkPipelineSecrets,
  "preview-access": checkPreviewAccess,
  "web-analytics": checkWebAnalytics,
  "contact-bindings": checkContactBindings,
  "contact-email": checkContactEmail,
  "mail-records": checkMailRecords,
  "live-hosts": checkLiveHosts,
  "content-database": checkContentDatabase,
  "media-bucket": checkMediaBucket,
  "session-store": checkSessionStore,
  "emdash-secrets": checkEmdashSecrets,
  "admin-access": checkAdminAccess,
  "admin-sign-in": checkAdminSignIn,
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
    id: "local-tools",
    order: 1,
    title: "Local tools",
    purpose:
      "Everything else in this setup depends on Node 24 and pnpm being installed correctly, and on Don's own GitHub sign-in.",
    where: "On Don's machine: nvm install 24 && nvm use 24, then gh auth login if not already signed in.",
    confirmedBy: "Node >= 24, pnpm version matches packageManager, gh signed in as Don",
    needsDon: true,
    principles: ["II"],
    requirements: ["FR-025"],
    secrets: [],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "local-credentials",
    order: 2,
    title: "Local credentials",
    purpose: "The setup check reads Cloudflare state with a token that only Don holds, never committed.",
    where:
      "Create a read-only Cloudflare API token (Zone Read, DNS Read, Workers Scripts Read, Account Settings Read, D1 Read, Workers Builds Configuration Read, Turnstile Sites Read, Workers R2 Storage Read, Workers KV Storage Read, Access: Apps and Policies Read), then copy .env.example to .env and fill in the values.",
    confirmedBy: ".env has every required name non-empty; Cloudflare token-verify says active",
    needsDon: true,
    principles: ["VII"],
    requirements: ["FR-025"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ZONE_ID"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "cloudflare-zone",
    order: 3,
    title: "Cloudflare zone",
    purpose: "The site's DNS and hosting live in a Cloudflare zone for doncoleman.ca.",
    where: "Cloudflare dashboard -> Add a site -> doncoleman.ca -> choose the Free plan.",
    confirmedBy: "Zone doncoleman.ca exists on the Free plan (id matches CLOUDFLARE_ZONE_ID)",
    needsDon: true,
    principles: ["IX"],
    requirements: ["FR-019"],
    secrets: ["CLOUDFLARE_ZONE_ID"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "dns-records-parity",
    order: 4,
    title: "DNS records parity",
    purpose:
      "Every DNS record the baseline lists (mail, verification, DMARC and CAA records) must exist in the Cloudflare zone with identical values, and the zone must hold nothing else off the apex and www.",
    where:
      "Cloudflare dashboard -> the zone -> DNS: keep each record in setup/dns-baseline.json present as DNS only, except the bare-domain placeholder AAAA 100:: which must be proxied (orange cloud), leaving TTL on Cloudflare's Auto preset (the dashboard has no custom TTL option).",
    confirmedBy:
      "Every record in setup/dns-baseline.json exists in the Cloudflare zone with identical type/name/content/priority and the proxy state the baseline names (DNS only unless it says proxied: true, as the bare-domain placeholder does) (TTL is informational only); an empty baseline keeps the item missing; any record outside the apex and www that is not in the baseline is a problem",
    needsDon: true,
    principles: ["VI", "X"],
    requirements: ["FR-019", "FR-034", "FR-035", "FR-036", "FR-037"],
    secrets: [],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "mail-records",
    order: 5,
    title: "Mail records unchanged",
    purpose: "The domain's mail keeps working: every mail record recorded in the baseline still answers unchanged.",
    where:
      "Cloudflare dashboard -> the zone -> DNS: restore any MX, TXT or DKIM CNAME record the details list, exactly as recorded in setup/dns-baseline.json.",
    confirmedBy:
      "Both public resolvers (1.1.1.1 and 8.8.8.8) return the baseline MX, TXT and DKIM CNAME records for every baseline mail group; pending when only one resolver matches",
    needsDon: false,
    principles: ["VII"],
    requirements: ["FR-016", "SC-004"],
    secrets: [],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "cloudflare-worker",
    order: 6,
    title: "Cloudflare Worker",
    purpose: "The new site is hosted as a Cloudflare Worker serving static assets.",
    where:
      "Cloudflare dashboard -> Workers & Pages -> Create -> Import a repository -> drcdev/dcc-web. Leave workers.dev off for dcc-web; wrangler.jsonc sets it to false and production is served only on the Custom Domain. Preview URLs are on from slice 2, set in wrangler.jsonc, and sit behind \"Previews only\" Access (item 14). The account workers.dev subdomain must be on, because previews use it.",
    confirmedBy: "Worker dcc-web exists and the account workers.dev subdomain is on (used by previews)",
    needsDon: true,
    principles: ["VIII"],
    requirements: ["FR-017"],
    secrets: [],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "github-machine-account",
    order: 7,
    title: "GitHub machine account",
    purpose: "Agents open pull requests as a dedicated machine account, separate from Don's own account.",
    where:
      "Create GitHub account drc-agents, add it as a drcdev/dcc-web collaborator with write permission, sign it into the local gh keyring, then switch back to Don's account.",
    confirmedBy: "drc-agents collaborator permission is write (or maintain), not admin",
    needsDon: true,
    principles: ["III", "VII"],
    requirements: ["FR-013"],
    secrets: ["DCC_BOT_GITHUB_CREDENTIAL"],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "github-secret-scanning",
    order: 8,
    title: "GitHub secret scanning and Dependabot",
    purpose: "GitHub's own secret scanning and push protection are an always-on backstop alongside local secretlint, and Dependabot security updates open fix PRs for vulnerable dependencies.",
    where: "Repository Settings -> Code security -> turn on Secret scanning, Push protection and Dependabot security updates (Dependabot alerts must be on first).",
    confirmedBy: "security_and_analysis.secret_scanning, …secret_scanning_push_protection and …dependabot_security_updates are all enabled",
    needsDon: true,
    principles: ["VII"],
    requirements: ["FR-024"],
    secrets: [],
    dependsOn: [],
    phase: "before-merge",
  },
  {
    id: "workers-builds",
    order: 9,
    title: "Workers Builds",
    purpose: "Confirms Workers Builds is building and deploying this repository once this slice's files are on main.",
    where:
      "Workers & Pages → dcc-web → Settings → Builds: production deploys from main with pnpm run deploy:production, and every other branch gets a preview with Worker Previews, using the preview command pnpm run deploy:preview. The one-time switch to Worker Previews cannot be reversed; the dcc-web-preview Worker is kept with its builds disconnected. This step confirms the pipeline once this slice's pull request has merged.",
    confirmedBy:
      "Latest commit on main has a successful Workers Builds check run; latest open PR head has one with a preview URL",
    needsDon: false,
    principles: ["II"],
    requirements: ["FR-017", "FR-018"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "github-ci-workflow",
    order: 10,
    title: "GitHub CI workflow",
    purpose: "Confirms the automated verify gate is actually running in GitHub Actions, not just locally.",
    where: "Nothing new to do here; ci.yml is part of this slice's pull request.",
    confirmedBy: ".github/workflows/ci.yml exists on main; latest verify run on main succeeded",
    needsDon: false,
    principles: ["II"],
    requirements: ["FR-015", "FR-016"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "github-codeowners",
    order: 11,
    title: "GitHub CODEOWNERS",
    purpose: "Confirms GitHub recognises .github/CODEOWNERS correctly, so every approval that counts is Don's.",
    where: "Nothing new to do here; CODEOWNERS is part of this slice's pull request.",
    confirmedBy: ".github/CODEOWNERS on main has the catch-all line `* @drcdev`; GitHub reports no errors in it",
    needsDon: false,
    principles: ["III"],
    requirements: ["FR-014"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "github-main-protection",
    order: 12,
    title: "GitHub main branch protection",
    purpose: "What actually stops an unreviewed or failing change from reaching main.",
    where: "Import setup/github-ruleset.json as a repository ruleset on main.",
    confirmedBy:
      "Active ruleset on main matches setup/github-ruleset.json: PR required with one approving review, code-owner review, stale approvals dismissed, required check verify, no force-push, no deletion, no bypass actors",
    needsDon: true,
    principles: ["II", "III"],
    requirements: ["FR-013", "FR-014"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "pipeline-secrets",
    order: 13,
    title: "Pipeline secrets",
    purpose: "Confirms the pipeline has exactly the secrets and variables this slice documents, none more, none fewer.",
    where:
      "Add CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET under Settings → Secrets and variables → Actions, and the same two under Dependabot.",
    confirmedBy:
      "GitHub Actions secret and variable names equal the manifest's GitHub entries, and Dependabot secret names equal its GitHub secret entries",
    needsDon: false,
    principles: ["VII"],
    requirements: ["FR-021"],
    secrets: ["CF_ACCESS_CLIENT_ID", "CF_ACCESS_CLIENT_SECRET"],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "preview-access",
    order: 14,
    title: "Preview sign-in",
    purpose:
      "Preview and version addresses of dcc-web on workers.dev answer only to Don and the CI service token, so they are never indexed or read by anyone else.",
    where:
      "Cloudflare dashboard -> Workers & Pages -> dcc-web -> Access -> Protect this Worker behind Access -> Previews only. Public/_headers still sends X-Robots-Tag: noindex on those hosts as a second layer.",
    confirmedBy:
      "An anonymous request to the newest dcc-web version address, and to the open pull request's preview address when there is one, is redirected to a cloudflareaccess.com sign-in page",
    needsDon: false,
    principles: ["X"],
    requirements: ["FR-012"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "web-analytics",
    order: 15,
    title: "Web Analytics",
    purpose: "Gives Don basic, privacy-focused visitor statistics for the site, with no cookies and no personal data.",
    where: "Cloudflare dashboard -> Analytics & Logs -> Web Analytics -> Add a site -> select doncoleman.ca (the dashboard offers the zone, not a hostname) -> Enable (automatic setup).",
    confirmedBy: "Web Analytics site for the doncoleman.ca zone exists with automatic setup on; the served HTML of https://www.doncoleman.ca/ references the Cloudflare beacon",
    needsDon: true,
    principles: ["X"],
    requirements: ["FR-022"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "contact-bindings",
    order: 16,
    title: "Contact bindings present",
    purpose:
      "The contact form needs its Cloudflare pieces in place: the two D1 databases (for the critical thinking questions), the Turnstile widget, the Turnstile secret, the site key build variable and the production deploy that applies migrations.",
    where:
      "Five parts, each described in docs/setup.md: the D1 databases (created in Western North America, wnam), the Turnstile widget, the Turnstile secret on dcc-web and in its Previews Base config, the PUBLIC_TURNSTILE_SITE_KEY build variable, and the deploy commands (pnpm run deploy:production, and pnpm run deploy:preview for previews).",
    confirmedBy:
      "Both databases exist in WNAM and match wrangler.jsonc; the dcc-web contact widget is managed and covers www.doncoleman.ca (the main address) and the preview hostname; the TURNSTILE_SECRET_KEY name exists on dcc-web and in its Previews Base config (names only); PUBLIC_TURNSTILE_SITE_KEY exists in dcc-web's production and previews build variables; dcc-web deploys with pnpm run deploy:production, builds previews with pnpm run deploy:preview, has every migration applied and has no Cron Trigger registered",
    needsDon: true,
    principles: ["VII", "VIII", "IX"],
    requirements: ["FR-012", "FR-017", "FR-018", "FR-023", "FR-024", "FR-027a", "FR-028"],
    secrets: ["TURNSTILE_SECRET_KEY", "PUBLIC_TURNSTILE_SITE_KEY"],
    dependsOn: ["local-credentials", "cloudflare-worker"],
    phase: "after-merge",
  },
  {
    id: "contact-email",
    order: 17,
    title: "Contact email",
    purpose:
      "The contact form emails each message to contact@doncoleman.ca through Cloudflare Email Routing, sending from contact-form@drc.dev. Routing must be on for drc.dev and the destination address verified before the first deploy that carries the email binding. There is no DNS change on doncoleman.ca.",
    where:
      "Cloudflare dashboard -> Email Routing -> Destination addresses: add contact@doncoleman.ca (if it is not there) and open the verification link in that mailbox. Cloudflare dashboard -> drc.dev -> Email -> Email Routing: confirm routing is enabled. Give the read-only token Account -> Email Routing Addresses: Read, and add the drc.dev zone to it with Zone: Read and Zone Settings: Read.",
    confirmedBy:
      "contact@doncoleman.ca is a verified destination address in the account, and the Cloudflare API reports Email Routing enabled and ready on the drc.dev zone.",
    needsDon: true,
    principles: ["VII", "VIII", "IX"],
    requirements: ["FR-016", "FR-016a"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["local-credentials"],
    phase: "before-merge",
  },
  {
    id: "live-hosts",
    order: 18,
    title: "Live hosts",
    purpose:
      "The site's main address is www.doncoleman.ca: www serves the site, and the bare domain and http requests redirect to it permanently.",
    where:
      "Cloudflare dashboard, in one sitting after the pull request merges: the live swap steps in docs/setup.md#live-hosts.",
    confirmedBy:
      "https://www.doncoleman.ca serves / and /writing/?page=2 directly; http://www, https://doncoleman.ca and http://doncoleman.ca redirect there with 301s within the hop limits, keeping the path and query; the old Ghost address /drift/2025/self-contained-development-for-ghost-themes/ reaches its new page on www from both hosts; every HTTPS response from both hosts carries HSTS with includeSubDomains",
    needsDon: true,
    principles: ["VIII", "X"],
    requirements: ["FR-005", "FR-006", "FR-007", "FR-009", "SC-002", "SC-003"],
    secrets: [],
    dependsOn: [],
    phase: "after-merge",
  },
  {
    id: "content-database",
    order: 19,
    title: "Content database",
    purpose:
      "The CMS keeps the site's content in its own D1 database, one for production and one for previews, so a preview can never touch live content. They sit in Western North America (wnam), the same region as the other databases.",
    where:
      "Run the guarded setup script scripts/setup/cms-resources.sh yourself (docs/setup.md#content-database), then copy the two database IDs it reports into wrangler.jsonc (CONTENT_DB at the top level and under previews).",
    confirmedBy:
      "D1 lists dcc-web-content and dcc-web-content-preview in WNAM, their IDs equal CONTENT_DB at the top level and under previews in wrangler.jsonc, and the two differ",
    needsDon: true,
    principles: ["VI", "VIII", "IX"],
    requirements: ["FR-006", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["local-credentials", "cloudflare-worker"],
    phase: "before-merge",
  },
  {
    id: "media-bucket",
    order: 20,
    title: "Media bucket",
    purpose: "Uploaded images and files live in an R2 bucket, one for production and one for previews.",
    where:
      "Created by the same guarded setup script (docs/setup.md#media-bucket). The bucket names are fixed in wrangler.jsonc, so nothing is copied back.",
    confirmedBy: "R2 lists dcc-web-media and dcc-web-media-preview, and they match MEDIA at the top level and under previews in wrangler.jsonc",
    needsDon: true,
    principles: ["VI", "VIII", "IX"],
    requirements: ["FR-006", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["local-credentials"],
    phase: "before-merge",
  },
  {
    id: "session-store",
    order: 21,
    title: "Session store",
    purpose: "The CMS keeps sign-in sessions in a Workers KV namespace, one for production and one for previews.",
    where:
      "Created by the same guarded setup script (docs/setup.md#session-store). Copy the two namespace IDs it reports into wrangler.jsonc (SESSION at the top level and under previews).",
    confirmedBy:
      "KV lists dcc-web-session and dcc-web-session-preview, their IDs equal SESSION at the top level and under previews in wrangler.jsonc, and the two differ",
    needsDon: true,
    principles: ["VII", "VIII"],
    requirements: ["FR-006", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["local-credentials"],
    phase: "before-merge",
  },
  {
    id: "emdash-secrets",
    order: 22,
    title: "CMS secrets",
    purpose:
      "The CMS needs an encryption key and the audience tag of the Access application in front of the admin, each set on dcc-web and, with different values, in its Previews Base config.",
    where:
      "Set by the same guarded setup script, which asks for the two audience tags without showing them (docs/setup.md#emdash-secrets). Never paste a value into the chat.",
    confirmedBy:
      "The names EMDASH_ENCRYPTION_KEY and CF_ACCESS_AUDIENCE exist on dcc-web and in its Previews Base config (names only; the check cannot compare values)",
    needsDon: true,
    principles: ["VII", "VIII"],
    requirements: ["FR-008", "FR-022", "FR-023", "FR-024"],
    secrets: ["EMDASH_ENCRYPTION_KEY", "CF_ACCESS_AUDIENCE"],
    dependsOn: ["cloudflare-worker"],
    phase: "before-merge",
  },
  {
    id: "admin-access",
    order: 23,
    title: "Admin sign-in rules",
    purpose:
      "Cloudflare Access puts a sign-in in front of the admin at www.doncoleman.ca/_emdash, and leaves the media path open so public pages can show images.",
    where:
      "Cloudflare dashboard, Zero Trust, Access controls, Applications: two self-hosted applications, dcc-web admin and dcc-web media (docs/setup.md#admin-access).",
    confirmedBy:
      "Access lists a self-hosted application on www.doncoleman.ca/_emdash with only Allow policies and one on www.doncoleman.ca/_emdash/api/media/file with a Bypass policy that includes Everyone, and an anonymous request for /_emdash/admin is redirected to cloudflareaccess.com (who the Allow policy admits is not read)",
    needsDon: true,
    principles: ["VIII"],
    requirements: ["FR-009", "FR-010", "FR-022", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["preview-access"],
    phase: "before-merge",
  },
  {
    id: "admin-sign-in",
    order: 24,
    title: "Admin set up",
    purpose:
      "After the merge, Don signs in once on production and once on the preview address so EmDash finishes its own setup and creates its one Admin.",
    where:
      "Open /_emdash/admin on www.doncoleman.ca, then on a preview address, and sign in through Access (docs/setup.md#admin-sign-in).",
    confirmedBy:
      "Each content database reports setup complete and exactly one user with the Admin role, and an anonymous request for a media file is not redirected to sign-in (no email address is read)",
    needsDon: true,
    principles: ["III", "VII", "VIII"],
    requirements: ["FR-012", "FR-012b", "FR-023"],
    secrets: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    dependsOn: ["content-database", "emdash-secrets", "admin-access"],
    phase: "after-merge",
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
