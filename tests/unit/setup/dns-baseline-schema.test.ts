// Layer: unit. setup/dns-baseline.json is the must-exist list of the zone's records.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dnsBaselineSchema } from "../../../scripts/setup-check/schemas.ts";

const baselinePath = fileURLToPath(new URL("../../../setup/dns-baseline.json", import.meta.url));

function readBaseline(): unknown {
  return JSON.parse(readFileSync(baselinePath, "utf-8"));
}

describe("setup/dns-baseline.json", () => {
  it("exists and matches the strict { records } schema", () => {
    const result = dnsBaselineSchema.safeParse(readBaseline());
    expect(result.success, result.success ? "" : result.error?.message).toBe(true);
  });
});

describe("dnsBaselineSchema record-level rules", () => {
  const base = {
    type: "A",
    name: "doncoleman.ca",
    content: "192.0.2.1",
    priority: null,
    ttl: 3600,
  };

  it("accepts a record with only type, name, content, priority and ttl", () => {
    expect(dnsBaselineSchema.safeParse({ records: [base] }).success).toBe(true);
  });

  it("rejects a record missing a field", () => {
    const withoutName: Record<string, unknown> = { ...base };
    delete withoutName.name;
    expect(dnsBaselineSchema.safeParse({ records: [withoutName] }).success).toBe(false);
  });

  it("rejects an MX record without a priority", () => {
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, type: "MX", priority: null }] }).success).toBe(false);
  });

  it("rejects a record carrying a decision", () => {
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, decision: "keep" }] }).success).toBe(false);
  });

  it("rejects a record carrying a source or a reason", () => {
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, source: "example" }] }).success).toBe(false);
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, reason: null }] }).success).toBe(false);
  });

  it("rejects a top-level originalNameservers", () => {
    expect(dnsBaselineSchema.safeParse({ originalNameservers: ["ns1.example.net"], records: [base] }).success).toBe(false);
  });
});

describe("setup/dns-baseline.json: must-exist records", () => {
  type Record_ = { type: string; name: string; content: string; priority: number | null };
  const records = (readBaseline() as { records: Record_[] }).records;
  const zone = "doncoleman.ca";
  const apexTxt = records.filter((r) => r.type === "TXT" && r.name === zone);

  it("has the Thundermail MX, at priority 10", () => {
    const mx = records.filter((r) => r.type === "MX" && r.name === zone && r.content === "mail.thundermail.com");
    expect(mx).toHaveLength(1);
    expect(mx[0]?.priority).toBe(10);
  });

  it("has the apex SPF and Google verification TXT records", () => {
    expect(apexTxt.some((r) => r.content.startsWith("v=spf1") && r.content.includes("include:spf.thundermail.com"))).toBe(true);
    expect(apexTxt.some((r) => r.content.startsWith("google-site-verification="))).toBe(true);
  });

  it("has the Thundermail DKIM CNAMEs", () => {
    for (const selector of ["tm1", "tm2", "tm3"]) {
      expect(
        records.some(
          (r) => r.type === "CNAME" && r.name === `${selector}._domainkey.${zone}` && r.content.endsWith(".dkim.thunderhosted.com"),
        ),
      ).toBe(true);
    }
  });

  it("has the Thundermail service SRV records", () => {
    for (const service of ["_caldavs._tcp", "_carddavs._tcp", "_imaps._tcp", "_jmap._tcp", "_submission._tcp"]) {
      expect(
        records.some((r) => r.type === "SRV" && r.name === `${service}.${zone}` && r.content.endsWith(" mail.thundermail.com")),
      ).toBe(true);
    }
  });

  it("has the TLS-RPT TXT record", () => {
    expect(records.some((r) => r.type === "TXT" && r.name === `_smtp._tls.${zone}` && r.content.startsWith("v=TLSRPTv1;"))).toBe(true);
  });

  // The domain serves no MTA-STS policy file, so the zone carries no record that announces one.
  it("lists no MTA-STS record", () => {
    expect(records.filter((r) => r.name === `_mta-sts.${zone}`)).toEqual([]);
  });

  it("has the DMARC and CAA records, so dns-records-parity guards them (#93)", () => {
    expect(records.some((r) => r.type === "TXT" && r.name === `_dmarc.${zone}` && r.content.startsWith("v=DMARC1"))).toBe(true);
    expect(records.some((r) => r.type === "CAA" && r.name === zone && /^\d+ issue "/.test(r.content))).toBe(true);
  });
});

describe("proxied flag and the bare-domain placeholder (spec 034)", () => {
  type Rec = { type: string; name: string; content: string; proxied?: boolean };
  const records = (readBaseline() as { records: Rec[] }).records;
  const base = { type: "A", name: "doncoleman.ca", content: "192.0.2.1", priority: null, ttl: 1 };

  it("accepts an optional boolean proxied and rejects other types", () => {
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, proxied: true }] }).success).toBe(true);
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, proxied: "yes" }] }).success).toBe(false);
  });

  it("still rejects unknown keys", () => {
    expect(dnsBaselineSchema.safeParse({ records: [{ ...base, proxy: true }] }).success).toBe(false);
  });

  it("has the proxied AAAA placeholder on the bare domain", () => {
    const placeholder = records.filter((r) => r.type === "AAAA" && r.name === "doncoleman.ca" && r.content === "100::");
    expect(placeholder).toHaveLength(1);
    expect(placeholder[0]?.proxied).toBe(true);
  });

  it("marks no other record proxied and lists no www record", () => {
    expect(records.filter((r) => "proxied" in r)).toHaveLength(1);
    expect(records.some((r) => r.name === "www.doncoleman.ca" || r.name === "www")).toBe(false);
  });
});
