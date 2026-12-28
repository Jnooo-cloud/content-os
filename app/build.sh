#!/bin/zsh
# Builds Content OS.app from this folder and installs it. Run it again after changing any file.
set -e
src="${0:A:h}"; root="${src:h}"; dest="${1:-/Applications}/Content OS.app"
tmp=$(mktemp -d); trap 'rm -r "$tmp"' EXIT
b="$tmp/Content OS.app/Contents"; mkdir -p "$b/MacOS" "$b/Resources"
swiftc -O "$src/main.swift" -o "$b/MacOS/ContentOS"
swiftc "$src/icon.swift" -o "$tmp/icon" && "$tmp/icon" "$tmp/AppIcon.iconset" && iconutil -c icns "$tmp/AppIcon.iconset" -o "$b/Resources/AppIcon.icns"
cp "$root/server.py" "$root/insights.py" "$root/inbox.py" "$root/taxonomy.json" "$root/config.json" "$b/Resources/"; cp -R "$root/web" "$b/Resources/web"
cat > "$b/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Content OS</string>
<key>CFBundleIdentifier</key><string>io.github.jnooo-cloud.content-os</string>
<key>CFBundleExecutable</key><string>ContentOS</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
P
codesign --force --sign - "$tmp/Content OS.app"
# Only ever replaces an app this script built.
if [[ -e "$dest" ]]; then
  [[ $(defaults read "$dest/Contents/Info" CFBundleIdentifier) == io.github.jnooo-cloud.content-os ]] || { echo "Another app has this name, stopping."; exit 1; }
  rm -r "$dest"
fi
ditto "$tmp/Content OS.app" "$dest"
echo "Installed: $dest"
