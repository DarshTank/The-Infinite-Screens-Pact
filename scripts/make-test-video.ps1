# Generates the sync test movie on Windows. Same output as make-test-video.sh:
#   - burned-in running timecode HH:MM:SS.mmm, large and centred
#   - audio: hin (default, 440 Hz) and eng (660 Hz beeps)
#   - subtitles: hin (default) and eng, each showing its language and the time
#
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\make-test-video.ps1 [-Out file.mkv] [-Duration 600]
# Needs ffmpeg on PATH (for example: winget install Gyan.FFmpeg).
param(
  [string]$Out = "test-media\pact-sync-test.mkv",
  [int]$Duration = 600,
  [string]$FontFile = "C:\Windows\Fonts\consola.ttf"
)
$ErrorActionPreference = "Stop"

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  throw "ffmpeg not found. Install it with: winget install Gyan.FFmpeg"
}

$outDir = Split-Path -Parent $Out
if ($outDir -and -not (Test-Path $outDir)) { New-Item -ItemType Directory -Force $outDir | Out-Null }

$work = Join-Path ([IO.Path]::GetTempPath()) ("pact-video-" + [guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null

function Write-Srt([string]$Lang, [string]$File) {
  $sb = New-Object System.Text.StringBuilder
  for ($i = 0; $i -lt $Duration; $i++) {
    $t = "{0:00}:{1:00}:{2:00}" -f [math]::Floor($i / 3600), [math]::Floor(($i % 3600) / 60), ($i % 60)
    [void]$sb.AppendFormat("{0}`n{1},000 --> {1},950`n{2} subtitles  {1}`n`n", ($i + 1), $t, $Lang)
  }
  [IO.File]::WriteAllText($File, $sb.ToString(), (New-Object System.Text.UTF8Encoding $false))
}

try {
  $hin = Join-Path $work "hin.srt"
  $eng = Join-Path $work "eng.srt"
  Write-Srt "HINDI" $hin
  Write-Srt "ENGLISH" $eng

  # drawtext needs the drive colon escaped: C\:/Windows/Fonts/consola.ttf
  $font = ($FontFile -replace '\\', '/') -replace ':', '\:'
  $vf = "drawtext=fontfile='$font':text='%{pts\:hms}':fontsize=150:fontcolor=white:x=(w-tw)/2:y=(h-th)/2," +
        "drawtext=fontfile='$font':text='frame %{frame_num}':fontsize=40:fontcolor=gray:x=(w-tw)/2:y=(h/2)+140"

  & ffmpeg -hide_banner -y `
    -f lavfi -i "color=c=black:s=1280x720:r=30:d=$Duration" `
    -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=$Duration" `
    -f lavfi -i "sine=frequency=660:beep_factor=4:sample_rate=48000:duration=$Duration" `
    -i $hin -i $eng `
    -map 0:v -map 1:a -map 2:a -map 3:s -map 4:s `
    -vf $vf `
    -c:v libx264 -preset veryfast -crf 23 -g 30 -pix_fmt yuv420p `
    -c:a aac -b:a 96k `
    -c:s srt `
    -metadata title="Pact sync test" `
    -metadata:s:a:0 language=hin -metadata:s:a:0 "title=Hindi (440 Hz)" `
    -metadata:s:a:1 language=eng -metadata:s:a:1 "title=English (660 Hz beeps)" `
    -metadata:s:s:0 language=hin -metadata:s:s:0 title=Hindi `
    -metadata:s:s:1 language=eng -metadata:s:s:1 title=English `
    -disposition:a:0 default -disposition:a:1 0 `
    -disposition:s:0 default -disposition:s:1 0 `
    $Out
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed with exit code $LASTEXITCODE" }
  Write-Host "Wrote $Out"
}
finally {
  Remove-Item -Recurse -Force $work
}
