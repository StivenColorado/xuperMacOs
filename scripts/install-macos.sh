#!/bin/sh
# Empaqueta Xuper.app en /Applications (o en $1) a partir del Electron de node_modules.
set -e
cd "$(dirname "$0")/.."
DEST="${1:-/Applications}/Xuper.app"
SRC=node_modules/electron/dist/Electron.app
[ -d "$SRC" ] || { npm ci --no-audit --no-fund && node node_modules/electron/install.js; }
rm -rf "$DEST"
cp -R "$SRC" "$DEST"
APP="$DEST/Contents/Resources/app"
rm -f "$DEST/Contents/Resources/default_app.asar"
mkdir -p "$APP"
cp -R desktop service ui licenses build package.json LICENSE "$APP/"
cp build/icon.icns "$DEST/Contents/Resources/xuper.icns"
rm -f "$DEST/Contents/Resources/electron.icns"
PLIST="$DEST/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleName Xuper" -c "Set :CFBundleDisplayName Xuper" "$PLIST" 2>/dev/null ||
  { /usr/libexec/PlistBuddy -c "Set :CFBundleName Xuper" "$PLIST"; /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string Xuper" "$PLIST"; }
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier com.stivencolorado.xuper" -c "Set :CFBundleIconFile xuper.icns" "$PLIST"
codesign --force --deep -s - "$DEST" >/dev/null 2>&1
echo "Instalado: $DEST (requiere ffmpeg: brew install ffmpeg)"
