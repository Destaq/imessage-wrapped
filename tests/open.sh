#!/bin/bash
# Opens the test app from a disk image, before and after it is in Applications. No window appears: see `begin` in App.swift.
set -uo pipefail
cd "$(dirname "$0")/.."
APP=Test.noindex.app THERE=/Applications/Test.noindex.app TMP=$(mktemp -d)
LOG=~/Library/Containers/com.simonilincev.imessage-wrapped.test/Data/tmp/opened.txt
[ -e "$THERE" ] && { echo "$THERE is already there"; exit 1; }
end() { pkill -f "/Volumes/iMessage Wrapped Test/$APP"; hdiutil detach -quiet -force "/Volumes/iMessage Wrapped Test"; rm -rf "$THERE" "$TMP" "$LOG"; }
trap end EXIT
mkdir "$TMP/image" && ditto "$APP" "$TMP/image/$APP"
hdiutil create -quiet -volname "iMessage Wrapped Test" -srcfolder "$TMP/image" -fs HFS+ "$TMP/t.dmg" && hdiutil attach -quiet -nobrowse -readonly "$TMP/t.dmg" || exit 1
said() { for _ in $(seq 1 24); do grep -qx "$1" "$LOG" 2> /dev/null && return 0; sleep .5; done; return 1; }
gone() { for _ in $(seq 1 12); do pgrep -f "/Volumes/iMessage Wrapped Test/$APP" > /dev/null || return 0; sleep .5; done; return 1; }
rm -f "$LOG"; bad=0
check() { if "${@:2}"; then echo "ok   $1"; else echo "BAD  $1"; bad=1; fi; }
open -gjn "/Volumes/iMessage Wrapped Test/$APP"
check "opened too early, it asks to be dragged" said "asks for the drag"
ditto "$APP" "$THERE"
check "after the drag, the installed copy opens by itself" said "opened $THERE"
check "the copy in the download window quits" gone
rm -f "$LOG"; sleep 10
open -gjn "/Volumes/iMessage Wrapped Test/$APP"
check "double-clicked in the download window, the installed copy opens" said "opened $THERE"
check "it never asks for the drag then" bash -c "! grep -q asks '$LOG'"
check "the copy in the download window quits again" gone
exit $bad
