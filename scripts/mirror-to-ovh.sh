#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="${1:-_site}"
REMOTE_DIR="${2:-www}"
MAX_PASSES="${MAX_PASSES:-4}"
RETRY_DELAY_SECONDS="${RETRY_DELAY_SECONDS:-15}"

run_lftp() {
  lftp -u "$SFTP_USER" --env-password "sftp://$SFTP_SERVER" <<LFTP
set sftp:auto-confirm yes
set net:timeout 20
set net:max-retries 3
set net:reconnect-interval-base 5
set mirror:parallel-transfer-count 4
set xfer:temp-file-name .in.*
$1
bye
LFTP
}

replace_changed_files_atomically() {
  run_lftp "set xfer:use-temp-file yes
mirror --reverse --delete --overwrite --verbose $SOURCE_DIR/ $REMOTE_DIR/"
}

free_space_by_overwriting_city_data() {
  run_lftp "mirror --reverse --overwrite --exclude ^[^/]+\$ $SOURCE_DIR/data/ $REMOTE_DIR/data/"
}

report_remote_usage() {
  echo "Remote usage in KiB:"
  run_lftp "du -k -d 1 ." | sort -rn | head -5
}

for ((pass = 1; pass <= MAX_PASSES; pass++)); do
  if replace_changed_files_atomically; then exit 0; fi
  echo "::warning::Mirror pass $pass left failed uploads"
  if ((pass < MAX_PASSES)); then
    free_space_by_overwriting_city_data || true
    sleep "$RETRY_DELAY_SECONDS"
  fi
done

report_remote_usage || true
echo "::error::Some files are still not uploaded after $MAX_PASSES passes. Compare the remote usage with the OVH storage limit."
exit 1
