// Unit tests for scripts/operations/migrate-posts.sh (spec 054, T110, FR-023 "Migration source").
//
// The script is Don's: he runs it against the preview and production sites. These tests never reach
// either. Each run copies the script into a throwaway repository, points its `origin` at a second
// throwaway repository that plays `main` (holding post files), and puts a stub migration CLI where the
// script looks for the real one. Tokens in the environment are fake; the stub records which one each
// round received without ever printing it.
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
const scriptSource = join(repoRoot, "scripts", "operations", "migrate-posts.sh");
const libSource = join(repoRoot, "scripts", "operations", "lib", "migrate-round.sh");

const PREVIEW_TOKEN = "PREVIEW-TOKEN-MUST-NOT-APPEAR";
const PROD_TOKEN = "PROD-TOKEN-MUST-NOT-APPEAR";
const ENV_FILE_TOKEN = "ENV-FILE-TOKEN-MUST-NOT-APPEAR";
const PREVIEW_URL = "https://br-posts-dcc-web.example.workers.dev";
// Cloudflare Access headers (fake). The preview and production are two Access applications, so a
// sign-in for one does not open the other: each round must get its own and never the other's.
const PREVIEW_ACCESS = "PREVIEW-ACCESS-VALUE-MUST-NOT-APPEAR";
const PROD_ACCESS = "PROD-ACCESS-VALUE-MUST-NOT-APPEAR";
const PROD_ACCESS_SECOND = "PROD-SECOND-VALUE-MUST-NOT-APPEAR";

// The stub CLI records one JSON line per call in $STUB_DIR/cli.log. It says which token it got by
// comparing, never by printing. STUB_CLI_FAIL makes it exit 1; STUB_IMAGE_MISSING adds an error line
// to the report file the real CLI writes. It records the Access headers it was given (EMDASH_HEADERS,
// which is what the real CLI reads), and STUB_ECHO_HEADERS makes it print them, as an error message
// that quotes a request might.
const CLI_STUB = `
import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const root = args[args.indexOf("--content-root") + 1];
const token = process.env.EMDASH_TOKEN;
const which = token === process.env.EXPECT_PREVIEW ? "preview" : token === process.env.EXPECT_PROD ? "prod" : token ? "other" : "none";
const posts = readdirSync(root + "/posts").sort();
appendFileSync(process.env.STUB_DIR + "/cli.log", JSON.stringify({ args, url: process.env.EMDASH_URL, which, posts, previewTokenVisible: process.env.EMDASH_PREVIEW_TOKEN !== undefined, headers: process.env.EMDASH_HEADERS ?? null, previewHeadersVisible: process.env.EMDASH_PREVIEW_HEADERS !== undefined }) + "\\n");
if (process.env.STUB_ECHO_HEADERS) console.log("request failed with headers " + (process.env.EMDASH_HEADERS ?? ""));
if (process.env.STUB_CLI_FAIL) { console.error("stub cli failure"); process.exit(1); }
mkdirSync(".cache/migrate-content", { recursive: true });
const report = process.env.STUB_IMAGE_MISSING ? [{ kind: "image-missing", message: "a.png could not be uploaded" }] : [{ kind: "skipped", message: "x" }];
writeFileSync(".cache/migrate-content/report.json", JSON.stringify({ report }));
console.log('Mapped: {"posts":4}');
console.log("Created 4, skipped 1, uploaded 9, terms created 3.");
console.log("1 report lines written to .cache/migrate-content/report.json");
`;

const DIRECT_STUB = `#!/usr/bin/env bash
echo "DIRECT $(basename "$0") $*" >> "$STUB_DIR/calls.log"
exit 93
`;

type Run = { status: number | null; out: string; cli: Array<{ args: string[]; url: string; which: string; posts: string[]; previewTokenVisible: boolean; headers: string | null; previewHeadersVisible: boolean }>; calls: string[] };

let sandbox: string;
let repo: string;
let main: string;
let stub: string;
let tmpRoot: string;
const nodeMajor = process.versions.node.split(".")[0];

const git = (cwd: string, ...args: string[]) =>
  spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" });

function commitMain(message: string): string {
  git(main, "add", "-A");
  git(main, "commit", "-q", "--allow-empty", "-m", message);
  return git(main, "rev-parse", "HEAD").stdout.trim();
}

function writePosts(): void {
  mkdirSync(join(main, "src", "content", "posts", "images", "alpha"), { recursive: true });
  writeFileSync(join(main, "src", "content", "posts", "alpha.mdx"), "---\ntitle: Alpha\n---\nBody\n");
  writeFileSync(join(main, "src", "content", "posts", "beta.mdx"), "---\ntitle: Beta\n---\nBody\n");
  writeFileSync(join(main, "src", "content", "posts", "images", "alpha", "hero.png"), "png");
}

function run(opts: { input?: string; env?: Record<string, string | undefined>; args?: string[]; cwd?: string } = {}): Run {
  const env: Record<string, string> = {
    PATH: `${join(sandbox, "bin")}:${process.env.PATH}`,
    HOME: join(sandbox, "home"),
    TMPDIR: tmpRoot,
    STUB_DIR: stub,
    EXPECT_PREVIEW: PREVIEW_TOKEN,
    EXPECT_PROD: PROD_TOKEN,
    EMDASH_PREVIEW_TOKEN: PREVIEW_TOKEN,
    EMDASH_TOKEN: PROD_TOKEN,
    EMDASH_PREVIEW_URL: PREVIEW_URL,
  };
  for (const [k, v] of Object.entries(opts.env ?? {})) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  const result = spawnSync("bash", [join(repo, "scripts", "operations", "migrate-posts.sh"), ...(opts.args ?? [])], {
    cwd: opts.cwd ?? repo,
    input: opts.input ?? "yes\nyes\n",
    encoding: "utf8",
    timeout: 60_000,
    env,
  });
  const read = (name: string) => (existsSync(join(stub, name)) ? readFileSync(join(stub, name), "utf8").split("\n").filter(Boolean) : []);
  return {
    status: result.status,
    out: `${result.stdout}${result.stderr}`,
    cli: read("cli.log").map((l) => JSON.parse(l)),
    calls: read("calls.log"),
  };
}

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "migrate-posts-test-"));
  repo = join(sandbox, "repo");
  main = join(sandbox, "main");
  stub = join(sandbox, "stub");
  tmpRoot = join(sandbox, "tmp");
  for (const d of [repo, main, stub, tmpRoot, join(sandbox, "home"), join(sandbox, "bin")]) mkdirSync(d, { recursive: true });
  for (const name of ["pnpm", "wrangler", "emdash", "npx", "curl"]) {
    writeFileSync(join(sandbox, "bin", name), DIRECT_STUB);
    chmodSync(join(sandbox, "bin", name), 0o755);
  }
  // "main": a repository with post files and one later commit.
  git(main, "init", "-q", "-b", "main");
  writePosts();
  commitMain("posts");
  // The working checkout: the script, a stub CLI, an unrelated .env, and origin pointing at "main".
  mkdirSync(join(repo, "scripts", "operations"), { recursive: true });
  mkdirSync(join(repo, "scripts", "migrate-content"), { recursive: true });
  copyFileSync(scriptSource, join(repo, "scripts", "operations", "migrate-posts.sh"));
  mkdirSync(join(repo, "scripts", "operations", "lib"), { recursive: true });
  copyFileSync(libSource, join(repo, "scripts", "operations", "lib", "migrate-round.sh"));
  writeFileSync(join(repo, "scripts", "migrate-content", "cli.ts"), CLI_STUB);
  writeFileSync(join(repo, "package.json"), '{ "name": "dcc-web" }\n');
  writeFileSync(join(repo, ".nvmrc"), `${nodeMajor}\n`);
  writeFileSync(join(repo, ".env"), `EMDASH_TOKEN=${ENV_FILE_TOKEN}\n`);
  writeFileSync(join(repo, ".gitignore"), ".cache/\n.env\n");
  git(repo, "init", "-q", "-b", "work");
  git(repo, "add", ".");
  git(repo, "commit", "-q", "-m", "init");
  git(repo, "remote", "add", "origin", main);
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

describe("migrate-posts.sh source", () => {
  it("is executable", () => {
    expect(statSync(scriptSource).mode & 0o111).not.toBe(0);
  });

  it("resolves origin/main to one commit, prints it and uses that folder for both rounds", () => {
    const head = git(main, "rev-parse", "HEAD").stdout.trim();
    const r = run();
    expect(r.status).toBe(0);
    expect(r.out).toContain(head);
    expect(r.cli).toHaveLength(2);
    const roots = r.cli.map((c) => c.args[c.args.indexOf("--content-root") + 1]);
    expect(roots[0]).toBe(roots[1]);
    expect(roots[0]).toMatch(/\/src\/content$/);
    expect(r.cli[0].posts).toEqual(["alpha.mdx", "beta.mdx", "images"]);
    expect(r.cli.map((c) => c.args.slice(0, 2))).toEqual([["--collection", "posts"], ["--collection", "posts"]]);
  });

  it("takes a named commit and reads that one, not main", () => {
    const first = git(main, "rev-parse", "HEAD").stdout.trim();
    rmSync(join(main, "src", "content", "posts", "beta.mdx"));
    commitMain("drop beta");
    const r = run({ args: [first] });
    expect(r.status).toBe(0);
    expect(r.out).toContain(first);
    expect(r.cli[0].posts).toEqual(["alpha.mdx", "beta.mdx", "images"]);
  });

  it("refuses when the commit holds no post files, naming the fix, before any round", () => {
    git(main, "rm", "-r", "-q", "src/content/posts");
    commitMain("the switch merged");
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/holds no .*src\/content\/posts/);
    expect(r.out).toMatch(/first parent/i);
    expect(r.cli).toEqual([]);
  });

  it("removes its temporary folder after a good run and after a failed one", () => {
    expect(run().status).toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
    const failed = run({ env: { STUB_CLI_FAIL: "1" } });
    expect(failed.status).not.toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
    git(main, "rm", "-r", "-q", "src/content/posts");
    commitMain("gone");
    expect(run().status).not.toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
  });
});

describe("migrate-posts.sh pauses and rounds", () => {
  it("stops at the first pause when nothing is typed: no round runs", () => {
    const r = run({ input: "" });
    expect(r.status).not.toBe(0);
    expect(r.cli).toEqual([]);
  });

  it("states what it will do, then runs the preview round with the preview token only", () => {
    const r = run({ input: "yes\nno\n" });
    expect(r.status).not.toBe(0);
    expect(r.cli).toHaveLength(1);
    expect(r.cli[0].which).toBe("preview");
    expect(r.cli[0].url).toBe(PREVIEW_URL);
    expect(r.out).toMatch(/preview/i);
    expect(r.out).toMatch(/draft/i);
  });

  it("pauses for Don to read the drafts, then runs production with the production token", () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(r.cli.map((c) => c.which)).toEqual(["preview", "prod"]);
    expect(r.cli[1].url).toBe("https://www.doncoleman.ca");
    expect(r.cli.every((c) => !c.previewTokenVisible)).toBe(true);
    const at = (needle: RegExp) => r.out.search(needle);
    expect(at(/read each draft/i)).toBeGreaterThan(-1);
  });

  it("prints each round's summary line with an error count", () => {
    const r = run();
    const lines = r.out.match(/^(Preview|Production) round: Created 4, skipped 1, uploaded 9, terms created 3\. Errors: 0\.$/gm);
    expect(lines).toHaveLength(2);
  });

  it("never prints a token or the .env file, and calls no other tool", () => {
    const r = run();
    for (const secret of [PREVIEW_TOKEN, PROD_TOKEN, ENV_FILE_TOKEN]) expect(r.out).not.toContain(secret);
    expect(r.calls).toEqual([]);
    const failed = run({ env: { STUB_CLI_FAIL: "1" } });
    for (const secret of [PREVIEW_TOKEN, PROD_TOKEN, ENV_FILE_TOKEN]) expect(failed.out).not.toContain(secret);
  });

  it("gives each round its own Access headers and never the other site's", () => {
    const r = run({
      env: { EMDASH_PREVIEW_HEADERS: `cf-access-token: ${PREVIEW_ACCESS}`, EMDASH_HEADERS: `cf-access-token: ${PROD_ACCESS}` },
    });
    expect(r.status).toBe(0);
    expect(r.cli.map((c) => c.headers)).toEqual([`cf-access-token: ${PREVIEW_ACCESS}`, `cf-access-token: ${PROD_ACCESS}`]);
    expect(r.cli.every((c) => !c.previewHeadersVisible)).toBe(true);
  });

  it("sends a round no Access headers when only the other site's are set", () => {
    const onlyProd = run({ env: { EMDASH_HEADERS: `cf-access-token: ${PROD_ACCESS}` } });
    expect(onlyProd.cli.map((c) => c.headers)).toEqual([null, `cf-access-token: ${PROD_ACCESS}`]);
    // The stub's log holds both runs, so the second run's two calls are the last two lines.
    const onlyPreview = run({ env: { EMDASH_PREVIEW_HEADERS: `cf-access-token: ${PREVIEW_ACCESS}` } });
    expect(onlyPreview.cli.slice(-2).map((c) => c.headers)).toEqual([`cf-access-token: ${PREVIEW_ACCESS}`, null]);
  });

  it("says before each round whether Access headers will be sent, without their values", () => {
    const r = run({ env: { EMDASH_PREVIEW_HEADERS: `cf-access-token: ${PREVIEW_ACCESS}` } });
    expect(r.out).toMatch(/EMDASH_PREVIEW_HEADERS[^\n]*\bset\b/);
    expect(r.out).toMatch(/EMDASH_HEADERS[^\n]*not set/);
    expect(r.out).not.toContain(PREVIEW_ACCESS);
  });

  it("never prints an Access header value, even when the CLI's own output quotes one", () => {
    const r = run({
      env: {
        STUB_ECHO_HEADERS: "1",
        EMDASH_PREVIEW_HEADERS: `cf-access-token: ${PREVIEW_ACCESS}`,
        EMDASH_HEADERS: `CF-Access-Client-Id: ${PROD_ACCESS}\nCF-Access-Client-Secret: ${PROD_ACCESS_SECOND}`,
      },
    });
    expect(r.status).toBe(0);
    for (const secret of [PREVIEW_ACCESS, PROD_ACCESS, PROD_ACCESS_SECOND]) expect(r.out).not.toContain(secret);
    expect(r.out).toContain("[redacted]");
  });

  it("does not let a repository .env token stand in for the intended one", () => {
    const r = run({ env: { EMDASH_PREVIEW_TOKEN: undefined } });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/EMDASH_PREVIEW_TOKEN/);
    expect(r.cli).toEqual([]);
    const noProd = run({ env: { EMDASH_TOKEN: undefined } });
    expect(noProd.status).not.toBe(0);
    expect(noProd.out).toMatch(/EMDASH_TOKEN/);
    expect(noProd.cli).toEqual([]);
  });

  it("refuses a preview address that is not a branch preview alias", () => {
    for (const bad of ["https://www.doncoleman.ca", "https://0123abcd-dcc-web.example.workers.dev", ""]) {
      const r = run({ env: { EMDASH_PREVIEW_URL: bad } });
      expect(r.status).not.toBe(0);
      expect(r.cli).toEqual([]);
    }
  });

  it("calls the CLI with only the collection and content root: creating drafts is all it can do", () => {
    const r = run();
    for (const c of r.cli) {
      expect(c.args).toHaveLength(4);
      expect(c.args.join(" ")).not.toMatch(/publish|dev-bypass|dry-run/);
    }
  });

  it("stops after a round that fails, before production", () => {
    const r = run({ env: { STUB_CLI_FAIL: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.cli).toHaveLength(1);
  });

  it("stops after a round that reports an error line, before production", () => {
    const r = run({ env: { STUB_IMAGE_MISSING: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.cli).toHaveLength(1);
    expect(r.out).toMatch(/errors: 1/i);
  });

  it("refuses outside the repository root and on the wrong Node major, before anything runs", () => {
    const elsewhere = join(sandbox, "elsewhere");
    mkdirSync(elsewhere);
    const away = run({ cwd: elsewhere });
    expect(away.status).not.toBe(0);
    expect(away.out).toMatch(/repository root/i);
    writeFileSync(join(repo, ".nvmrc"), "99\n");
    const wrong = run();
    expect(wrong.status).not.toBe(0);
    expect(wrong.out).toMatch(/Node/);
    expect(wrong.cli).toEqual([]);
  });
});
