#!/bin/zsh
# Mac Mirror for oVision: fetches the source from this folder, builds it on this Mac and opens it.
#   curl -fsSL https://www.oddly-inc.com/vision/mac-app/install.sh | zsh
# It needs no password, changes nothing outside your own Applications folder, and doesn't start by itself.
# To remove it: quit Mac Mirror, then put ~/Applications/Mac Mirror.app in the Trash.
main() {
  emulate -L zsh; setopt err_return pipe_fail
  local from=${MACMIRROR_FROM:-https://www.oddly-inc.com/vision} id=com.oddlyinc.macmirror app="$HOME/Applications/Mac Mirror.app" v=1.0
  local bad='\e[31m' good='\e[32m' off='\e[0m'
  [[ $(uname) == Darwin ]] || { print "This is for a Mac."; return 1; }
  local os=$(sw_vers -productVersion)
  (( ${os%%.*} >= 14 )) || { print -P "Mac Mirror needs macOS 14 or newer. This Mac has $os."; return 1; }
  if ! xcode-select -p >/dev/null 2>&1 || ! xcrun --find swiftc >/dev/null 2>&1; then
    print "Mac Mirror is built on your Mac, and that needs Apple's Command Line Tools."
    print "A window from Apple should open now. Press Install, wait for it to finish, then run this again."
    xcode-select --install >/dev/null 2>&1 || true
    return 1
  fi

  local tmp=$(mktemp -d); trap "rm -rf ${(q)tmp}" EXIT
  local new="$tmp/Mac Mirror.app"
  mkdir -p "$tmp/src" "$new/Contents/MacOS" "$new/Contents/Resources"
  print "Getting Mac Mirror…"
  local f; for f in main Session Socket Wire Screen Hands; do curl -fsSL "$from/mac-app/src/$f.swift" -o "$tmp/src/$f.swift"; done
  curl -fsSL "$from/icon-512.png" -o "$tmp/icon.png" || true

  print "Building it. This takes a minute."
  if ! xcrun swiftc -O -swift-version 5 -target $(uname -m)-apple-macos14.0 "$tmp"/src/*.swift -o "$new/Contents/MacOS/MacMirror" 2>"$tmp/log"; then
    print "${bad}It didn't build.${off} Copy the lines below to Claude:"; grep -E 'error|note' "$tmp/log" | head -30; return 1
  fi

  if [[ -s "$tmp/icon.png" ]]; then
    local set="$tmp/icon.iconset" s; mkdir "$set"
    for s in 16 32 128 256; do sips -z $s $s "$tmp/icon.png" --out "$set/icon_${s}x${s}.png" >/dev/null 2>&1 || true; sips -z $((s*2)) $((s*2)) "$tmp/icon.png" --out "$set/icon_${s}x${s}@2x.png" >/dev/null 2>&1 || true; done
    iconutil -c icns "$set" -o "$new/Contents/Resources/icon.icns" >/dev/null 2>&1 || true
  fi
  cat > "$new/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>$id</string><key>CFBundleName</key><string>Mac Mirror</string><key>CFBundleDisplayName</key><string>Mac Mirror</string>
<key>CFBundleExecutable</key><string>MacMirror</string><key>CFBundleIconFile</key><string>icon</string><key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$v</string><key>CFBundleVersion</key><string>$v</string><key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/><key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST
  codesign --force --sign - --identifier $id "$new" 2>"$tmp/log" || { print "${bad}macOS wouldn't sign it:${off}"; cat "$tmp/log"; return 1; }

  # an update replaces the old copy. macOS ties its permissions to the exact build, so the old ones are cleared and asked for again
  pkill -x MacMirror >/dev/null 2>&1 || true
  if [[ -d "$app" ]]; then sleep 1; rm -rf "$app"; tccutil reset ScreenCapture $id >/dev/null 2>&1 || true; tccutil reset Accessibility $id >/dev/null 2>&1 || true; fi
  mkdir -p "$HOME/Applications"
  mv "$new" "$app"
  print "${good}Done.${off} Mac Mirror is in your Applications folder, and it's opening now."
  [[ -n $MACMIRROR_NOOPEN ]] || open "$app"
}
main
