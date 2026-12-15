#!/bin/bash
# Runs ON the JM preprod EC2 box via SSM Run Command (invoked by
# .github/workflows/deploy-preprod.yml). The admin SPA is delivered via S3: CI uploads a
# tarball of dist/, this script extracts it into /opt/docker/jm/admin/releases/<sha> and
# repoints the `current` symlink atomically. Caddy serves /srv/admin/current through a
# bind mount of /opt/docker/jm/admin, so the new build goes live with NO Caddy restart.
#
# Hard boundary: this script never runs docker compose, never restarts Caddy, and never
# touches /opt/docker/jm/app/ (the backend pipeline's tree). The two pipelines are
# deliberately independent on this shared box.
set -uxo pipefail
umask 077

exec 9>"/var/lock/jm-admin-preprod-deploy.lock"
if ! flock -n 9; then
  echo "FATAL: another jm-admin-preprod deployment is already running" >&2
  exit 1
fi
: "${RELEASE_SHA:?set RELEASE_SHA}"
: "${RELEASE_SHA256:?set RELEASE_SHA256}"
[[ "$RELEASE_SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "FATAL: invalid RELEASE_SHA" >&2; exit 1; }
[[ "$RELEASE_SHA256" =~ ^[0-9a-f]{64}$ ]] || { echo "FATAL: invalid RELEASE_SHA256" >&2; exit 1; }

BUCKET="jm-preprod-deploy-064247010239"
REGION="eu-central-1"
KEY="preprod/admin/deploy-$RELEASE_SHA.tar.gz"
BASE="/opt/docker/jm/admin"
RELEASES="$BASE/releases"
cleanup() {
  rm -f /tmp/jm-admin-deploy.tar.gz
}
trap cleanup EXIT

# 1. Fetch the build artifact CI just uploaded.
aws s3 cp "s3://$BUCKET/$KEY" /tmp/jm-admin-deploy.tar.gz --region "$REGION" \
  || { echo "FATAL: could not download s3://$BUCKET/$KEY" >&2; exit 1; }
printf '%s  %s\n' "$RELEASE_SHA256" /tmp/jm-admin-deploy.tar.gz | sha256sum -c - \
  || { echo "FATAL: artifact checksum mismatch" >&2; exit 1; }

# 2. Extract into a fresh per-release directory. Remove a stale one first so a retried
#    deploy of the same SHA cannot overlay half-written state.
if [ "$BASE/current" -ef "$RELEASES/$RELEASE_SHA" ]; then
  echo "release $RELEASE_SHA is already active; leaving it unchanged"
  exit 0
fi
rm -rf "$RELEASES/${RELEASE_SHA:?}"
mkdir -p "$RELEASES/$RELEASE_SHA"
tar xzf /tmp/jm-admin-deploy.tar.gz -C "$RELEASES/$RELEASE_SHA" \
  || { echo "FATAL: extract failed" >&2; exit 1; }

# 3. Refuse to go live unless the release actually looks like the built SPA.
if [ ! -f "$RELEASES/$RELEASE_SHA/index.html" ]; then
  echo "FATAL: release missing index.html -- refusing to repoint current" >&2
  exit 1
fi

# 4. Repoint `current` atomically: build the symlink under a temporary name in the same
#    directory, then rename over `current`. A bare `ln -sfn current` is not atomic.
ln -sfn "releases/$RELEASE_SHA" "$BASE/current.new.$$" \
  || { echo "FATAL: could not stage the new current symlink" >&2; exit 1; }
mv -T "$BASE/current.new.$$" "$BASE/current" \
  || { echo "FATAL: could not repoint current atomically" >&2; exit 1; }

# 5. Garbage-collect old releases: always keep `current`'s target and `placeholder`
#    (the bootstrap stub), plus the two most recent other releases for quick rollback.
CURRENT_TARGET="$(readlink -f "$BASE/current" || true)"
kept=0
while IFS= read -r dir; do
  dir="${dir%/}"
  name="${dir##*/}"
  if [ "$dir" = "$CURRENT_TARGET" ] || [ "$name" = "placeholder" ]; then
    continue
  fi
  kept=$((kept + 1))
  if [ "$kept" -gt 2 ]; then
    echo "removing old release $name"
    rm -rf "$dir"
  fi
done < <(ls -1dt "$RELEASES"/*/ 2>/dev/null)

echo "current -> $(readlink "$BASE/current")"
