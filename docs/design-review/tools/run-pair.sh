#!/usr/bin/env bash
# run-pair.sh WEB_DIR SET_DIR — build once, then capture two halves at the same
# time (the host allows two capture browsers). Each half has its own ports and
# its own copy of the build, so their Next caches never mix.
set -euo pipefail
tools=$(cd "$(dirname "$0")" && pwd)
export TAG_HC_ROOT=${TAG_HC_ROOT:-$HOME/.cache/tag-hc3}
web=$(realpath "$1"); out=$2
export UI_PROXY=$web/../app/src/ui-proxy.js
first='^(nav-|search|account-|media|footer|install|pwa|touch|not-found|gateway|og-|home|event|eve|ranking)'
second="^(?!${first#^}).*"
work="$TAG_HC_ROOT/pair/$(basename "$out")"
if [[ ${SKIP_BUILD:-0} != 1 ]]; then
  (flock 9; "$tools/gate.sh" build; API_PORT=18560 "$tools/web.sh" build "$web") 9>"$TAG_HC_ROOT/build.lock"
fi
rm -rf "$work"; mkdir -p "$work"
for n in 1 2; do
  mkdir "$work/$n"; cp -a "$web/.next" "$web/public" "$web/package.json" "$web"/next.config.* "$work/$n/"
  cp -al "$web/node_modules" "$work/$n/node_modules"
  [[ -d $web/assets ]] && cp -a "$web/assets" "$work/$n/"
done
SKIP_BUILD=1 "$tools/run.sh" "$work/1" "$out" "$first" > "$TAG_HC_ROOT/logs/$(basename "$out")-1.log" 2>&1 & a=$!
SKIP_BUILD=1 API_PORT=18570 FRONT_PORT=18571 NEXT_PORT=18572 "$tools/run.sh" "$work/2" "$out" "$second" > "$TAG_HC_ROOT/logs/$(basename "$out")-2.log" 2>&1 & b=$!
status=0; wait $a || status=1; wait $b || status=1
[[ $status = 0 ]] && node "$tools/report.mjs" "$out"
rm -rf "$work"
exit $status
