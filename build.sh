#!/bin/bash
# Builds "iMessage Wrapped.app" next to this script. Needs Xcode's command line tools and Node.
# `./build.sh --test FOLDER` builds a separate copy that may also use FOLDER, so tests can run on invented messages.
set -euo pipefail
cd "$(dirname "$0")"
APP="iMessage Wrapped.app"
BUNDLE=com.simonilincev.imessage-wrapped
TEST=""; [ "${1:-}" = "--test" ] && { TEST=$(cd "$2" && pwd -P); APP="Test.noindex.app"; BUNDLE+=.test; }
OUT=build.noindex/$$         # .noindex keeps half-built copies out of Spotlight
rm -rf "$OUT"; mkdir -p "$OUT/$APP/Contents/MacOS" "$OUT/$APP/Contents/Resources"
[ -x node_modules/.bin/tsc ] || npm ci --silent
pids=(); npx tsc & pids+=($!)
for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target "$arch-apple-macos13.0" Sources/*.swift ${TEST:+tests/Clicks.swift tests/Screen.swift -D TEST} -lsqlite3 -o "$OUT/$arch" & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
lipo -create "$OUT/arm64" "$OUT/x86_64" -output "$OUT/$APP/Contents/MacOS/iMessage Wrapped"
rsync -a --exclude "*.ts" web/ "$OUT/$APP/Contents/Resources/web/"
cp AppIcon.icns "$OUT/$APP/Contents/Resources/"
cat > "$OUT/$APP/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>iMessage Wrapped</string>
<key>CFBundleDisplayName</key><string>iMessage Wrapped</string>
<key>CFBundleIdentifier</key><string>$BUNDLE</string>
<key>CFBundleExecutable</key><string>iMessage Wrapped</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.4.3</string>
<key>CFBundleVersion</key><string>10</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.entertainment</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
cp app.entitlements "$OUT/allowed.plist"
if [ -n "$TEST" ]; then
  /usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$OUT/$APP/Contents/Info.plist"      # no Dock icon
  /usr/libexec/PlistBuddy -c "Add :com.apple.security.temporary-exception.files.absolute-path.read-write array" \
    -c "Add :com.apple.security.temporary-exception.files.absolute-path.read-write:0 string $TEST/" "$OUT/allowed.plist"
fi
# A stable signature keeps the Full Disk Access switch on after a rebuild. Without a certificate, sign ad hoc.
ID=$(security find-identity -v -p codesigning | awk -F'"' '/Developer ID Application/ {print $2; exit}')
codesign --force --options runtime ${STAMP:---timestamp=none} --entitlements "$OUT/allowed.plist" --sign "${ID:--}" "$OUT/$APP"
rm -rf "$APP"; mv "$OUT/$APP" "$APP"; rm -rf "$OUT"
echo "Built $PWD/$APP"
