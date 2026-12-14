#!/usr/bin/env bash
# Run only on a new, isolated CI service in a separate job, after the source job finished.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_EVENT_NAME:-}" != "" ]] || { echo 'Refuse non-CI environment'; exit 1; }
container="${JW_RECOVERY_CONTAINER:?missing destination service id}"
[[ "$container" =~ ^[a-f0-9]{12,64}$ ]] || exit 1
[[ "$(docker inspect --format '{{.Config.Image}}' "$container")" == postgres:17 ]] || { echo 'Refuse non-test PostgreSQL image'; exit 1; }
sha="$(git rev-parse HEAD)"
[[ "$sha" == "${EXPECTED_SHA:?missing exact SHA}" ]] || exit 1
export TZ=UTC
in=artifacts/database-rehearsal
out=artifacts/independent-cluster-recovery
root=tests/sql
mkdir -p "$out"
test "$(cat "$in/candidate-sha.txt")" = "$sha"
grep -Fxq 'PASS: baseline archive, interrupted DDL rollback, additive upgrade, replay, exact contract, saved upgraded world, independent upgraded archive and non-destructive recovery' "$in/verdict.txt"
sha256sum --check "$in/archive-sha256.txt" | tee "$out/integrity.txt"
# Do not use pg_dumpall from a hosted server: these two roles are the complete synthetic
# application-role contract. Preserve ACLs/owners by restoring as postgres, no --no-acl.
pg(){ local name="$1";shift;docker exec -i -e PGHOST=/var/run/postgresql -e PGUSER=postgres -e PGDATABASE="$name" -e PGTZ=UTC "$container" psql -X -v ON_ERROR_STOP=1 -d "$name" "$@"; }
sql(){ pg "$1" < "$2"; }
digest(){ pg "$1" -At -F '|' < "$root/upgrade-rehearsal-fingerprint.sql" > "$2"; }
create(){ [[ "$1" == jw_dr_* ]] || exit 1; docker exec "$container" createdb -U postgres --template=template0 "$1"; }
restore(){ docker exec -i "$container" pg_restore -U postgres --exit-on-error --single-transaction -d "$1" < "$2"; }
source="$(cat "$in/source-cluster-id.txt")"
destination="$(pg recovery_test -Atc 'select system_identifier from pg_control_system()')"
[[ "$source" =~ ^[0-9]+$ && "$destination" =~ ^[0-9]+$ && "$source" != "$destination" ]] || { echo 'Independent cluster identity not proven'; exit 1; }
printf 'source=%s\ndestination=%s\n' "$source" "$destination" | tee "$out/cluster-identities.txt"
test "$(pg recovery_test -Atc "select count(*) from pg_roles where rolname in ('anon','authenticated')")" = 0
test "$(pg recovery_test -Atc "select count(*) from pg_namespace where nspname in ('jw_v2_private','auth','realtime')")" = 0
echo 'CROSS-CLUSTER fresh roles and schema verified'
start="$(date +%s%N)"
pg recovery_test -c 'create role anon nologin; create role authenticated nologin;'
pg recovery_test -At -F '|' < "$root/upgrade-rehearsal-roles.sql" > "$out/destination-roles.txt"
diff -u "$in/source-roles.txt" "$out/destination-roles.txt"
# Exercise actual restore failure on a truncated archive; target remains empty.
create jw_dr_invalid
head -c 128 "$in/post-upgrade.dump" > "$out/truncated.dump"
if restore jw_dr_invalid "$out/truncated.dump" > "$out/truncated.log" 2>&1;then echo 'Truncated archive accepted';exit 1;fi
test "$(pg jw_dr_invalid -Atc "select count(*) from pg_namespace where nspname in ('jw_v2_private','auth','realtime')")" = 0
rm "$out/truncated.dump"
echo 'CROSS-CLUSTER truncated archive rejected without partial schema'
create jw_dr_pre
restore jw_dr_pre "$in/pre-upgrade.dump"
digest jw_dr_pre "$out/restored-pre.txt"
diff -u "$in/baseline.txt" "$out/restored-pre.txt"
sql jw_dr_pre "$root/upgrade-rehearsal-check-baseline.sql"
create jw_dr_post
restore jw_dr_post "$in/post-upgrade.dump"
digest jw_dr_post "$out/restored-post.txt"
diff -u "$in/upgraded-saved.txt" "$out/restored-post.txt"
{ printf 'select json_agg(q) from (\n'; node scripts/hosted-schema-contract.cjs | sed '$s/;$//'; printf '\n) q;\n'; } | pg jw_dr_post -At > "$out/contract.json"
node scripts/hosted-schema-contract.cjs --check "$out/contract.json"
sql jw_dr_post "$root/upgrade-rehearsal-cross-cluster.sql"
# The replay and denial checks must not change a single durable row or catalog.
digest jw_dr_post "$out/after-replay.txt"
diff -u "$out/restored-post.txt" "$out/after-replay.txt"
restored_revision="$(pg jw_dr_post -Atc "select revision from jw_v2_private.worlds where family_id='00000000-0000-4000-8000-000000000101'")"
test "$restored_revision" = 3
# Restore old history as a new revision; preserves the archived upgraded snapshot and awards.
sql jw_dr_post "$root/upgrade-rehearsal-check-restored.sql"
test "$(pg jw_dr_post -Atc "select revision from jw_v2_private.worlds where family_id='00000000-0000-4000-8000-000000000101'")" = 4
finish="$(date +%s%N)"
elapsed_ms="$(( (finish-start)/1000000 ))"
node -e 'const fs=require("node:fs");const [sha,source,destination,ms,backup]=process.argv.slice(1);fs.writeFileSync("artifacts/independent-cluster-recovery/result.json",JSON.stringify({sha,sourceCluster:source,destinationCluster:destination,backupBoundaryUtc:backup,archiveRevision:3,restoredRevision:3,recoveryRevision:4,lostRevisionsAtArchiveBoundary:0,restoreAndVerificationMs:Number(ms),timingScope:"fresh PostgreSQL service already healthy; includes role creation, negative restore, pre/post restoration and recovery verification",hostedRpoRtoCertified:false,pass:true},null,2)+"\n");' "$sha" "$source" "$destination" "$elapsed_ms" "$(cat "$in/backup-boundary-utc.txt")"
echo "CROSS-CLUSTER PASS: independent PostgreSQL storage, roles, both archives, data/security fingerprints, replay, access denial and non-destructive recovery; elapsed ${elapsed_ms}ms" | tee "$out/verdict.txt"
