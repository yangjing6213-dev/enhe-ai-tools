#!/bin/sh
# Exercise the release script against an isolated fixture with no real Docker calls.
set -eu
repo="${1:-/repo}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export APP_DIR="$tmp/site" RELEASE_REF=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
export PATH="$tmp/bin:$PATH"
scripts="$APP_DIR/deploy/enhe-ai-tools/scripts"
mkdir -p "$scripts" "$tmp/bin"
cp "$repo/deploy/enhe-ai-tools/scripts/enhe-operation-lock.sh" "$scripts/"
touch "$APP_DIR/deploy/enhe-ai-tools/.env" "$APP_DIR/zpay.env" \
  "$scripts/enhe-verify-rollback-compatibility.sh" "$scripts/enhe-recover-pre-migration-runtime.sh" \
  "$scripts/enhe-install-cron.sh" "$scripts/preflight-production-database.sql"
echo 'echo "$APP_DIR/backup.dump"; exit "$BACKUP_EXIT"' > "$scripts/enhe-backup-db.sh"
echo 'echo "recovery called"' > "$scripts/enhe-recover-pre-migration-runtime.sh"
touch "$APP_DIR/backup.dump"

cat > "$tmp/bin/df" <<'EOF'
#!/bin/sh
test "$*" = "-Pk /" && test -f "$APP_DIR/deploy/enhe-ai-tools/runtime/enhe-operation.lock" || exit 2
if test -f "$APP_DIR/docker.log"; then exit 3; fi
echo 'Filesystem 1024-blocks Used Available Capacity Mounted on'
echo "/dev/root 90000000 1000000 $AVAILABLE 1% /"
exit "$DF_EXIT"
EOF
cat > "$tmp/bin/logger" <<'EOF'
#!/bin/sh
echo "$*" >> "$APP_DIR/logger.log"
exit 1
EOF
cat > "$tmp/bin/docker" <<'EOF'
#!/bin/sh
echo "$*" >> "$APP_DIR/docker.log"
case "$*" in
  "container inspect "*) exit 1 ;;
  *"build app") exit "$BUILD_EXIT" ;;
  "image inspect "*) echo "$RELEASE_REF" ;;
  "inspect "*enhe-ai-tools-db) echo enhe-ai-tools_enhe-ai-tools-postgres-data ;;
  "inspect "*) echo healthy ;;
esac
EOF
chmod +x "$tmp/bin/"*

check() {
  rm -f "$APP_DIR/docker.log" "$APP_DIR/logger.log"
  status=0
  AVAILABLE="$1" DF_EXIT="${4:-0}" BUILD_EXIT="${5:-0}" BACKUP_EXIT="${6:-0}" \
    sh "$repo/deploy.sh" > "$tmp/log" 2>&1 || status=$?
  [ "$status" = "$3" ] || { cat "$tmp/log"; exit 1; }
  grep -q "phase=pre-build level=$2" "$tmp/log"
  grep -q "enhe-disk-guard .*phase=pre-build level=$2" "$APP_DIR/logger.log"
  if [ "$3" = 1 ]; then
    test ! -e "$APP_DIR/docker.log"
  else
    grep -q "build app" "$APP_DIR/docker.log"
    grep -q "phase=exit-$3 level=unknown" "$tmp/log"
    if [ "$3" = 0 ]; then
      grep -q "phase=post-build level=unknown" "$tmp/log"
      grep -q "Deployment completed" "$tmp/log"
    elif [ "${6:-0}" != 0 ]; then
      grep -q "recovery called" "$tmp/log"
      grep -q "previous runtime was restored" "$tmp/log"
    else
      grep -q "Deployment failed" "$tmp/log"
    fi
  fi
}

check 47185920 ok 0
check 47185919 warning 0
check 31457280 warning 29 0 29
check 31457279 pause 1
check 15728640 pause 1
check 15728639 emergency 1
check invalid unknown 1
check 47185920 unknown 1 2
check 47185920 ok 31 0 0 31
echo "Release disk guard checks passed."
