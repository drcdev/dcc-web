// Unit tests for scripts/setup/cms-resources.sh (specs/053-emdash-install/contracts/handoff.md).
//
// The script is Don's: he runs it against his real Cloudflare account. These tests never reach
// that account. Each run copies the script into a throwaway repository, puts stub `pnpm`,
// `wrangler` and `emdash` executables first on PATH (the stub pnpm plays a tiny fake account kept
// in files and records every call), and gives the script a temporary HOME and working directory.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import {
  statSync,
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const scriptSource = join(repoRoot, "scripts", "setup", "cms-resources.sh");

const PROD_AUD = "AUD-PROD-0123456789abcdef0123456789abcdef";
const PREVIEW_AUD = "AUD-PREV-fedcba9876543210fedcba9876543210";
const DEFAULT_INPUT = `yes\n${PROD_AUD}\n${PREVIEW_AUD}\n`;

// The stub `pnpm`. `pnpm exec wrangler <args>` and `pnpm exec emdash secrets generate` are the only
// forms the script may use. State lives in $STUB_DIR: d1.txt ("name uuid"), r2.txt (names),
// kv.txt ("title id"), calls.log (one line per call) and stdin.N (what each `secret put` was fed).
const PNPM_STUB = `#!/usr/bin/env bash
set -u
d="$STUB_DIR"
rec=""; for a in "$@"; do [ -n "$a" ] || a='""'; rec="$rec $a"; done
echo "pnpm$rec" >> "$d/calls.log"
[ "$1" = "exec" ] || { echo "stub pnpm: only exec is stubbed" >&2; exit 90; }
shift
tool="$1"; shift
if [ "$tool" = "emdash" ]; then
  n=$(( $(cat "$d/keycount" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$d/keycount"
  echo "EmDash encryption key generated. (instructions go to stderr)" >&2
  printf 'emdash_enc_v1_STUBKEY%s_abcdefghijklmnopqrstuvwxyz\\n' "$n"
  exit 0
fi
[ "$tool" = "wrangler" ] || { echo "stub pnpm: unknown tool $tool" >&2; exit 91; }
args="$*"
if [ -n "\${STUB_FAIL:-}" ]; then case "$args" in "$STUB_FAIL"*) echo "stub failure for: $STUB_FAIL" >&2; exit 7;; esac; fi
touch "$d/d1.txt" "$d/r2.txt" "$d/kv.txt"
case "$args" in
  "whoami --json"*)
    if [ -n "\${STUB_SIGNED_OUT:-}" ]; then echo '{"loggedIn":false}'; exit 1; fi
    printf '{"loggedIn":true,"authType":"%s","email":"don@example.test","accounts":[{"id":"acc123","name":"Stub Account"}]}\\n' "\${STUB_AUTH_TYPE:-OAuth Token}" ;;
  "d1 list --json"*)
    printf '['; sep=''
    while read -r name uuid; do [ -n "$name" ] || continue; printf '%s{"uuid":"%s","name":"%s","version":"production"}' "$sep" "$uuid" "$name"; sep=','; done < "$d/d1.txt"
    printf ']\\n' ;;
  "d1 create "*) name="$1"; set -- $args; name="$3"; echo "$name uuid-$name" >> "$d/d1.txt"; echo "created $name" ;;
  "r2 bucket list"*)
    echo "Listing buckets..."
    while read -r name; do [ -n "$name" ] || continue; printf 'name:           %s\\ncreation_date:  2026-12-02T00:00:00.000Z\\n\\n' "$name"; done < "$d/r2.txt" ;;
  "r2 bucket create "*) set -- $args; echo "$4" >> "$d/r2.txt"; echo "created $4" ;;
  "kv namespace list"*)
    printf '['; sep=''
    while read -r title id; do [ -n "$title" ] || continue; printf '%s{"id":"%s","title":"%s","supports_url_encoding":true}' "$sep" "$id" "$title"; sep=','; done < "$d/kv.txt"
    printf ']\\n' ;;
  "kv namespace create "*) set -- $args; echo "$4 kvid-$4" >> "$d/kv.txt"; echo "created $4" ;;
  "secret put "*|"preview base-config secret put "*)
    n=$(( $(cat "$d/putcount" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$d/putcount"
    cat > "$d/stdin.$n"; echo "  (stdin saved as stdin.$n)" >> "$d/calls.log"; echo "Success! Uploaded secret" ;;
  *) echo "stub wrangler: unexpected call: $args" >&2; exit 92 ;;
esac
`;

const DIRECT_STUB = `#!/usr/bin/env bash
echo "DIRECT $(basename "$0") $*" >> "$STUB_DIR/calls.log"
exit 93
`;

type Run = { status: number | null; out: string; calls: string[]; stub: string; cwd: string };

let sandbox: string;
let repo: string;
let stub: string;
let home: string;

function initRepo(branch: string, nvmrc: string): void {
  mkdirSync(join(repo, "scripts", "setup"), { recursive: true });
  mkdirSync(join(repo, "setup"), { recursive: true });
  copyFileSync(scriptSource, join(repo, "scripts", "setup", "cms-resources.sh"));
  writeFileSync(join(repo, "package.json"), '{ "name": "dcc-web" }\n');
  writeFileSync(join(repo, ".nvmrc"), `${nvmrc}\n`);
  writeFileSync(join(repo, "setup", "config.json"), '{ "workerName": "dcc-web" }\n');
  writeFileSync(join(repo, ".env"), "CLOUDFLARE_API_TOKEN=ENV-FILE-TOKEN-MUST-NOT-APPEAR\n");
  spawnSync("git", ["init", "-q", "-b", branch], { cwd: repo });
}

function run(opts: { input?: string; cwd?: string; env?: Record<string, string> } = {}): Run {
  const cwd = opts.cwd ?? repo;
  const result = spawnSync("bash", [join(repo, "scripts", "setup", "cms-resources.sh")], {
    cwd,
    input: opts.input ?? DEFAULT_INPUT,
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
  return { status: result.status, out: `${result.stdout}${result.stderr}`, calls, stub, cwd };
}

/** Calls that reach Cloudflare through the stub, without the stdin bookkeeping lines. */
const wranglerCalls = (r: Run): string[] =>
  r.calls.filter((c) => c.startsWith("pnpm exec wrangler ")).map((c) => c.replace("pnpm exec wrangler ", ""));

const changing = (calls: string[]): string[] =>
  calls.filter((c) => /^(d1 create|r2 bucket create|kv namespace create|secret put|preview base-config secret put)/.test(c));

const nodeMajor = process.versions.node.split(".")[0];

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "cms-resources-test-"));
  repo = join(sandbox, "repo");
  stub = join(sandbox, "stub");
  home = join(sandbox, "home");
  for (const d of [repo, stub, home, join(sandbox, "bin")]) mkdirSync(d, { recursive: true });
  writeFileSync(join(sandbox, "bin", "pnpm"), PNPM_STUB);
  for (const name of ["wrangler", "emdash", "npx"]) writeFileSync(join(sandbox, "bin", name), DIRECT_STUB);
  for (const name of readdirSync(join(sandbox, "bin"))) chmodSync(join(sandbox, "bin", name), 0o755);
  initRepo("053-emdash-install", nodeMajor);
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

describe("cms-resources.sh guards stop before any change", () => {
  it("exists and is executable", () => {
    expect(existsSync(scriptSource)).toBe(true);
    expect(statSync(scriptSource).mode & 0o111).not.toBe(0);
  });

  it("refuses to run outside the repository root", () => {
    const elsewhere = join(sandbox, "elsewhere");
    mkdirSync(elsewhere);
    const r = run({ cwd: elsewhere });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/repository root/i);
    expect(r.calls).toEqual([]);
  });

  it("refuses on any branch but 053-emdash-install", () => {
    spawnSync("git", ["checkout", "-q", "-b", "other-branch"], { cwd: repo });
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/053-emdash-install/);
    expect(r.calls).toEqual([]);
  });

  it("refuses when the Node major is not the .nvmrc major", () => {
    writeFileSync(join(repo, ".nvmrc"), "99\n");
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/Node/);
    expect(r.out).toMatch(/99/);
    expect(r.calls).toEqual([]);
  });

  it("refuses when the configured Worker is not dcc-web", () => {
    writeFileSync(join(repo, "setup", "config.json"), '{ "workerName": "something-else" }\n');
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/dcc-web/);
    expect(r.calls).toEqual([]);
  });

  it("refuses when Wrangler is not signed in, and changes nothing", () => {
    const r = run({ env: { STUB_SIGNED_OUT: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/not signed in|wrangler login/i);
    expect(changing(wranglerCalls(r))).toEqual([]);
  });

  it("refuses an API-token login: it needs Don's dashboard (OAuth) login", () => {
    const r = run({ env: { STUB_AUTH_TYPE: "User API Token" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/wrangler login|OAuth/i);
    expect(changing(wranglerCalls(r))).toEqual([]);
  });

  it("stops when Don does not confirm the account", () => {
    const r = run({ input: `no\n${PROD_AUD}\n${PREVIEW_AUD}\n` });
    expect(r.status).not.toBe(0);
    expect(changing(wranglerCalls(r))).toEqual([]);
  });

  it("refuses an empty audience tag before changing anything", () => {
    const r = run({ input: `yes\n\n${PREVIEW_AUD}\n` });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/empty/i);
    expect(changing(wranglerCalls(r))).toEqual([]);
  });

  it("refuses two identical audience tags before changing anything", () => {
    const r = run({ input: `yes\n${PROD_AUD}\n${PROD_AUD}\n` });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/identical|different|same/i);
    expect(changing(wranglerCalls(r))).toEqual([]);
  });

  it("never reads the repository .env", () => {
    const r = run();
    expect(r.out).not.toContain("ENV-FILE-TOKEN-MUST-NOT-APPEAR");
  });
});

describe("cms-resources.sh on an empty account", () => {
  it("checks first, then makes exactly the six expected resources, keys and tags, in order", () => {
    const r = run();
    expect(r.status, r.out).toBe(0);
    const calls = wranglerCalls(r);
    const env = "--env-file /dev/null";
    expect(calls).toEqual([
      `whoami --json ${env}`,
      `d1 list --json ${env}`,
      `d1 create dcc-web-content --location wnam ${env}`,
      `d1 create dcc-web-content-preview --location wnam ${env}`,
      `d1 list --json ${env}`,
      `r2 bucket list ${env}`,
      `r2 bucket create dcc-web-media --location wnam ${env}`,
      `r2 bucket create dcc-web-media-preview --location wnam ${env}`,
      `kv namespace list ${env}`,
      `kv namespace create dcc-web-session ${env}`,
      `kv namespace create dcc-web-session-preview ${env}`,
      `kv namespace list ${env}`,
      `secret put EMDASH_ENCRYPTION_KEY --name dcc-web --env "" ${env}`,
      `preview base-config secret put EMDASH_ENCRYPTION_KEY --worker-name dcc-web ${env}`,
      `secret put CF_ACCESS_AUDIENCE --name dcc-web --env "" ${env}`,
      `preview base-config secret put CF_ACCESS_AUDIENCE --worker-name dcc-web ${env}`,
    ]);
    expect(r.calls.filter((c) => c.startsWith("DIRECT"))).toEqual([]);
  });

  it("generates the key twice, pipes each key and each tag into its own put, and prints none of them", () => {
    const r = run();
    expect(r.status, r.out).toBe(0);
    const gen = r.calls.filter((c) => c === "pnpm exec emdash secrets generate");
    expect(gen).toHaveLength(2);
    const fed = [1, 2, 3, 4].map((n) => readFileSync(join(stub, `stdin.${n}`), "utf8").replace(/\n$/, ""));
    expect(fed[0]).toMatch(/^emdash_enc_v1_STUBKEY1_/);
    expect(fed[1]).toMatch(/^emdash_enc_v1_STUBKEY2_/);
    expect(fed[0]).not.toBe(fed[1]);
    expect(fed[2]).toBe(PROD_AUD);
    expect(fed[3]).toBe(PREVIEW_AUD);
    const everything = [r.out, r.calls.join("\n"), readText(join(repo, ".cache", "setup"))].join("\n");
    for (const secret of [...fed, "STUBKEY1", "STUBKEY2", PROD_AUD, PREVIEW_AUD, "AUD-PROD", "AUD-PREV"]) {
      expect(everything, `${secret.slice(0, 12)} must never be printed, logged or put in an argument`).not.toContain(secret);
    }
  });

  it("every wrangler call carries --env-file /dev/null and none uses versions", () => {
    const r = run();
    const wr = r.calls.filter((c) => c.startsWith("pnpm exec wrangler "));
    expect(wr.length).toBeGreaterThan(10);
    for (const c of wr) expect(c).toContain("--env-file /dev/null");
    expect(r.calls.join("\n")).not.toMatch(/versions/);
    // The script's comments may name the banned commands to forbid them; its code may not use them.
    const code = readFileSync(scriptSource, "utf8").split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
    expect(code).not.toMatch(/versions (secret|deploy)/);
    expect(code).not.toMatch(/\bdeploy\b/);
  });

  it("writes IDs and statuses to .cache/setup/cms-resources.json and a log of command names", () => {
    const r = run();
    expect(r.status, r.out).toBe(0);
    const json = JSON.parse(readFileSync(join(repo, ".cache", "setup", "cms-resources.json"), "utf8"));
    expect(json.d1.production).toMatchObject({ name: "dcc-web-content", id: "uuid-dcc-web-content", status: "created" });
    expect(json.d1.preview).toMatchObject({ name: "dcc-web-content-preview", id: "uuid-dcc-web-content-preview", status: "created" });
    expect(json.kv.production).toMatchObject({ name: "dcc-web-session", id: "kvid-dcc-web-session", status: "created" });
    expect(json.kv.preview).toMatchObject({ name: "dcc-web-session-preview", id: "kvid-dcc-web-session-preview", status: "created" });
    expect(json.r2.production).toMatchObject({ name: "dcc-web-media", status: "created" });
    expect(json.r2.preview).toMatchObject({ name: "dcc-web-media-preview", status: "created" });
    const log = readFileSync(join(repo, ".cache", "setup", "cms-resources.log"), "utf8");
    expect(log).toContain("d1 create dcc-web-content");
    expect(log).toContain("secret put EMDASH_ENCRYPTION_KEY");
    // Nothing is written outside .cache/ (the repository files stay as they were).
    expect(existsSync(join(repo, "wrangler.jsonc"))).toBe(false);
  });

  it("ends by printing the four IDs, the team-domain reminder and where each value goes", () => {
    const r = run();
    expect(r.status, r.out).toBe(0);
    for (const id of ["uuid-dcc-web-content", "uuid-dcc-web-content-preview", "kvid-dcc-web-session", "kvid-dcc-web-session-preview"]) {
      expect(r.out).toContain(id);
    }
    expect(r.out).toContain("wrangler.jsonc");
    expect(r.out).toContain("accessTeamDomain");
    expect(r.out).toContain(".cache/setup/cms-resources.json");
    expect(r.out).toContain(".cache/setup/cms-resources.log");
  });
});

describe("cms-resources.sh is safe to repeat", () => {
  it("creates nothing that exists and deletes nothing, but puts the secrets again", () => {
    expect(run().status).toBe(0);
    const first = readFileSync(join(stub, "calls.log"), "utf8").split("\n").filter(Boolean).length;
    const r = run();
    expect(r.status, r.out).toBe(0);
    const second = r.calls.slice(first).filter((c) => c.startsWith("pnpm exec wrangler ")).map((c) => c.replace("pnpm exec wrangler ", ""));
    expect(second.filter((c) => /^(d1|r2 bucket|kv namespace) create/.test(c))).toEqual([]);
    expect(second.filter((c) => /^secret put|^preview base-config secret put/.test(c))).toHaveLength(4);
    expect(r.calls.join("\n")).not.toMatch(/delete|remove|rename/);
    const json = JSON.parse(readFileSync(join(repo, ".cache", "setup", "cms-resources.json"), "utf8"));
    expect(json.d1.production.status).toBe("existing");
    expect(json.d1.production.id).toBe("uuid-dcc-web-content");
    expect(json.r2.preview.status).toBe("existing");
    expect(json.kv.preview.status).toBe("existing");
  });

  it("completes only what is missing after a partial run", () => {
    writeFileSync(join(stub, "d1.txt"), "dcc-web-content uuid-existing-1\ndcc-web-content-preview uuid-existing-2\n");
    writeFileSync(join(stub, "r2.txt"), "dcc-web-media\n");
    const r = run();
    expect(r.status, r.out).toBe(0);
    const made = changing(wranglerCalls(r)).filter((c) => /create/.test(c));
    expect(made.map((c) => c.split(" --")[0])).toEqual([
      "r2 bucket create dcc-web-media-preview",
      "kv namespace create dcc-web-session",
      "kv namespace create dcc-web-session-preview",
    ]);
    expect(r.out).toContain("uuid-existing-1");
  });

  it("never touches resources with other names", () => {
    writeFileSync(join(stub, "d1.txt"), "dcc-web uuid-questions\ndcc-web-preview uuid-questions-preview\n");
    const r = run();
    expect(r.status, r.out).toBe(0);
    expect(r.out).not.toContain("uuid-questions");
    expect(r.calls.join("\n")).not.toMatch(/d1 create dcc-web( |$)|d1 create dcc-web-preview( |$)/);
  });
});

describe("cms-resources.sh stops at the first failure", () => {
  it("names the failed step, creates nothing after it and deletes nothing", () => {
    const r = run({ env: { STUB_FAIL: "r2 bucket create dcc-web-media " } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/r2 bucket create dcc-web-media/);
    expect(r.out).toMatch(/run (this script|it) again/i);
    const calls = wranglerCalls(r);
    expect(calls.some((c) => c.startsWith("kv namespace create"))).toBe(false);
    expect(calls.some((c) => /secret put/.test(c))).toBe(false);
    expect(r.calls.join("\n")).not.toMatch(/delete|remove/);
    expect(r.out).not.toContain(PROD_AUD);
  });

  it("stops when a secret put fails and does not go on to the next one", () => {
    const r = run({ env: { STUB_FAIL: "preview base-config secret put EMDASH_ENCRYPTION_KEY" } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/preview base-config secret put EMDASH_ENCRYPTION_KEY/);
    expect(wranglerCalls(r).filter((c) => c.includes("CF_ACCESS_AUDIENCE"))).toEqual([]);
  });

  it("stops before making anything when a list call fails", () => {
    const r = run({ env: { STUB_FAIL: "d1 list" } });
    expect(r.status).not.toBe(0);
    expect(changing(wranglerCalls(r))).toEqual([]);
  });
});

function readText(dir: string): string {
  if (!existsSync(dir)) return "";
  return readdirSync(dir)
    .map((f) => {
      const p = join(dir, f);
      try {
        return readFileSync(p, "utf8");
      } catch {
        return "";
      }
    })
    .join("\n");
}
