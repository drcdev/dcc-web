// Unit tests for scripts/operations/migrate-home-about.sh (specs/057-last-content-from-emdash, T017; contracts/
// removal-and-tooling.md MR1 to MR6; FR-018 to FR-020).
//
// The script is Don's: he runs it against the preview and production sites. These tests never reach either. Each run
// copies the script and its library into a throwaway repository, points its `origin` at a second throwaway repository
// that plays `main` (holding the career, reading-path and Now files), and puts a stub migration CLI where the script
// looks for the real one. Tokens and Access headers in the environment are fake; the stub says which one it received
// without printing it. There is no model step in this round. The three sibling round tests
// (migrate-{posts,pages,projects}-round.test.ts) stay green and are not changed.
// Set MIGRATE_TEST_BASH=/bin/bash to run the script under macOS's bash 3.2.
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
const scriptSource = join(repoRoot, "scripts", "operations", "migrate-home-about.sh");
const libSource = join(repoRoot, "scripts", "operations", "lib", "migrate-round.sh");
const bash = process.env.MIGRATE_TEST_BASH ?? "bash";

const PREVIEW_TOKEN = "PREVIEW-TOKEN-MUST-NOT-APPEAR";
const PROD_TOKEN = "PROD-TOKEN-MUST-NOT-APPEAR";
const ENV_FILE_TOKEN = "ENV-FILE-TOKEN-MUST-NOT-APPEAR";
const PREVIEW_URL = "https://br-home-about-dcc-web.example.workers.dev";
const PREVIEW_ACCESS = "PREVIEW-ACCESS-VALUE-MUST-NOT-APPEAR";
const PROD_ACCESS = "PROD-ACCESS-VALUE-MUST-NOT-APPEAR";

// The stub CLI appends one JSON line to $STUB_DIR/calls.jsonl, so the order of the steps is on record. It says which
// token it got by comparing, never by printing. STUB_ECHO makes it print the token, the headers and the preview
// address, as an error message that quotes a request might.
const CLI_STUB = `
import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
const token = process.env.EMDASH_TOKEN;
const which = token === process.env.EXPECT_PREVIEW ? "preview" : token === process.env.EXPECT_PROD ? "prod" : token ? "other" : "none";
const args = process.argv.slice(2);
const root = args[args.indexOf("--content-root") + 1];
appendFileSync(process.env.STUB_DIR + "/calls.jsonl", JSON.stringify({
  step: "cli", which, url: process.env.EMDASH_URL, headers: process.env.EMDASH_HEADERS ?? null,
  previewVisible: process.env.EMDASH_PREVIEW_TOKEN !== undefined || process.env.EMDASH_PREVIEW_HEADERS !== undefined,
  args, career: readdirSync(root + "/career").sort(), paths: readdirSync(root + "/reading-paths").sort(), now: readdirSync(root + "/now").sort(),
}) + "\\n");
if (process.env.STUB_ECHO) console.log("request to " + process.env.EMDASH_URL + " with " + token + " and " + (process.env.EMDASH_HEADERS ?? ""));
if (process.env.STUB_CLI_FAIL) { console.error("stub cli failure"); process.exit(1); }
if (process.env.STUB_CLI_PARTIAL) {
  console.log("Created 1, skipped 0, uploaded 0, terms created 0.");
  console.log("Created before the error: career_steps/01-first-role");
  console.log("ERROR [create-failed] career_steps/02-second-role: the second create broke");
  process.exit(1);
}
mkdirSync(".cache/migrate-content", { recursive: true });
const report = [
  { collection: "reading_paths", slug: "start-here", kind: "path-item", message: "item 3: post gone-post is missing on the target site, so it is not linked" },
  { collection: "career_steps", slug: "02-second-role", kind: "relation", message: "related post every-part is missing on the target site" },
  { collection: "career_steps", slug: "01-first-role", kind: "award-link", message: "award Insecure: the link is not https, so it is kept as text" },
  { collection: "now", slug: "now", kind: "now-link", message: "the open-to line has text after the link: the whole body is the sentence and the label is empty" },
  { collection: "career_steps", slug: "01-first-role", kind: "skipped", message: "already exists; left unchanged" },
];
if (process.env.STUB_IMAGE_MISSING) report.push({ collection: "career_steps", slug: "01-first-role", kind: "image-missing", message: "a.png could not be uploaded" });
writeFileSync(".cache/migrate-content/report.json", JSON.stringify({ report }));
console.log('Mapped: {"career_steps":2,"reading_paths":1,"now":1}');
console.log("Created 4, skipped 0, uploaded 0, terms created 3.");
console.log("5 report lines written to .cache/migrate-content/report.json");
`;
const DIRECT_STUB = `#!/usr/bin/env bash
echo "DIRECT $(basename "$0") $*" >> "$STUB_DIR/direct.log"
exit 93
`;

type Call = {
  step: string;
  which: string;
  url: string;
  headers: string | null;
  previewVisible: boolean;
  args: string[];
  career: string[];
  paths: string[];
  now: string[];
};
type Run = { status: number | null; out: string; calls: Call[]; direct: string[]; log: string | null; logs: string[] };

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

function writeContent(): void {
  for (const dir of ["career", "reading-paths", "now"]) mkdirSync(join(main, "src", "content", dir), { recursive: true });
  writeFileSync(join(main, "src", "content", "career", "01-first-role.yaml"), "role: First\n");
  writeFileSync(join(main, "src", "content", "career", "02-second-role.yaml"), "role: Second\n");
  writeFileSync(join(main, "src", "content", "reading-paths", "start-here.yaml"), "title: Start here\n");
  writeFileSync(join(main, "src", "content", "now", "now.mdx"), "Working on things.\n");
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
    EMDASH_PREVIEW_HEADERS: `cf-access-token: ${PREVIEW_ACCESS}`,
    EMDASH_HEADERS: `cf-access-token: ${PROD_ACCESS}`,
  };
  for (const [k, v] of Object.entries(opts.env ?? {})) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  const result = spawnSync(bash, [join(repo, "scripts", "operations", "migrate-home-about.sh"), ...(opts.args ?? [])], {
    cwd: opts.cwd ?? repo,
    input: opts.input ?? "yes\nyes\n",
    encoding: "utf8",
    timeout: 60_000,
    env,
  });
  const read = (name: string) => (existsSync(join(stub, name)) ? readFileSync(join(stub, name), "utf8").split("\n").filter(Boolean) : []);
  const logDir = join(repo, ".cache", "operations");
  const logs = existsSync(logDir) ? readdirSync(logDir).filter((f) => f.endsWith(".log")).sort() : [];
  return {
    status: result.status,
    out: `${result.stdout}${result.stderr}`,
    calls: read("calls.jsonl").map((l) => JSON.parse(l)),
    direct: read("direct.log"),
    log: logs.length ? readFileSync(join(logDir, logs[logs.length - 1]!), "utf8") : null,
    logs,
  };
}

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "migrate-home-about-test-"));
  repo = join(sandbox, "repo");
  main = join(sandbox, "main");
  stub = join(sandbox, "stub");
  tmpRoot = join(sandbox, "tmp");
  for (const d of [repo, main, stub, tmpRoot, join(sandbox, "home"), join(sandbox, "bin")]) mkdirSync(d, { recursive: true });
  for (const name of ["pnpm", "wrangler", "emdash", "npx", "curl"]) {
    writeFileSync(join(sandbox, "bin", name), DIRECT_STUB);
    chmodSync(join(sandbox, "bin", name), 0o755);
  }
  git(main, "init", "-q", "-b", "main");
  writeContent();
  commitMain("content");
  mkdirSync(join(repo, "scripts", "operations", "lib"), { recursive: true });
  mkdirSync(join(repo, "scripts", "migrate-content"), { recursive: true });
  // Until the script exists the copy is skipped, so each test fails on its own assertion (the first one says why).
  if (existsSync(scriptSource)) copyFileSync(scriptSource, join(repo, "scripts", "operations", "migrate-home-about.sh"));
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

describe("migrate-home-about.sh source", () => {
  it("exists and is executable", () => {
    expect(existsSync(scriptSource)).toBe(true);
    expect(statSync(scriptSource).mode & 0o111).not.toBe(0);
  });

  it("resolves origin/main to one commit, prints it and reads the three folders from it for both rounds (MR2)", () => {
    const head = git(main, "rev-parse", "HEAD").stdout.trim();
    const r = run();
    expect(r.status).toBe(0);
    expect(r.out).toContain(head);
    const clis = r.calls.filter((c) => c.step === "cli");
    expect(clis).toHaveLength(2);
    const root = (c: Call) => c.args[c.args.indexOf("--content-root") + 1];
    expect(root(clis[0]!)).toBe(root(clis[1]!));
    expect(root(clis[0]!)).toMatch(/\/src\/content$/);
    for (const c of clis) {
      expect(c.career).toEqual(["01-first-role.yaml", "02-second-role.yaml"]);
      expect(c.paths).toEqual(["start-here.yaml"]);
      expect(c.now).toEqual(["now.mdx"]);
    }
  });

  it("calls the CLI with the three collections and the content root, and nothing that publishes (MR2)", () => {
    const r = run();
    for (const c of r.calls) {
      expect(c.args.slice(0, 6)).toEqual(["--collection", "career_steps", "--collection", "reading_paths", "--collection", "now"]);
      expect(c.args[6]).toBe("--content-root");
      expect(c.args).toHaveLength(8);
      expect(c.args.join(" ")).not.toMatch(/publish|dev-bypass|dry-run/);
    }
  });

  it("takes a named commit and reads that one, not main", () => {
    const first = git(main, "rev-parse", "HEAD").stdout.trim();
    rmSync(join(main, "src", "content", "career", "02-second-role.yaml"));
    commitMain("drop a step");
    const r = run({ args: [first] });
    expect(r.status).toBe(0);
    expect(r.out).toContain(first);
    expect(r.calls.find((c) => c.step === "cli")?.career).toEqual(["01-first-role.yaml", "02-second-role.yaml"]);
  });

  it("refuses when main holds no career folder and no commit is named, naming <merge>^1, before any step (MR4)", () => {
    git(main, "rm", "-r", "-q", "src/content/career", "src/content/reading-paths", "src/content/now");
    commitMain("the switch merged");
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/holds no src\/content\/career/);
    expect(r.out).toContain("<merge>^1");
    expect(r.calls).toEqual([]);
  });

  it("removes its temporary folder after a good run and after a failed one", () => {
    expect(run().status).toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
    expect(run({ env: { STUB_CLI_FAIL: "1" } }).status).not.toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
  });
});

describe("migrate-home-about.sh guards (MR1)", () => {
  it("refuses a missing preview address, a version address or a production address, before any step", () => {
    const bad = [
      "",
      "https://0123abcd-dcc-web.example.workers.dev",
      "https://www.doncoleman.ca",
      "https://doncoleman.ca",
      "http://br-dcc-web.example.workers.dev",
    ];
    for (const url of bad) {
      const r = run({ env: { EMDASH_PREVIEW_URL: url } });
      expect(r.status, `preview address "${url}"`).not.toBe(0);
      expect(r.calls, `preview address "${url}"`).toEqual([]);
    }
  });

  it("names a version address as the reason when one is given", () => {
    const r = run({ env: { EMDASH_PREVIEW_URL: "https://0123abcd-dcc-web.example.workers.dev" } });
    expect(r.out).toMatch(/version address/i);
  });

  it("sends production's round to https://www.doncoleman.ca only, with production's token", () => {
    const r = run();
    const prod = r.calls.filter((c) => c.which === "prod");
    expect(prod).toHaveLength(1);
    expect(prod[0]!.url).toBe("https://www.doncoleman.ca");
    expect(r.calls.filter((c) => c.which === "preview").every((c) => c.url === PREVIEW_URL)).toBe(true);
  });

  it("does not let a repository .env token stand in for the intended one", () => {
    const noPreview = run({ env: { EMDASH_PREVIEW_TOKEN: undefined } });
    expect(noPreview.status).not.toBe(0);
    expect(noPreview.out).toMatch(/EMDASH_PREVIEW_TOKEN/);
    expect(noPreview.calls).toEqual([]);
    const noProd = run({ env: { EMDASH_TOKEN: undefined } });
    expect(noProd.status).not.toBe(0);
    expect(noProd.out).toMatch(/EMDASH_TOKEN/);
    expect(noProd.calls).toEqual([]);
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
    expect(wrong.calls).toEqual([]);
  });
});

describe("migrate-home-about.sh rounds (MR2, MR6)", () => {
  it("runs the preview round, pauses, then runs the production round, each after its own typed yes", () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(r.calls.map((c) => c.which)).toEqual(["preview", "prod"]);
    expect(r.out.match(/Created 4, skipped 0, uploaded 0, terms created 3\./g)).toHaveLength(2);
  });

  it("gives each round its own token and Access headers and never the other site's", () => {
    const r = run();
    expect(r.calls.map((c) => c.headers)).toEqual([`cf-access-token: ${PREVIEW_ACCESS}`, `cf-access-token: ${PROD_ACCESS}`]);
    expect(r.calls.every((c) => !c.previewVisible)).toBe(true);
  });

  it("stops at the first pause when nothing is typed: no step runs", () => {
    const r = run({ input: "" });
    expect(r.status).not.toBe(0);
    expect(r.calls).toEqual([]);
  });

  it("pauses between the rounds: with no second yes, production is not touched", () => {
    const r = run({ input: "yes\nno\n" });
    expect(r.status).not.toBe(0);
    expect(r.calls.map((c) => c.which)).toEqual(["preview"]);
  });

  it("says at the production pause that edits to career steps, reading paths and Now are frozen until the comparison passes (FR-021a)", () => {
    const r = run({ input: "yes\nno\n" });
    expect(r.out.replace(/\s+/g, " ")).toMatch(/career steps, reading paths and Now are frozen from this round until the address comparison passes/);
  });

  it("prints, for each round, the migration line and the error count", () => {
    const r = run();
    for (const site of ["Preview", "Production"]) {
      expect(r.out).toContain(`${site} round: Created 4, skipped 0, uploaded 0, terms created 3. Errors: 0.`);
    }
  });

  it("prints the path-item, relation, award-link and Now lines for Don, and not the skipped one (MR6)", () => {
    const r = run();
    expect(r.out).toMatch(/start-here: item 3: post gone-post is missing on the target site/);
    expect(r.out).toMatch(/02-second-role: related post every-part is missing on the target site/);
    expect(r.out).toMatch(/01-first-role: award Insecure: the link is not https/);
    expect(r.out).toMatch(/now: the open-to line has text after the link/);
    expect(r.out).not.toMatch(/already exists; left unchanged/);
  });

  it("stops after a CLI round that fails, before production", () => {
    const r = run({ env: { STUB_CLI_FAIL: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.calls.filter((c) => c.which === "prod")).toEqual([]);
  });

  it("stops after a round that reports an error line, before production", () => {
    const r = run({ env: { STUB_IMAGE_MISSING: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.calls.filter((c) => c.which === "prod")).toEqual([]);
    expect(r.out).toMatch(/Errors: 1|1 error/i);
  });

  it("calls no other tool", () => {
    expect(run().direct).toEqual([]);
  });
});

describe("migrate-home-about.sh production-only and the preview record (MR3)", () => {
  it("refuses a production-only run when no preview round has completed", () => {
    const r = run({ args: ["--production-only"] });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/preview round/i);
    expect(r.calls).toEqual([]);
  });

  it("runs production alone after a completed preview round on the same commit, and refuses on another commit", () => {
    expect(run().status).toBe(0);
    const before = run({ args: ["--production-only"], input: "yes\n" });
    expect(before.status).toBe(0);
    expect(before.calls.slice(-1).map((c) => c.which)).toEqual(["prod"]);
    writeFileSync(join(main, "src", "content", "now", "extra.mdx"), "More.\n");
    commitMain("a later commit");
    const after = run({ args: ["--production-only"], input: "yes\n" });
    expect(after.status).not.toBe(0);
    expect(after.out).toMatch(/different commit|not the commit/i);
  });

  it("does not record the preview round as complete when it failed", () => {
    expect(run({ env: { STUB_CLI_FAIL: "1" } }).status).not.toBe(0);
    const r = run({ args: ["--production-only"], input: "yes\n" });
    expect(r.status).not.toBe(0);
    expect(r.calls.filter((c) => c.which === "prod")).toEqual([]);
  });
});

describe("migrate-home-about.sh log and secrets (MR5)", () => {
  it("lists what a round that stopped part way created, on the screen and in the log, with no token (FR-019a)", () => {
    const r = run({ env: { STUB_CLI_PARTIAL: "1" } });
    expect(r.status).not.toBe(0);
    for (const text of [r.out, r.log ?? ""]) {
      expect(text).toContain("Created 1, skipped 0, uploaded 0, terms created 0.");
      expect(text).toContain("Created before the error: career_steps/01-first-role");
      expect(text).not.toContain(PREVIEW_TOKEN);
      expect(text).not.toContain(PROD_TOKEN);
    }
  });

  it("writes the commit and the summary lines to .cache/operations/migrate-home-about-<UTC>.log", () => {
    const head = git(main, "rev-parse", "HEAD").stdout.trim();
    const r = run();
    expect(r.logs).toHaveLength(1);
    expect(r.logs[0]).toMatch(/^migrate-home-about-\d{8}T\d{6}Z\.log$/);
    expect(r.log).toContain(head);
    expect(r.log).toContain("Preview round: Created 4, skipped 0, uploaded 0, terms created 3. Errors: 0.");
    expect(r.log).toContain("Production round: Created 4, skipped 0, uploaded 0, terms created 3. Errors: 0.");
    expect(r.log).toMatch(/start-here: item 3: post gone-post is missing/);
    expect(r.out).toContain(`.cache/operations/${r.logs[0]}`);
  });

  it("keeps a token, an Access header value or the preview address out of the output and the log, even when the CLI quotes them", () => {
    for (const env of [{}, { STUB_ECHO: "1" }, { STUB_ECHO: "1", STUB_CLI_FAIL: "1" }]) {
      const r = run({ env });
      expect(r.log).not.toBeNull();
      for (const text of [r.out, r.log ?? ""]) {
        for (const secret of [PREVIEW_TOKEN, PROD_TOKEN, ENV_FILE_TOKEN, PREVIEW_ACCESS, PROD_ACCESS]) expect(text).not.toContain(secret);
      }
      expect(r.log ?? "").not.toContain("br-home-about-dcc-web");
    }
    expect(run({ env: { STUB_ECHO: "1" } }).out).toContain("[redacted]");
  });
});
