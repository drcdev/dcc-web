// Unit tests for scripts/run-guarded.sh, the guard that runs heavy commands (Vitest, Playwright,
// `astro build`, `verify`) in their own process group and kills the whole group when the time,
// memory or swap-growth limit trips.
//
// No test creates real memory pressure. Each case copies the script into a throwaway repository,
// puts stub `sysctl` and `ps` executables first on PATH, gives the guard a temporary HOME (so it
// finds no nvm) and runs it with short sample and grace intervals. The memory limit is proven
// with `RUN_MEM_LIMIT_MB=0` (any live group holds more than 0 MB), the swap limit with a `sysctl`
// stub whose "used" figure grows on every call. The stub `ps` waits (when a case asks) until the guarded command
// has recorded its PIDs and then runs the real `ps`, so a limit never trips before the child and
// grandchild exist. Every case also checks that neither recorded PID is alive afterwards, and the
// cleanup kills any survivor so a failing assertion leaves no stray process.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const scriptSource = join(repoRoot, "scripts", "run-guarded.sh");

// The guarded command: starts a grandchild, records "<own pid> <grandchild pid>" (atomically), then
// waits. Mode "ignoreterm" makes the grandchild ignore SIGTERM; "exit3" exits 3 straight away;
// "detached" makes the grandchild lead its OWN process group and session (as Playwright's browsers
// and webServer do) and only records the PIDs once that has happened.
const HELPER = `#!/usr/bin/env bash
mode="$2"
if [ "$mode" = "exit3" ]; then exit 3; fi
if [ "$mode" = "detached" ]; then
  perl -e 'use POSIX; POSIX::setsid(); exec "sleep", "60"' &
  mine=$(/bin/ps -o pgid= -p $$ | tr -d ' ')
  for _ in $(seq 1 100); do
    [ "$(/bin/ps -o pgid= -p $! | tr -d ' ')" != "$mine" ] && break
    sleep 0.05
  done
elif [ "$mode" = "ignoreterm" ]; then
  bash -c 'trap "" TERM; while :; do sleep 1; done' &
else
  sleep 60 &
fi
echo "$$ $!" > "$1.tmp" && mv "$1.tmp" "$1"
wait
`;

// Stub sysctl: "used" grows by 100 MB per call in "grow" mode, stays at 500 MB in "flat" mode,
// and prints nothing and fails in "none" mode (as on a machine with no vm.swapusage).
const SYSCTL_STUB = `#!/usr/bin/env bash
case "$SWAP_MODE" in
  none) exit 1 ;;
  grow) n=$(( $(cat "$STUB_DIR/swap" 2>/dev/null || echo 500) + 100 )); echo "$n" > "$STUB_DIR/swap" ;;
  *) n=500 ;;
esac
echo "total = 4096.00M  used = $n.00M  free = 3596.00M  (encrypted)"
`;

// Stub ps: when PS_WAIT=1 (cases whose helper records PIDs), wait up to 5 s for the PID record so
// no kill can come before the recorded processes exist; then run the real ps. When PS_BIG_DETACHED=1
// the recorded second PID (the detached process) is reported with a huge rss in the fourth column,
// the format the guard asks for (pid, ppid, pgid, rss), so only counting it can trip a memory limit.
const PS_STUB = `#!/usr/bin/env bash
if [ "$PS_WAIT" = "1" ]; then
  for _ in $(seq 1 100); do [ -s "$PIDS_FILE" ] && break; sleep 0.05; done
fi
if [ "$PS_BIG_DETACHED" = "1" ] && [ -s "$PIDS_FILE" ]; then
  /bin/ps "$@" | awk -v d="$(cut -d' ' -f2 "$PIDS_FILE")" '$1 == d { $4 = 5000000 } { print }'
  exit 0
fi
exec /bin/ps "$@"
`;

type Result = { code: number | null; stdout: string; stderr: string };

let tmp: string;
let repo: string;
let pidsFile: string;
let children: ChildProcess[];

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "run-guarded-"));
  repo = join(tmp, "repo");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(join(tmp, "stubs"));
  mkdirSync(join(tmp, "home"));
  copyFileSync(scriptSource, join(repo, "scripts", "run-guarded.sh"));
  writeFileSync(join(tmp, "stubs", "sysctl"), SYSCTL_STUB);
  writeFileSync(join(tmp, "stubs", "ps"), PS_STUB);
  chmodSync(join(tmp, "stubs", "sysctl"), 0o755);
  chmodSync(join(tmp, "stubs", "ps"), 0o755);
  writeFileSync(join(tmp, "helper.sh"), HELPER);
  pidsFile = join(tmp, "pids");
  children = [];
});

afterEach(() => {
  for (const child of children) if (child.exitCode === null) child.kill("SIGKILL");
  for (const pid of recordedPids()) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
  rmSync(tmp, { recursive: true, force: true });
});

function recordedPids(): number[] {
  if (!existsSync(pidsFile)) return [];
  return readFileSync(pidsFile, "utf8").trim().split(/\s+/).map(Number);
}

function runGuard(
  args: string[],
  env: Record<string, string> = {},
  onStart?: (child: ChildProcess) => void,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const child = spawn("bash", [join(repo, "scripts", "run-guarded.sh"), ...args], {
      env: {
        ...process.env,
        PATH: `${join(tmp, "stubs")}:${process.env.PATH ?? ""}`,
        HOME: join(tmp, "home"),
        STUB_DIR: tmp,
        PIDS_FILE: pidsFile,
        SWAP_MODE: "flat",
        PS_WAIT: args.includes(join(tmp, "helper.sh")) && !args.includes("exit3") ? "1" : "0",
        RUN_INTERVAL_SECS: "0.2",
        RUN_GRACE_SECS: "1",
        ...env,
      },
    });
    children.push(child);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => (stdout += d));
    child.stderr.on("data", (d: Buffer) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    onStart?.(child);
  });
}

const helper = (mode: string) => ["bash", join(tmp, "helper.sh"), pidsFile, mode];

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function expectAllGone(): Promise<void> {
  const pids = recordedPids();
  expect(pids).toHaveLength(2);
  const deadline = Date.now() + 2000;
  while (pids.some(alive) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  for (const pid of pids) expect(alive(pid), `pid ${pid} still alive`).toBe(false);
}

// The result lines, in order: RUN_KILLED (optional), RUN_PEAK_MB, RUN_EXIT.
function resultLines(stdout: string): string[] {
  return stdout.split("\n").filter((l) => /^RUN_(KILLED|PEAK_MB|EXIT)=/.test(l));
}

function expectKilled(result: Result, reason: string, exit = 137): void {
  const lines = resultLines(result.stdout);
  expect(lines).toHaveLength(3);
  expect(lines[0]).toMatch(new RegExp(`^RUN_KILLED=${reason}`));
  expect(lines[1]).toMatch(/^RUN_PEAK_MB=\d+$/);
  expect(lines[2]).toBe(`RUN_EXIT=${exit}`);
  expect(result.code).toBe(exit);
}

describe("scripts/run-guarded.sh", () => {
  it("criterion 2: the time limit kills the whole process group", async () => {
    const result = await runGuard(["1", ...helper("plain")]);
    expectKilled(result, "TIMEOUT");
    await expectAllGone();
  }, 15_000);

  it("criterion 2: the memory limit kills the whole process group", async () => {
    const result = await runGuard(["30", ...helper("plain")], { RUN_MEM_LIMIT_MB: "0" });
    expectKilled(result, "MEMORY_LIMIT");
    await expectAllGone();
  }, 15_000);

  it("criterion 2: swap growth kills the whole process group", async () => {
    const result = await runGuard(["30", ...helper("plain")], {
      SWAP_MODE: "grow",
      RUN_SWAP_LIMIT_MB: "10",
    });
    expectKilled(result, "SWAP_GROWTH");
    await expectAllGone();
  }, 15_000);

  it("criterion 3: a grandchild that ignores SIGTERM is killed after the grace period", async () => {
    const result = await runGuard(["1", ...helper("ignoreterm")]);
    expectKilled(result, "TIMEOUT");
    await expectAllGone();
  }, 15_000);

  it("a detached process in its own process group is killed too on the time limit", async () => {
    const result = await runGuard(["1", ...helper("detached")]);
    expectKilled(result, "TIMEOUT");
    await expectAllGone();
  }, 15_000);

  it("the memory of a detached process is counted toward the limit", async () => {
    const result = await runGuard(["30", ...helper("detached")], {
      PS_BIG_DETACHED: "1",
      RUN_MEM_LIMIT_MB: "1000",
    });
    expectKilled(result, "MEMORY_LIMIT");
    expect(Number(/RUN_PEAK_MB=(\d+)/.exec(result.stdout)?.[1])).toBeGreaterThan(4000);
    await expectAllGone();
  }, 15_000);

  it.each([
    ["RUN_MEM_LIMIT_MB", "lots"],
    ["RUN_SWAP_LIMIT_MB", "-1"],
    ["RUN_INTERVAL_SECS", "0"],
    ["RUN_GRACE_SECS", "soon"],
  ])("%s=%s is refused with exit 2 before the command starts", async (name, value) => {
    const result = await runGuard(["30", ...helper("plain")], { [name]: value });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(name);
    expect(result.stdout).not.toContain("RUN_EXIT=");
    expect(existsSync(pidsFile)).toBe(false);
  }, 15_000);

  it("a failing nvm use says so on stderr and the command still runs", async () => {
    mkdirSync(join(tmp, "home", ".nvm"));
    writeFileSync(join(tmp, "home", ".nvm", "nvm.sh"), "nvm() { return 1; }\n");
    const result = await runGuard(["30", "bash", "-c", "exit 0"]);
    expect(result.stderr).toMatch(/nvm use failed/);
    expect(result.code).toBe(0);
  }, 15_000);

  it("criterion 4: a passing command prints no RUN_KILLED and keeps its exit code", async () => {
    const ok = await runGuard(["30", "bash", "-c", "exit 0"]);
    expect(resultLines(ok.stdout)).toEqual([
      expect.stringMatching(/^RUN_PEAK_MB=\d+$/),
      "RUN_EXIT=0",
    ]);
    expect(ok.stdout).not.toContain("RUN_KILLED=");
    expect(ok.code).toBe(0);

    const failing = await runGuard(["30", ...helper("exit3")]);
    expect(resultLines(failing.stdout)).toEqual([
      expect.stringMatching(/^RUN_PEAK_MB=\d+$/),
      "RUN_EXIT=3",
    ]);
    expect(failing.stdout).not.toContain("RUN_KILLED=");
    expect(failing.code).toBe(3);
  }, 15_000);

  it("criterion 5: SIGTERM to the guard kills the guarded group", async () => {
    const result = await runGuard(["30", ...helper("plain")], {}, (guard) => {
      const wait = setInterval(() => {
        if (existsSync(pidsFile)) {
          clearInterval(wait);
          guard.kill("SIGTERM");
        }
      }, 50);
      guard.on("close", () => clearInterval(wait));
    });
    expectKilled(result, "SIGNAL TERM", 143);
    await expectAllGone();
  }, 15_000);

  it("criterion 6: with no swap probe the guard says so on stderr and the time limit still works", async () => {
    const result = await runGuard(["1", ...helper("plain")], { SWAP_MODE: "none" });
    expect(result.stderr).toMatch(/swap guard off/);
    expectKilled(result, "TIMEOUT");
    await expectAllGone();
  }, 15_000);

  it("criterion 7: the command runs from the repository root with ASTRO_PREVIEW_BACKGROUND=1 unless the caller set it", async () => {
    const probe = ["bash", "-c", 'echo "ASTRO=$ASTRO_PREVIEW_BACKGROUND"; pwd -P'];
    const byDefault = await runGuard(["30", ...probe]);
    expect(byDefault.stdout).toContain("ASTRO=1\n");
    expect(byDefault.stdout).toContain(`${realpathSync(repo)}\n`);

    const callerSet = await runGuard(["30", ...probe], { ASTRO_PREVIEW_BACKGROUND: "0" });
    expect(callerSet.stdout).toContain("ASTRO=0\n");
  }, 15_000);
});
