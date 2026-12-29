"""Connected staging is explicit. The default action only reads local archives."""
import argparse
from pathlib import Path
import json
import shutil
import tempfile
import urllib.request
import zipfile
from diagnose import ROOT, digest, require


def verify(path, expected):
    require(path.is_file() and not path.is_symlink(), f"Missing or linked archive {path}")
    require(digest(path) == expected["sha256"], f"Hash mismatch {path}")
    if "abi" in expected:
        with zipfile.ZipFile(path) as archive:
            bindings = [n for n in archive.namelist() if "/Sofa/Core." in n and n.endswith(".pyd")]
            require(len(bindings) == 1 and bindings[0].endswith(f'Core.{expected["abi"]}.pyd'), "ABI mismatch")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--acquire", action="store_true")
    p.add_argument("--mechanics-only", action="store_true", help="Acquire just the three Windows runtime packages")
    args = p.parse_args()
    cache = args.root
    lock = json.loads((ROOT/"third_party.lock.json").read_text())
    archives = lock["archives"]
    if args.acquire:
        cache.mkdir(parents=True, exist_ok=True)
    require(not ({f.name for f in cache.iterdir()} - archives.keys()), "Unexpected cache entry")
    for name, item in archives.items():
        if args.mechanics_only and name not in lock["mechanics"]["packages"].values():
            continue
        target = cache / name
        if args.acquire and not target.exists():
            with tempfile.TemporaryDirectory(dir=cache) as tmp:
                new = Path(tmp)/name
                with urllib.request.urlopen(item["url"], timeout=120) as source, new.open("xb") as dest:
                    shutil.copyfileobj(source, dest)
                verify(new, item)
                new.rename(target)
        verify(target, item)
        print("Verified candidate", name, item["sha256"])


if __name__ == "__main__":
    main()
