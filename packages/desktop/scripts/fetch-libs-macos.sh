#!/bin/bash
# Downloads the libraries libs-macos.pin names into vendor/macos-<arch>/, where
# debug builds and packaging look for them. On Apple silicon, Suisui's add-on
# (TV-led Dolby Vision) is laid over them: its files, and libmpv with its output.
# SUISUI_ADDON=<zip> takes a local add-on instead of the pinned one:
#   ./scripts/fetch-libs-macos.sh [arm64|x86_64]
set -euo pipefail

arch=${1:-$(uname -m)}
desktop=$(cd "$(dirname "$0")/.." && pwd)
pin() { sed -n "s/^$1=//p" "$desktop/libs-macos.pin"; }
libs=$(pin libs)
expected=$(pin "libs_$arch")
[ -n "$expected" ] || { echo "libs-macos.pin has no $arch" >&2 && exit 1; }

zip=$(mktemp)
tmp=$(mktemp -d)
trap 'rm -rf "$zip" "$tmp"' EXIT
vendor="$desktop/vendor/macos-$arch"
curl -fsSL --retry 3 -o "$zip" \
  "https://github.com/AIOStreams/libs/releases/download/$libs/libs-macos-$arch.zip"
echo "$expected  $zip" | shasum -a 256 -c --quiet - ||
  { echo "libs-macos-$arch.zip from $libs isn't the pinned file" >&2 && exit 1; }
rm -rf "$vendor"
mkdir -p "$vendor"
ditto -x -k "$zip" "$vendor"
suisui=$(pin suisui)
if [ "$arch" = arm64 ] && [ -n "$suisui${SUISUI_ADDON:-}" ]; then
  if [ -n "${SUISUI_ADDON:-}" ]; then
    cp "$SUISUI_ADDON" "$zip"
  else
    curl -fsSL --retry 3 -o "$zip" \
      "https://github.com/JinbeiStudio/jinbeistudio-suisui/releases/download/$suisui/suisui-addon-aiostreams-$libs-$suisui-macos-arm64.zip"
    echo "$(pin suisui_arm64)  $zip" | shasum -a 256 -c --quiet - ||
      { echo "Suisui's add-on $suisui isn't the pinned file" >&2 && exit 1; }
  fi
  ditto -x -k "$zip" "$tmp"
  addon=("$tmp"/suisui-addon-*)
  # Its libmpv only goes with the libs it was built from.
  [ "$(cat "$addon/AIOSTREAMS_LIBS")" = "$libs" ] ||
    { echo "Suisui's add-on is for AIOStreams' libs $(cat "$addon/AIOSTREAMS_LIBS"), not $libs" >&2 && exit 1; }
  cp -f "$addon/lib/"* "$vendor/"
  # Loaded only for a TV-led film, so they don't set the oldest macOS the app opens on.
  (cd "$addon/lib" && ls | grep -vx 'libmpv.2.dylib\|libsuisui.dylib') >"$vendor/on-demand.txt"
  cp "$addon/suisui.lua" "$vendor/"
  cp "$addon/licences/"* "$vendor/licenses/"
fi
echo "libmpv ($libs) for $arch is in $vendor"
