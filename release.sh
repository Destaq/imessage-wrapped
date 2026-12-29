#!/bin/bash
# Builds, notarizes and packs the public download. Usage: ./release.sh KEYCHAIN_PROFILE
set -euo pipefail
cd "$(dirname "$0")"
PROFILE=$1 APP="iMessage Wrapped.app" OUT=dist.noindex DMG=dist.noindex/iMessage-Wrapped.dmg
ID=$(security find-identity -v -p codesigning | awk -F'"' '/Developer ID Application/ {print $2; exit}')
rm -rf "$OUT"; mkdir -p "$OUT/image"
STAMP=--timestamp ./build.sh
ditto -c -k --keepParent "$APP" "$OUT/app.zip"
xcrun notarytool submit "$OUT/app.zip" --keychain-profile "$PROFILE" --wait
xcrun stapler staple "$APP"

# dmg/DS_Store holds the window size, icon positions and background, and finds the volume by its name.
ditto "$APP" "$OUT/image/$APP"; ln -s /Applications "$OUT/image/Applications"
cp dmg/background.tiff "$OUT/image/.background.tiff"; cp dmg/DS_Store "$OUT/image/.DS_Store"
hdiutil create -quiet -volname "iMessage Wrapped" -srcfolder "$OUT/image" -fs HFS+ -format UDZO "$DMG"
codesign --force --timestamp --sign "$ID" "$DMG"
xcrun notarytool submit "$DMG" --keychain-profile "$PROFILE" --wait
xcrun stapler staple "$DMG"
spctl --assess --type open --context context:primary-signature --verbose "$DMG"
rm -rf "$OUT/image" "$OUT/app.zip"
echo "Ready: $PWD/$DMG"
