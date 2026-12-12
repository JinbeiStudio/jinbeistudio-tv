#!/bin/bash
# Downloads the libraries libs-macos.pin names into vendor/macos-<arch>/, where
# debug builds and packaging look for them. On Apple silicon, the Suisui kit
# (libmpv with TV-led Dolby Vision, its script and its tools) replaces AIOStreams' libs:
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
suisui=$(pin suisui)
if [ "$arch" = arm64 ] && [ -n "$suisui" ]; then
  name="suisui-libmpv-aiostreams-$suisui-macos-arm64"
  curl -fsSL --retry 3 -o "$zip" \
    "https://github.com/JinbeiStudio/jinbeistudio-suisui/releases/download/$suisui/$name.zip"
  echo "$(pin suisui_arm64)  $zip" | shasum -a 256 -c --quiet - ||
    { echo "$name.zip isn't the pinned file" >&2 && exit 1; }
  ditto -x -k "$zip" "$tmp"
  rm -rf "$vendor"
  mkdir -p "$vendor"
  cp -R "$tmp/$name/lib/." "$vendor/"
  cp -R "$tmp/$name/licences" "$vendor/licenses"
  cp "$tmp/$name/SOURCES.md" "$vendor/licenses/Suisui-SOURCES.md"
  cp "$tmp/$name/suisui.lua" "$vendor/suisui.lua"
  echo "libmpv with Suisui ($suisui) for $arch is in $vendor"
  exit 0
fi
curl -fsSL --retry 3 -o "$zip" \
  "https://github.com/AIOStreams/libs/releases/download/$libs/libs-macos-$arch.zip"
echo "$expected  $zip" | shasum -a 256 -c --quiet - ||
  { echo "libs-macos-$arch.zip from $libs isn't the pinned file" >&2 && exit 1; }
rm -rf "$vendor"
mkdir -p "$vendor"
ditto -x -k "$zip" "$vendor"
echo "libmpv ($libs) for $arch is in $vendor"
