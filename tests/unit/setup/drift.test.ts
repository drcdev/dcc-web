import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { stripJsonc } from "../../../scripts/lib/jsonc.ts";
import { setupItems } from "../../../scripts/setup-check/items.ts";
import { secretManifest } from "../../../scripts/setup-check/secrets.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

function read(path: string): string {
  return readFileSync(`${repoRoot}${path}`, "utf-8");
}

function workflowFiles(): string[] {
  return readdirSync(`${repoRoot}.github/workflows`)
    .filter((f) => f.endsWith(".yml"))
    .map((f) => read(`.github/workflows/${f}`));
}

const docsContents = read("docs/setup.md");
const docsAnchors = [...docsContents.matchAll(/^##\s+.*\{#([a-z0-9-]+)\}\s*$/gm)].map((m) => m[1]!);

describe("registry <-> docs/setup.md one-to-one coverage (FR-023)", () => {
  it("every registry item has exactly one docs section", () => {
    for (const item of setupItems) {
      const count = docsAnchors.filter((id) => id === item.id).length;
      expect(count, `expected exactly one docs/setup.md section for ${item.id}, found ${count}`).toBe(1);
    }
  });

  it("every docs section has a matching registry item (no extra sections)", () => {
    const itemIds = new Set(setupItems.map((i) => i.id));
    for (const anchor of docsAnchors) {
      expect(itemIds.has(anchor), `docs/setup.md#${anchor} has no matching registry item`).toBe(true);
    }
  });
});

describe("secret/variable names <-> manifest drift", () => {
  const manifestNames = new Set(secretManifest.map((s) => s.name));

  it("every secret/variable referenced in .github/workflows/*.yml exists in the manifest (GITHUB_TOKEN exempt)", () => {
    for (const contents of workflowFiles()) {
      const refs = [...contents.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]!);
      for (const name of refs) {
        if (name === "GITHUB_TOKEN") continue;
        expect(manifestNames.has(name), `workflow references unknown secret ${name}`).toBe(true);
      }
    }
  });

  it("every name in wrangler.jsonc's vars (if any) exists in the manifest", () => {
    const config = JSON.parse(stripJsonc(read("wrangler.jsonc"))) as { vars?: Record<string, unknown> };
    for (const name of Object.keys(config.vars ?? {})) {
      expect(manifestNames.has(name), `wrangler.jsonc references unknown var ${name}`).toBe(true);
    }
  });

  it("every name in .env.example exists in the manifest", () => {
    const contents = read(".env.example");
    const names = contents
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith("#"))
      .map((l) => l.replace(/=$/, ""));
    for (const name of names) {
      expect(manifestNames.has(name), `.env.example references unknown name ${name}`).toBe(true);
    }
  });

  it("every local-env manifest entry appears in .env.example", () => {
    const contents = read(".env.example");
    for (const secret of secretManifest.filter((s) => s.store === "local-env")) {
      expect(contents, `.env.example is missing ${secret.name}`).toContain(`${secret.name}=`);
    }
  });

  it("every github-actions manifest entry is referenced by a workflow", () => {
    const workflows = workflowFiles();
    for (const secret of secretManifest.filter((s) => s.store === "github-actions")) {
      expect(
        workflows.some((w) => w.includes(secret.name)),
        `no workflow references github-actions manifest entry ${secret.name}`,
      ).toBe(true);
    }
  });

  it("every gh-keyring manifest entry is named in docs/setup.md and lives in no committed file", () => {
    for (const secret of secretManifest.filter((s) => s.store === "gh-keyring")) {
      expect(docsContents, `docs/setup.md does not name gh-keyring secret ${secret.name}`).toContain(
        secret.name,
      );
      // It must not be committed anywhere as a value-bearing file (.env.example lists names only).
      const envExample = read(".env.example");
      expect(envExample).not.toContain(secret.name);
    }
  });
});

describe("ruleset contexts <-> CI job names", () => {
  it("setup/github-ruleset.json required_status_checks contexts match the ci.yml verify job", () => {
    const ruleset = JSON.parse(read("setup/github-ruleset.json")) as {
      rules: Array<{ type: string; parameters?: { required_status_checks?: Array<{ context: string }> } }>;
    };
    const statusCheckRule = ruleset.rules.find((r) => r.type === "required_status_checks");
    expect(statusCheckRule, "github-ruleset.json must have a required_status_checks rule").toBeDefined();
    const contexts = statusCheckRule!.parameters!.required_status_checks!.map((c) => c.context);

    const ci = read(".github/workflows/ci.yml");
    expect(contexts).toContain("verify");
    expect(ci).toMatch(/^\s{2}verify:/m);
  });
});

describe("committed ruleset is a complete PUT body", () => {
  // A ruleset PUT replaces the whole rules array, so a parameter missing from the file is reset
  // when the file is applied (#149). The file must therefore carry every writable parameter.
  const ruleset = JSON.parse(read("setup/github-ruleset.json")) as {
    rules: Array<{ type: string; parameters?: Record<string, unknown> }>;
  };
  const params = (type: string) => ruleset.rules.find((r) => r.type === type)?.parameters ?? {};

  it("pull_request rule carries every parameter the live ruleset returns", () => {
    expect(Object.keys(params("pull_request")).sort()).toEqual(
      [
        "allowed_merge_methods",
        "dismiss_stale_reviews_on_push",
        "require_code_owner_review",
        "require_extra_approval_for_unattributed_changes",
        "require_last_push_approval",
        "required_approving_review_count",
        "required_review_thread_resolution",
        "required_reviewers",
      ].sort(),
    );
  });

  it("allows merge commits only and keeps the extra approval for unattributed changes", () => {
    const p = params("pull_request");
    expect(p.allowed_merge_methods).toEqual(["merge"]);
    expect(p.require_extra_approval_for_unattributed_changes).toBe(true);
  });

  it("required_status_checks rule sets do_not_enforce_on_create explicitly", () => {
    expect(typeof params("required_status_checks").do_not_enforce_on_create).toBe("boolean");
  });
});

describe("Worker secrets <-> manifest drift", () => {
  const config = JSON.parse(stripJsonc(read("wrangler.jsonc"))) as {
    secrets?: { required?: string[] };
    env?: Record<string, { secrets?: { required?: string[] } }>;
  };

  // S1: the old preview Worker serves no admin, so it needs neither CMS secret (W8, FR-024).
  it("every secrets.required name in both environments is a secret in the manifest, and the preview needs production's minus the CMS secrets", () => {
    const production = config.secrets?.required ?? [];
    const preview = config.env?.preview?.secrets?.required ?? [];
    expect(production.length).toBeGreaterThan(0);
    const cmsOnly = ["EMDASH_ENCRYPTION_KEY", "CF_ACCESS_AUDIENCE"];
    expect([...preview].sort()).toEqual(production.filter((name) => !cmsOnly.includes(name)).sort());
    for (const name of new Set([...production, ...preview])) {
      const entry = secretManifest.find((s) => s.name === name);
      expect(entry, `${name} is required by wrangler.jsonc but missing from the manifest`).toBeDefined();
      expect(entry!.kind, `${name} must be a secret in the manifest`).toBe("secret");
    }
  });
});
