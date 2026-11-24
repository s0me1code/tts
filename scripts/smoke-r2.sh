#!/bin/sh
# Put, get, and delete one object in the product R2 bucket.
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)

if [ -z "${R2_BUCKET:-}" ] && [ -f "$root/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$root/.env"
  set +a
fi

bucket="${R2_BUCKET:-tts-audio}"
key="smoke/probe.txt"
tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT

printf 'r2 smoke probe' >"$tmpdir/probe.txt"

wrangler r2 object put "$bucket/$key" --file "$tmpdir/probe.txt" --remote --content-type text/plain
wrangler r2 object get "$bucket/$key" --file "$tmpdir/got.txt" --remote

python3 -c 'import pathlib,sys; got=pathlib.Path(sys.argv[1]).read_bytes();
assert got==b"r2 smoke probe", repr(got); print("roundtrip=ok")' "$tmpdir/got.txt"

wrangler r2 object delete "$bucket/$key" --remote --force

if wrangler r2 object get "$bucket/$key" --file "$tmpdir/missing.txt" --remote; then
  echo "delete failed: object still present" >&2
  exit 1
fi

echo "delete_verified=ok"
echo "bucket=$bucket"
