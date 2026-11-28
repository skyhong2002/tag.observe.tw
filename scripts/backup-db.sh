#!/usr/bin/env bash
# Logical backup, full isolated restore, then checksum-verified NAS publication.
set -euo pipefail
umask 077
# Runs from the main checkout (the unit install-service.sh writes points here).
tool_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
set -a
. "$tool_root/infra/.env"
set +a
exec python3 "$tool_root/tools/nearline/backup-site.py" --trim-docker-data --reclaim-verified-on-pressure
