// tests/unit/setup-check/next-action.test.ts (FR-028, partial): every
// per-item check's `missing` and `could-not-check` next actions must read as
// an instruction Don can act on immediately — starting with an imperative
// verb, never a bare screen path ("Cloudflare dashboard →", "Repository
// Settings →"), never "This slice's…", never "At …". `pending` next actions
// are exempt (they are informational, e.g. "Nothing to do now…").
import { describe, expect, it } from "vitest";
import type { CheckResult } from "../../../scripts/setup-check/types.ts";
import { check as checkPreviewAccess } from "../../../scripts/setup-check/checks/preview-access.ts";
import { fakeProviderContext, envFrom } from "./checks/test-helpers.ts";

// The imperative verbs actually used to open a nextAction string across
// scripts/setup-check/checks/*.ts. A screen path ("Cloudflare dashboard →",
// "Repository Settings →"), an ALL_CAPS env var name, "This slice's…" or
// "At …" never appears in this set, by construction.
const IMPERATIVE_VERBS = new Set([
  "Add",
  "Change",
  "Check",
  "Complete",
  "Confirm",
  "Copy",
  "Create",
  "Decide",
  "Fix",
  "Give",
  "Import",
  "Install",
  "Lower",
  "Open",
  "Push",
  "Remove",
  "Record",
  "Restore",
  "Run",
  "Switch",
  "Turn",
  "Wait",
]);

function firstWord(text: string): string {
  return /^[A-Za-z']+/.exec(text)?.[0] ?? "";
}

function isImperativeNextAction(text: string): boolean {
  return IMPERATIVE_VERBS.has(firstWord(text));
}

function fsJson(map: Record<string, unknown>) {
  return ((path: string) => (path in map ? map[path] : null)) as never;
}

const CONFIG = {
  owner: "drcdev",
  repo: "dcc-web",
  zone: "doncoleman.ca",
  workerName: "dcc-web",
};

interface Scenario {
  name: string;
  missing?: () => Promise<CheckResult>;
  couldNotCheck?: () => Promise<CheckResult>;
}

const scenarios: Scenario[] = [
  {
    name: "preview-access",
    missing: () =>
      checkPreviewAccess(
        fakeProviderContext({
          env: envFrom({ CLOUDFLARE_API_TOKEN: "t", CLOUDFLARE_ACCOUNT_ID: "a" }),
          fs: { readJson: fsJson({ "setup/config.json": { ...CONFIG, workersSubdomain: "drc-dev" } }) },
          cloudflare: { getLatestVersionId: async () => "f4baefbc-0000" },
          github: { api: (async () => []) as never },
          http: { get: async () => ({ status: 200, headers: {}, body: "" }) },
        }),
      ),
  },
];

describe("setup-check next actions are imperative instructions", () => {
  for (const scenario of scenarios) {
    if (scenario.missing) {
      it(`${scenario.name}: missing nextAction starts with an imperative verb`, async () => {
        const result = await scenario.missing!();
        expect(result.status).toBe("missing");
        expect(result.nextAction).toBeTruthy();
        expect(
          isImperativeNextAction(result.nextAction!),
          `"${result.nextAction}" does not start with an imperative verb`,
        ).toBe(true);
      });
    }
    if (scenario.couldNotCheck) {
      it(`${scenario.name}: could-not-check nextAction starts with an imperative verb`, async () => {
        const result = await scenario.couldNotCheck!();
        expect(result.status).toBe("could-not-check");
        expect(result.nextAction).toBeTruthy();
        expect(
          isImperativeNextAction(result.nextAction!),
          `"${result.nextAction}" does not start with an imperative verb`,
        ).toBe(true);
      });
    }
  }
});
