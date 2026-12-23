#!/usr/bin/env bash
# web.sh build WEB_DIR | start WEB_DIR | stop
# Build or start one checkout's web/ against the snapshot API on :18560 with
# the snapshot clock. Run `gate.sh build` / `gate.sh capture` first, as its
# own step; this script does not wait for the host.
#   SNAPSHOT_T0   the snapshot's time (ISO); the server starts at T0, a build
#                 30 minutes earlier so its prerendered pages count as stale
#   NEXT_PORT     default 18562
#   TAG_HC_ROOT   work folder (default ~/.cache/tag-hc3; /tmp is a RAM tmpfs on
#                 skyhong-SM), server logs under logs/
set -eu
cmd=$1
port=${NEXT_PORT:-18562}
tools=$(cd "$(dirname "$0")" && pwd)
t0=${SNAPSHOT_T0:-2026-11-12T18:24:00Z}
logs=${TAG_HC_ROOT:-$HOME/.cache/tag-hc3}/logs
mkdir -p "$logs"
pidfile="$logs/next-$port.pid"
busy() { ss -ltnH "sport = :$port" | grep -q .; }
stop() {
  if busy; then
    pid=$(cat "$pidfile" 2>/dev/null || true)
    if [[ ! $pid =~ ^[0-9]+$ ]] || ! ss -ltnpH "sport = :$port" | grep -q "pid=$pid,"; then
      echo "Port $port is not owned by this runner" >&2
      exit 1
    fi
    kill "$pid"
    for ((i=0;i<100;i++)); do busy || break; sleep 0.3; done
    if busy; then echo "Port $port still in use" >&2; exit 1; fi
  fi
  rm -f "$pidfile"
}
case $cmd in
  build)
    dir=$2
    build_now=$(date -u -d "$t0 - 30 minutes" +%FT%TZ)
    cd "$dir"
    test -x node_modules/.bin/next
    rm -rf .next
    TAG_API_ORIGIN=http://127.0.0.1:${API_PORT:-18560} NEXT_TELEMETRY_DISABLED=1 NEXT_IGNORE_INCORRECT_LOCKFILE=1 FAKE_NOW=$build_now \
      NODE_OPTIONS="--require $tools/fake-now.cjs" nice -n 19 ionice -c3 node_modules/.bin/next build
    ;;
  start)
    dir=$2
    stop
    rm -rf "$dir/.next/cache/fetch-cache"
    cd "$dir"
    mkdir -p "${TAG_HC_ROOT:-$HOME/.cache/tag-hc3}/logs"
    TAG_API_ORIGIN=http://127.0.0.1:${API_PORT:-18560} NEXT_TELEMETRY_DISABLED=1 FREEZE_SERVER_TIME=1 FAKE_NOW=$t0 \
      NODE_OPTIONS="--require $tools/fake-now.cjs" setsid nohup nice -n 10 node_modules/.bin/next start -H 127.0.0.1 -p "$port" \
      >> "${WEB_LOG:-${TAG_HC_ROOT:-$HOME/.cache/tag-hc3}/logs/next-$port.log}" 2>&1 </dev/null &
    echo $! > "$pidfile"
    for ((i=0;i<100;i++)); do
      if curl --noproxy '*' -s -o /dev/null "http://127.0.0.1:$port/icon.svg"; then exit 0; fi
      sleep 0.3
    done
    echo "Next failed to start on $port" >&2; exit 1
    ;;
  stop) stop ;;
esac
