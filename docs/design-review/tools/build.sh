#!/usr/bin/env bash
# build.sh WEB_DIR — build with the fixture answering, so prerendered pages hold data.
set -euo pipefail
tools=$(cd "$(dirname "$0")" && pwd)
export API_PORT=${API_PORT:-18560} FRONT_PORT=${FRONT_PORT:-18561} UI_PROXY=${UI_PROXY:-$1/../app/src/ui-proxy.js}
node "$tools/fixture-api.mjs" & gateway=$!
trap 'kill $gateway' EXIT
for ((i=0;i<100;i++)); do curl --noproxy '*' -fs "http://127.0.0.1:$API_PORT/__fixture/stats" >/dev/null && break; sleep 0.2; done
"$tools/web.sh" build "$1"
! grep -rqs 'ECONNREFUSED' "$1/.next/trace" || echo 'build saw refused connections' >&2
