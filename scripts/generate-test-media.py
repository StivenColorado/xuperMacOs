"""Create synthetic, local-only media for the integration tests."""
from pathlib import Path
import os
import shutil
import subprocess

root = Path(__file__).resolve().parent.parent
binary = root / "bin" / "ffmpeg.exe"
ffmpeg = str(binary) if os.name == "nt" and binary.exists() else shutil.which("ffmpeg")
if not ffmpeg:
    raise SystemExit("FFmpeg is required to generate the test signals")
target = root / "test" / "media"
target.mkdir(parents=True, exist_ok=True)
base = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
        "testsrc2=size=320x180:rate=24", "-f", "lavfi", "-i",
        "sine=frequency=440:sample_rate=44100", "-t", "12"]
subprocess.run(base + ["-c:v", "libx265", "-preset", "ultrafast", "-x265-params",
    "log-level=error:pools=1:frame-threads=1", "-c:a", "aac", "-f", "mpegts",
    str(target / "fixture-hevc.ts")], check=True)
subprocess.run(base + ["-c:v", "libx264", "-preset", "ultrafast", "-g", "48",
    "-c:a", "aac", "-f", "hls", "-hls_time", "2", "-hls_list_size", "0",
    str(target / "fixture.m3u8")], check=True)
subprocess.run([ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
    "testsrc2=size=320x180:rate=15", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100",
    "-f", "lavfi", "-i", "sine=frequency=880:sample_rate=44100", "-t", "90", "-map", "0:v",
    "-map", "1:a", "-map", "2:a", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "30",
    "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", str(target / "controls-90.mp4")], check=True)
(target / "controls.vtt").write_text("WEBVTT\n\n00:00:00.000 --> 00:01:30.000\nPrueba de subtítulos\n", encoding="utf8")
print("Synthetic media created:", target)
