// End-to-end unit tests for scripts/content-pull.ts (the `pnpm content:pull` runner).
//
// The runner is Don's: he runs it against production and the shared preview. These tests never reach
// either. Each run executes the real script in a throwaway working directory (with its own
// wrangler.jsonc) and puts a stub `pnpm` first on PATH that records every call and plays a fake
// `wrangler` and `emdash`.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const script = join(repoRoot, "scripts", "content-pull.ts");

const TOKEN = "TOKEN-SENTINEL-0123456789";
const HEADER_SECRET = "ACCESS-SECRET-SENTINEL-abcdef";
const HEADERS = `CF-Access-Client-Id: id-sentinel.access\nCF-Access-Client-Secret: ${HEADER_SECRET}`;
const PREVIEW_URL = "https://alpha-dcc-web.example-sub.workers.dev";

const WRANGLER = `{
  // production
  "name": "dcc-web",
  "vars": { "EMDASH_SITE_URL": "https://www.example.test" },
  "d1_databases": [
    { "binding": "CONTENT_DB", "database_name": "content-prod", "database_id": "11111111-1111-1111-1111-111111111111" }
  ],
  "previews": {
    "d1_databases": [
      { "binding": "CONTENT_DB", "database_name": "content-prev", "database_id": "22222222-2222-2222-2222-222222222222" }
    ]
  }
}
`;

// calls.log: one line per call, "pnpm <args>"; a second line "  env token=<yes|no> headers=<yes|no>"
// records whether the secrets reached the child, never their values.
const PNPM_STUB = `#!/usr/bin/env bash
set -u
d="$STUB_DIR"
echo "pnpm $*" >> "$d/calls.log"
echo "  env token=$([ -n "\${EMDASH_TOKEN:-}" ] && echo yes || echo no) headers=$([ -n "\${EMDASH_HEADERS:-}" ] && echo yes || echo no)" >> "$d/calls.log"
[ "$1" = "exec" ] || { echo "stub pnpm: only exec is stubbed" >&2; exit 90; }
shift
tool="$1"; shift
args="$*"
if [ "$tool" = "emdash" ]; then
  case "$args" in
    "site export"*)
      out=""; prev=""; for a in "$@"; do [ "$prev" = "--output" ] && out="$a"; prev="$a"; done
      mkdir -p "$(dirname "$out")"; echo package > "$out"; echo "exported" ;;
    *"--analyze"*)
      if [ -n "\${STUB_BLOCKED:-}" ]; then
        echo '{"operationId":"op-1","planDigest":"digest-xyz","executable":false,"plan":{"blockers":["target is not empty"]}}'; exit 2
      fi
      if [ -n "\${STUB_ANALYZE_ERROR:-}" ]; then
        echo '{"error":{"code":"TRANSFER_TARGET_NOT_EMPTY","message":"This site already has content."}}'; exit 1
      fi
      echo '{"operationId":"op-1","planDigest":"digest-xyz","executable":true,"plan":{"blockers":[]}}' ;;
    *"--confirm"*)
      if [ -n "\${STUB_CONFIRM_FAIL:-}" ]; then echo "import refused" >&2; exit 1; fi
      echo "imported" ;;
    *) echo "stub emdash: unexpected call: $args" >&2; exit 92 ;;
  esac
  exit 0
fi
[ "$tool" = "wrangler" ] || { echo "stub pnpm: unknown tool $tool" >&2; exit 91; }
case "$args" in
  "d1 time-travel info"*) echo '{"bookmark":"BOOKMARK-1"}' ;;
  "d1 execute"*"DELETE FROM _emdash_relations"*)
    if [ -n "\${STUB_CLEAR_FAIL:-}" ]; then echo "no such table" >&2; exit 1; fi
    echo '[{"results":[],"success":true}]' ;;
  "d1 execute"*"--command"*)
    echo '[{"results":[{"type":"table","name":"things","sql":"CREATE TABLE things (id)"},{"type":"table","name":"sqlite_sequence","sql":"x"}],"success":true}]' ;;
  "d1 execute"*"--file"*)
    f=""; prev=""; for a in "$@"; do [ "$prev" = "--file" ] && f="$a"; prev="$a"; done
    cp "$f" "$d/dropped.sql"; echo "executed" ;;
  *) echo "stub wrangler: unexpected call: $args" >&2; exit 92 ;;
esac
`;

let work: string;
let stubDir: string;
let binDir: string;

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "content-pull-"));
  stubDir = join(work, "stub");
  binDir = join(work, "bin");
  mkdirSync(stubDir);
  mkdirSync(binDir);
  writeFileSync(join(binDir, "pnpm"), PNPM_STUB);
  chmodSync(join(binDir, "pnpm"), 0o755);
  writeFileSync(join(work, "wrangler.jsonc"), WRANGLER);
});

afterEach(() => rmSync(work, { recursive: true, force: true }));

function run(args: string[], opts: { input?: string; env?: Record<string, string> } = {}) {
  const result = spawnSync(process.execPath, [script, ...args], {
    cwd: work,
    input: opts.input ?? "",
    encoding: "utf8",
    env: {
      PATH: `${binDir}:${process.env.PATH}`,
      HOME: work,
      STUB_DIR: stubDir,
      EMDASH_TOKEN: TOKEN,
      EMDASH_HEADERS: HEADERS,
      ...opts.env,
    },
  });
  return { ...result, out: `${result.stdout}${result.stderr}` };
}

function calls(): string[] {
  const file = join(stubDir, "calls.log");
  return existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l.startsWith("pnpm ")) : [];
}

function callsLog(): string {
  const file = join(stubDir, "calls.log");
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

function logFiles(): string[] {
  const dir = join(work, ".cache", "content-pull");
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".log")) : [];
}

function expectNoSecrets(text: string) {
  for (const secret of [TOKEN, HEADER_SECRET, "id-sentinel.access"]) expect(text).not.toContain(secret);
}

describe("refusals before any call", () => {
  it("prints usage and exits non-zero with no arguments", () => {
    const r = run([]);
    expect(r.status).not.toBe(0);
    expect(r.out).toContain("--to is required");
    expect(r.out).toContain("Usage: pnpm content:pull");
    expect(calls()).toEqual([]);
  });

  it("refuses production and the production database as a target", () => {
    for (const to of ["production", "content-prod", "11111111-1111-1111-1111-111111111111"]) {
      const r = run(["--to", to]);
      expect(r.status).not.toBe(0);
      expect(r.out).toContain("--to must be local or preview");
    }
    expect(calls()).toEqual([]);
  });

  it("refuses a preview target without a preview alias URL", () => {
    expect(run(["--to", "preview"]).status).not.toBe(0);
    expect(run(["--to", "preview", "--preview-url", "https://www.example.test"]).status).not.toBe(0);
    expect(calls()).toEqual([]);
  });

  it("prints the help with exit 0 and makes no call", () => {
    const r = run(["--help"]);
    expect(r.status).toBe(0);
    expect(r.out).toContain("wipes whatever is being tested");
    expect(calls()).toEqual([]);
  });
});

describe("--dry-run", () => {
  it("prints the steps, redacts secrets, makes no call and exits 0", () => {
    const r = run(["--to", "preview", "--preview-url", PREVIEW_URL, "--reset", "--dry-run"]);
    expect(r.status).toBe(0);
    expect(r.out).toContain("site export");
    expect(r.out).toContain("time-travel info content-prev");
    expectNoSecrets(r.out);
    expect(calls()).toEqual([]);
    expect(existsSync(join(work, ".cache", "content-pull", "state"))).toBe(false);
  });
});

describe("a local pull", () => {
  it("exports from production, analyzes, then confirms with the digest analyze printed", () => {
    const r = run(["--to", "local"]);
    expect(r.status).toBe(0);
    const c = calls();
    expect(c).toHaveLength(3);
    expect(c[0]).toMatch(/^pnpm exec emdash site export --url https:\/\/www\.example\.test --output \.cache\/content-pull\/\d{8}T\d{6}Z\.emdash$/);
    expect(c[1]).toContain("site import");
    expect(c[1]).toContain("--analyze");
    expect(c[1]).toContain("--url http://localhost:4321");
    expect(c[2]).toContain("--plan digest-xyz --confirm");
    expect(c[2]).not.toContain("<digest>");
  });

  it("sends the token only to the production export, never to the local site", () => {
    run(["--to", "local"]);
    const lines = callsLog().split("\n").filter(Boolean);
    expect(lines[1]).toBe("  env token=yes headers=yes");
    expect(lines[3]).toBe("  env token=no headers=no");
    expect(lines[5]).toBe("  env token=no headers=no");
  });

  it("imports an existing --package instead of exporting", () => {
    mkdirSync(join(work, "pkg"));
    writeFileSync(join(work, "pkg", "x.emdash"), "p");
    const r = run(["--to", "local", "--package", "pkg/x.emdash"]);
    expect(r.status).toBe(0);
    expect(calls().some((l) => l.includes("site export"))).toBe(false);
    expect(calls()[0]).toContain("site import pkg/x.emdash --analyze");
  });

  it("clears the seed's relation definitions before analyze, without any secret", () => {
    mkdirSync(join(work, "seed"));
    writeFileSync(
      join(work, "seed", "seed.json"),
      JSON.stringify({ collections: [{ slug: "alpha" }], relations: [{ slug: "rel_a" }] }),
    );
    const r = run(["--to", "local", "--package", "x.emdash", "--local-url", "http://localhost:4330"]);
    expect(r.status).toBe(0);
    const c = calls();
    expect(c).toHaveLength(3);
    expect(c[0]).toContain("wrangler d1 execute CONTENT_DB --local --command DELETE FROM _emdash_relations WHERE slug IN ('rel_a')");
    expect(c[0]).toContain("--env-file /dev/null");
    expect(c[1]).toContain("--analyze --url http://localhost:4330");
    const lines = callsLog().split("\n").filter(Boolean);
    expect(lines[1]).toBe("  env token=no headers=no");
  });

  it("stops before analyze when the relation clean-up fails", () => {
    mkdirSync(join(work, "seed"));
    writeFileSync(join(work, "seed", "seed.json"), JSON.stringify({ collections: [], relations: [{ slug: "rel_a" }] }));
    const r = run(["--to", "local", "--package", "x.emdash"], { env: { STUB_CLEAR_FAIL: "1" } });
    expect(r.status).not.toBe(0);
    expect(calls().some((l) => l.includes("--analyze"))).toBe(false);
  });

  it("moves .wrangler/state aside on --reset, then stops with the follow-up command", () => {
    mkdirSync(join(work, ".wrangler", "state"), { recursive: true });
    writeFileSync(join(work, ".wrangler", "state", "marker"), "m");
    const r = run(["--to", "local", "--reset"]);
    expect(r.status).toBe(0);
    expect(existsSync(join(work, ".wrangler", "state"))).toBe(false);
    const moved = readdirSync(join(work, ".cache", "content-pull")).find((f) => f.startsWith("state-"));
    expect(moved).toBeTruthy();
    expect(existsSync(join(work, ".cache", "content-pull", moved!, "marker"))).toBe(true);
    expect(r.out).toContain("pnpm content:pull --to local --package");
    expect(calls().some((l) => l.includes("--confirm"))).toBe(false);
  });
});

describe("analyze and confirm", () => {
  it("stops at exit code 2, prints the blockers and the --reset instruction, and never confirms", () => {
    const r = run(["--to", "local"], { env: { STUB_BLOCKED: "1" } });
    expect(r.status).toBe(2);
    expect(r.out).toContain("target is not empty");
    expect(r.out).toContain("--reset");
    expect(calls().some((l) => l.includes("--confirm"))).toBe(false);
  });

  it("prints EmDash's JSON refusal when analyze fails with exit code 1", () => {
    const r = run(["--to", "local"], { env: { STUB_ANALYZE_ERROR: "1" } });
    expect(r.status).toBe(1);
    expect(r.out).toContain("TRANSFER_TARGET_NOT_EMPTY");
    expect(calls().some((l) => l.includes("--confirm"))).toBe(false);
  });

  it("prints the abandon command when the import is refused", () => {
    const r = run(["--to", "local"], { env: { STUB_CONFIRM_FAIL: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toContain("site import abandon op-1 --url http://localhost:4321");
  });
});

describe("a preview reset", () => {
  const args = ["--to", "preview", "--preview-url", PREVIEW_URL, "--reset"];

  it("writes nothing unless the typed confirmation equals the preview database name", () => {
    const r = run(args, { input: "content-prod\n" });
    expect(r.status).not.toBe(0);
    expect(r.out).toContain("content-prev");
    expect(calls()).toEqual([]);
    expect(existsSync(join(stubDir, "dropped.sql"))).toBe(false);
  });

  it("records the bookmark, lists tables, then drops them, all against the preview database", () => {
    const r = run(args, { input: "content-prev\n" });
    expect(r.status).toBe(0);
    const c = calls();
    const at = (needle: string) => c.findIndex((l) => l.includes(needle));
    expect(at("time-travel info content-prev --json")).toBeGreaterThan(-1);
    expect(at("time-travel info")).toBeLessThan(at("--command"));
    expect(at("--command")).toBeLessThan(at("--file"));
    const drop = readFileSync(join(stubDir, "dropped.sql"), "utf8");
    expect(drop.split("\n")[0]).toBe("PRAGMA defer_foreign_keys = on;");
    expect(drop).toContain('DROP TABLE IF EXISTS "things";');
    expect(drop).not.toContain("sqlite_sequence");
    for (const l of c.filter((x) => x.includes("wrangler"))) {
      expect(l).toContain("--env-file /dev/null");
      expect(l).toContain("content-prev");
      expect(l).not.toContain("content-prod");
    }
    expect(r.out).toContain("BOOKMARK-1");
    expect(r.out).toContain("time-travel restore content-prev --bookmark BOOKMARK-1");
    expect(r.out).toContain("--package");
    expect(c.some((l) => l.includes("--confirm"))).toBe(false);
    const log = readFileSync(join(work, ".cache", "content-pull", logFiles()[0]!), "utf8");
    expect(log).toContain("BOOKMARK-1");
  });
});

describe("safety", () => {
  it("never prints or logs the token or Access headers, and never calls a forbidden command", () => {
    const r = run(["--to", "preview", "--preview-url", PREVIEW_URL, "--reset"], { input: "content-prev\n" });
    const r2 = run(["--to", "local"]);
    expectNoSecrets(r.out);
    expectNoSecrets(r2.out);
    expectNoSecrets(callsLog());
    expect(logFiles().length).toBeGreaterThan(0);
    for (const f of logFiles()) expectNoSecrets(readFileSync(join(work, ".cache", "content-pull", f), "utf8"));
    for (const l of calls()) {
      expect(l).not.toMatch(/versions (secret put|deploy)/);
      expect(l).not.toContain("content-prod");
    }
  });
});
