// Unit tests for scripts/operations/restore-drill.sh (plan W5, content-backups-restore-drill).
//
// The script is Don's: he runs it against his real Cloudflare account. These tests never reach
// that account. Each run copies the scripts into a throwaway repository and puts a stub `pnpm`
// (a tiny fake account that records every call) first on PATH.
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
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const drillSource = join(repoRoot, "scripts", "operations", "restore-drill.sh");
const backupSource = join(repoRoot, "scripts", "operations", "backup-content.sh");
const jsoncSource = join(repoRoot, "scripts", "lib", "jsonc.ts");

const D1_DRILL = "dcc-web-content-drill";
const R2_DRILL = "dcc-web-media-drill";
const PROTECTED = [
  "dcc-web-content",
  "dcc-web-content-preview",
  "dcc-web",
  "dcc-web-preview",
  "dcc-web-media",
  "dcc-web-media-preview",
];

const WRANGLER_JSONC = `{
  "name": "dcc-web",
  "d1_databases": [{ "binding": "CONTENT_DB", "database_name": "dcc-web-content", "database_id": "x" }],
  "r2_buckets": [{ "binding": "MEDIA", "bucket_name": "dcc-web-media" }]
}
`;

// Fake account state lives in $STUB_DIR: d1.txt and r2.txt (names that exist), imported.txt,
// marker, calls.log. Production counts: _emdash_collections 3, ec_posts 2, media 1, media_folders 1.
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
touch "$d/r2.txt" "$d/d1.txt"
if [ -n "\${STUB_FAIL:-}" ]; then case "$args" in "$STUB_FAIL"*) echo "stub failure for: $STUB_FAIL" >&2; exit 7;; esac; fi
db() { set -- $args; echo "$3"; }
drill_count() {
  # $1 = table
  if [ "$(wc -l < "$d/imported.txt" 2>/dev/null | tr -d ' ')" -lt 4 ]; then echo 0; return; fi
  case "$1" in
    ec_posts) if [ -n "\${STUB_COUNT_MISMATCH:-}" ]; then echo 1; else echo 2; fi ;;
    _emdash_collections) echo 3 ;;
    media) echo 1 ;;
    media_folders) echo 1 ;;
  esac
}
prod_count() { case "$1" in ec_posts) echo 2;; _emdash_collections) echo 3;; media) echo 1;; media_folders) echo 1;; esac; }
case "$args" in
  "whoami --json"*)
    printf '{"loggedIn":true,"authType":"%s","email":"don@example.test","accounts":[{"id":"acc123","name":"Stub Account"}]}\\n' "\${STUB_AUTH_TYPE:-OAuth Token}" ;;
  "d1 list --json"*)
    printf '['; first=1
    for n in dcc-web-content dcc-web-content-preview $(cat "$d/d1.txt"); do [ $first = 1 ] || printf ','; first=0; printf '{"uuid":"u","name":"%s"}' "$n"; done
    printf ']\\n' ;;
  "d1 create "*) n="$(db)"; echo "$n" >> "$d/d1.txt"; : > "$d/imported.txt"; echo "created $n" ;;
  "d1 delete "*) n="$(db)"; grep -vx "$n" "$d/d1.txt" > "$d/d1.new" || true; mv "$d/d1.new" "$d/d1.txt"; echo "deleted $n" ;;
  "d1 time-travel info dcc-web-content-drill"*)
    printf '{"created_at":"2026-12-03T10:05:00.000Z","bookmark":"00000090-00000001-00004c6d-drillbookmark"}\\n' ;;
  "d1 time-travel info dcc-web-content "*)
    printf '{"created_at":"2026-12-03T10:00:00.000Z","bookmark":"00000085-0000024c-00004c6d-prodbookmark"}\\n' ;;
  "d1 time-travel restore dcc-web-content-drill "*)
    [ -n "\${STUB_MARKER_STAYS:-}" ] || rm -f "$d/marker"
    printf '{"bookmark":"00000091-00000002-00004c6d-undo","previous_bookmark":"00000090-00000001-00004c6d-drillbookmark"}\\n' ;;
  "d1 execute "*)
    n="$(db)"
    case "$args" in
      *"--file="*|*"--file "*)
        [ "$n" = "dcc-web-content-drill" ] || { echo "stub: --file against $n" >&2; exit 97; }
        f="$(printf '%s' "$args" | sed -E 's/.*--file[= ]([^ ]+).*/\\1/')"
        basename "$f" >> "$d/imported.txt"; echo "imported" ;;
      *"CREATE TABLE drill_marker"*) touch "$d/marker"; printf '[{"results":[],"success":true}]\\n' ;;
      *"name = 'drill_marker'"*) if [ -e "$d/marker" ]; then c=1; else c=0; fi; printf '[{"results":[{"n":%s}],"success":true}]\\n' "$c" ;;
      *"storage_key"*)
        rows="\${STUB_MEDIA_ROWS:-}"
        [ -n "$rows" ] || rows='[{"storage_key":"01HZX.01HZY.png","size":11}]'
        printf '[{"results":%s,"success":true}]\\n' "$rows" ;;
      *"type = 'table'"*) printf '[{"results":[{"name":"_emdash_collections"},{"name":"ec_posts"},{"name":"media"}],"success":true}]\\n' ;;
      *"count(*)"*)
        t="$(printf '%s' "$args" | sed -E 's/.*FROM "([A-Za-z0-9_]+)".*/\\1/')"
        if [ "$n" = "dcc-web-content" ]; then c="$(prod_count "$t")"; else c="$(drill_count "$t")"; fi
        printf '[{"results":[{"n":%s}],"success":true}]\\n' "$c" ;;
      *"'index'"*) printf '[{"results":[{"sql":"CREATE INDEX idx_posts_slug ON ec_posts(slug)"}],"success":true}]\\n' ;;
      *) echo "stub wrangler: unexpected execute: $args" >&2; exit 92 ;;
    esac ;;
  "d1 export dcc-web-content "*)
    out=""; for a in "$@"; do case "$a" in --output=*) out="\${a#--output=}";; esac; done
    case "$out" in
      *backup-schema.sql) echo "CREATE TABLE ec_posts (id TEXT);" > "$out" ;;
      *backup-folders.sql) echo "INSERT INTO media_folders VALUES (1);" > "$out" ;;
      *backup-data.sql) echo "INSERT INTO ec_posts VALUES ('a');" > "$out" ;;
      *) exit 96 ;;
    esac
    echo exported ;;
  "r2 bucket list"*)
    echo "Listing buckets..."
    for n in dcc-web-media dcc-web-media-preview $(cat "$d/r2.txt"); do printf 'name:           %s\\ncreation_date:  2026-12-02T00:00:00.000Z\\n\\n' "$n"; done ;;
  "r2 bucket create "*) set -- $args; echo "$4" >> "$d/r2.txt"; echo "created $4" ;;
  "r2 bucket delete "*)
    set -- $args; n="$4"
    if [ -n "\${STUB_BUCKET_NOT_EMPTY:-}" ] && [ "$n" = "dcc-web-media-drill" ]; then echo "The bucket you tried to delete (dcc-web-media-drill) is not empty." >&2; exit 1; fi
    grep -vx "$n" "$d/r2.txt" > "$d/r2.new" || true; mv "$d/r2.new" "$d/r2.txt"; echo "deleted $n" ;;
  "r2 object get "*)
    set -- $args; path="$4"; b="\${path%%/*}"
    out=""; while [ $# -gt 0 ]; do [ "$1" = "--file" ] && out="$2"; shift; done
    [ -n "$out" ] || { echo "stub: object get without --file" >&2; exit 98; }
    if [ "\${STUB_OBJ_MISSING:-}" = "$b" ]; then echo "The specified key does not exist." >&2; exit 1; fi
    if [ "\${STUB_OBJ_DIFF:-}" = "$b" ]; then printf 'hello-mediX' > "$out"; else printf 'hello-media' > "$out"; fi ;;
  "r2 bucket info "*)
    set -- $args; n="$4"
    if [ -n "\${STUB_STALE_ZERO:-}" ] && [ "$n" != "dcc-web-media" ]; then
      printf '{"name":"%s","object_count":"0","bucket_size":"0 B"}\\n' "$n"
    elif [ "$n" = "dcc-web-media-backup" ] && [ -n "\${STUB_BACKUP_EMPTY:-}" ]; then
      printf '{"name":"%s","object_count":"0","bucket_size":"0 B"}\\n' "$n"
    else
      printf '{"name":"%s","object_count":"1","bucket_size":"820 kB"}\\n' "$n"
    fi ;;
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
let fromDir: string;

const nodeMajor = process.versions.node.split(".")[0];

function initRepo(): void {
  mkdirSync(join(repo, "scripts", "operations"), { recursive: true });
  mkdirSync(join(repo, "scripts", "lib"), { recursive: true });
  copyFileSync(drillSource, join(repo, "scripts", "operations", "restore-drill.sh"));
  copyFileSync(backupSource, join(repo, "scripts", "operations", "backup-content.sh"));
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
  const result = spawnSync("bash", [join(repo, "scripts", "operations", "restore-drill.sh"), ...(opts.args ?? [])], {
    cwd: opts.cwd ?? repo,
    input: opts.input ?? "yes\n\n",
    encoding: "utf8",
    timeout: 120_000,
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

const fromRun = (extra: Partial<Parameters<typeof run>[0]> = {}): Run => run({ args: ["--from", fromDir], ...extra });
const state = (name: string): string => (existsSync(join(stub, name)) ? readFileSync(join(stub, name), "utf8") : "");

/** Every wrangler call that creates, deletes, restores or writes something. */
const isWrite = (c: string): boolean =>
  /^(d1 (create|delete)|d1 time-travel restore|r2 bucket (create|delete)|r2 object (put|delete))/.test(c) ||
  (c.startsWith("d1 execute") && (/--file/.test(c) || !/--command "?SELECT/i.test(c)));

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "restore-drill-test-"));
  repo = join(sandbox, "repo");
  stub = join(sandbox, "stub");
  home = join(sandbox, "home");
  fromDir = join(sandbox, "dump", "20261203T100000Z");
  for (const d of [repo, stub, home, join(sandbox, "bin"), fromDir]) mkdirSync(d, { recursive: true });
  for (const f of ["backup-schema.sql", "backup-folders.sql", "backup-data.sql", "backup-indexes.sql", "COMPLETE"]) {
    writeFileSync(join(fromDir, f), "-- fixture\n");
  }
  writeFileSync(join(sandbox, "bin", "pnpm"), PNPM_STUB);
  for (const name of ["wrangler", "emdash", "npx"]) writeFileSync(join(sandbox, "bin", name), DIRECT_STUB);
  for (const name of readdirSync(join(sandbox, "bin"))) chmodSync(join(sandbox, "bin", name), 0o755);
  initRepo();
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

describe("restore-drill.sh guards", () => {
  it("is executable", () => {
    expect(statSync(drillSource).mode & 0o111).not.toBe(0);
  });

  it("refuses outside the repository root, before any call", () => {
    const elsewhere = join(sandbox, "elsewhere");
    mkdirSync(elsewhere);
    const r = fromRun({ cwd: elsewhere });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/repository root/i);
    expect(r.calls).toEqual([]);
  });

  it("refuses a token login and an unconfirmed account before any write", () => {
    const token = fromRun({ env: { STUB_AUTH_TYPE: "API Token" } });
    expect(token.status).not.toBe(0);
    expect(token.out).toMatch(/wrangler login/);
    expect(token.wr.filter((c) => !c.startsWith("whoami"))).toEqual([]);
    rmSync(join(stub, "calls.log"));
    const no = fromRun({ input: "no\n" });
    expect(no.status).not.toBe(0);
    expect(no.wr.filter(isWrite)).toEqual([]);
  });

  it("refuses when the scratch database already exists, and says how to remove it", () => {
    writeFileSync(join(stub, "d1.txt"), `${D1_DRILL}\n`);
    const r = fromRun();
    expect(r.status).not.toBe(0);
    expect(r.out).toContain(D1_DRILL);
    expect(r.out).toMatch(/--cleanup/);
    expect(r.wr.filter(isWrite)).toEqual([]);
  });

  it("refuses when the scratch bucket already exists, and says how to remove it", () => {
    writeFileSync(join(stub, "r2.txt"), `${R2_DRILL}\n`);
    const r = fromRun();
    expect(r.status).not.toBe(0);
    expect(r.out).toContain(R2_DRILL);
    expect(r.out).toMatch(/--cleanup/);
    expect(r.wr.filter(isWrite)).toEqual([]);
  });

  it("refuses a --from directory without the four files and the COMPLETE marker", () => {
    rmSync(join(fromDir, "COMPLETE"));
    const r = fromRun();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/COMPLETE/);
    expect(r.wr.filter(isWrite)).toEqual([]);
  });
});

describe("restore-drill.sh write guard (--check-target)", () => {
  const verbs = ["d1-create", "d1-delete", "d1-import", "d1-sql", "d1-restore", "r2-create", "r2-delete"];
  const check = (verb: string, name: string): Run => run({ args: ["--check-target", verb, name] });

  it.each(verbs.flatMap((v) => PROTECTED.map((n) => [v, n] as const)))("refuses %s on %s", (verb, name) => {
    const r = check(verb, name);
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/refus/i);
    expect(r.calls).toEqual([]);
  });

  it.each([
    ["d1-create", "dcc-web-content-drill2"],
    ["d1-delete", "something-else"],
    ["r2-delete", "dcc-web-media-backup"],
    ["r2-create", "dcc-web-media-drill-2"],
    ["d1-sql", ""],
  ])("refuses %s on the unlisted name %j", (verb, name) => {
    expect(check(verb, name).status).not.toBe(0);
  });

  it("refuses a database name for a bucket verb and the reverse", () => {
    expect(check("r2-delete", D1_DRILL).status).not.toBe(0);
    expect(check("d1-delete", R2_DRILL).status).not.toBe(0);
  });

  it("refuses an unknown verb", () => {
    expect(check("d1-drop", D1_DRILL).status).not.toBe(0);
  });

  it("allows each verb on its own scratch name only", () => {
    for (const v of ["d1-create", "d1-delete", "d1-import", "d1-sql", "d1-restore"]) expect(check(v, D1_DRILL).status, v).toBe(0);
    for (const v of ["r2-create", "r2-delete"]) expect(check(v, R2_DRILL).status, v).toBe(0);
  });

  it("sends every writing wrangler call in the script through the guard", () => {
    const src = readFileSync(drillSource, "utf8");
    const lines = src.split("\n").filter((l) => !l.trim().startsWith("#"));
    const writing = lines.filter(
      (l) =>
        /\b(d1 create|d1 delete|time-travel restore|bucket create|bucket delete|r2 object (put|delete)|--file=)/.test(l) &&
        (/\bwr\b/.test(l) || /\bpnpm exec wrangler\b/.test(l)),
    );
    // all such lines sit inside the one guarded helper
    const start = lines.findIndex((l) => /^drill_write\(\)/.test(l));
    expect(start).toBeGreaterThan(-1);
    const end = lines.findIndex((l, i) => i > start && l === "}");
    const verbs = [...lines.join("\n").matchAll(/r2 object (\w+)/g)].map((m) => m[1]);
    expect(verbs.length).toBeGreaterThan(0);
    expect(new Set(verbs)).toEqual(new Set(["get"]));
    for (const l of writing) {
      const at = lines.indexOf(l);
      expect(at > start && at < end, l).toBe(true);
    }
  });
});

describe("restore-drill.sh full stubbed run (--from)", () => {
  it("passes end to end, writing only to the two scratch names, and deletes both", () => {
    const r = fromRun();
    expect(r.out).toMatch(/PASS/);
    expect(r.status).toBe(0);
    const writes = r.wr.filter(isWrite);
    expect(writes.length).toBeGreaterThan(0);
    for (const w of writes) expect(w, w).toMatch(new RegExp(`(${D1_DRILL}|${R2_DRILL})`));
    expect(writes.some((w) => w.startsWith(`d1 create ${D1_DRILL}`))).toBe(true);
    expect(writes.some((w) => w.startsWith(`r2 bucket create ${R2_DRILL}`))).toBe(true);
    expect(writes.some((w) => w.startsWith(`d1 time-travel restore ${D1_DRILL}`))).toBe(true);
    expect(writes.filter((w) => w.startsWith("d1 delete"))).toHaveLength(1);
    expect(writes.filter((w) => w.startsWith("r2 bucket delete"))).toHaveLength(1);
    expect(state("d1.txt").trim()).toBe("");
    expect(state("r2.txt").trim()).toBe("");
  });

  it("never writes to production, the preview or the live media buckets (every call, any position)", () => {
    const r = fromRun();
    for (const c of r.wr.filter(isWrite)) {
      for (const name of PROTECTED) {
        expect(c.split(/\s+/).includes(name) || c.includes(`${name}/`), `${name} in: ${c}`).toBe(false);
      }
    }
    // reads of production are only SELECTs, exports, Time Travel info and bucket info
    for (const c of r.wr.filter((x) => /\bdcc-web-content( |$)/.test(x))) {
      expect(c).toMatch(/^d1 (execute dcc-web-content --remote --json --command "?SELECT|export|time-travel info)/i);
    }
  });

  it("imports the four files in the guide's order into the scratch database, then counts", () => {
    const r = fromRun();
    const imports = r.wr.filter((c) => c.startsWith("d1 execute") && /--file/.test(c));
    expect(imports).toHaveLength(4);
    expect(imports.map((c) => c.match(/backup-(schema|folders|data|indexes)\.sql/)?.[1])).toEqual(["schema", "folders", "data", "indexes"]);
    for (const c of imports) expect(c).toMatch(new RegExp(`^d1 execute ${D1_DRILL} --remote `));
    const lastImport = r.wr.lastIndexOf(imports[3]!);
    const firstCount = r.wr.findIndex((c) => c.includes("count(*)"));
    expect(firstCount).toBeGreaterThan(lastImport);
  });

  it("compares row counts table by table, leaving search tables out", () => {
    const r = fromRun();
    for (const t of ["_emdash_collections", "ec_posts", "media", "media_folders"]) {
      expect(r.wr.some((c) => c.startsWith("d1 execute dcc-web-content ") && c.includes(`FROM "${t}"`)), `prod ${t}`).toBe(true);
      expect(r.wr.some((c) => c.startsWith(`d1 execute ${D1_DRILL} `) && c.includes(`FROM "${t}"`)), `drill ${t}`).toBe(true);
    }
    const q = r.wr.find((c) => c.includes("type = 'table'"))!;
    expect(q).toMatch(/_emdash_fts_\*/);
    expect(r.out).toMatch(/ec_posts\s+2\s+2/);
  });

  it("proves Time Travel: bookmark, marker table, restore to the bookmark, marker gone, counts match", () => {
    const r = fromRun();
    const idx = (re: RegExp): number => r.wr.findIndex((c) => re.test(c));
    const info = idx(new RegExp(`^d1 time-travel info ${D1_DRILL} `));
    const create = idx(/CREATE TABLE drill_marker/);
    const restore = idx(new RegExp(`^d1 time-travel restore ${D1_DRILL} --bookmark[= ]00000090-00000001-00004c6d-drillbookmark`));
    const lastCheck = r.wr.map((c, i) => (c.includes("name = 'drill_marker'") ? i : -1)).filter((i) => i >= 0);
    expect(info).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(info);
    expect(lastCheck.some((i) => i > create && i < restore), "marker seen before restore").toBe(true);
    expect(restore).toBeGreaterThan(create);
    expect(lastCheck.some((i) => i > restore), "marker checked after restore").toBe(true);
    const countsAfter = r.wr.map((c, i) => (c.startsWith(`d1 execute ${D1_DRILL} `) && c.includes("count(*)") && i > restore ? i : -1)).filter((i) => i >= 0);
    expect(countsAfter.length).toBeGreaterThanOrEqual(4);
    expect(r.out).toMatch(/marker/i);
  });

  it("a marker that survives the restore fails the run before any delete", () => {
    const r = fromRun({ env: { STUB_MARKER_STAYS: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/marker/i);
    expect(r.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
    expect(r.out).toContain(D1_DRILL);
    expect(r.out).toMatch(/--cleanup/);
    expect(state("d1.txt")).toContain(D1_DRILL);
  });

  it("a row-count mismatch stops the run before any delete and names what is left", () => {
    const r = fromRun({ env: { STUB_COUNT_MISMATCH: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/ec_posts/);
    expect(r.out).toMatch(/mismatch/i);
    expect(r.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
    expect(r.wr.some((c) => c.startsWith("d1 time-travel restore"))).toBe(false);
    expect(r.out).toContain(D1_DRILL);
    expect(r.out).toMatch(/--cleanup/);
  });

  it("stops at Super Slurper with the dashboard steps, then prints the bucket figures as information only", () => {
    const r = fromRun();
    expect(r.out).toMatch(/Super Slurper/);
    expect(r.out).toMatch(/Data migration/);
    expect(r.out).toContain("dcc-web-media-backup");
    expect(r.out).toContain(R2_DRILL);
    expect(r.out).toMatch(/Overwrite/);
    expect(r.out).toMatch(/1 objects?, 820 kB/);
    expect(r.out).toMatch(/information only/i);
    expect(r.out).toMatch(/more than 20 minutes/i);
    expect(r.out).toMatch(/not part of the check/i);
    const create = r.wr.findIndex((c) => c.startsWith(`r2 bucket create ${R2_DRILL}`));
    const info = r.wr.findIndex((c) => c.startsWith(`r2 bucket info ${R2_DRILL}`));
    expect(info).toBeGreaterThan(create);
  });

  it("says there are two migrations, in order, when the backup bucket is empty (first run)", () => {
    const r = fromRun({ env: { STUB_BACKUP_EMPTY: "1" } });
    expect(r.out).toMatch(/dcc-web-media: 1 objects, 820 kB/);
    expect(r.out).toMatch(/dcc-web-media-backup: 0 objects, 0 B/);
    expect(r.out).toMatch(/two migrations/i);
    const one = r.out.search(/Migration 1[^\n]*dcc-web-media\s*(->|to)\s*dcc-web-media-backup/i);
    const two = r.out.search(/Migration 2[^\n]*dcc-web-media-backup\s*(->|to)\s*dcc-web-media-drill/i);
    expect(one).toBeGreaterThan(-1);
    expect(two).toBeGreaterThan(one);
    expect(r.out).toMatch(/wait until[^\n]*complete/i);
  });

  it("prints only the backup to scratch migration when the buckets already match", () => {
    const r = fromRun();
    expect(r.out).not.toMatch(/two migrations/i);
    expect(r.out).not.toMatch(/Migration 1/);
    expect(r.out).toMatch(/dcc-web-media-backup\s*(->|to)\s*dcc-web-media-drill/i);
  });

  it("reads the production bucket only with r2 bucket info", () => {
    const envs: Record<string, string>[] = [{}, { STUB_BACKUP_EMPTY: "1" }];
    for (const env of envs) {
      rmSync(join(stub, "calls.log"), { force: true });
      writeFileSync(join(stub, "r2.txt"), "");
      writeFileSync(join(stub, "d1.txt"), "");
      const r = fromRun({ env });
      const naming = r.wr.filter((c) => /(^| )dcc-web-media(\/| )/.test(c));
      expect(naming.length).toBeGreaterThan(0);
      for (const c of naming) expect(c).toMatch(/^(r2 bucket info dcc-web-media --json |r2 object get dcc-web-media\/\S+ --remote --file )/);
    }
  });

  it("prints the R2 token steps from the docs: two tokens, least permission, scoped buckets", () => {
    const r = fromRun({ env: { STUB_BACKUP_EMPTY: "1" } });
    expect(r.out).not.toMatch(/label not confirmed/i);
    expect(r.out).toMatch(/Manage next to API Tokens|Manage.*API Tokens/);
    expect(r.out).toMatch(/Create Account API token/);
    expect(r.out).toMatch(/Object Read only/);
    expect(r.out).toMatch(/Object Read & Write/);
    expect(r.out).toMatch(/Access Key ID/);
    expect(r.out).toMatch(/Secret Access Key/);
    expect(r.out).toMatch(/not be able to access your Secret Access Key again/i);
    expect(r.out).toMatch(/delete those tokens/i);
  });

  it("a missing scratch object fails the run, leaves the scratch resources, and --resume-media can be run again", () => {
    const bad = fromRun({ env: { STUB_OBJ_MISSING: R2_DRILL } });
    expect(bad.status).not.toBe(0);
    expect(bad.out).toMatch(/media mismatch/i);
    expect(bad.out).toMatch(/01HZX\.01HZY\.png/);
    expect(bad.out).toMatch(/--resume-media/);
    expect(bad.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
    expect(state("d1.txt")).toContain(D1_DRILL);
    expect(state("r2.txt")).toContain(R2_DRILL);
    const stillBad = run({ args: ["--resume-media"], env: { STUB_OBJ_MISSING: R2_DRILL } });
    expect(stillBad.status).not.toBe(0);
    expect(stillBad.out).toMatch(/--resume-media/);
    expect(stillBad.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
    expect(state("d1.txt")).toContain(D1_DRILL);
    expect(state("r2.txt")).toContain(R2_DRILL);
    const good = run({ args: ["--resume-media"] });
    expect(good.status).toBe(0);
    expect(good.out).toMatch(/PASS/);
  });

  it("does not compare the media buckets until Enter is typed", () => {
    const r = fromRun({ input: "yes\n" });
    expect(r.status).not.toBe(0);
    expect(r.wr.some((c) => c.startsWith(`r2 bucket info ${R2_DRILL}`))).toBe(false);
    expect(r.out).toContain(R2_DRILL);
    expect(r.out).toMatch(/--resume-media/);
    expect(r.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
  });

  it("passes on identical objects even when the bucket figures are stale zeros (the real case)", () => {
    const r = fromRun({ env: { STUB_STALE_ZERO: "1" } });
    expect(r.out).toMatch(/dcc-web-media-drill: 0 objects, 0 B/);
    expect(r.out).toMatch(/01HZX\.01HZY\.png\s+11 bytes\s+production [0-9a-f]{12}\s+backup [0-9a-f]{12}\s+scratch [0-9a-f]{12}\s+OK/);
    expect(r.out).toMatch(/1 object, 11 bytes compared: identical in all three buckets/);
    expect(r.out).toMatch(/no media row names/i);
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/PASS/);
    const log = readFileSync(join(repo, ".cache", "operations", readdirSync(join(repo, ".cache", "operations")).find((f) => f.startsWith("restore-drill-"))!), "utf8");
    expect(log).toMatch(/01HZX\.01HZY\.png\s+11 bytes\s+production [0-9a-f]{12}/);
    expect(log).toMatch(/1 object, 11 bytes compared/);
  });

  it("fetches each object from all three buckets with r2 object get --remote --file, into a temp directory outside the repository", () => {
    const r = fromRun();
    const gets = r.wr.filter((c) => c.startsWith("r2 object get "));
    expect(gets.map((c) => c.split(" ")[3])).toEqual([`dcc-web-media/01HZX.01HZY.png`, `dcc-web-media-backup/01HZX.01HZY.png`, `${R2_DRILL}/01HZX.01HZY.png`]);
    for (const c of gets) {
      const file = c.match(/--file (\S+)/)![1]!;
      expect(file.startsWith(repo)).toBe(false);
      expect(file.startsWith(sandbox)).toBe(false);
    }
  });

  it("fails when the scratch object's bytes differ", () => {
    const r = fromRun({ env: { STUB_OBJ_DIFF: R2_DRILL } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/media mismatch/i);
    expect(r.out).toMatch(/differs/i);
    expect(r.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
    expect(state("r2.txt")).toContain(R2_DRILL);
  });

  it("fails when the backup copy's bytes differ", () => {
    const r = fromRun({ env: { STUB_OBJ_DIFF: "dcc-web-media-backup" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/media mismatch/i);
  });

  it("fails when production's size differs from the media table's size", () => {
    const r = fromRun({ env: { STUB_MEDIA_ROWS: '[{"storage_key":"01HZX.01HZY.png","size":999}]' } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/media table/i);
    expect(r.out).toMatch(/999/);
  });

  it("a null size in the table is not compared, but the buckets still must agree", () => {
    const r = fromRun({ env: { STUB_MEDIA_ROWS: '[{"storage_key":"01HZX.01HZY.png","size":null}]' } });
    expect(r.status).toBe(0);
  });

  it.each([
    ["empty", ""],
    ["a leading dash", "-rf.png"],
    ["a leading slash", "/etc/passwd"],
    ["dot dot", "a/../b.png"],
    ["a space", "a b.png"],
    ["a tab", "a\tb.png"],
    ["a newline", "a\nb.png"],
    ["a control character", "a\u0001b.png"],
  ])("refuses a media key with %s, before any fetch", (_label, key) => {
    const rows = JSON.stringify([{ storage_key: key, size: 1 }]);
    const r = fromRun({ env: { STUB_MEDIA_ROWS: rows } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/unsafe media key/i);
    expect(r.wr.filter((c) => c.startsWith("r2 object"))).toEqual([]);
    expect(r.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
  });

  it("zero media rows passes with a line saying there was nothing to compare", () => {
    const r = fromRun({ env: { STUB_MEDIA_ROWS: "[]" } });
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/nothing to compare/i);
    expect(r.wr.filter((c) => c.startsWith("r2 object"))).toEqual([]);
  });

  it("removes its temporary directory after a pass and after a failure", () => {
    const tmpOf = (r: Run): string[] => [...new Set(r.wr.filter((c) => c.startsWith("r2 object get ")).map((c) => dirname(c.match(/--file (\S+)/)![1]!)))];
    const ok = fromRun();
    expect(ok.status).toBe(0);
    const okDirs = tmpOf(ok);
    expect(okDirs.length).toBeGreaterThan(0);
    for (const d of okDirs) expect(existsSync(d), d).toBe(false);
    rmSync(join(stub, "calls.log"));
    const bad = run({ args: ["--cleanup"] });
    expect(bad.status).toBe(0);
    rmSync(join(stub, "calls.log"));
    const fail = fromRun({ env: { STUB_OBJ_DIFF: R2_DRILL } });
    expect(fail.status).not.toBe(0);
    const failDirs = tmpOf(fail);
    expect(failDirs.length).toBeGreaterThan(0);
    for (const d of failDirs) expect(existsSync(d), d).toBe(false);
  });

  it("when the scratch bucket is not empty, says how to empty it in the dashboard and what is left", () => {
    const r = fromRun({ env: { STUB_BUCKET_NOT_EMPTY: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/Empty Bucket/);
    expect(r.out).toContain(R2_DRILL);
    expect(r.out).toMatch(/--cleanup/);
    expect(state("d1.txt").trim()).toBe("");
    expect(state("r2.txt")).toContain(R2_DRILL);
  });

  it("--cleanup deletes only leftover scratch resources and is safe to run twice", () => {
    writeFileSync(join(stub, "d1.txt"), `${D1_DRILL}\n`);
    writeFileSync(join(stub, "r2.txt"), `${R2_DRILL}\n`);
    const first = run({ args: ["--cleanup"] });
    expect(first.status).toBe(0);
    expect(first.wr.filter(isWrite).sort()).toEqual([
      expect.stringMatching(new RegExp(`^d1 delete ${D1_DRILL} `)),
      expect.stringMatching(new RegExp(`^r2 bucket delete ${R2_DRILL} `)),
    ]);
    expect(state("d1.txt").trim()).toBe("");
    rmSync(join(stub, "calls.log"));
    const second = run({ args: ["--cleanup"] });
    expect(second.status).toBe(0);
    expect(second.wr.filter(isWrite)).toEqual([]);
  });

  it("--resume-media skips the database part and goes straight to the media comparison and cleanup", () => {
    writeFileSync(join(stub, "d1.txt"), `${D1_DRILL}\n`);
    writeFileSync(join(stub, "r2.txt"), `${R2_DRILL}\n`);
    const r = run({ args: ["--resume-media"] });
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/PASS/);
    expect(r.wr.some((c) => c.startsWith("d1 create"))).toBe(false);
    expect(r.wr.some((c) => c.startsWith("d1 execute") && c.includes("--file"))).toBe(false);
    expect(r.wr.filter((c) => c.startsWith("r2 object get "))).toHaveLength(3);
    expect(r.wr.some((c) => c.startsWith(`r2 bucket info ${R2_DRILL}`))).toBe(true);
    expect(state("d1.txt").trim()).toBe("");
    expect(state("r2.txt").trim()).toBe("");
  });

  it("a failing step stops the run, deletes nothing and prints how to clean up", () => {
    const r = fromRun({ env: { STUB_FAIL: "d1 time-travel restore" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/Step failed/);
    expect(r.wr.filter((c) => /^(d1 delete|r2 bucket delete)/.test(c))).toEqual([]);
    expect(r.out).toContain(D1_DRILL);
    expect(r.out).toMatch(/--cleanup/);
  });

  it("can be run again after a failed run once --cleanup has run", () => {
    const failed = fromRun({ env: { STUB_FAIL: "d1 time-travel restore" } });
    expect(failed.status).not.toBe(0);
    expect(fromRun().status).not.toBe(0);
    expect(run({ args: ["--cleanup"] }).status).toBe(0);
    rmSync(join(stub, "calls.log"));
    expect(fromRun().status).toBe(0);
  });

  it("makes no forbidden or unlisted call, and every wrangler call carries --env-file /dev/null", () => {
    const r = fromRun();
    expect(r.calls.filter((c) => c.startsWith("DIRECT"))).toEqual([]);
    expect(r.calls.filter((c) => !c.startsWith("pnpm exec wrangler "))).toEqual([]);
    for (const c of r.wr) {
      expect(c).toMatch(/--env-file \/dev\/null$/);
      expect(c).not.toMatch(/versions|secret|deploy|d1 import|r2 object (put|delete|list)/);
    }
  });

  it("logs steps and durations under .cache/operations, never rows or the token", () => {
    const r = fromRun();
    const logs = readdirSync(join(repo, ".cache", "operations")).filter((f) => /^restore-drill-\d{8}T\d{6}Z\.log$/.test(f));
    expect(logs).toHaveLength(1);
    const log = readFileSync(join(repo, ".cache", "operations", logs[0]!), "utf8");
    expect(log).toMatch(/time-travel/);
    expect(log).toMatch(/\d+s/);
    expect(log).not.toContain("INSERT INTO");
    expect(`${r.out}${log}`).not.toContain("ENV-FILE-TOKEN-MUST-NOT-APPEAR");
  });

  it("shows the signed-in identity on the terminal only, never in the log", () => {
    const r = fromRun();
    expect(r.out).toContain("don@example.test");
    const dir = join(repo, ".cache", "operations");
    for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f), "utf8"), f).not.toContain("@");
  });
});

describe("restore-drill.sh without --from", () => {
  it("keeps the account email out of the log, including the backup output it tees", () => {
    const r = run();
    expect(r.status).toBe(0);
    const dir = join(repo, ".cache", "operations");
    const logs = readdirSync(dir).filter((f) => f.startsWith("restore-drill-"));
    expect(logs).toHaveLength(1);
    expect(readFileSync(join(dir, logs[0]!), "utf8")).not.toContain("@");
    expect(r.out).toContain("don@example.test");
  });

  it("takes the backup first (with --yes), then restores from its newest complete directory", () => {
    const r = run();
    expect(r.status).toBe(0);
    const firstExport = r.wr.findIndex((c) => c.startsWith("d1 export dcc-web-content"));
    const firstCreate = r.wr.findIndex((c) => c.startsWith(`d1 create ${D1_DRILL}`));
    expect(firstExport).toBeGreaterThan(-1);
    expect(firstCreate).toBeGreaterThan(firstExport);
    const imports = r.wr.filter((c) => c.startsWith("d1 execute") && c.includes("--file"));
    expect(imports).toHaveLength(4);
    expect(imports[0]).toContain(join(home, "Backups", "dcc-web"));
    // the only write outside the scratch names is the backup script's own one-time backup bucket
    for (const w of r.wr.filter(isWrite)) {
      expect(w, w).toMatch(new RegExp(`(${D1_DRILL}|${R2_DRILL}|r2 bucket create dcc-web-media-backup )`));
    }
  });
});
