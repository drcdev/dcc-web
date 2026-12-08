import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const doc = () => readFileSync(root("docs/operations.md"), "utf-8");
const scripts = () =>
  (JSON.parse(readFileSync(root("package.json"), "utf-8")) as { scripts: Record<string, string> })
    .scripts;

function section(text: string, heading: string): string {
  const start = text.indexOf(`\n## ${heading}`);
  expect(start, `"${heading}" section`).toBeGreaterThanOrEqual(0);
  const rest = text.slice(start + 4);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

const headings = [
  "Backups",
  "Restoring",
  "Restore drill record",
  "Copying content between environments",
  "Upgrading EmDash",
  "Changing the content model on production",
];

describe("docs/operations.md structure", () => {
  it("has each required section, in order", () => {
    const text = doc();
    for (const h of headings) expect(text, `"${h}" alone on its line`).toMatch(new RegExp(`^## ${h}$`, "m"));
    const positions = headings.map((h) => text.indexOf(`\n## ${h}`));
    positions.forEach((p, i) => expect(p, `"${headings[i]}" heading`).toBeGreaterThanOrEqual(0));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("explains what a publish purges and when each kind of change shows (FR-002, FR-002b)", () => {
    const text = section(doc(), "After a publish");
    expect(text).toMatch(/`posts` tag/);
    expect(text).toMatch(/entry/i);
    expect(text).toMatch(/5 minutes/);
    expect(text).toMatch(/1 minute/);
    expect(text).toMatch(/6 minutes/);
    expect(text).toMatch(/deploy/i);
  });

  it("names the three tags a publish of Now, a path or a career step purges (slice 11, FR-029)", () => {
    const text = section(doc(), "After a publish");
    for (const tag of ["now", "reading_paths", "career_steps"]) expect(text).toContain(`\`${tag}\``);
  });

  it("names only pnpm scripts that exist", () => {
    const names = [...doc().matchAll(/pnpm (?:run )?([a-z][\w:-]*)/g)].map((m) => m[1]);
    const known = scripts();
    const skip = new Set(["exec", "install", "emdash"]);
    for (const name of names.filter((n) => !skip.has(n))) {
      expect(known, `pnpm script "${name}"`).toHaveProperty(name);
    }
    expect(names).toContain("content:pull");
  });

  it("names only repository paths that exist", () => {
    const paths = [
      ...doc().matchAll(/`((?:scripts|docs|tests|src|seed|\.emdash)\/[\w./-]+[\w/])`/g),
    ].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) expect(existsSync(root(p)), `path ${p}`).toBe(true);
    expect(paths).toContain("scripts/operations/restore-drill.sh");
    expect(paths).toContain("scripts/operations/backup-content.sh");
  });

  it("says a content pull is never scheduled and wipes the preview test in progress", () => {
    const copying = section(doc(), "Copying content between environments");
    expect(copying).toMatch(/never on a schedule/i);
    expect(copying).toMatch(/wipes? (whatever|the test)/i);
    expect(copying).toMatch(/agents never run/i);
  });

  it("keeps the secrets out of the record", () => {
    const text = doc();
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(text).not.toMatch(/\b[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{8}-[0-9a-f]{32}\b/);
  });

  it("records the drill with its date and result", () => {
    const record = section(doc(), "Restore drill record");
    expect(record).toMatch(/2026-12-0[34]/);
    expect(record).toMatch(/pass/i);
    expect(record).toMatch(/SHA-256/);
  });
});
