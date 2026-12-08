// Unit tests for scripts/deploy/preview.ts (specs/007-contact-form/contracts/worker-config.md
// "Deploy scripts"). The pure step builder is tested without spawning anything.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { previewOrigin } from "../../../src/lib/site-origin.ts";
import setupConfig from "../../../setup/config.json" with { type: "json" };
import { stripJsonc } from "../../../scripts/lib/jsonc.ts";
import { previewDeploySteps } from "../../../scripts/deploy/preview.ts";

const origin = (branch: string) => previewOrigin(branch, setupConfig);

const wrangler = JSON.parse(
  stripJsonc(readFileSync(fileURLToPath(new URL("../../../wrangler.jsonc", import.meta.url)), "utf-8")),
);
const dbEntry = (block: { d1_databases: { binding: string; database_name: string }[] }) =>
  block.d1_databases.find((d) => d.binding === "DB")!;
const MIGRATIONS = [
  "d1", "migrations", "apply", "dcc-web-preview", "--remote", "--config", "wrangler.preview-migrations.jsonc",
];

describe("previewDeploySteps", () => {
  it("on a branch, applies preview migrations then runs wrangler preview named for the alias", () => {
    expect(previewDeploySteps({ WORKERS_CI_BRANCH: "002-site-foundation" })).toEqual([
      MIGRATIONS,
      ["preview", "--name", "br-002-site-foundation", "--var", `EMDASH_SITE_URL:${origin("002-site-foundation")}`],
    ]);
  });

  // D1: a preview's origin is its own address, so EmDash's passkey, CSRF and redirect checks use it.
  it("ends with the preview step, passing the preview's own origin as EMDASH_SITE_URL (D1)", () => {
    const steps = previewDeploySteps({ WORKERS_CI_BRANCH: "053-emdash-install" });
    expect(steps.at(-1)).toEqual([
      "preview",
      "--name",
      "br-053-emdash-install",
      "--var",
      `EMDASH_SITE_URL:${origin("053-emdash-install")}`,
    ]);
    // The migrations step is unchanged and targets the site database only: EmDash migrates its own.
    expect(steps.slice(0, -1)).toEqual([MIGRATIONS]);
  });

  it("refuses main, which runs the production deploy command on dcc-web", () => {
    expect(() => previewDeploySteps({ WORKERS_CI_BRANCH: "main" })).toThrow(/main/);
  });

  it("never deploys or uploads versions", () => {
    for (const branch of ["feature-x", "002-site-foundation", "main-fix"]) {
      const steps = previewDeploySteps({ WORKERS_CI_BRANCH: branch });
      for (const step of steps) {
        expect(step[0]).not.toBe("deploy");
        expect(step[0]).not.toBe("versions");
      }
    }
  });

  it("migrates the previews database by name through the migrations config, never by --env (W1)", () => {
    const steps = previewDeploySteps({ WORKERS_CI_BRANCH: "feature-x" });
    const migrate = steps[0]!;
    const name = dbEntry(wrangler.previews).database_name;
    expect(migrate[migrate.indexOf("apply") + 1]).toBe(name);
    expect(name).not.toBe(dbEntry(wrangler).database_name);
    expect(migrate[migrate.indexOf("--config") + 1]).toBe("wrangler.preview-migrations.jsonc");
    expect(steps.flat()).not.toContain("--env");
  });

  it("never names the production database", () => {
    const flat = previewDeploySteps({ WORKERS_CI_BRANCH: "feature-x" }).flat();
    expect(flat).not.toContain(dbEntry(wrangler).database_name);
  });

  it("accepts WRANGLER_CI_OVERRIDE_NAME when it is dcc-web or unset", () => {
    expect(() =>
      previewDeploySteps({ WORKERS_CI_BRANCH: "x", WRANGLER_CI_OVERRIDE_NAME: "dcc-web" }),
    ).not.toThrow();
    expect(() => previewDeploySteps({ WORKERS_CI_BRANCH: "x" })).not.toThrow();
  });

  it("refuses when WRANGLER_CI_OVERRIDE_NAME names another Worker", () => {
    expect(() =>
      previewDeploySteps({ WORKERS_CI_BRANCH: "x", WRANGLER_CI_OVERRIDE_NAME: "other-worker" }),
    ).toThrow(/WRANGLER_CI_OVERRIDE_NAME/);
  });

  it("throws a plain-language error when WORKERS_CI_BRANCH is missing", () => {
    expect(() => previewDeploySteps({})).toThrow(/WORKERS_CI_BRANCH/);
  });

  it("throws a plain-language error when the branch's alias would be null", () => {
    expect(() => previewDeploySteps({ WORKERS_CI_BRANCH: "---" })).toThrow(/alias/i);
  });
});

describe("scripts/deploy/preview.ts run as a child process", () => {
  const scriptPath = fileURLToPath(new URL("../../../scripts/deploy/preview.ts", import.meta.url));

  it("exits non-zero and prints no environment values when misconfigured", () => {
    const secretLikeValue = "should-never-be-printed-zzq9";
    const result = spawnSync(process.execPath, [scriptPath], {
      env: {
        ...process.env,
        WORKERS_CI_BRANCH: "feature-x",
        WRANGLER_CI_OVERRIDE_NAME: secretLikeValue,
      },
      encoding: "utf-8",
    });
    expect(result.status).not.toBe(0);
    expect(`${result.stdout ?? ""}${result.stderr ?? ""}`).not.toContain(secretLikeValue);
  });
});

describe("docs/setup.md {#workers-builds}", () => {
  const setupMdPath = fileURLToPath(new URL("../../../docs/setup.md", import.meta.url));
  const contents = readFileSync(setupMdPath, "utf-8");
  const sectionStart = contents.indexOf("{#workers-builds}");
  const nextSectionStart = contents.indexOf("\n## ", sectionStart);
  const section = contents.slice(sectionStart, nextSectionStart === -1 ? undefined : nextSectionStart);

  it("exists", () => {
    expect(sectionStart).toBeGreaterThan(-1);
  });

  it("names pnpm run deploy:preview as the preview command on dcc-web", () => {
    expect(section).toContain("pnpm run deploy:preview");
    expect(section).toMatch(/preview command[^.]*`pnpm run deploy:preview`/i);
    expect(section).toContain("Worker Previews");
  });

  it("says the build command stays pnpm run build and points to the production deploy command", () => {
    expect(section).toMatch(/build command[^.]*unchanged/i);
    expect(section).toContain("pnpm run deploy:production");
  });

  it("says dcc-web-preview builds are disconnected", () => {
    expect(section).toMatch(/`dcc-web-preview`[^.]*disconnected|disconnect[^.]*`dcc-web-preview`/i);
  });
});
