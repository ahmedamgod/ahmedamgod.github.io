#!/usr/bin/env bash
# Applies the local Supabase shim + all migrations + seed, then runs the SQL
# test suite and the concurrency checks against a throw-away PostgreSQL DB.
# Usage: PGHOST=/tmp PGPORT=5432 ./supabase/tests/run_local.sh
set -eo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/.."
DB=${TEST_DB:-souq_test}
PSQL="psql -X -q -v ON_ERROR_STOP=1 -U ${PGUSER:-postgres}"
$PSQL -d postgres -c "set client_min_messages = warning" -c "drop database if exists $DB" -c "create database $DB" || { echo "ERROR: cannot reach PostgreSQL (PGHOST/PGPORT?)"; exit 1; }
$PSQL -d $DB -f tests/00_supabase_shim.sql 2>/dev/null
for f in migrations/*.sql; do echo "-> $f"; $PSQL -d $DB -c "set client_min_messages = warning" -f "$f"; done
$PSQL -d $DB -f seed.sql
for f in tests/[1-9]*.sql; do echo "== $f"; $PSQL -d $DB -o /dev/null -f "$f" 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /"; done
echo "== concurrency"
TEST_DB=$DB bash "$HERE/run_concurrency.sh"
echo "ALL DATABASE TESTS PASSED"
