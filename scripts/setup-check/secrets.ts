// The secret/variable manifest (data-model.md "SecretRef"). Names only — no
// value is ever part of this model. It holds the names the kept setup items list
// or read, and the redactor reads it so no value of these names reaches output.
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
      "preview-access",
      "contact-bindings",
      "contact-email",
      "content-database",
      "media-bucket",
      "session-store",
      "admin-access",
    ],
  },
  {
    name: "CLOUDFLARE_ACCOUNT_ID",
    kind: "variable",
    store: "local-env",
    purpose: "Account the check reads",
    permissions: null,
    usedBy: [
      "preview-access",
      "contact-bindings",
      "contact-email",
      "content-database",
      "media-bucket",
      "session-store",
      "admin-access",
    ],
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
    name: "PUBLIC_TURNSTILE_SITE_KEY",
    kind: "variable",
    store: "cloudflare-worker",
    purpose: "Public Turnstile site key, set as a build variable in dcc-web's production and previews Workers Builds settings so the page can render the widget",
    permissions: null,
    usedBy: ["contact-bindings"],
  },
];

export function findSecret(name: string): SecretRef | undefined {
  return secretManifest.find((s) => s.name === name);
}
