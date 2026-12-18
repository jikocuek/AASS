#!/usr/bin/env bash
set -euo pipefail
APK="${1:-app/build/outputs/apk/debug/app-debug.apk}"
if [[ ! -s "$APK" ]]; then
  echo "APK tidak ditemukan atau kosong: $APK" >&2
  exit 1
fi
if ! command -v unzip >/dev/null 2>&1; then
  echo "unzip belum tersedia" >&2
  exit 1
fi
unzip -t "$APK" >/dev/null
SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$SDK_ROOT" ]]; then
  echo "ANDROID_HOME/ANDROID_SDK_ROOT belum diatur; pemeriksaan ZIP lolos, pemeriksaan signature dilewati." >&2
  exit 0
fi
APKSIGNER="$(find "$SDK_ROOT/build-tools" -type f -name apksigner | sort -V | tail -n 1)"
ZIPALIGN="$(find "$SDK_ROOT/build-tools" -type f -name zipalign | sort -V | tail -n 1)"
"$APKSIGNER" verify --verbose "$APK"
"$ZIPALIGN" -c -v 4 "$APK"
sha256sum "$APK"
