#!/usr/bin/env bash
# Capture a checkout with its own .next directory and loopback ports.
set -euo pipefail
tools=$(cd "$(dirname "$0")" && pwd)
export TAG_HC_ROOT=${TAG_HC_ROOT:-$HOME/.cache/tag-hc3}
export TMPDIR=${TMPDIR:-$HOME/.cache/tmp}
export API_PORT=${API_PORT:-18560} FRONT_PORT=${FRONT_PORT:-18561} NEXT_PORT=${NEXT_PORT:-18562}
web=$(realpath "${1:?usage: run.sh WEB_DIR SET_DIR [ID_REGEX]}")
out=${2:?supply an output directory}
# The gateway code of the same checkout answers when its page server is down.
export UI_PROXY=${UI_PROXY:-$web/../app/src/ui-proxy.js}
mkdir -p "$TMPDIR" "$TAG_HC_ROOT/logs" "$out"
for port in "$API_PORT" "$FRONT_PORT" "$NEXT_PORT"; do
  [[ $port =~ ^[0-9]+$ ]] && ((port > 1024 && port < 65536)) || exit 2
  if ss -ltnH "sport = :$port" | grep -q .; then
    echo "Port $port in use" >&2
    exit 1
  fi
done
[[ $API_PORT != "$FRONT_PORT" && $NEXT_PORT != "$FRONT_PORT" && $NEXT_PORT != "$API_PORT" ]]
# Each gateway reads the same scrubbed files.
flock "$TAG_HC_ROOT/prepare.lock" node "$tools/prepare.mjs"
node "$tools/fixture-api.mjs" > "$TAG_HC_ROOT/logs/fixture-$API_PORT.log" 2>&1 &
gateway=$!
cleanup() {
  "$tools/web.sh" stop || true
  kill "$gateway" 2>/dev/null || true
  wait "$gateway" || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM
for ((i=0;i<100;i++)); do
  kill -0 "$gateway"
  if curl --noproxy '*' -fs "http://127.0.0.1:$FRONT_PORT/__fixture/stats" >/dev/null; then break; fi
  sleep 0.2
done
curl --noproxy '*' -fs "http://127.0.0.1:$API_PORT/__fixture/stats" >/dev/null
node "$tools/check.mjs"
if [[ ${SKIP_BUILD:-0} != 1 ]]; then
  # Two checkouts can both pass a process count check before either starts.
  (
    flock 9
    "$tools/gate.sh" build
    "$tools/web.sh" build "$web"
  ) 9>"$TAG_HC_ROOT/build.lock"
fi
"$tools/gate.sh" capture
node "$tools/capture.mjs" site "$web" "$out" "${3:-}"
node "$tools/redirects.mjs" "$out"
node "$tools/report.mjs" "$out"
