// Unit tests for scripts/operations/backup-content.sh (plan W4, content-backups-restore-drill).
//
// The script is Don's: he runs it against his real Cloudflare account. These tests never reach
// that account. Each run copies the script into a throwaway repository and puts stub `pnpm`
// (which plays a tiny fake account and records every call) first on PATH.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const scriptSource = join(repoRoot, "scripts", "operations", "backup-content.sh");
const jsoncSource = join(repoRoot, "scripts", "lib", "jsonc.ts");

const WRANGLER_JSONC = `{
  // top level is production
  "name": "dcc-web",
  "d1_databases": [{ "binding": "CONTENT_DB", "database_name": "dcc-web-content", "database_id": "x" }],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "dcc-web-media" }],
  "previews": {
    "d1_databases": [{ "binding": "CONTENT_DB", "database_name": "dcc-web-content-preview", "database_id": "y" }]
  }
}
`;

// State in $STUB_DIR: r2.txt (bucket names), calls.log. Exports write a recognisable body.
const PNPM_STUB = `#!/usr/bin/env bash
set -u
d="$STUB_DIR"
rec=""; for a in "$@"; do [ -n "$a" ] || a='""'; rec="$rec $a"; done
echo "pnpm$rec" >> "$d/calls.log"
[ "$1" = "exec" ] || { echo "stub pnpm: only exec is stubbed" >&2; exit 90; }
shift
[ "$1" = "wrangler" ] || { echo "stub pnpm: unknown tool $1" >&2; exit 91; }
shift
args="$*"
case " $args " in *" --env-file /dev/null "*|*" --env-file /dev/null") ;; *) echo "stub wrangler: call without --env-file /dev/null: $args" >&2; exit 94;; esac
touch "$d/r2.txt"
if [ -n "\${STUB_FAIL:-}" ]; then case "$args" in "$STUB_FAIL"*) echo "stub failure for: $STUB_FAIL" >&2; exit 7;; esac; fi
case "$args" in
  "whoami --json"*)
    printf '{"loggedIn":true,"authType":"%s","email":"don@example.test","accounts":[{"id":"acc123","name":"Stub Account"}]}\\n' "\${STUB_AUTH_TYPE:-OAuth Token}" ;;
  "d1 time-travel info dcc-web-content --json"*)
    printf '{"created_at":"2026-12-03T10:00:00.000Z","bookmark":"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683"}\\n' ;;
  "d1 execute dcc-web-content --remote --json "*)
    case "$args" in
      *"type = 'table'"*)
        tables='{"name":"_emdash_collections"},{"name":"ec_posts"},{"name":"media"}'
        printf '[{"results":[%s],"success":true}]\\n' "$tables" ;;
      *"'index'"*) printf '[{"results":[{"sql":"CREATE INDEX idx_posts_slug ON ec_posts(slug)"},{"sql":"CREATE TRIGGER t AFTER INSERT ON ec_posts BEGIN SELECT 1; END"}],"success":true}]\\n' ;;
      *) echo "stub wrangler: unexpected execute: $args" >&2; exit 92 ;;
    esac ;;
  "d1 export dcc-web-content "*)
    out=""; for a in "$@"; do case "$a" in --output=*) out="\${a#--output=}";; esac; done
    [ -n "$out" ] || { echo "stub: export without --output=" >&2; exit 95; }
    case "$out" in
      *backup-schema.sql) echo "CREATE TABLE ec_posts (id TEXT);" > "$out" ;;
      *backup-folders.sql) echo "INSERT INTO media_folders VALUES (1);" > "$out" ;;
      *backup-data.sql)
        echo "INSERT INTO ec_posts VALUES ('a');" > "$out"
        echo "INSERT INTO ec_posts VALUES ('b');" >> "$out"
        if [ -n "\${STUB_LONGLINE:-}" ]; then printf "INSERT INTO ec_posts VALUES ('%s');\\n" "$(head -c 100000 /dev/zero | tr '\\0' x)" >> "$out"; fi ;;
      *) echo "stub: unexpected export target $out" >&2; exit 96 ;;
    esac
    echo "exported" ;;
  "r2 bucket list"*)
    echo "Listing buckets..."
    printf 'name:           dcc-web-media\\ncreation_date:  2026-12-02T00:00:00.000Z\\n\\n'
    while read -r name; do [ -n "$name" ] || continue; printf 'name:           %s\\ncreation_date:  2026-12-02T00:00:00.000Z\\n\\n' "$name"; done < "$d/r2.txt" ;;
  "r2 bucket create "*) set -- $args; echo "$4" >> "$d/r2.txt"; echo "created $4" ;;
  "r2 bucket info "*) set -- $args; printf '{"name":"%s","object_count":"13","bucket_size":"5242880"}\\n' "$4" ;;
  *) echo "stub wrangler: unexpected call: $args" >&2; exit 92 ;;
esac
`;

const DIRECT_STUB = `#!/usr/bin/env bash
echo "DIRECT $(basename "$0") $*" >> "$STUB_DIR/calls.log"
exit 93
`;

type Run = { status: number | null; out: string; calls: string[]; wr: string[] };

let sandbox: string;
let repo: string;
let stub: string;
let home: string;

const nodeMajor = process.versions.node.split(".")[0];

function initRepo(): void {
  mkdirSync(join(repo, "scripts", "operations"), { recursive: true });
  mkdirSync(join(repo, "scripts", "lib"), { recursive: true });
  copyFileSync(scriptSource, join(repo, "scripts", "operations", "backup-content.sh"));
  copyFileSync(jsoncSource, join(repo, "scripts", "lib", "jsonc.ts"));
  writeFileSync(join(repo, "package.json"), '{ "name": "dcc-web" }\n');
  writeFileSync(join(repo, ".nvmrc"), `${nodeMajor}\n`);
  writeFileSync(join(repo, "wrangler.jsonc"), WRANGLER_JSONC);
  writeFileSync(join(repo, ".gitignore"), ".cache/\n");
  writeFileSync(join(repo, ".env"), "CLOUDFLARE_API_TOKEN=ENV-FILE-TOKEN-MUST-NOT-APPEAR\n");
  spawnSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  spawnSync("git", ["add", "."], { cwd: repo });
  spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"], { cwd: repo });
}

function run(opts: { input?: string; cwd?: string; env?: Record<string, string>; args?: string[] } = {}): Run {
  const result = spawnSync("bash", [join(repo, "scripts", "operations", "backup-content.sh"), ...(opts.args ?? [])], {
    cwd: opts.cwd ?? repo,
    input: opts.input ?? "yes\n",
    encoding: "utf8",
    timeout: 60_000,
    env: {
      PATH: `${join(sandbox, "bin")}:${process.env.PATH}`,
      HOME: home,
      STUB_DIR: stub,
      ...opts.env,
    },
  });
  const callsFile = join(stub, "calls.log");
  const calls = existsSync(callsFile) ? readFileSync(callsFile, "utf8").split("\n").filter(Boolean) : [];
  const wr = calls.filter((c) => c.startsWith("pnpm exec wrangler ")).map((c) => c.replace("pnpm exec wrangler ", ""));
  return { status: result.status, out: `${result.stdout}${result.stderr}`, calls, wr };
}

const backupRoot = (): string => join(home, "Backups", "dcc-web");
const dumpDirs = (): string[] => (existsSync(backupRoot()) ? readdirSync(backupRoot()) : []);
const exportCalls = (r: Run): string[] => r.wr.filter((c) => c.startsWith("d1 export "));

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "backup-content-test-"));
  repo = join(sandbox, "repo");
  stub = join(sandbox, "stub");
  home = join(sandbox, "home");
  for (const d of [repo, stub, home, join(sandbox, "bin")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(sandbox, "bin", "pnpm"), PNPM_STUB);
  for (const name of ["wrangler", "emdash", "npx"]) writeFileSync(join(sandbox, "bin", name), DIRECT_STUB);
  for (const name of readdirSync(join(sandbox, "bin"))) chmodSync(join(sandbox, "bin", name), 0o755);
  initRepo();
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

describe("backup-content.sh guards", () => {
  it("is executable", () => {
    expect(statSync(scriptSource).mode & 0o111).not.toBe(0);
  });

  it("refuses outside the repository root, before any call", () => {
    const elsewhere = join(sandbox, "elsewhere");
    mkdirSync(elsewhere);
    const r = run({ cwd: elsewhere });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/repository root/i);
    expect(r.calls).toEqual([]);
  });

  it("refuses when the Node major is not the .nvmrc major", () => {
    writeFileSync(join(repo, ".nvmrc"), "99\n");
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/Node/);
    expect(r.calls).toEqual([]);
  });

  it("refuses when Wrangler is signed in with a token, not the dashboard login", () => {
    const r = run({ env: { STUB_AUTH_TYPE: "API Token" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/wrangler login/);
    expect(r.wr.filter((c) => !c.startsWith("whoami"))).toEqual([]);
    expect(dumpDirs()).toEqual([]);
  });

  it("makes no change when the account is not confirmed", () => {
    const r = run({ input: "no\n" });
    expect(r.status).not.toBe(0);
    expect(r.wr.filter((c) => !c.startsWith("whoami"))).toEqual([]);
    expect(dumpDirs()).toEqual([]);
  });

  it("refuses a database name that is not production", () => {
    writeFileSync(join(repo, "wrangler.jsonc"), WRANGLER_JSONC.replace('"database_name": "dcc-web-content",', '"database_name": "dcc-web-content-preview",'));
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/dcc-web-content/);
    expect(r.wr.filter((c) => !c.startsWith("whoami"))).toEqual([]);
  });

  describe("a dump never lands in the working tree", () => {
    it.each([
      ["inside the repository", (): string => join(repo, "dumps")],
      ["at the repository root", (): string => repo],
      ["under .cache (ignored, but still the tree)", (): string => join(repo, ".cache", "x")],
      ["through a symlink into the tree", (): string => {
        mkdirSync(join(repo, "real"), { recursive: true });
        symlinkSync(join(repo, "real"), join(sandbox, "link"));
        return join(sandbox, "link", "sub");
      }],
    ])("refuses BACKUP_DIR %s", (_label, dir) => {
      const r = run({ env: { BACKUP_DIR: dir() } });
      expect(r.status).not.toBe(0);
      expect(r.out).toMatch(/working tree/i);
      expect(r.wr.filter((c) => !c.startsWith("whoami"))).toEqual([]);
      const status = spawnSync("git", ["status", "--porcelain", "--ignored"], { cwd: repo, encoding: "utf8" }).stdout;
      expect(status).not.toMatch(/dumps|backup-|real\/sub/);
    });
  });
});

describe("backup-content.sh run", () => {
  it("writes the four files in the guide's order, into <BACKUP_DIR>/<UTC>/", () => {
    const r = run();
    expect(r.status).toBe(0);
    const dirs = dumpDirs();
    expect(dirs).toHaveLength(1);
    expect(dirs[0]).toMatch(/^\d{8}T\d{6}Z$/);
    const dir = join(backupRoot(), dirs[0]!);
    for (const f of ["backup-schema.sql", "backup-folders.sql", "backup-data.sql", "backup-indexes.sql"]) {
      expect(existsSync(join(dir, f)), f).toBe(true);
    }
    const exports = exportCalls(r);
    expect(exports).toHaveLength(3);
    expect(exports[0]).toMatch(/--no-data .*--output=\S*backup-schema\.sql/s);
    expect(exports[0]).toMatch(/--table=media_folders/);
    expect(exports[0]).toMatch(/--table=ec_posts/);
    expect(exports[1]).toMatch(/--no-schema .*--output=\S*backup-folders\.sql/s);
    expect(exports[1]).toMatch(/--table=media_folders/);
    expect(exports[2]).toMatch(/--no-schema .*--output=\S*backup-data\.sql/s);
    expect(exports[2]).not.toMatch(/--table=media_folders/);
    for (const e of exports) {
      expect(e).toMatch(/^d1 export dcc-web-content --remote /);
    }
    const idx = readFileSync(join(dir, "backup-indexes.sql"), "utf8");
    expect(idx).toContain("CREATE INDEX idx_posts_slug ON ec_posts(slug);");
    expect(idx).toContain("END;");
    const order = r.wr.filter((c) => /backup-(schema|folders|data)|'index'/.test(c));
    expect(order.map((c) => (c.match(/backup-(schema|folders|data)/)?.[1] ?? "indexes"))).toEqual(["schema", "folders", "data", "indexes"]);
  });

  it("excludes search, sqlite and _cf tables and media_folders from the table query", () => {
    const r = run();
    const q = r.wr.find((c) => c.includes("type = 'table'"))!;
    expect(q).toMatch(/_emdash_fts_\*/);
    expect(q).toMatch(/sqlite_\*/);
    expect(q).toMatch(/_cf_\*/);
    expect(q).toMatch(/media_folders/);
    const i = r.wr.find((c) => c.includes("'index'"))!;
    expect(i).toMatch(/_emdash_fts_\*/);
    expect(i).toMatch(/_cf_\*/);
  });

  it("records the Time Travel bookmark beside the files, taken before the dump", () => {
    const r = run();
    const dir = join(backupRoot(), dumpDirs()[0]!);
    expect(readFileSync(join(dir, "time-travel-bookmark.txt"), "utf8")).toContain("00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683");
    const tt = r.wr.findIndex((c) => c.startsWith("d1 time-travel info"));
    const firstExport = r.wr.findIndex((c) => c.startsWith("d1 export"));
    expect(tt).toBeGreaterThan(-1);
    expect(tt).toBeLessThan(firstExport);
    expect(statSync(dir).mode & 0o077).toBe(0);
    expect(statSync(join(dir, "backup-data.sql")).mode & 0o077).toBe(0);
  });

  it("reads only production and only the content database", () => {
    const r = run();
    const touching = r.wr.filter((c) => /\bd1 /.test(c));
    expect(touching.length).toBeGreaterThan(0);
    for (const c of touching) {
      expect(c).toMatch(/^d1 (export|execute|time-travel info) dcc-web-content /);
      expect(c).not.toMatch(/preview|drill/);
    }
    for (const c of r.wr.filter((c) => c.startsWith("d1 execute"))) {
      expect(c).toMatch(/--command "?SELECT/i);
      expect(c).not.toMatch(/--file|INSERT|DELETE|DROP|UPDATE|CREATE/i);
    }
  });

  it("makes no forbidden or unlisted call", () => {
    const r = run();
    expect(r.calls.filter((c) => c.startsWith("DIRECT"))).toEqual([]);
    expect(r.calls.filter((c) => !c.startsWith("pnpm exec wrangler "))).toEqual([]);
    for (const c of r.wr) {
      expect(c).toMatch(/--env-file \/dev\/null$/);
      expect(c).not.toMatch(/versions|secret|d1 (create|delete|import)|--file|r2 object|r2 bucket (delete|update)|deploy/);
      expect(c).toMatch(/^(whoami|d1 (export|execute|time-travel info)|r2 bucket (list|create|info))/);
    }
  });

  it("creates dcc-web-media-backup only when it is missing, and nothing else", () => {
    const first = run();
    const creates = first.wr.filter((c) => c.startsWith("r2 bucket create"));
    expect(creates).toHaveLength(1);
    expect(creates[0]).toMatch(/^r2 bucket create dcc-web-media-backup /);
    const second = (() => {
      rmSync(join(stub, "calls.log"));
      return run();
    })();
    expect(second.wr.filter((c) => c.startsWith("r2 bucket create"))).toEqual([]);
    expect(second.out).toMatch(/already exists/i);
  });

  it("verifies both buckets with r2 bucket info and prints the Super Slurper steps", () => {
    const r = run();
    expect(r.wr.some((c) => /^r2 bucket info dcc-web-media /.test(c))).toBe(true);
    expect(r.wr.some((c) => /^r2 bucket info dcc-web-media-backup /.test(c))).toBe(true);
    expect(r.out).toMatch(/Super Slurper/);
    expect(r.out).toMatch(/R2 data migration/);
    expect(r.out).toMatch(/Migrate files/);
    expect(r.out).toMatch(/Skip/);
    expect(r.out).toMatch(/Object Read only/);
    expect(r.out).toMatch(/Secret Access Key/);
    expect(r.out).not.toMatch(/label not confirmed/i);
    expect(r.out).toMatch(/13 objects, 5242880\n/);
  });

  it("warns about a line of 100,000 bytes or more and points to Time Travel", () => {
    const ok = run();
    expect(ok.out).not.toMatch(/D1 recovery uses Time Travel/);
    const r = run({ env: { STUB_LONGLINE: "1", BACKUP_DIR: join(sandbox, "second") } });
    expect(r.out).toMatch(/backup-data\.sql:3/);
    expect(r.out).toMatch(/D1 recovery uses Time Travel/);
    expect(r.out).not.toMatch(/use Time Travel for D1 recovery/);
  });

  it("stops without leaving a half set looking complete when an export fails", () => {
    const r = run({ env: { STUB_FAIL: "d1 export" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/Step failed/);
    expect(existsSync(join(backupRoot(), dumpDirs()[0] ?? "none", "COMPLETE"))).toBe(false);
  });

  it("logs names, sizes and counts under .cache/operations and never the token or row data", () => {
    const r = run();
    const logs = readdirSync(join(repo, ".cache", "operations")).filter((f) => /^backup-\d{8}T\d{6}Z\.log$/.test(f));
    expect(logs).toHaveLength(1);
    const log = readFileSync(join(repo, ".cache", "operations", logs[0]!), "utf8");
    expect(log).toMatch(/backup-data\.sql/);
    expect(log).toMatch(/\d+ bytes/);
    expect(log).not.toContain("INSERT INTO");
    expect(`${r.out}${log}`).not.toContain("ENV-FILE-TOKEN-MUST-NOT-APPEAR");
  });

  it("shows the signed-in identity on the terminal when it asks, and logs no email address", () => {
    const asked = run({ input: "yes\n", args: [] });
    expect(asked.out).toContain("don@example.test");
    const dir = join(repo, ".cache", "operations");
    for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f), "utf8"), f).not.toContain("@");
  });

  it("prints no email address under --yes, so the drill's teed copy of the output holds none", () => {
    const r = run({ args: ["--yes"] });
    expect(r.status).toBe(0);
    expect(r.out).not.toContain("@");
  });

  it("leaves the repository's tracked files and index untouched", () => {
    run();
    const status = spawnSync("git", ["status", "--porcelain"], { cwd: repo, encoding: "utf8" }).stdout;
    expect(status).toBe("");
    const files = spawnSync("git", ["ls-files"], { cwd: repo, encoding: "utf8" }).stdout;
    expect(files).not.toMatch(/backup-(schema|folders|data|indexes)\.sql|time-travel-bookmark/);
  });
});
