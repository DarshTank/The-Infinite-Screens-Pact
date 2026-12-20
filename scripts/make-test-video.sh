#!/usr/bin/env bash
# Generates the sync test movie: a 10-minute MKV with
#   - the running timecode burned in (HH:MM:SS.mmm), large and centred
#   - two audio tracks: hin (default, 440 Hz) and eng (660 Hz pulsing)
#   - two subtitle tracks: hin (default) and eng, each showing its language and the time
# The Hindi defaults prove the agent's English selection really switches tracks.
#
# Usage: scripts/make-test-video.sh [output.mkv] [duration-seconds]
# Needs ffmpeg (free) with libx264 and drawtext. Set FONTFILE to override the font.
set -euo pipefail

OUT="${1:-test-media/pact-sync-test.mkv}"
DURATION="${2:-600}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

command -v ffmpeg >/dev/null || { echo "ffmpeg not found. Install it from https://ffmpeg.org/download.html" >&2; exit 1; }
mkdir -p "$(dirname "$OUT")"

if [[ -z "${FONTFILE:-}" ]]; then
  for f in /usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf \
           /System/Library/Fonts/Menlo.ttc \
           /Library/Fonts/Courier\ New.ttf; do
    [[ -f "$f" ]] && FONTFILE="$f" && break
  done
fi
FONT_OPT="font=monospace"
[[ -n "${FONTFILE:-}" ]] && FONT_OPT="fontfile='${FONTFILE}'"

# One subtitle cue per second: "<LANG> 00:01:23"
srt() {
  local lang="$1" file="$2" i
  : > "$file"
  for ((i = 0; i < DURATION; i++)); do
    printf '%d\n%02d:%02d:%02d,000 --> %02d:%02d:%02d,950\n%s subtitles  %02d:%02d:%02d\n\n' \
      "$((i + 1))" \
      $((i / 3600)) $((i % 3600 / 60)) $((i % 60)) \
      $((i / 3600)) $((i % 3600 / 60)) $((i % 60)) \
      "$lang" $((i / 3600)) $((i % 3600 / 60)) $((i % 60)) >> "$file"
  done
}
srt "HINDI" "$WORK/hin.srt"
srt "ENGLISH" "$WORK/eng.srt"

VF="drawtext=${FONT_OPT}:text='%{pts\\:hms}':fontsize=150:fontcolor=white:x=(w-tw)/2:y=(h-th)/2,"
VF+="drawtext=${FONT_OPT}:text='frame %{frame_num}':fontsize=40:fontcolor=gray:x=(w-tw)/2:y=(h/2)+140"

ffmpeg -hide_banner -y \
  -f lavfi -i "color=c=black:s=1280x720:r=30:d=${DURATION}" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=${DURATION}" \
  -f lavfi -i "sine=frequency=660:beep_factor=4:sample_rate=48000:duration=${DURATION}" \
  -i "$WORK/hin.srt" -i "$WORK/eng.srt" \
  -map 0:v -map 1:a -map 2:a -map 3:s -map 4:s \
  -vf "$VF" \
  -c:v libx264 -preset veryfast -crf 23 -g 30 -pix_fmt yuv420p \
  -c:a aac -b:a 96k \
  -c:s srt \
  -metadata title="Pact sync test" \
  -metadata:s:a:0 language=hin -metadata:s:a:0 title="Hindi (440 Hz)" \
  -metadata:s:a:1 language=eng -metadata:s:a:1 title="English (660 Hz beeps)" \
  -metadata:s:s:0 language=hin -metadata:s:s:0 title="Hindi" \
  -metadata:s:s:1 language=eng -metadata:s:s:1 title="English" \
  -disposition:a:0 default -disposition:a:1 0 \
  -disposition:s:0 default -disposition:s:1 0 \
  "$OUT"

echo "Wrote $OUT"
