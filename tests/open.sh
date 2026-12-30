#!/bin/bash
# Opens the test app from a disk image marked as downloaded, the way people do. No window appears: see `applicationDidFinishLaunching` in App.swift.
set -uo pipefail
cd "$(dirname "$0")/.."
APP=Test.noindex.app TMP=$(mktemp -d) DISK="/Volumes/iMessage Wrapped Test"
LOG=~/Library/Containers/com.simonilincev.imessage-wrapped.test/Data/tmp/opened.txt
trap 'hdiutil detach -quiet -force "$DISK"; rm -rf "$TMP" "$LOG"' EXIT
mkdir "$TMP/image" && ditto "$APP" "$TMP/image/$APP"
# 00c3 is what a download carries once its owner has pressed Open, so macOS runs it from a hidden copy without asking anything.
xattr -w com.apple.quarantine "00c3;$(printf %x "$(date +%s)");Test;" "$TMP/image/$APP"
hdiutil create -quiet -volname "iMessage Wrapped Test" -srcfolder "$TMP/image" -fs HFS+ "$TMP/t.dmg" && hdiutil attach -quiet -nobrowse -readonly "$TMP/t.dmg" || exit 1
rm -f "$LOG"; open -gjn "$DISK/$APP"
for _ in $(seq 1 40); do [ -s "$LOG" ] && break; sleep .5; done
cat "$LOG"
grep -q "^runs .*/AppTranslocation/" "$LOG" || { echo "BAD  macOS did not treat it as a download"; exit 1; }
grep -qx "card $DISK/$APP" "$LOG" && echo "ok   the card carries the app from the download window" || { echo "BAD  the card carries something else"; exit 1; }
