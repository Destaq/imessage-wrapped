#!/bin/bash
# Makes a year of invented messages and runs every check on it. The app draws its slides without showing a window.
set -uo pipefail
cd "$(dirname "$0")/.."
FX=$(cd "$(mktemp -d)" && pwd -P); trap 'rm -rf "$FX"' EXIT
python3 tests/make_fixture.py "$FX" > /dev/null && ./build.sh --test "$FX" 2> "$FX/build.log" || { cat "$FX/build.log"; exit 1; }
app() { "Test.noindex.app/Contents/MacOS/iMessage Wrapped" --db "$FX/chat.db" --contacts "$FX/AddressBook" --name Simon "$@"; }
app --json 2026 > "$FX/stats.json" && python3 tests/check.py "$FX/stats.json" "$FX/truth.json" || exit 1
for z in Asia/Tokyo Pacific/Honolulu; do app --json 2026 -timeZone $z > "$FX/${z#*/}.json" & done; wait
python3 tests/zones.py "$FX/Tokyo.json" "$FX/Honolulu.json" || exit 1
# Changing the time zone reuses what was read, and has to give the same numbers as starting over.
app --json 2026 -timeZone Asia/Tokyo --then Pacific/Honolulu > "$FX/changed.json" && cmp "$FX/changed.json" "$FX/Honolulu.json" || { echo "a new time zone counts differently"; exit 1; }
pids=()
site/build.sh > /dev/null || exit 1
(node tests/edge.cjs; a=$?; node tests/phone.cjs && exit $a) & pids+=($!); node tests/flow.cjs "$FX" & pids+=($!); node tests/link.cjs & pids+=($!)
for i in 0 1 2; do app --selftest "$FX" --shard $i/3 2> /dev/null & pids+=($!); done
app --selftest "$FX" --clicks 2> /dev/null & pids+=($!)
tests/open.sh & pids+=($!)
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done
[ $bad = 0 ] && echo "All good." || echo "Something failed."
exit $bad
