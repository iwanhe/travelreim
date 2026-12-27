#!/usr/bin/env bash
set -euo pipefail
: "${PGDATABASE:=travelreim}"
BACKUP_DIR=/var/lib/travelreim/backups
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
install -d -m 700 "$BACKUP_DIR"
pg_dump -Fc "$PGDATABASE" > "$BACKUP_DIR/${PGDATABASE}-${STAMP}.dump"
# Back up receipts separately and encrypt/copy off-host using your approved OCI Object Storage workflow.
tar -czf "$BACKUP_DIR/receipts-${STAMP}.tar.gz" -C /var/lib/travelreim receipts
find "$BACKUP_DIR" -type f -mtime +14 -delete
