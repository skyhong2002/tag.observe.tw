#!/usr/bin/env bash
set -euo pipefail
umask 077
project_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
node_binary=$(command -v node)
repository_dir=$(git -C "$project_dir" rev-parse --path-format=absolute --git-common-dir)
# The units run /home/deck/.local/bin/node (on sky-server /home/deck links to
# /home/sky); build with the same binary.
if [[ $(readlink -f "$node_binary") != $(readlink -f /home/deck/.local/bin/node) ]]; then
  echo 'Put /home/deck/.local/bin first on PATH: the services run that node.' >&2
  exit 1
fi
# The main checkout (the repository a detached deploy worktree belongs to)
# holds the production .env the services read: /home/deck/Projects/tag.analysis.tw
# on skyhong-SM, /srv/tag-observe/app on sky-server.
checkout_dir=$(dirname -- "$repository_dir")
if [[ ! -f "$checkout_dir/.env" ]]; then
  echo "No production .env in $checkout_dir; the services would start without their configuration." >&2
  exit 1
fi
cd "$project_dir"
if [[ -n $(git status --porcelain --untracked-files=no) ]]; then
  echo 'Commit and verify tracked changes before deployment; the running release will not be changed.' >&2
  exit 1
fi
commit_id=$(git rev-parse HEAD)
if [[ "$commit_id" != "$(git rev-parse origin/main)" ]]; then
  echo 'Push the scanned checkpoint to origin/main before deployment.' >&2
  exit 1
fi
# Resolved: npm 11 rejects `npm ci --prefix` through the /home/deck symlink
# ("Missing: .staging-…@0.1.0 from lock file").
release_root=$(realpath -m /home/deck/.local/share/tag-analysis)
release_dir="$release_root/releases/$commit_id"
available_bytes=$(node -e "const s=require('node:fs').statfsSync('/home');process.stdout.write(String(s.bavail*s.bsize))")
if (( available_bytes < 40 * 1024 * 1024 * 1024 )); then
  echo 'Deployment paused: at least 40 GiB must be free on /home before creating release files.' >&2
  exit 1
fi
mkdir -p "$release_root/releases" "$HOME/.config/systemd/user"
# The release smoke test starts the release's own Playwright Chromium; the
# browser lives in ~/.cache/ms-playwright, which hosts lose on cache clean-ups.
# A no-op when the matching build is already there.
install_browser() {
  node "$1/node_modules/playwright/cli.js" install chromium-headless-shell
}
# Units name the skyhong-SM checkout; point them at this host's.
install_unit() {
  local target="$HOME/.config/systemd/user/$(basename -- "$1")"
  sed "s#/home/deck/Projects/tag.analysis.tw#$checkout_dir#g" "$1" > "$target.tmp"
  chmod 644 "$target.tmp"
  mv -f -- "$target.tmp" "$target"
}
exec 9>"$release_root/deploy.lock"
flock -n 9 || { echo 'Another preview deployment is running.' >&2; exit 1; }
if [[ ! -d "$release_dir" ]]; then
  # Require the operator's estimate before dependency install or staging writes.
  # The guard also checks actual free space throughout Next compilation.
  node --input-type=module - "${TAG_BUILD_ESTIMATE_GIB:-}" "$available_bytes" <<'JS'
const estimate = Number(process.argv[2]);
const available = Number(process.argv[3]);
if (!Number.isFinite(estimate) || estimate <= 0 || available - estimate * 1024 ** 3 < 30 * 1024 ** 3) {
  console.error('Set TAG_BUILD_ESTIMATE_GIB to a positive measured estimate; it must leave at least 30 GiB.');
  process.exit(1);
}
JS
  staging_dir=$(mktemp -d "$release_root/releases/.staging-$commit_id-XXXXXX")
  trap 'if [[ -n ${staging_dir:-} && -d "$staging_dir" ]]; then chmod -R u+w "$staging_dir"; rm -rf -- "$staging_dir"; fi' EXIT
  git archive "$commit_id" app/src app/data tools/vocabulary-export.ts package.json package-lock.json web | tar -x -C "$staging_dir"
  npm ci --prefix "$staging_dir" --omit=dev --ignore-scripts --no-audit --no-fund
  # SSR frontend: build once per release, then run the standalone server.
  npm ci --prefix "$staging_dir/web" --ignore-scripts --no-audit --no-fund
  build_guard_log="$release_root/build-logs/$commit_id-$(date -u +%Y%m%dT%H%M%SZ).jsonl"
  node "$project_dir/tools/guard-next-build.js" "$staging_dir/web" "$build_guard_log" "$TAG_BUILD_ESTIMATE_GIB"
  cp -r "$staging_dir/web/.next/static" "$staging_dir/web/.next/standalone/web/.next/static"
  cp -r "$staging_dir/web/public" "$staging_dir/web/.next/standalone/web/public"
  # The release is made read-only below; Next's runtime cache (optimized
  # images) lives outside it, shared across releases.
  mkdir -p "$release_root/next-cache"
  rm -rf "$staging_dir/web/.next/standalone/web/.next/cache"
  ln -s "$release_root/next-cache" "$staging_dir/web/.next/standalone/web/.next/cache"
  rm -rf "$staging_dir/web/node_modules" "$staging_dir/web/.next/cache"
  printf '%s\n' "$commit_id" > "$staging_dir/COMMIT"
  install_browser "$staging_dir"
  node "$project_dir/tools/release-smoke.js" "$staging_dir"
  chmod -R a-w "$staging_dir"
  mv -- "$staging_dir" "$release_dir"
  staging_dir=''
else
  [[ $(cat "$release_dir/COMMIT") == "$commit_id" ]] || { echo 'Release identity mismatch.' >&2; exit 1; }
  install_browser "$release_dir"
  node "$project_dir/tools/release-smoke.js" "$release_dir"
fi

unit_path="$HOME/.config/systemd/user/tag-analysis.service"
previous_target=''
if [[ -L "$release_root/current" ]]; then previous_target=$(readlink "$release_root/current"); fi
if [[ -e "$release_root/current" && ! -L "$release_root/current" ]]; then
  echo 'Refusing to replace a non-symlink current release.' >&2
  exit 1
fi
unit_backup=$(mktemp "$release_root/.previous-unit-XXXXXX")
had_unit=0
if [[ -f "$unit_path" ]]; then cp -- "$unit_path" "$unit_backup"; had_unit=1; fi
switched=0
rollback() {
  status=$?
  trap - EXIT
  if [[ "$status" -ne 0 && "$switched" -eq 1 ]]; then
    echo 'Preview deployment failed; restoring the previous unit and release.' >&2
    if [[ -n "$previous_target" ]]; then
      ln -s -- "$previous_target" "$release_root/.current-rollback-$$"
      mv -Tf -- "$release_root/.current-rollback-$$" "$release_root/current"
    else
      rm -f -- "$release_root/current"
    fi
    if [[ "$had_unit" -eq 1 ]]; then
      install -m 644 "$unit_backup" "$unit_path"
      systemctl --user daemon-reload
      systemctl --user restart tag-web.service tag-worker.service tag-analysis.service
    else
      systemctl --user stop tag-analysis.service || true
      rm -f -- "$unit_path"
      systemctl --user daemon-reload
    fi
  fi
  rm -f -- "$unit_backup"
  exit "$status"
}
trap rollback EXIT
ln -s -- "$release_dir" "$release_root/.current-next-$$"
mv -Tf -- "$release_root/.current-next-$$" "$release_root/current"
switched=1
for unit in tag-analysis.service tag-worker.service tag-web.service tag-backup.service tag-backup.timer; do
  install_unit "$project_dir/runtime/$unit"
done
systemctl --user daemon-reload
systemctl --user enable tag-analysis.service tag-worker.service tag-web.service tag-backup.timer
systemctl --user restart tag-web.service tag-worker.service
systemctl --user restart tag-analysis.service
node "$project_dir/tools/wait-preview-ready.js" "$release_dir"
printf 'Running verified release %s\n' "$commit_id"
systemctl --user status tag-analysis.service --no-pager
