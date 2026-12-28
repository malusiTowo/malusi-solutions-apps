#!/usr/bin/env bash
# Runs one product's Maestro Flows on an already-booted Android emulator, while
# recording the screen to .mp4 and capturing logcat. Called by
# .github/workflows/maestro.yml from inside android-emulator-runner; also usable
# locally against any booted emulator once the release APK is built.
#
# Inputs (environment, never interpolated into this file by the workflow):
#   MOBILE_DIR     repo-relative app dir, e.g. apps/habitual/mobile
#   APP_ID         Android package the Flows launch
#   ARTIFACTS_DIR  where video/, screenshots/, report/ and logs/ are written
set -euo pipefail

: "${MOBILE_DIR:?MOBILE_DIR is required}"
: "${APP_ID:?APP_ID is required}"
: "${ARTIFACTS_DIR:?ARTIFACTS_DIR is required}"

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
flows_dir="$repo_root/$MOBILE_DIR/.maestro"
apk_dir="$repo_root/$MOBILE_DIR/android/app/build/outputs/apk/release"

mkdir -p "$ARTIFACTS_DIR"/{video,screenshots,report,logs}
summary="${GITHUB_STEP_SUMMARY:-/dev/null}"

apk="$(find "$apk_dir" -name '*.apk' -print -quit 2>/dev/null || true)"
if [[ -z "$apk" ]]; then
  echo "::error title=Maestro::No release APK under $apk_dir; the Gradle build did not produce one."
  exit 1
fi

adb wait-for-device
until [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == "1" ]]; do sleep 2; done
adb install -r "$apk" > "$ARTIFACTS_DIR/logs/adb-install.txt" 2>&1
adb shell settings put system screen_off_timeout 1800000 || true
# A freshly booted emulator is busy enough that system apps (the launcher, most
# often) hit ANRs, and the "isn't responding" dialog covers the app under test.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
sleep 30
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null || true
adb shell input keyevent KEYCODE_WAKEUP || true

# `screenrecord` stops itself after 180 s, so record back-to-back segments until
# the run is over. SIGINT (below) makes the current segment finalise its file.
recording_flag="$ARTIFACTS_DIR/.recording"
touch "$recording_flag"
(
  i=0
  while [[ -e "$recording_flag" ]]; do
    adb shell screenrecord --bit-rate 4000000 --time-limit 175 \
      "/sdcard/maestro-$(printf '%02d' "$i").mp4" || true
    i=$((i + 1))
  done
) &
recorder=$!

adb logcat -c || true
adb logcat -v time > "$ARTIFACTS_DIR/logs/logcat.txt" 2>&1 &
logcat=$!

set +e
(
  # Relative `takeScreenshot` paths land here.
  cd "$ARTIFACTS_DIR/screenshots"
  maestro test \
    --format junit \
    --output "$ARTIFACTS_DIR/report/junit.xml" \
    --test-output-dir "$ARTIFACTS_DIR/report/maestro" \
    "$flows_dir"
) 2>&1 | tee "$ARTIFACTS_DIR/logs/maestro.txt"
status="${PIPESTATUS[0]}"
set -e

rm -f "$recording_flag"
adb shell 'pid=$(pidof screenrecord) && kill -INT $pid' || true
wait "$recorder" || true
kill "$logcat" 2>/dev/null || true
sleep 2

for segment in $(adb shell 'ls /sdcard/maestro-*.mp4 2>/dev/null' | tr -d '\r'); do
  adb pull "$segment" "$ARTIFACTS_DIR/video/" > /dev/null
done
segments=("$ARTIFACTS_DIR"/video/maestro-*.mp4)
if [[ -e "${segments[0]}" ]] && command -v ffmpeg > /dev/null; then
  list="$ARTIFACTS_DIR/video/segments.txt"
  for s in "${segments[@]}"; do printf "file '%s'\n" "$s"; done > "$list"
  if ffmpeg -loglevel error -f concat -safe 0 -i "$list" -c copy "$ARTIFACTS_DIR/video/maestro-run.mp4"; then
    rm -f "${segments[@]}"
  fi
  rm -f "$list"
fi

# Failure screenshots and any takeScreenshot output Maestro kept in its own dir.
find "$ARTIFACTS_DIR/report" -name '*.png' -exec cp -n {} "$ARTIFACTS_DIR/screenshots/" \; || true

videos="$(find "$ARTIFACTS_DIR/video" -name '*.mp4' | wc -l)"
screenshots="$(find "$ARTIFACTS_DIR/screenshots" -name '*.png' | wc -l)"
tests="$(grep -o '<testcase ' "$ARTIFACTS_DIR/report/junit.xml" 2>/dev/null | wc -l || true)"
failures="$(grep -oE '<(failure|error)[ >]' "$ARTIFACTS_DIR/report/junit.xml" 2>/dev/null | wc -l || true)"
{
  echo "### Maestro Flows: \`$MOBILE_DIR\`"
  echo
  echo "| Flows | Failed | Videos | Screenshots |"
  echo "| --- | --- | --- | --- |"
  echo "| $tests | $failures | $videos | $screenshots |"
  echo
  if [[ "$status" == "0" ]]; then echo "All Flows passed."; else echo "**Some Flows failed.** See the report and video artifacts."; fi
} >> "$summary"

if [[ "$videos" == "0" ]]; then
  echo "::warning title=Maestro::No screen recording was produced."
fi
exit "$status"
