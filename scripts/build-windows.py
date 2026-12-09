"""Reproducible portable Windows x64 packaging; no native compilation needed."""
from pathlib import Path, PurePosixPath
import gzip
import hashlib
import json
import shutil
import struct
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT.parent
CACHE = WORK / "build-cache"
DIST = WORK / "dist"
VERSION = json.loads((ROOT / "package.json").read_text())["version"]
NAME = "Xuper-Desktop-Windows11-x64-" + VERSION

def download(name, url, expected, existing=None):
    dest = CACHE / name
    CACHE.mkdir(exist_ok=True)
    candidate = existing if existing and existing.exists() else dest
    if not candidate.exists():
        print("Downloading", name, flush=True)
        with urllib.request.urlopen(url, timeout=180) as src, dest.open("wb") as dst:
            shutil.copyfileobj(src, dst)
        candidate = dest
    hasher = hashlib.sha256()
    with candidate.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b""):
            hasher.update(chunk)
    digest = hasher.hexdigest()
    if digest != expected:
        raise RuntimeError("SHA-256 mismatch: " + name)
    return candidate

runtime = download("electron-win32-x64.zip",
    "https://github.com/electron/electron/releases/download/v45.2.1/electron-v45.2.1-win32-x64.zip",
    "7c342aee45d5b4ccafe5dfe9037028796b082735a576e21e2b4e2d8422ebb727",
    WORK / "electron-win32-x64.zip")
ffmpeg = download("ffmpeg-win32-x64.gz",
    "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-win32-x64.gz",
    "8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77",
    WORK / "ffmpeg-win32-x64.gz")
DIST.mkdir(exist_ok=True)
target = DIST / NAME
if target.exists():
    shutil.rmtree(target)
target.mkdir()
with zipfile.ZipFile(runtime) as archive:
    for info in archive.infolist():
        name = PurePosixPath(info.filename)
        if name.is_absolute() or ".." in name.parts:
            raise ValueError("Unsafe archive path")
    archive.extractall(target)
(target / "electron.exe").rename(target / "Xuper Desktop.exe")
(target / "resources" / "default_app.asar").unlink(missing_ok=True)
application = target / "resources" / "app"
for name in ["desktop", "service", "ui", "licenses", "build"]:
    shutil.copytree(ROOT / name, application / name, dirs_exist_ok=True)
for name in ["package.json", "README.md", "LICENSE"]:
    shutil.copy2(ROOT / name, application / name)
(application / "bin").mkdir(exist_ok=True)
with gzip.open(ffmpeg, "rb") as src, (application / "bin" / "ffmpeg.exe").open("wb") as dst:
    shutil.copyfileobj(src, dst)
shutil.copy2(ROOT / "README.md", target / "LEEME.md")
if (ROOT / "VERIFICACION.json").exists():
    shutil.copy2(ROOT / "VERIFICACION.json", target / "VERIFICACION.json")
for file in [target / "Xuper Desktop.exe", application / "bin" / "ffmpeg.exe"]:
    with file.open("rb") as stream:
        if stream.read(2) != b"MZ":
            raise RuntimeError("Not a Windows PE: " + str(file))
        stream.seek(0x3C)
        offset = struct.unpack("<I", stream.read(4))[0]
        stream.seek(offset)
        if stream.read(4) != b"PE\0\0" or struct.unpack("<H", stream.read(2))[0] != 0x8664:
            raise RuntimeError("Not a Windows x64 executable: " + str(file))

def sha256_file(path):
    hasher = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1 << 20), b""):
            hasher.update(chunk)
    return hasher.hexdigest()

manifest = {}
for file in sorted(target.rglob("*")):
    if file.is_file():
        manifest[file.relative_to(target).as_posix()] = sha256_file(file)
(target / "MANIFEST-SHA256.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf8")
output = DIST / (NAME + ".zip")
with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for file in sorted(target.rglob("*")):
        if file.is_file():
            archive.write(file, NAME + "/" + file.relative_to(target).as_posix())
with zipfile.ZipFile(output) as archive:
    if archive.testzip():
        raise RuntimeError("Output archive integrity failure")
print("BUILD OK:", output, "bytes:", output.stat().st_size, flush=True)
