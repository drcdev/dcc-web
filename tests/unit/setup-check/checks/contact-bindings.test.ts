// Layer: unit. The folded contact item reads five parts (databases, Turnstile widget, Worker
// secrets, site key build variable, production deploy) through one fake Cloudflare reader.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { check } from "../../../../scripts/setup-check/checks/contact-bindings.ts";
import { ProviderAccessError } from "../../../../scripts/setup-check/types.ts";
import { envFrom } from "./test-helpers.ts";
import {
  MIGRATIONS,
  PLACEHOLDER_IDS,
  PREVIEW_ID,
  PROD_ID,
  buildSettings,
  contactContext,
  wranglerText,
} from "./contact-helpers.ts";

const KEY = "PUBLIC_TURNSTILE_SITE_KEY";
const ALL_SECRETS = ["TURNSTILE_SECRET_KEY"];
const widget = { name: "dcc-web contact", domains: ["www.doncoleman.ca", "doncoleman.ca", "drc-dev.workers.dev"], mode: "managed" };
const databases = [
  { uuid: PROD_ID, name: "dcc-web", runningInRegion: "WNAM" },
  { uuid: PREVIEW_ID, name: "dcc-web-preview", runningInRegion: "WNAM" },
];

/** A reader where every part passes; each test overrides the one call it exercises. */
function cloud(overrides: Record<string, unknown> = {}) {
  return {
    listD1Databases: async () => databases,
    listTurnstileWidgets: async () => [widget],
    getWorkerScript: async (_a: string, name: string) => ({ id: name }),
    listWorkerSecretNames: async () => ALL_SECRETS,
    listPreviewBaseSecretNames: async () => ALL_SECRETS,
    getBuildSettings: async () => buildSettings(),
    listD1AppliedMigrations: async () => MIGRATIONS,
    listWorkerCrons: async () => [],
    ...overrides,
  } as never;
}

async function run(overrides: Record<string, unknown> = {}, opts: { wrangler?: string | null } = {}) {
  return check(contactContext({ cloudflare: cloud(overrides) }, opts));
}

describe("checks/contact-bindings", () => {
  it("is complete when every part is in place", async () => {
    const result = await run();
    expect(result.status).toBe("complete");
    expect(result.id).toBe("contact-bindings");
    expect(result.docs).toBe("docs/setup.md#contact-bindings");
    expect(result.nextAction).toBeNull();
  });

  describe("access", () => {
    it("is could-not-check without an API token", async () => {
      const result = await check(contactContext({ env: envFrom({}) }));
      expect(result.status).toBe("could-not-check");
      expect(result.reason).toMatch(/CLOUDFLARE_API_TOKEN/);
    });

    it("is could-not-check without the account ID", async () => {
      const result = await check(contactContext({ env: envFrom({ CLOUDFLARE_API_TOKEN: "x" }) }));
      expect(result.status).toBe("could-not-check");
      expect(result.reason).toMatch(/CLOUDFLARE_ACCOUNT_ID/);
    });

    it("is could-not-check when wrangler.jsonc cannot be read", async () => {
      const result = await run({}, { wrangler: null });
      expect(result.status).toBe("could-not-check");
    });

    it("is could-not-check on a 403 and names every read permission", async () => {
      const result = await run({
        listD1Databases: async () => {
          throw new ProviderAccessError("Cloudflare token lacks D1: Read read access (403): x");
        },
      });
      expect(result.status).toBe("could-not-check");
      expect(result.reason).toMatch(/D1: Read/);
      for (const permission of [
        "D1: Read",
        "Turnstile Sites: Read",
        "Workers Builds Configuration: Read",
        "Workers Scripts: Read",
      ]) {
        expect(result.nextAction).toContain(permission);
      }
    });

    it("is could-not-check when Cloudflare cannot be read", async () => {
      const result = await run({
        getBuildSettings: async () => {
          throw new ProviderAccessError("Cloudflare had a server error (500): x");
        },
      });
      expect(result.status).toBe("could-not-check");
      expect(result.reason).toMatch(/500/);
    });
  });

  describe("Databases", () => {
    it("is missing when one database does not exist", async () => {
      const result = await run({ listD1Databases: async () => [databases[0]!] });
      expect(result.status).toBe("missing");
      expect(result.summary).toBe("Some contact bindings are not in place.");
      expect(result.details.join("\n")).toMatch(/Databases: .*dcc-web-preview.*not found/);
      expect(result.nextAction).toMatch(/wrangler d1 create/);
      expect(result.nextAction).toContain("docs/setup.md#contact-bindings");
    });

    it("is missing when wrangler.jsonc still holds the placeholder IDs", async () => {
      const result = await run({}, { wrangler: wranglerText(PLACEHOLDER_IDS) });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Databases: .*placeholder/i);
    });

    it("is missing when an ID differs from wrangler.jsonc", async () => {
      const other = databases.map((d) =>
        d.name === "dcc-web" ? { ...d, uuid: "33333333-3333-4333-8333-333333333333" } : d,
      );
      const result = await run({ listD1Databases: async () => other });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/does not match wrangler\.jsonc/);
    });

    it("is missing, never complete, when the region cannot be read", async () => {
      const noRegion = databases.map((d) => ({ uuid: d.uuid, name: d.name }));
      const result = await run({ listD1Databases: async () => noRegion });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/region could not be confirmed/i);
    });

    it("is missing when a database is in another region", async () => {
      const eu = databases.map((d) => ({ ...d, runningInRegion: "WEUR" }));
      const result = await run({ listD1Databases: async () => eu });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/WEUR/);
    });

    it("accepts a lower-case region value", async () => {
      const lower = databases.map((d) => ({ ...d, runningInRegion: "wnam" }));
      const result = await run({ listD1Databases: async () => lower });
      expect(result.status).toBe("complete");
    });

    it("parses the committed wrangler.jsonc and reads its database names", async () => {
      const text = readFileSync(fileURLToPath(new URL("../../../../wrangler.jsonc", import.meta.url)), "utf-8");
      const result = await run({}, { wrangler: text });
      // The fixture IDs differ from the real ones, so the names resolve but the IDs do not match.
      const details = result.details.join("\n");
      expect(result.status).toBe("missing");
      expect(details).toMatch(/does not match wrangler\.jsonc/);
      expect(details).not.toMatch(/not found in the account/);
    });
  });

  describe("Turnstile widget", () => {
    it("is missing, not an early return, when the widget does not exist", async () => {
      const calls: string[] = [];
      const result = await run({
        listTurnstileWidgets: async () => [{ ...widget, name: "other" }],
        listWorkerSecretNames: async () => {
          calls.push("secrets");
          return ALL_SECRETS;
        },
      });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Turnstile widget: .*dcc-web contact/);
      expect(calls).toContain("secrets");
    });

    it("is missing when the widget is not in managed mode", async () => {
      const result = await run({ listTurnstileWidgets: async () => [{ ...widget, mode: "invisible" }] });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/managed/);
    });

    it("is missing when www.doncoleman.ca is not a hostname", async () => {
      const result = await run({
        listTurnstileWidgets: async () => [{ ...widget, domains: ["drc-dev.workers.dev"] }],
      });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toContain("www.doncoleman.ca");
    });

    it("accepts www.doncoleman.ca with or without the bare domain", async () => {
      for (const domains of [["www.doncoleman.ca", "drc-dev.workers.dev"], ["doncoleman.ca", "www.doncoleman.ca", "drc-dev.workers.dev"]]) {
        const result = await run({ listTurnstileWidgets: async () => [{ ...widget, domains }] });
        expect(result.status).toBe("complete");
      }
    });

    it("stays missing, naming www, when the hostnames list only the bare domain", async () => {
      const result = await run({
        listTurnstileWidgets: async () => [{ ...widget, domains: ["doncoleman.ca", "drc-dev.workers.dev"] }],
      });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toContain("www.doncoleman.ca");
    });

    it("is missing when drc-dev.workers.dev is absent and no preview fallback is in use", async () => {
      const result = await run({
        listTurnstileWidgets: async () => [{ ...widget, domains: ["www.doncoleman.ca"] }],
        getBuildSettings: async () => buildSettings({ previewsVariableNames: [] }),
      });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Turnstile widget: .*drc-dev\.workers\.dev/);
      expect(result.nextAction).toMatch(/test keys|fallback/i);
    });

    it("is complete with a note when the workers.dev hostname is refused and the preview fallback is in use", async () => {
      const result = await run({ listTurnstileWidgets: async () => [{ ...widget, domains: ["www.doncoleman.ca"] }] });
      expect(result.status).toBe("complete");
      expect(result.details.join("\n")).toMatch(/fallback/i);
    });
  });

  describe("Worker secrets", () => {
    it("is missing when dcc-web lacks the secret, naming the production Worker", async () => {
      const result = await run({ listWorkerSecretNames: async () => ["OTHER"] });
      expect(result.status).toBe("missing");
      const details = result.details.join("\n");
      expect(details).toMatch(/Worker secrets: dcc-web is missing: TURNSTILE_SECRET_KEY/);
      expect(details).not.toMatch(/Previews Base/);
      expect(result.nextAction).toMatch(/wrangler secret put/);
    });

    it("is missing when the Previews Base config lacks the secret, with the base-config command", async () => {
      const result = await run({ listPreviewBaseSecretNames: async () => ["OTHER"] });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Worker secrets: dcc-web's Previews Base config is missing: TURNSTILE_SECRET_KEY/);
    });

    it("points at wrangler preview base-config secret put when only the preview secret is missing", async () => {
      const result = await run({ listPreviewBaseSecretNames: async () => [] });
      expect(result.nextAction).toMatch(/wrangler preview base-config secret put TURNSTILE_SECRET_KEY --worker-name dcc-web/);
      expect(result.nextAction).not.toMatch(/--env preview|dcc-web-preview/);
    });

    it("says when dcc-web does not exist yet, without stopping the other parts", async () => {
      const result = await run({ getWorkerScript: async () => null });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Worker secrets: dcc-web does not exist/);
    });

    it("never reads or asks about dcc-web-preview", async () => {
      const asked: string[] = [];
      await run({
        getWorkerScript: async (_a: string, name: string) => {
          asked.push(name);
          return { id: name };
        },
      });
      expect(asked).toEqual(["dcc-web"]);
    });

    it("reads names only and never puts a credential in its output", async () => {
      const result = await run();
      expect(JSON.stringify(result)).not.toContain("cf-token-value");
    });
  });

  describe("Site key", () => {
    it("names the variable set missing the key", async () => {
      const result = await run({ getBuildSettings: async () => buildSettings({ previewsVariableNames: ["OTHER"] }) });
      expect(result.status).toBe("missing");
      const details = result.details.join("\n");
      expect(details).toMatch(/Site key: dcc-web's previews build variables have no PUBLIC_TURNSTILE_SITE_KEY/);
      expect(details).not.toMatch(/production build variables/);
      expect(result.nextAction).toContain(KEY);
    });

    it("names the production variable set when that one lacks the key", async () => {
      const result = await run({ getBuildSettings: async () => buildSettings({ productionVariableNames: [] }) });
      expect(result.details.join("\n")).toMatch(/Site key: dcc-web's production build variables have no PUBLIC_TURNSTILE_SITE_KEY/);
    });

    it("is missing when dcc-web has no build configuration at all", async () => {
      const result = await run({ getBuildSettings: async () => null });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Site key: dcc-web has no build configuration/i);
    });
  });

  describe("Production deploy", () => {
    it("reads the migrations of the production database only", async () => {
      let asked = "";
      await run({
        listD1AppliedMigrations: async (_a: string, uuid: string) => {
          asked = uuid;
          return MIGRATIONS;
        },
      });
      expect(asked).toBe(PROD_ID);
    });

    it("is missing when the production deploy command is another command", async () => {
      const result = await run({
        getBuildSettings: async () => buildSettings({ productionDeployCommand: "npx wrangler deploy" }),
      });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*pnpm run deploy:production/);
      expect(result.nextAction).toMatch(/pnpm run deploy:production/);
    });

    it("is missing when previews are not enabled", async () => {
      const result = await run({ getBuildSettings: async () => buildSettings({ previewsEnabled: false }) });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*previews are not enabled/i);
    });

    it("is missing when the preview command is not pnpm run deploy:preview", async () => {
      const result = await run({
        getBuildSettings: async () => buildSettings({ previewsDeployCommand: "npx wrangler versions upload" }),
      });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*preview command is not "pnpm run deploy:preview"/);
      expect(result.nextAction).toMatch(/pnpm run deploy:preview/);
    });

    it("is missing when dcc-web has no build configuration", async () => {
      const result = await run({ getBuildSettings: async () => null });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*no build configuration/);
    });

    it("is missing when migrations are not applied, naming the files", async () => {
      const result = await run({ listD1AppliedMigrations: async () => [] });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*0001_create_messages\.sql/);
      expect(result.nextAction).toMatch(/Retry/);
    });

    it("is missing when a cron is still registered on dcc-web, and does not require one", async () => {
      const result = await run({ listWorkerCrons: async () => ["17 3 * * *"] });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*Cron Trigger.*removed/);
      expect(result.nextAction).toMatch(/Retry/);
      expect((await run({ listWorkerCrons: async () => [] })).status).toBe("complete");
    });

    it("is missing when the production database does not exist", async () => {
      const result = await run({ listD1Databases: async () => [databases[1]!] });
      expect(result.status).toBe("missing");
      expect(result.details.join("\n")).toMatch(/Production deploy: .*dcc-web does not exist/);
    });
  });

  it("reports every failing part in one run, problems before notes", async () => {
    const result = await run({
      listD1Databases: async () => [],
      listTurnstileWidgets: async () => [],
      listD1AppliedMigrations: async () => [],
    });
    expect(result.status).toBe("missing");
    const details = result.details.join("\n");
    for (const part of ["Databases:", "Turnstile widget:", "Production deploy:"]) expect(details).toContain(part);
  });
});
