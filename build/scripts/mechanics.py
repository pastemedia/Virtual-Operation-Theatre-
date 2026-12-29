"""Build an isolated Windows x64 diagnostic runtime from the reviewed candidate cache."""
import argparse
import json
from pathlib import Path, PureWindowsPath
import shutil
import stat
import struct
import tempfile
import zipfile
from cache import verify
from diagnose import ROOT, require, digest


def safe_path(name):
    parts = name.split("/")
    require(all(p and p not in (".", "..") and not p.endswith((" ", ".")) and
                not PureWindowsPath(p).is_reserved() and not any(c in p for c in ':\\<>|"?*')
                for p in parts), f"Unsafe archive path {name!r}")
    return Path(*parts)


def check_amd64(file):
    with file.open("rb") as src:
        require(src.read(2) == b"MZ", f"Invalid executable {file}")
        src.seek(60)
        src.seek(struct.unpack("<I", src.read(4))[0])
        require(src.read(6) == b"PE\0\0\x64\x86", f"Expected AMD64 binary {file}")


def stage(cache, destination):
    lock = json.loads((ROOT/"third_party.lock.json").read_text())
    config = lock["mechanics"]
    binaries = set(config["sofa_binaries"]+config["fem_binaries"])
    require(not destination.exists(), "Choose a new mechanics folder")
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as tmp:
        work = Path(tmp)/"mechanics"
        seen = set()
        for role, name in config["packages"].items():
            source = cache / name
            verify(source, lock["archives"][name])
            with zipfile.ZipFile(source) as archive:
                for item in archive.infolist():
                    if item.is_dir():
                        continue
                    path = item.filename
                    if role == "sofa":
                        path = path.removeprefix(Path(name).stem+"/")
                        if not (path in binaries or path in {"etc/sofa.ini", "LICENSE-LGPL.md"} or
                                path.startswith(("licenses/", "plugins/SofaPython3/LICENSE")) or
                                (path.startswith("plugins/SofaPython3/lib/python3/site-packages/") and path.endswith(".py"))):
                            continue
                    dest = ("sofa/" if role == "sofa" else "python/") + path
                    require(dest.casefold() not in seen, f"Duplicate {dest}")
                    seen.add(dest.casefold())
                    require(not stat.S_ISLNK(item.external_attr >> 16), "Unexpected archive link")
                    target = work / safe_path(dest)
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with archive.open(item) as inp, target.open("xb") as out:
                        shutil.copyfileobj(inp, out)
                    if target.suffix.lower() in (".exe", ".dll", ".pyd"):
                        check_amd64(target)
        for path in ["python/python.exe", "python/python312._pth", "python/numpy/__init__.py",
                     "sofa/etc/sofa.ini", *("sofa/"+p for p in binaries)]:
            require((work/path).is_file(), f"Missing {path}")
        (work/"sofa/share/sofa/examples").mkdir(parents=True)
        inventory = {p.relative_to(work).as_posix(): digest(p) for p in sorted(work.rglob("*"), key=lambda p: p.relative_to(work).parts) if p.is_file()}
        (work/"runtime.json").write_bytes(json.dumps(inventory, indent=2).encode("utf-8"))
        require(digest(work/"runtime.json") == config["inventory_sha256"], "Runtime inventory differs from lock")
        work.rename(destination)
        print(f"Staged {len(inventory)} files. Inventory SHA-256 {digest(destination/'runtime.json')}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("cache", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    stage(args.cache, args.destination)
