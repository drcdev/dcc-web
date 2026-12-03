#!/usr/bin/env bash
# Run a heavy command (Vitest, Playwright, astro build, verify) under a memory guard.
#
# Usage: bash scripts/run-guarded.sh <seconds> <command> [args...]
#
# The command runs from the repository root, in its own process group, with node from nvm when
# ~/.nvm/nvm.sh exists. Playwright starts its browsers and its webServer detached, each leading a
# process group of its own, so the guard also finds every descendant of the command (by parent PID,
# on every sample) and remembers each process group the command or a descendant has been seen in.
# When a limit trips, or the guard itself gets INT, TERM or HUP, every remembered group gets
# SIGTERM, then SIGKILL after a grace period. The guard's own group is never signalled. Limits:
#   <seconds>                 time limit
#   RUN_MEM_LIMIT_MB=12000    total resident memory of every remembered group and descendant
#   RUN_SWAP_LIMIT_MB=4000    growth of system swap in use (macOS vm.swapusage)
# Other knobs: RUN_INTERVAL_SECS=2 (sample interval), RUN_GRACE_SECS=3 (SIGTERM to SIGKILL),
# RUN_TRACE=1 (print each sample), ASTRO_PREVIEW_BACKGROUND (defaults to 1).
#
# Prints RUN_KILLED=<reason> (only when a limit tripped), RUN_PEAK_MB=<n> and RUN_EXIT=<code> on
# stdout. The exit code is the command's own, 137 when a limit tripped, 128 + n on signal n.
# Off macOS there is no vm.swapusage: the swap guard turns itself off with a note on stderr, and
# the time and memory limits still work wherever a POSIX ps exists.
#
# Not covered: a process that detaches into a new group and whose parent exits between two samples
# is re-parented to PID 1 before the guard has seen its group, and can be missed (and left
# running). Nor does a normal exit of the command kill what it left behind in a group.
#
# Why: on 2026-12-02 a build bounded only by a time limit used about 72 GB of memory and swap and
# crashed the machine; a time limit alone neither sees memory nor reaches the children.

if [ "$#" -lt 2 ] || ! [[ "$1" =~ ^[0-9]+$ ]]; then
  echo "usage: bash scripts/run-guarded.sh <seconds> <command> [args...]" >&2
  exit 2
fi

secs="$1"
shift
limit_mb="${RUN_MEM_LIMIT_MB:-12000}"
swap_limit_mb="${RUN_SWAP_LIMIT_MB:-4000}"
interval="${RUN_INTERVAL_SECS:-2}"
grace="${RUN_GRACE_SECS:-3}"

# Fail closed: a bad knob must stop the run before the command starts.
bad_knob() {
  echo "run-guarded: $1 must be $2 (got '$3')" >&2
  exit 2
}
[[ "$limit_mb" =~ ^[0-9]+$ ]] || bad_knob RUN_MEM_LIMIT_MB "a whole number" "$limit_mb"
[[ "$swap_limit_mb" =~ ^[0-9]+$ ]] || bad_knob RUN_SWAP_LIMIT_MB "a whole number" "$swap_limit_mb"
[[ "$interval" =~ ^[0-9]+(\.[0-9]+)?$ ]] && [ "$(awk -v v="$interval" 'BEGIN { print (v > 0) }')" = 1 ] ||
  bad_knob RUN_INTERVAL_SECS "a number above 0" "$interval"
[[ "$grace" =~ ^[0-9]+(\.[0-9]+)?$ ]] || bad_knob RUN_GRACE_SECS "a number" "$grace"

cd "$(dirname "$0")/.." || exit 1
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
  nvm use >/dev/null 2>&1 || echo "run-guarded: nvm use failed, carrying on with the current node" >&2
fi
export ASTRO_PREVIEW_BACKGROUND="${ASTRO_PREVIEW_BACKGROUND:-1}"

swap_used_mb() {
  sysctl -n vm.swapusage 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i == "used") { v = $(i + 2); sub(/M$/, "", v); if (v ~ /^[0-9.]+$/) printf "%d", v } }'
}

swap_start=$(swap_used_mb)
if [ -z "$swap_start" ]; then
  echo "run-guarded: swap guard off (no vm.swapusage)" >&2
fi

# Sample the process table once: find the command's descendants by parent PID, add every process
# group the command or a descendant is in to $groups (kept for the whole run, because a detached
# process whose parent exits is re-parented to PID 1 and can then only be found by its group) and
# set $rss_kb to the resident memory of every process in a remembered group or still a descendant.
# The guard's own group is never remembered, so it is never signalled.
sample() {
  local out
  out=$(ps -A -o pid= -o ppid= -o pgid= -o rss= | awk -v root="$pid" -v me="$$" -v known="$groups" '
    { p[NR] = $1; pp[NR] = $2; g[NR] = $3; r[NR] = $4; n = NR; if ($1 == me) mine = $3 }
    END {
      kept[root] = 1
      do {
        grew = 0
        for (i = 1; i <= n; i++) if (!(p[i] in kept) && (pp[i] in kept)) { kept[p[i]] = 1; grew = 1 }
      } while (grew)
      split(known, k, " ")
      for (i in k) grp[k[i]] = 1
      for (i = 1; i <= n; i++) if (p[i] in kept) grp[g[i]] = 1
      delete grp[mine]
      for (i = 1; i <= n; i++) if ((g[i] in grp) || (p[i] in kept)) kb += r[i]
      list = ""
      for (x in grp) if (x + 0 > 1) list = list " " x
      print kb + 0
      print list
    }')
  rss_kb=$(echo "$out" | sed -n 1p)
  groups=$(echo "$out" | sed -n 2p)
}

# Signal every remembered group. The command's own group is signalled only when it really leads one
# (set -m makes it so); otherwise only the command's PID is signalled, so the guard can never
# signal its caller's group.
signal_groups() {
  local g
  for g in $groups; do
    if [ "$g" = "$pid" ] && ! kill -0 -- "-$g" 2>/dev/null; then
      kill "-$1" "$pid" 2>/dev/null
    else
      kill "-$1" -- "-$g" 2>/dev/null
    fi
  done
}
any_alive() {
  local g
  for g in $groups; do kill -0 -- "-$g" 2>/dev/null && return 0; done
  kill -0 "$pid" 2>/dev/null
}
stop_group() {
  [ -n "$pid" ] || return 0
  sample
  signal_groups TERM
  local ticks
  ticks=$(awk -v g="$grace" 'BEGIN { printf "%d", g * 10 }')
  while [ "$ticks" -gt 0 ] && any_alive; do
    sleep 0.1
    ticks=$((ticks - 1))
  done
  sample
  signal_groups KILL
  wait "$pid" 2>/dev/null
}
finish() {
  echo "RUN_PEAK_MB=$peak"
  echo "RUN_EXIT=$1"
  exit "$1"
}
on_signal() {
  stop_group
  echo "RUN_KILLED=SIGNAL $1"
  finish "$((128 + $2))"
}

peak=0
pid=""
groups=""
rss_kb=0
trap 'on_signal INT 2' INT
trap 'on_signal TERM 15' TERM
trap 'on_signal HUP 1' HUP
set -m
"$@" &
pid=$!
groups="$pid"

start=$SECONDS
why=""
while kill -0 "$pid" 2>/dev/null; do
  sample
  mb=$((rss_kb / 1024))
  [ "$mb" -gt "$peak" ] && peak=$mb
  [ -n "$RUN_TRACE" ] && echo "trace t=$((SECONDS - start))s mb=$mb"
  if [ "$mb" -gt "$limit_mb" ]; then
    why="MEMORY_LIMIT ${mb}MB over ${limit_mb}MB"
    break
  fi
  if [ -n "$swap_start" ]; then
    swap_now=$(swap_used_mb)
    if [ -n "$swap_now" ] && [ $((swap_now - swap_start)) -gt "$swap_limit_mb" ]; then
      why="SWAP_GROWTH $((swap_now - swap_start))MB over ${swap_limit_mb}MB"
      break
    fi
  fi
  if [ $((SECONDS - start)) -ge "$secs" ]; then
    why="TIMEOUT ${secs}s"
    break
  fi
  sleep "$interval"
done

if [ -n "$why" ]; then
  stop_group
  echo "RUN_KILLED=$why"
  finish 137
fi
wait "$pid"
finish "$?"
