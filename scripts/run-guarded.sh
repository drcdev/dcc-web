#!/usr/bin/env bash
# Run a heavy command (Vitest, Playwright, astro build, verify) under a memory guard.
#
# Usage: bash scripts/run-guarded.sh <seconds> <command> [args...]
#
# The command runs from the repository root, in its own process group, with node from nvm when
# ~/.nvm/nvm.sh exists. When a limit trips, or the guard itself gets INT, TERM or HUP, the WHOLE
# group gets SIGTERM, then SIGKILL after a grace period, so no child is left running. Limits:
#   <seconds>                 time limit
#   RUN_MEM_LIMIT_MB=12000    total resident memory of the group
#   RUN_SWAP_LIMIT_MB=4000    growth of system swap in use (macOS vm.swapusage)
# Other knobs: RUN_INTERVAL_SECS=2 (sample interval), RUN_GRACE_SECS=3 (SIGTERM to SIGKILL),
# RUN_TRACE=1 (print each sample), ASTRO_PREVIEW_BACKGROUND (defaults to 1).
#
# Prints RUN_KILLED=<reason> (only when a limit tripped), RUN_PEAK_MB=<n> and RUN_EXIT=<code> on
# stdout. The exit code is the command's own, 137 when a limit tripped, 128 + n on signal n.
# Off macOS there is no vm.swapusage: the swap guard turns itself off with a note on stderr, and
# the time and memory limits still work wherever a POSIX ps exists.
#
# Why: on 2026-12-02 a build bounded only by a time limit used about 72 GB of memory and swap and
# crashed the machine; a time limit alone neither sees memory nor reaches the children.

if [ "$#" -lt 2 ] || ! [[ "$1" =~ ^[0-9]+$ ]]; then
  echo "usage: bash scripts/run-guarded.sh <seconds> <command> [args...]" >&2
  exit 2
fi

cd "$(dirname "$0")/.." || exit 1
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
  nvm use >/dev/null 2>&1
fi
export ASTRO_PREVIEW_BACKGROUND="${ASTRO_PREVIEW_BACKGROUND:-1}"

secs="$1"
shift
limit_mb="${RUN_MEM_LIMIT_MB:-12000}"
swap_limit_mb="${RUN_SWAP_LIMIT_MB:-4000}"
interval="${RUN_INTERVAL_SECS:-2}"
grace="${RUN_GRACE_SECS:-3}"

swap_used_mb() {
  sysctl -n vm.swapusage 2>/dev/null | awk '{ for (i = 1; i <= NF; i++) if ($i == "used") { v = $(i + 2); sub(/M$/, "", v); if (v ~ /^[0-9.]+$/) printf "%d", v } }'
}

swap_start=$(swap_used_mb)
if [ -z "$swap_start" ]; then
  echo "run-guarded: swap guard off (no vm.swapusage)" >&2
fi

# Signal the whole group, but only when the child really leads one (set -m makes it so), so the
# guard can never signal its caller's group.
signal_group() {
  if kill -0 -- "-$pid" 2>/dev/null; then kill "-$1" -- "-$pid" 2>/dev/null; else kill "-$1" "$pid" 2>/dev/null; fi
}
group_alive() {
  kill -0 -- "-$pid" 2>/dev/null || kill -0 "$pid" 2>/dev/null
}
stop_group() {
  signal_group TERM
  local ticks
  ticks=$(awk -v g="$grace" 'BEGIN { printf "%d", g * 10 }')
  while [ "$ticks" -gt 0 ] && group_alive; do
    sleep 0.1
    ticks=$((ticks - 1))
  done
  signal_group KILL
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
set -m
"$@" &
pid=$!
trap 'on_signal INT 2' INT
trap 'on_signal TERM 15' TERM
trap 'on_signal HUP 1' HUP

start=$SECONDS
why=""
while kill -0 "$pid" 2>/dev/null; do
  rss_kb=$(ps -A -o pgid= -o rss= | awk -v g="$pid" '$1 == g { s += $2 } END { print s + 0 }')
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
