import { describe, expect, it } from "vitest";
import { buildReport, formatHumanReport, formatJsonReport } from "../../../scripts/setup-check/report.ts";
import { ProviderAccessError } from "../../../scripts/setup-check/types.ts";
import type { CheckResult, SetupItem } from "../../../scripts/setup-check/types.ts";
import { expectRedacted } from "./checks/test-helpers.ts";

// FR-026: no setup-check output contains a token, account id, zone id, environment value or message content.
const SECRETS = ["cf-token-0123456789abcdefghij", "acct0123456789abcdef0123456789ab", "zone0123456789abcdef0123456789ab"];

describe("expectRedacted helper (T008)", () => {
  it("passes for a result or error without the secrets", () => {
    expectRedacted({ summary: "Waiting: nothing here" }, SECRETS);
    expectRedacted(new ProviderAccessError("CLOUDFLARE_API_TOKEN is not set in .env."), SECRETS);
  });

  it("fails when a secret appears anywhere in a result, an error message or an error reason", () => {
    expect(() => expectRedacted({ details: [`zone ${SECRETS[2]}`] }, SECRETS)).toThrow();
    expect(() => expectRedacted(new ProviderAccessError(`bad ${SECRETS[0]}`), SECRETS)).toThrow();
    expect(() => expectRedacted(new Error(`bad ${SECRETS[1]}`), SECRETS)).toThrow();
  });
});

describe("report output redaction (T008)", () => {
  const leaky: CheckResult = {
    id: "content-database",
    status: "missing",
    summary: `Not set up yet. ${SECRETS[0]}`,
    details: [`account ${SECRETS[1]}`],
    nextAction: `Create it. ${SECRETS[2]}`,
    step: "Step 5 of 8",
    docs: "docs/setup.md#content-database",
    reason: null,
  };
  const item: SetupItem = {
    id: "content-database",
    order: 5,
    title: "Example item",
    purpose: "p",
    where: "w",
    confirmedBy: "c",
    needsDon: false,
    principles: ["II"],
    secrets: [],
    check: async () => leaky,
  };

  it("redacts known secret values from the human and JSON output", () => {
    const report = buildReport([leaky], [item], { secretValues: SECRETS });
    expectRedacted(formatHumanReport(report), SECRETS);
    expectRedacted(formatJsonReport(report), SECRETS);
    expect(formatHumanReport(report)).toContain("missing");
  });
});
