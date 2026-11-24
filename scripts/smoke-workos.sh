#!/bin/sh
# Live WorkOS User Management call. Exits 2 when the key is missing.
set -eu

if [ -z "${WORKOS_API_KEY:-}" ]; then
  echo "WorkOS smoke blocked: set WORKOS_API_KEY and WORKOS_CLIENT_ID" >&2
  exit 2
fi

curl --fail --silent --show-error \
  -H "Authorization: Bearer $WORKOS_API_KEY" \
  "https://api.workos.com/user_management/users?limit=1"
echo
