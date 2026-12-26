#!/usr/bin/env bash
# run-batches.sh SET [star|all|ID_REGEX] — one build, then captures in batches,
# for a host shared with other projects: every heavy step waits for memory and
# takes HOST_LOCK (a lock file) on its own, so others can go in between.
# Run at the repository root. WEB=DIR picks another checkout, SKIP_BUILD=1 keeps its build.
set -uo pipefail
export TAG_HC_ROOT=${TAG_HC_ROOT:-$HOME/.cache/tag-hc3} TMPDIR=$HOME/.cache/tmp
LOCK=${HOST_LOCK:-$TAG_HC_ROOT/host.lock}
T=docs/design-review/tools; OUT=$TAG_HC_ROOT/sets/$1; WEB=${WEB:-$PWD/web}; what=${2:-star}
ram() { until awk '/MemAvailable/{exit !($2>2600000)}' /proc/meminfo; do echo "waiting for memory"; sleep 20; done; }
if [[ ${SKIP_BUILD:-0} != 1 ]]; then
  ram; $T/gate.sh build 2>/dev/null
  flock -x -o $LOCK $T/build.sh "$WEB" > $TAG_HC_ROOT/logs/$1-build.log 2>&1 || { tail -20 $TAG_HC_ROOT/logs/$1-build.log; exit 1; }
  echo "built $(cat $WEB/.next/BUILD_ID)"
fi
mapfile -t ids < <(node --input-type=module -e "import {STATES,DATA_ORDER} from './$T/states.mjs';const w=process.argv[1];STATES.filter(s=>w==='all'||(w==='star'?s.review:new RegExp(w).test(s.id))).sort((a,b)=>DATA_ORDER.indexOf(a.data)-DATA_ORDER.indexOf(b.data)).forEach(s=>console.log(s.id))" "$what")
n=${BATCH:-24}
for ((i=0;i<${#ids[@]};i+=n)); do
  rx="^($(IFS='|'; echo "${ids[*]:i:n}"))\$"; ram
  $T/gate.sh capture 2>/dev/null
  SKIP_BUILD=1 flock -x -o $LOCK $T/run.sh "$WEB" "$OUT" "$rx" > $TAG_HC_ROOT/logs/$1-$i.log 2>&1 || { echo "batch $i failed"; tail -5 $TAG_HC_ROOT/logs/$1-$i.log; exit 1; }
  echo "$(date +%T) $(( i+n < ${#ids[@]} ? i+n : ${#ids[@]} ))/${#ids[@]} shots $(ls $OUT/*.png | wc -l)"
done
