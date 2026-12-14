#!/usr/bin/env bash
# Only the disposable GitHub Actions PostgreSQL service. No database URL accepted.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_EVENT_NAME:-}" != "" ]] || { echo 'Refuse non-CI environment'; exit 1; }
container="${JW_REHEARSAL_CONTAINER:?missing disposable service id}"
[[ "$container" =~ ^[a-f0-9]{12,64}$ ]] || { echo 'Invalid container ID'; exit 1; }
[[ "$(docker inspect --format '{{.Config.Image}}' "$container")" == postgres:17 ]] || { echo 'Refuse non-test PostgreSQL service'; exit 1; }
sha="$(git rev-parse HEAD)"
[[ "$sha" == "${EXPECTED_SHA:?missing exact SHA}" ]] || { echo 'Candidate mismatch'; exit 1; }
export TZ=UTC
out=artifacts/database-rehearsal
mkdir -p "$out"
echo "$sha" > "$out/candidate-sha.txt"
docker exec "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d world_test -Atc "select system_identifier from pg_control_system()" > "$out/source-cluster-id.txt"
root=tests/sql
migration=supabase/recovery
db=jw_upgrade_rehearsal
pre=jw_upgrade_restore_pre
post=jw_upgrade_restore_post
# All commands address the Docker service over its own Unix socket, not a network URL.
pg(){ local name="$1";shift;docker exec -i -e PGHOST=/var/run/postgresql -e PGUSER=postgres -e PGDATABASE="$name" -e PGTZ=UTC "$container" psql -X -v ON_ERROR_STOP=1 -d "$name" "$@"; }
sql(){ pg "$1" < "$2"; }
digest(){ pg "$1" -At -F '|' < "$root/upgrade-rehearsal-fingerprint.sql" > "$2"; }
create(){ [[ "$1" == jw_upgrade_* ]] || exit 1; docker exec "$container" createdb -U postgres --template=template0 "$1"; }
archive(){ docker exec "$container" pg_dump -U postgres --format=custom -d "$1" > "$2"; test -s "$2"; }
restore(){ docker exec -i "$container" pg_restore -U postgres --exit-on-error --single-transaction -d "$1" < "$2"; }
create "$db"
sql "$db" "$root/upgrade-rehearsal-bootstrap.sql"
baseline=(secure-world-v2.sql secure-world-v2-realtime.sql secure-world-v2-progression.sql secure-world-v2-history.sql secure-world-v2-settlement.sql)
upgrade=(secure-world-v2-settlement-batches.sql secure-world-v2-settlement-auto.sql secure-world-v2-settlement-garden.sql secure-world-v2-settlement-logger.sql secure-world-v2-football.sql)
for file in "${baseline[@]}";do sql "$db" "$migration/$file";done
sql "$db" "$root/upgrade-rehearsal-seed.sql"
sql "$db" "$root/upgrade-rehearsal-check-baseline.sql"
digest "$db" "$out/baseline.txt"
archive "$db" "$out/pre-upgrade.dump"
create "$pre"
restore "$pre" "$out/pre-upgrade.dump"
digest "$pre" "$out/restored-pre.txt"
diff -u "$out/baseline.txt" "$out/restored-pre.txt"
sql "$pre" "$root/upgrade-rehearsal-check-baseline.sql"
# Preserve exact inner statements, remove only each source file's top-level begin/commit.
# Fail if expected transaction wrappers change. Do not swallow migration errors.
bundle="$out/upgrade.sql"
printf 'begin;\n' > "$bundle"
for file in "${upgrade[@]}";do
 test "$(grep -ic '^begin;$' "$migration/$file")" = 1
 test "$(grep -ic '^commit;$' "$migration/$file")" = 1
 awk 'tolower($0)!="begin;" && tolower($0)!="commit;" { print }' "$migration/$file" >> "$bundle"
done
# Force an error after all DDL and catalog inserts, before the transaction commits.
{ cat "$bundle"; printf 'select 1/0;\ncommit;\n'; } > "$out/interrupted.sql"
if sql "$db" "$out/interrupted.sql" > "$out/interrupted.log" 2>&1;then echo 'Interrupted upgrade incorrectly succeeded';exit 1;fi
grep -q 'division by zero' "$out/interrupted.log"
digest "$db" "$out/after-interruption.txt"
diff -u "$out/baseline.txt" "$out/after-interruption.txt"
sql "$db" "$root/upgrade-rehearsal-check-baseline.sql"
printf 'commit;\n' >> "$bundle"
sql "$db" "$bundle"
digest "$db" "$out/after-upgrade.txt"
# Every existing mutable record and unrelated sentinel must remain unchanged;
# only the catalog is expected to gain two entries, and schema definitions change.
grep '^data:' "$out/baseline.txt" | grep -v '^data:achievement_catalog|' > "$out/core-before.txt"
grep '^data:' "$out/after-upgrade.txt" | grep -v '^data:achievement_catalog|' > "$out/core-after.txt"
diff -u "$out/core-before.txt" "$out/core-after.txt"
# Replay the exact same upgrade and prove no duplicate awards or changed stored rows.
sql "$db" "$bundle"
digest "$db" "$out/after-replay.txt"
diff -u "$out/after-upgrade.txt" "$out/after-replay.txt"
# Execute the existing real hosted-contract SELECT against this upgraded database.
# JSON envelope consumed by the exact same fail-closed evaluator as the hosted audit.
{ printf 'select json_agg(q) from (\n'; node scripts/hosted-schema-contract.cjs | sed '$s/;$//'; printf '\n) q;\n'; } | pg "$db" -At > "$out/contract.json"
node scripts/hosted-schema-contract.cjs --check "$out/contract.json"
sql "$db" "$root/upgrade-rehearsal-check-upgraded.sql"
digest "$db" "$out/upgraded-saved.txt"
date -u +%Y-%m-%dT%H:%M:%SZ > "$out/backup-boundary-utc.txt"
archive "$db" "$out/post-upgrade.dump"
pg "$db" -At -F '|' < "$root/upgrade-rehearsal-roles.sql" > "$out/source-roles.txt"
create "$post"
restore "$post" "$out/post-upgrade.dump"
digest "$post" "$out/restored-post.txt"
diff -u "$out/upgraded-saved.txt" "$out/restored-post.txt"
sql "$post" "$root/upgrade-rehearsal-check-restored.sql"
# Keep independently verifiable hashes and evidence; archives contain only synthetic data.
sha256sum "$out/pre-upgrade.dump" "$out/post-upgrade.dump" "$bundle" "$out/baseline.txt" "$out/upgraded-saved.txt" "$out/source-cluster-id.txt" "$out/source-roles.txt" "$out/candidate-sha.txt" "$out/backup-boundary-utc.txt" > "$out/archive-sha256.txt"
echo 'PASS: baseline archive, interrupted DDL rollback, additive upgrade, replay, exact contract, saved upgraded world, independent upgraded archive and non-destructive recovery' | tee "$out/verdict.txt"
