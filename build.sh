#!/bin/bash
# Builds "iMessage Wrapped.app" next to this script. Needs only Xcode's command line tools.
set -euo pipefail
cd "$(dirname "$0")"
APP="iMessage Wrapped.app"
OUT=build.noindex            # .noindex keeps half-built copies out of Spotlight
rm -rf "$OUT"; mkdir -p "$OUT/$APP/Contents/MacOS" "$OUT/$APP/Contents/Resources"
pids=()
for arch in arm64 x86_64; do
  swiftc -O -swift-version 5 -target "$arch-apple-macos13.0" Sources/*.swift -lsqlite3 -o "$OUT/$arch" & pids+=($!)
done
for p in "${pids[@]}"; do wait "$p"; done
lipo -create "$OUT/arm64" "$OUT/x86_64" -output "$OUT/$APP/Contents/MacOS/iMessage Wrapped"
cp -R web "$OUT/$APP/Contents/Resources/web"
cp AppIcon.icns "$OUT/$APP/Contents/Resources/"
cat > "$OUT/$APP/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>iMessage Wrapped</string>
<key>CFBundleDisplayName</key><string>iMessage Wrapped</string>
<key>CFBundleIdentifier</key><string>com.simonilincev.imessage-wrapped</string>
<key>CFBundleExecutable</key><string>iMessage Wrapped</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.entertainment</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
# A stable signature keeps the Full Disk Access switch on after a rebuild. Without a certificate, sign ad hoc.
ID=$(security find-identity -v -p codesigning | awk -F'"' '/Developer ID Application/ {print $2; exit}')
codesign --force --options runtime --timestamp=none --sign "${ID:--}" "$OUT/$APP"
rm -rf "$APP"; mv "$OUT/$APP" "$APP"; rm -rf "$OUT"
echo "Built $PWD/$APP"
