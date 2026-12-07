// Unit tests for scripts/operations/migrate-pages.sh (spec 055, T067, FR-020, FR-020a).
//
// The script is Don's: he runs it against the preview and production sites. These tests never reach
// either. Each run copies the script and its library into a throwaway repository, points its
// `origin` at a second throwaway repository that plays `main` (holding page files and the home photo),
// and puts a stub migration CLI and a stub model step where the script looks for the real ones. Tokens
// and Access headers in the environment are fake; the stubs say which one they received without
// printing it. Set MIGRATE_TEST_BASH=/bin/bash to run the script under macOS's bash 3.2.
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
const scriptSource = join(repoRoot, "scripts", "operations", "migrate-pages.sh");
const libSource = join(repoRoot, "scripts", "operations", "lib", "migrate-round.sh");
const bash = process.env.MIGRATE_TEST_BASH ?? "bash";

const PREVIEW_TOKEN = "PREVIEW-TOKEN-MUST-NOT-APPEAR";
const PROD_TOKEN = "PROD-TOKEN-MUST-NOT-APPEAR";
const ENV_FILE_TOKEN = "ENV-FILE-TOKEN-MUST-NOT-APPEAR";
const PREVIEW_URL = "https://br-pages-dcc-web.example.workers.dev";
const PREVIEW_ACCESS = "PREVIEW-ACCESS-VALUE-MUST-NOT-APPEAR";
const PROD_ACCESS = "PROD-ACCESS-VALUE-MUST-NOT-APPEAR";

// Both stubs append one JSON line to $STUB_DIR/calls.jsonl, so the order of the steps is on record.
// They say which token they got by comparing, never by printing. STUB_ECHO makes each print the
// token, the headers and the preview address, as an error message that quotes a request might.
const COMMON = `
import { appendFileSync } from "node:fs";
const token = process.env.EMDASH_TOKEN;
const which = token === process.env.EXPECT_PREVIEW ? "preview" : token === process.env.EXPECT_PROD ? "prod" : token ? "other" : "none";
const note = (step, extra = {}) => appendFileSync(process.env.STUB_DIR + "/calls.jsonl", JSON.stringify({ step, which, url: process.env.EMDASH_URL, headers: process.env.EMDASH_HEADERS ?? null, previewVisible: process.env.EMDASH_PREVIEW_TOKEN !== undefined || process.env.EMDASH_PREVIEW_HEADERS !== undefined, ...extra }) + "\\n");
const echo = () => { if (process.env.STUB_ECHO) console.log("request to " + process.env.EMDASH_URL + " with " + token + " and " + (process.env.EMDASH_HEADERS ?? "")); };
`;
const MODEL_STUB = `${COMMON}
note("model", { args: process.argv.slice(2) });
echo();
if (process.env.STUB_MODEL_FAIL) { console.log("Model step failed: The path field's stored rule is not one this step knows. Nothing was changed."); process.exit(1); }
console.log("Path rule: changed (replaced the slice 8, commit 2f32aa34 (seed/seed.json); read back equal to seed/seed.json).");
`;
const CLI_STUB = `${COMMON}
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const root = args[args.indexOf("--content-root") + 1];
note("cli", { args, pages: readdirSync(root + "/pages").sort(), photo: existsSync(root + "/../assets/don-coleman.jpg") });
echo();
if (process.env.STUB_CLI_FAIL) { console.error("stub cli failure"); process.exit(1); }
mkdirSync(".cache/migrate-content", { recursive: true });
const report = [
  { collection: "pages", slug: "work-with-me", kind: "draft", message: "was a draft in the file; written as a draft" },
  { collection: "pages", slug: "about", kind: "image-alt", message: "recognition picture has no alt text in the file" },
  { collection: "pages", slug: "about", kind: "skipped", message: "already exists; left unchanged" },
];
if (process.env.STUB_IMAGE_MISSING) report.push({ collection: "pages", slug: "about", kind: "image-missing", message: "a.png could not be uploaded" });
writeFileSync(".cache/migrate-content/report.json", JSON.stringify({ report }));
console.log('Mapped: {"pages":8}');
console.log("Created 8, skipped 0, uploaded 5, terms created 0.");
console.log("Menus: created 8, skipped 0.");
console.log("Page contact:");
console.log("  file:  paragraphs 3, headings 1, list items 0, links 2, pictures 0");
console.log("  entry: paragraphs 2, headings 1, list items 0, links 1, pictures 0");
console.log("  difference, paragraphs 3 to 2: the privacy sentence moved into the template");
console.log("3 report lines written to .cache/migrate-content/report.json");
`;
const DIRECT_STUB = `#!/usr/bin/env bash
echo "DIRECT $(basename "$0") $*" >> "$STUB_DIR/direct.log"
exit 93
`;

type Call = { step: string; which: string; url: string; headers: string | null; previewVisible: boolean; args?: string[]; pages?: string[]; photo?: boolean };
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

function writePages(): void {
  mkdirSync(join(main, "src", "content", "pages", "images", "about"), { recursive: true });
  mkdirSync(join(main, "src", "assets"), { recursive: true });
  writeFileSync(join(main, "src", "content", "pages", "about.mdx"), "---\ntitle: About\n---\nBody\n");
  writeFileSync(join(main, "src", "content", "pages", "index.mdx"), "---\ntitle: Home\n---\nBody\n");
  writeFileSync(join(main, "src", "content", "pages", "images", "about", "a.png"), "png");
  writeFileSync(join(main, "src", "assets", "don-coleman.jpg"), "jpg");
  writeFileSync(join(main, "src", "assets", "other.jpg"), "jpg");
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
  const result = spawnSync(bash, [join(repo, "scripts", "operations", "migrate-pages.sh"), ...(opts.args ?? [])], {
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
    log: logs.length ? readFileSync(join(logDir, logs[logs.length - 1]), "utf8") : null,
    logs,
  };
}

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), "migrate-pages-test-"));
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
  writePages();
  commitMain("pages");
  mkdirSync(join(repo, "scripts", "operations", "lib"), { recursive: true });
  mkdirSync(join(repo, "scripts", "migrate-content"), { recursive: true });
  if (existsSync(scriptSource)) copyFileSync(scriptSource, join(repo, "scripts", "operations", "migrate-pages.sh"));
  copyFileSync(libSource, join(repo, "scripts", "operations", "lib", "migrate-round.sh"));
  writeFileSync(join(repo, "scripts", "operations", "page-model.ts"), MODEL_STUB);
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

describe("migrate-pages.sh source", () => {
  it("is executable and uses the shared round library", () => {
    expect(statSync(scriptSource).mode & 0o111).not.toBe(0);
    expect(readFileSync(scriptSource, "utf8")).toContain("lib/migrate-round.sh");
  });

  it("resolves origin/main to one commit, prints it, archives the page files and the home photo, and uses that folder for both rounds", () => {
    const head = git(main, "rev-parse", "HEAD").stdout.trim();
    const r = run();
    expect(r.status).toBe(0);
    expect(r.out).toContain(head);
    const clis = r.calls.filter((c) => c.step === "cli");
    expect(clis).toHaveLength(2);
    const roots = clis.map((c) => (c.args as string[])[(c.args as string[]).indexOf("--content-root") + 1]);
    expect(roots[0]).toBe(roots[1]);
    expect(roots[0]).toMatch(/\/src\/content$/);
    expect(clis[0].pages).toEqual(["about.mdx", "images", "index.mdx"]);
    // The home photo lives in src/assets, beside src/content (index.mdx names it as ../../assets/don-coleman.jpg).
    expect(clis.map((c) => c.photo)).toEqual([true, true]);
    expect(clis.map((c) => (c.args as string[]).slice(0, 2))).toEqual([["--collection", "pages"], ["--collection", "pages"]]);
  });

  it("takes a named commit and reads that one, not main", () => {
    const first = git(main, "rev-parse", "HEAD").stdout.trim();
    rmSync(join(main, "src", "content", "pages", "about.mdx"));
    commitMain("drop about");
    const r = run({ args: [first] });
    expect(r.status).toBe(0);
    expect(r.out).toContain(first);
    expect(r.calls.find((c) => c.step === "cli")?.pages).toEqual(["about.mdx", "images", "index.mdx"]);
  });

  it("refuses a commit that holds no page files, naming the merge's first parent, before any step", () => {
    git(main, "rm", "-r", "-q", "src/content/pages");
    commitMain("the switch merged");
    const r = run();
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/holds no .*src\/content\/pages/);
    expect(r.out).toMatch(/first parent/i);
    expect(r.calls).toEqual([]);
  });

  it("removes its temporary folder after a good run and after a failed one", () => {
    expect(run().status).toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
    expect(run({ env: { STUB_CLI_FAIL: "1" } }).status).not.toBe(0);
    expect(readdirSync(tmpRoot)).toEqual([]);
  });

  it("refuses an option it does not know (there is no production-only run: the preview round and the pause come first)", () => {
    const r = run({ args: ["--production-only"] });
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/unknown option/i);
    expect(r.calls).toEqual([]);
  });
});

describe("migrate-pages.sh guards", () => {
  it("refuses a preview address that is not a branch preview alias, before any step", () => {
    for (const bad of ["https://www.doncoleman.ca", "https://0123abcd-dcc-web.example.workers.dev", "http://br-dcc-web.example.workers.dev", ""]) {
      const r = run({ env: { EMDASH_PREVIEW_URL: bad } });
      expect(r.status).not.toBe(0);
      expect(r.calls).toEqual([]);
    }
  });

  it("names a version address as the reason when one is given", () => {
    const r = run({ env: { EMDASH_PREVIEW_URL: "https://0123abcd-dcc-web.example.workers.dev" } });
    expect(r.out).toMatch(/version address/i);
  });

  it("sends production's round to https://www.doncoleman.ca only, with production's token", () => {
    const r = run();
    const prod = r.calls.filter((c) => c.which === "prod");
    expect(prod.map((c) => c.step)).toEqual(["model", "cli"]);
    expect(prod.every((c) => c.url === "https://www.doncoleman.ca")).toBe(true);
    const preview = r.calls.filter((c) => c.which === "preview");
    expect(preview.every((c) => c.url === PREVIEW_URL)).toBe(true);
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

describe("migrate-pages.sh rounds", () => {
  it("runs the model step and then the CLI in each round, preview before production", () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(r.calls.map((c) => `${c.which}:${c.step}`)).toEqual(["preview:model", "preview:cli", "prod:model", "prod:cli"]);
  });

  it("gives each round its own token and Access headers and never the other site's", () => {
    const r = run();
    expect(r.calls.map((c) => c.headers)).toEqual([
      `cf-access-token: ${PREVIEW_ACCESS}`,
      `cf-access-token: ${PREVIEW_ACCESS}`,
      `cf-access-token: ${PROD_ACCESS}`,
      `cf-access-token: ${PROD_ACCESS}`,
    ]);
    expect(r.calls.every((c) => !c.previewVisible)).toBe(true);
  });

  it("calls the CLI with only the collection and content root, and the model step with no argument", () => {
    const r = run();
    for (const c of r.calls) {
      if (c.step === "cli") {
        expect(c.args).toHaveLength(4);
        expect((c.args as string[]).join(" ")).not.toMatch(/publish|dev-bypass|dry-run/);
      } else {
        expect(c.args).toEqual([]);
      }
    }
  });

  it("stops at the first pause when nothing is typed: no step runs", () => {
    const r = run({ input: "" });
    expect(r.status).not.toBe(0);
    expect(r.calls).toEqual([]);
  });

  it("pauses between the rounds: with no second yes, production is not touched, and the pause says what Don does first", () => {
    const r = run({ input: "yes\nno\n" });
    expect(r.status).not.toBe(0);
    expect(r.calls.map((c) => c.which)).toEqual(["preview", "preview"]);
    expect(r.out).toMatch(/read each page/i);
    expect(r.out).toMatch(/work with me/i);
  });

  it("prints, for each round, the path rule, the migration lines, the per-page counts and the error count", () => {
    const r = run();
    for (const site of ["Preview", "Production"]) {
      expect(r.out).toContain(`${site} round: Path rule: changed`);
      expect(r.out).toContain(`${site} round: Created 8, skipped 0, uploaded 5, terms created 0. Errors: 0.`);
      expect(r.out).toContain(`${site} round: Menus: created 8, skipped 0.`);
      expect(r.out).toContain("Page contact:");
      expect(r.out).toContain("file:  paragraphs 3, headings 1, list items 0, links 2, pictures 0");
      expect(r.out).toContain("difference, paragraphs 3 to 2: the privacy sentence moved into the template");
    }
  });

  it("lists what Don must do by hand from the report", () => {
    const r = run();
    expect(r.out).toMatch(/about: recognition picture has no alt text/);
  });

  it("stops before the CLI when the model step fails, saying what failed and that nothing was changed", () => {
    const r = run({ env: { STUB_MODEL_FAIL: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.calls.map((c) => c.step)).toEqual(["model"]);
    expect(r.out).toMatch(/model step/i);
    expect(r.out).toMatch(/Nothing was changed/);
  });

  it("stops after a CLI round that fails, before production", () => {
    const r = run({ env: { STUB_CLI_FAIL: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.calls.filter((c) => c.which === "prod")).toEqual([]);
  });

  it("stops after a round that reports a picture that did not upload, before the pause and before production", () => {
    const r = run({ env: { STUB_IMAGE_MISSING: "1" } });
    expect(r.status).not.toBe(0);
    expect(r.calls.filter((c) => c.which === "prod")).toEqual([]);
    expect(r.out).toMatch(/errors: 1|1 error/i);
    expect(r.out).not.toMatch(/Production comes next/);
  });

  it("after a picture error or a count difference the refusal says to delete each draft the report names, and its menu link, then run again (FR-020a)", () => {
    for (const env of [{ STUB_IMAGE_MISSING: "1" }, { STUB_CLI_FAIL: "1" }]) {
      const r = run({ env });
      expect(r.status).not.toBe(0);
      expect(r.out).toMatch(/delete (that|each) draft/i);
      expect(r.out).toMatch(/menu link/i);
      expect(r.out).toMatch(/run this script again/i);
      expect(r.out).not.toMatch(/pages already created are skipped/i);
    }
  });

  it("calls no other tool", () => {
    expect(run().direct).toEqual([]);
  });
});

describe("migrate-pages.sh log and secrets", () => {
  it("writes the commit, the summary lines and the per-page counts to a log under .cache/operations/", () => {
    const head = git(main, "rev-parse", "HEAD").stdout.trim();
    const r = run();
    expect(r.logs).toHaveLength(1);
    expect(r.logs[0]).toMatch(/^migrate-pages-\d{8}T\d{6}Z\.log$/);
    expect(r.log).toContain(head);
    expect(r.log).toContain("Preview round: Path rule: changed");
    expect(r.log).toContain("Production round: Created 8, skipped 0, uploaded 5, terms created 0. Errors: 0.");
    expect(r.log).toContain("  Page contact:");
    expect(r.log).toContain("difference, paragraphs 3 to 2: the privacy sentence moved into the template");
    expect(r.log).toMatch(/about: recognition picture has no alt text/);
    expect(r.out).toContain(`.cache/operations/${r.logs[0]}`);
  });

  it("keeps a token, an Access header value or the preview address out of the output and the log, even when a step quotes them", () => {
    for (const env of [{}, { STUB_ECHO: "1" }, { STUB_ECHO: "1", STUB_MODEL_FAIL: "1" }, { STUB_ECHO: "1", STUB_CLI_FAIL: "1" }]) {
      const r = run({ env });
      for (const text of [r.out, r.log ?? ""]) {
        for (const secret of [PREVIEW_TOKEN, PROD_TOKEN, ENV_FILE_TOKEN, PREVIEW_ACCESS, PROD_ACCESS]) expect(text).not.toContain(secret);
      }
      expect(r.log ?? "").not.toContain("br-pages-dcc-web");
      expect(r.log).not.toBeNull();
    }
    const echoed = run({ env: { STUB_ECHO: "1" } });
    expect(echoed.out).toContain("[redacted]");
  });

  it("records a refusal in the log, with what state things are in", () => {
    const r = run({ env: { STUB_MODEL_FAIL: "1" } });
    expect(r.log).toMatch(/Stopped: .*model step/i);
  });
});
