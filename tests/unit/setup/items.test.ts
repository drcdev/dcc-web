import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setupItems } from "../../../scripts/setup-check/items.ts";
import { secretManifest } from "../../../scripts/setup-check/secrets.ts";

const docsPath = fileURLToPath(new URL("../../../docs/setup.md", import.meta.url));
const docsContents = readFileSync(docsPath, "utf-8");
const docsAnchors = new Set(
  [...docsContents.matchAll(/^##\s+.*\{#([a-z0-9-]+)\}\s*$/gm)].map((m) => m[1]),
);
const secretNames = new Set(secretManifest.map((s) => s.name));

describe("setupItems registry invariants", () => {
  it("has exactly the eight live checks, numbered 1 to 8 in this order", () => {
    expect(setupItems.map((i) => i.id)).toEqual([
      "preview-access",
      "contact-bindings",
      "contact-email",
      "live-hosts",
      "content-database",
      "media-bucket",
      "session-store",
      "admin-access",
    ]);
    expect(setupItems.map((i) => i.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("the three CMS resource items and the admin item need Don and name only manifest secrets", () => {
    for (const id of ["content-database", "media-bucket", "session-store", "admin-access"]) {
      const item = setupItems.find((i) => i.id === id)!;
      expect(item.needsDon).toBe(true);
      expect(item.secrets).toEqual(["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
    }
  });

  it("the token's manifest entry names the read permissions the kept checks need", () => {
    const token = secretManifest.find((s) => s.name === "CLOUDFLARE_API_TOKEN")!;
    for (const p of [
      "Workers R2 Storage Read",
      "Workers KV Storage Read",
      "Access: Apps and Policies Read",
      "Email Routing Addresses Read",
      "Zone Settings Read",
    ]) {
      expect(token.permissions).toContain(p);
    }
    for (const id of ["content-database", "media-bucket", "session-store", "admin-access", "contact-email"]) {
      expect(token.usedBy).toContain(id);
    }
  });

  it("the live hosts item is the one the contract describes", () => {
    const item = setupItems.find((i) => i.id === "live-hosts")!;
    expect(item.needsDon).toBe(true);
    expect(item.principles).toEqual(["IV", "IX"]);
    expect(item.secrets).toEqual([]);
    expect(item.dependsOn).toEqual([]);
    for (const text of [item.purpose, item.where, item.confirmedBy]) expect(text.trim()).not.toBe("");
  });

  it("the contact bindings item's where text restates the region (FR-027a)", () => {
    const where = setupItems.find((i) => i.id === "contact-bindings")!.where;
    expect(where).toContain("wnam");
    expect(where).toContain("Western North America");
  });

  it("the contact email item is the one the contract describes", () => {
    const item = setupItems.find((i) => i.id === "contact-email")!;
    expect(item.needsDon).toBe(true);
    expect(item.principles).toEqual(["IV", "VI", "VIII"]);
    expect(item.where).toContain("drc.dev");
    expect(item.where + item.purpose + item.confirmedBy).not.toMatch(/mail\.doncoleman\.ca|subdomain/i);
  });

  it("the contact bindings item needs only the Turnstile secret and the manifest has no retired contact secrets", () => {
    const item = setupItems.find((i) => i.id === "contact-bindings")!;
    expect(item.secrets).toEqual(["TURNSTILE_SECRET_KEY", "PUBLIC_TURNSTILE_SITE_KEY"]);
    expect(item.where + item.confirmedBy + item.purpose).not.toMatch(/has its cron|three (Worker )?secret/i);
    expect(secretNames.has("CONTACT_READ_TOKEN")).toBe(false);
    expect(secretNames.has("IP_HASH_SALT")).toBe(false);
  });

  it("has unique ids", () => {
    const ids = setupItems.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has unique, ascending order numbers starting at 1", () => {
    const orders = setupItems.map((item) => item.order).sort((a, b) => a - b);
    expect(new Set(orders).size).toBe(orders.length);
    expect(orders).toEqual(Array.from({ length: setupItems.length }, (_, i) => i + 1));
  });

  it.each(setupItems.map((item) => [item.id, item] as const))(
    "%s has non-empty text fields",
    (_id, item) => {
      for (const field of ["title", "purpose", "where", "confirmedBy"] as const) {
        expect(item[field].length, `${item.id}.${field} must not be empty`).toBeGreaterThan(0);
      }
      expect(item.principles.length, `${item.id}.principles must not be empty`).toBeGreaterThan(0);
      expect(item.requirements.length, `${item.id}.requirements must not be empty`).toBeGreaterThan(0);
    },
  );

  it("every secrets entry exists in the manifest", () => {
    for (const item of setupItems) {
      for (const secretName of item.secrets) {
        expect(secretNames.has(secretName), `${item.id} references unknown secret ${secretName}`).toBe(
          true,
        );
      }
    }
  });

  it("every dependsOn entry refers to an earlier item (no forward references, no cycles)", () => {
    const orderById = new Map(setupItems.map((item) => [item.id, item.order]));
    for (const item of setupItems) {
      for (const dep of item.dependsOn) {
        expect(orderById.has(dep), `${item.id} depends on unknown item ${dep}`).toBe(true);
        expect(
          orderById.get(dep)!,
          `${item.id} (order ${item.order}) must depend only on earlier items, not ${dep} (order ${orderById.get(dep)})`,
        ).toBeLessThan(item.order);
      }
    }
  });

  // Until docs/setup.md is retired (W6 of the delete-migration-tooling chore), every item keeps its anchor.
  it("every item has a matching docs/setup.md anchor", () => {
    for (const item of setupItems) {
      expect(docsAnchors.has(item.id), `docs/setup.md is missing an anchor for ${item.id}`).toBe(true);
    }
  });

  it("each item's check is a function", () => {
    for (const item of setupItems) {
      expect(typeof item.check).toBe("function");
    }
  });
});
