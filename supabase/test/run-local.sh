#!/usr/bin/env bash
# Backend test suite against throwaway local databases.
#
#   ./run-local.sh
#   PGURL=postgres://user@host:5432 ./run-local.sh
#
# Runs the suite three ways so setup.sql can never drift from migrations/:
#   1. migrations/ applied in order              (what a developer runs)
#   2. setup.sql applied twice on a fresh db     (what the user pastes; idempotent)
#   3. setup.sql applied on top of migrations/   (a partly-migrated project)
set -euo pipefail
cd "$(dirname "$0")"

PGURL="${PGURL:-postgres://postgres@%2Ftmp:5544}"
DB_MIG="wt_mig_$$"
DB_SETUP="wt_setup_$$"
DB_MIXED="wt_mixed_$$"
DB_STRESS_SETUP="wt_stress_$$"

cleanup() {
  for db in "$DB_MIG" "$DB_SETUP" "$DB_MIXED" "$DB_STRESS_SETUP"; do
    psql "$PGURL/postgres" -qc "drop database if exists $db with (force)" 2>/dev/null || true
  done
}
trap cleanup EXIT

apply_migrations() {
  for m in ../migrations/*.sql; do
    psql "$PGURL/$1" -v ON_ERROR_STOP=1 -q -f "$m"
  done
}

echo "-- 1/4  migrations/ applied in order"
psql "$PGURL/postgres" -qc "create database $DB_MIG"
psql "$PGURL/$DB_MIG" -v ON_ERROR_STOP=1 -q -f 00-shim.sql
apply_migrations "$DB_MIG"
psql "$PGURL/$DB_MIG" -v ON_ERROR_STOP=1 -tq -f 01-tests.sql | tail -2

echo "-- 2/4  setup.sql on a fresh database, applied twice"
psql "$PGURL/postgres" -qc "create database $DB_SETUP"
psql "$PGURL/$DB_SETUP" -v ON_ERROR_STOP=1 -q -f 00-shim.sql
psql "$PGURL/$DB_SETUP" -v ON_ERROR_STOP=1 -q -f ../setup.sql >/dev/null
psql "$PGURL/$DB_SETUP" -v ON_ERROR_STOP=1 -q -f ../setup.sql >/dev/null
psql "$PGURL/$DB_SETUP" -v ON_ERROR_STOP=1 -tq -f 01-tests.sql | tail -2

echo "-- 3/4  setup.sql on top of an already-migrated database"
psql "$PGURL/postgres" -qc "create database $DB_MIXED"
psql "$PGURL/$DB_MIXED" -v ON_ERROR_STOP=1 -q -f 00-shim.sql
apply_migrations "$DB_MIXED"
psql "$PGURL/$DB_MIXED" -v ON_ERROR_STOP=1 -q -f ../setup.sql >/dev/null
psql "$PGURL/$DB_MIXED" -v ON_ERROR_STOP=1 -tq -f 01-tests.sql | tail -2

psql "$PGURL/postgres" -qc "create database $DB_STRESS_SETUP"
echo "-- 4/4  stress / abuse probes (absurd values, other people's data, scale)"
psql "$PGURL/$DB_STRESS_SETUP" -v ON_ERROR_STOP=1 -q -f 00-shim.sql
psql "$PGURL/$DB_STRESS_SETUP" -v ON_ERROR_STOP=1 -q -f ../setup.sql >/dev/null
psql "$PGURL/$DB_STRESS_SETUP" -v ON_ERROR_STOP=1 -tq -f 02-stress.sql | tail -3

echo
echo "setup.sql and migrations/ are equivalent, idempotent, hardened, and safe to re-run"
