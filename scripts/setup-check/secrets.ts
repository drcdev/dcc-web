// The secret/variable manifest (data-model.md "SecretRef"). Names only — no
// value is ever part of this model. Every SetupItem.secrets entry and every
// secret name referenced by a workflow, wrangler.jsonc or .env.example must
// exist here (enforced by tests/unit/setup/drift.test.ts).
import type { SecretRef } from "./types.ts";

export const secretManifest: SecretRef[] = [
  {
    name: "CLOUDFLARE_API_TOKEN",
    kind: "secret",
    store: "local-env",
    purpose: "Read-only token the setup check uses for Cloudflare reads",
    permissions:
      "Cloudflare: Zone Read, DNS Read, Workers Scripts Read, Account Settings Read, D1 Read, Workers Builds Configuration Read, Turnstile Sites Read, Email Routing Addresses Read, Zone Settings Read (drc.dev zone), Workers R2 Storage Read, Workers KV Storage Read, Access: Apps and Policies Read",
    usedBy: [
      "local-credentials",
      "cloudflare-zone",
      "dns-records-parity",
      "cloudflare-worker",
      "preview-access",
      "web-analytics",
      "contact-bindings",
      "contact-email",
      "content-database",
      "media-bucket",
      "session-store",
      "admin-access",
      "admin-sign-in",
    ],
  },
  {
    name: "CLOUDFLARE_ACCOUNT_ID",
    kind: "variable",
    store: "local-env",
    purpose: "Account the check reads",
    permissions: null,
    usedBy: [
      "local-credentials",
      "cloudflare-worker",
      "preview-access",
      "web-analytics",
      "contact-bindings",
      "contact-email",
      "content-database",
      "media-bucket",
      "session-store",
      "admin-access",
      "admin-sign-in",
    ],
  },
  {
    name: "CLOUDFLARE_ZONE_ID",
    kind: "variable",
    store: "local-env",
    purpose: "Zone the check reads",
    permissions: null,
    usedBy: ["local-credentials", "cloudflare-zone", "dns-records-parity"],
  },
  {
    name: "DCC_BOT_GITHUB_CREDENTIAL",
    kind: "secret",
    store: "gh-keyring",
    purpose: "Machine account credential used by agents to open pull requests (named, never stored in the repo)",
    permissions: "GitHub: repository write or maintain, never admin",
    usedBy: ["github-machine-account"],
  },
  {
    name: "TURNSTILE_SECRET_KEY",
    kind: "secret",
    store: "cloudflare-worker",
    purpose: "Turnstile secret key the Worker uses to verify a contact-form submission; set on dcc-web with wrangler secret put and in dcc-web's Previews Base configuration with wrangler preview base-config secret put",
    permissions: null,
    usedBy: ["contact-bindings"],
  },
  {
    name: "EMDASH_ENCRYPTION_KEY",
    kind: "secret",
    store: "cloudflare-worker",
    purpose: "Key EmDash encrypts its stored secrets with; a Worker secret on dcc-web only, set by the guarded setup script (the old preview Worker serves no admin), and in dcc-web's Previews Base configuration with wrangler preview base-config secret put. Never the same value in the two",
    permissions: null,
    usedBy: ["emdash-secrets"],
  },
  {
    name: "CF_ACCESS_AUDIENCE",
    kind: "secret",
    store: "cloudflare-worker",
    purpose: "Audience tag of the Cloudflare Access application in front of the admin, which EmDash checks on every admin request; a Worker secret on dcc-web and, with the preview application's tag, in dcc-web's Previews Base configuration. Never the same value in the two",
    permissions: null,
    usedBy: ["emdash-secrets"],
  },
  {
    name: "EMDASH_SITE_URL",
    kind: "variable",
    store: "cloudflare-worker",
    purpose: "The CMS's public origin, committed in wrangler.jsonc for production and passed to a preview by wrangler preview --var",
    permissions: null,
    usedBy: [],
  },
  {
    name: "PUBLIC_TURNSTILE_SITE_KEY",
    kind: "variable",
    store: "cloudflare-worker",
    purpose: "Public Turnstile site key, set as a build variable on both Workers' Workers Builds so the page can render the widget",
    permissions: null,
    usedBy: ["contact-bindings"],
  },
  {
    name: "CF_ACCESS_CLIENT_ID",
    kind: "secret",
    store: "github-actions",
    purpose: "Access service token the CI crawl sends to read a preview on dcc-web; also stored as a Dependabot secret",
    permissions: null,
    usedBy: ["pipeline-secrets"],
  },
  {
    name: "CF_ACCESS_CLIENT_SECRET",
    kind: "secret",
    store: "github-actions",
    purpose: "Access service token the CI crawl sends to read a preview on dcc-web; also stored as a Dependabot secret",
    permissions: null,
    usedBy: ["pipeline-secrets"],
  },
];

export function findSecret(name: string): SecretRef | undefined {
  return secretManifest.find((s) => s.name === name);
}
