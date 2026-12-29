"""Deterministic, allowlisted unpacked-extension ZIP; no external dependencies."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED

ROOT = Path(__file__).resolve().parents[1]
FILES = [
  "adapters.mjs",
  "ai-settings.css",
  "ai-settings.html",
  "ai-settings.mjs",
  "ai.mjs",
  "applications-page.mjs",
  "applications.css",
  "applications.html",
  "applications.mjs",
  "manifest.json",
  "matcher.mjs",
  "options.css",
  "options.html",
  "options.mjs",
  "popup.css",
  "popup.html",
  "popup.js",
  "profile.mjs",
  "scanner.mjs"
]
VERSION = "0.1.0"
VERSION_NAME = "0.1.0-rc.1"
NAME = f"AutoApply-{VERSION_NAME}.zip"

def collect(source):
    source = Path(source)
    if source.is_symlink() or not source.is_dir():
        raise ValueError("Invalid extension directory")
    actual = sorted(p.name for p in source.iterdir())
    if actual != FILES:
        raise ValueError("Extension contents differ from the audited allowlist")
    data = {}
    for name in FILES:
        path = source / name
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"Not a regular file: {name}")
        # Normalize checkout line endings for byte-identical Windows/Linux archives.
        raw = path.read_bytes()
        data[name] = raw.decode("utf-8").replace("\r\n", "\n").encode("utf-8")
    manifest = json.loads(data["manifest.json"])
    expected = {
        "manifest_version": 3,
        "name": "AutoApply 智能网申助手",
        "version": VERSION,
        "version_name": VERSION_NAME,
        "description": "本地优先的网申资料管理与辅助填写工具",
        "permissions": ["storage", "activeTab", "scripting"],
        "options_page": "options.html",
        "action": {"default_title": "AutoApply 智能网申助手", "default_popup": "popup.html"},
        "optional_host_permissions": ["https://*/*", "http://localhost/*", "http://127.0.0.1/*"],
    }
    if manifest != expected:
        raise ValueError("Manifest differs from the audited permission and entry-point baseline")
    return data

def build(source, destination):
    data = collect(source)
    destination = Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    target = destination / NAME
    with ZipFile(target, "w", compression=ZIP_STORED) as archive:
        for name, raw in data.items():
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            entry.compress_type = ZIP_STORED
            archive.writestr(entry, raw)
    with ZipFile(target) as archive:
        if archive.namelist() != FILES or archive.testzip() is not None:
            raise ValueError("Invalid archive")
        if any(archive.read(name) != raw for name, raw in data.items()):
            raise ValueError("Archive content mismatch")
    digest = hashlib.sha256(target.read_bytes()).hexdigest()
    (destination / "SHA256SUMS.txt").write_bytes(f"{digest}  {NAME}\n".encode("ascii"))
    print(f"{NAME}: {len(data)} files, SHA-256 {digest}")
    return target

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    args = parser.parse_args()
    build(ROOT / "extension", args.output)
