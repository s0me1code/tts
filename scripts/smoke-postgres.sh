#!/bin/sh
# Connect to the hosted Postgres in DATABASE_URL and print the database name.
# The URL lives in the gitignored .env. This script does not use the local Docker database.
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)

if [ -z "${DATABASE_URL:-}" ] && [ -f "$root/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$root/.env"
  set +a
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Postgres smoke blocked: set DATABASE_URL" >&2
  exit 2
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "Postgres smoke blocked: psql is not installed" >&2
  exit 2
fi

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "SELECT current_database()"
