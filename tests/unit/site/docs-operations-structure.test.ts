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

  it("tells Don how to write, preview and publish a post, and what the move lost (slice 8, FR-030)", () => {
    const text = section(doc(), "Writing and publishing a post");
    expect(text).toMatch(/preview link/i);
    expect(text).toMatch(/1 hour/);
    expect(text).toMatch(/publish/i);
    expect(text).toMatch(/Categories/);
    for (const lost of [/syntax highlighting/i, /copy button/i, /heading anchors|heading ids/i]) {
      expect(text).toMatch(lost);
    }
    for (const reserved of ["all", "drift", "convergence", "topics", "rss.xml"]) {
      expect(text).toContain(`\`${reserved}\``);
    }
    expect(text).toMatch(/freeze/i);
  });

  it("states where the migration reads the post files from, and why (slice 8, FR-023)", () => {
    const text = section(doc(), "Writing and publishing a post");
    expect(text).toMatch(/`main`/);
    expect(text).toMatch(/migrate-posts\.sh/);
    expect(text).toMatch(/commit/i);
    expect(text).toMatch(/first parent/i);
  });

  it("tells Don how to write, publish and move project stories, and how to go back (spec 056, FR-024b)", () => {
    const text = section(doc(), "Writing and publishing a project story");
    expect(text).toMatch(/Project story/);
    expect(text).toMatch(/migrate-projects\.sh/);
    expect(text).toMatch(/project-model\.ts/);
    expect(text).toMatch(/`diagram`/);
    expect(text).toMatch(/Yes, Partly or No/);
    expect(text).toMatch(/alt text/i);
    expect(text).toMatch(/Time Travel/);
    expect(text).toMatch(/first parent/i);
    // Writing conventions carried over from the project guide deleted in slice 10 (FR-029).
    expect(text).toMatch(/level 2/);
    expect(text).toMatch(/conventions, not checks/i);
    expect(text).toMatch(/in bold/);
    expect(text).toMatch(/no caption/i);
    expect(text).toMatch(/caption that says in words/i);
    // A retired project names its replacement (FR-014).
    expect(text).toMatch(/Replaced by/);
    expect(text).toMatch(/replacement name/i);
    // Going back at each stage (FR-024b), including after slice 9.
    expect(text).toMatch(/slice 9/i);
    expect(section(doc(), "After a publish")).toMatch(/`projects` tag/);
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
