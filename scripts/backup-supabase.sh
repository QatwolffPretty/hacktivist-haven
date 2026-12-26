#!/usr/bin/env bash
# Run only on a trusted operator machine, outside repo and public webroot.
set -euo pipefail
umask 077
: "${SUPABASE_DB_URL:?Set through a private credential manager; never commit or echo}"
: "${HH_BACKUP_DIR:?Absolute private offsite backup folder}"
: "${HH_BACKUP_RECIPIENT:?Verified GPG public-key fingerprint}"
[[ "$HH_BACKUP_DIR" = /* ]] || { echo "Absolute backup folder required" >&2; exit 1; }
for cmd in supabase gpg tar sha256sum; do command -v "$cmd" >/dev/null; done
mkdir -p "$HH_BACKUP_DIR"
chmod 700 "$HH_BACKUP_DIR"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
stamp=$(date -u +%Y%m%dT%H%M%SZ)
out="$HH_BACKUP_DIR/hh-db-$stamp.tar.gpg"
[[ ! -e "$out" ]] || exit 1
# Supabase CLI current v3 --remote; session pooler, not transaction pooler.
supabase db dump --remote="$SUPABASE_DB_URL" --role-only -f "$scratch/roles.sql"
supabase db dump --remote="$SUPABASE_DB_URL" -f "$scratch/schema.sql"
supabase db dump --remote="$SUPABASE_DB_URL" --data-only --use-copy -x storage.buckets_vectors -x storage.vector_indexes -f "$scratch/data.sql"
for f in roles schema data; do test -s "$scratch/$f.sql"; done
(cd "$scratch"; sha256sum roles.sql schema.sql data.sql > SHA256SUMS)
tar -C "$scratch" -cf - roles.sql schema.sql data.sql SHA256SUMS | gpg --batch --encrypt --recipient "$HH_BACKUP_RECIPIENT" --output "$scratch/db.tar.gpg"
test -s "$scratch/db.tar.gpg"
mv "$scratch/db.tar.gpg" "$out"
sha256sum "$out" > "$out.sha256"
echo "Encrypted DB dump created: $out (restore and Storage-object backup still required)"
