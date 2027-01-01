#!/usr/bin/env bash
# Run after npm run build:admin-apk. All private material stays outside the source tree.
set -euo pipefail
cd "$(dirname "$0")/.."
SDK=${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Set ANDROID_SDK_ROOT}}
BT=${BUILD_TOOLS:-"$SDK/build-tools/35.0.0"}
PLATFORM=${ANDROID_JAR:-"$SDK/platforms/android-35/android.jar"}
OUT=${APK_OUTPUT:-"$PWD/dist-admin-native"}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$OUT" "$work/classes" "$work/dex"
python3 admin-android/pack.py "$work/assets"
"$BT/aapt2" compile --dir admin-android/res -o "$work/res.zip"
"$BT/aapt2" link -I "$PLATFORM" --manifest admin-android/AndroidManifest.xml -A "$work/assets" -o "$work/unsigned.apk" "$work/res.zip"
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -1.8 -proc:none -encoding UTF-8 -classpath "$PLATFORM" -d "$work/classes" admin-android/src/*.java
else
  javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM" -d "$work/classes" admin-android/src/*.java
fi
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$PLATFORM" --output "$work/dex" $(find "$work/classes" -name '*.class')
(cd "$work/dex"; zip -q "$work/unsigned.apk" classes.dex)
"$BT/zipalign" -f -P 16 4 "$work/unsigned.apk" "$work/aligned.apk"
name="$OUT/AeRifvX-Admin-Cloud-$(node -p "require('./admin-android/version.json').name").apk"
"$BT/apksigner" sign --ks "${ADMIN_KEYSTORE:?}" --ks-key-alias admin --ks-pass "file:${ADMIN_PASS_FILE:?}" --out "$name" "$work/aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "$name"
"$BT/zipalign" -c -P 16 4 "$name"
"$BT/aapt" dump badging "$name" >"$work/badging"
grep "^package: name='com.aerifvx.admin.cloud'" "$work/badging"
sha256sum "$name"
