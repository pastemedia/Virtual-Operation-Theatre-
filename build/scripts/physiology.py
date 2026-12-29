"""Assemble the Windows Pulse worker and only its synthetic diagnostic data."""
import argparse
import json
from pathlib import Path
import shutil
import tempfile
from diagnose import digest, require, check_baseline
from mechanics import check_amd64


def stage_pulse(worker, data, baseline, output, link_worker=False):
    require(not output.exists(), "Choose a new physiology folder")
    check_amd64(worker)
    check_baseline(baseline)
    files = {"PulseWorker.exe": worker, "data/states/StandardMale.json": baseline,
             "data/PulseConfiguration.json": data/"PulseConfiguration.json"}
    for name in ("config", "ecg", "substances", "environments", "nutrition"):
        directory = data/name
        require(directory.is_dir() and not directory.is_symlink() and not directory.is_junction(),
                f"Invalid Pulse resource directory {name}")
        resources = list(directory.rglob("*.json"))
        require(resources, f"Missing {name} resources")
        for resource in resources:
            require(resource.resolve().is_relative_to(directory.resolve()), "Invalid resource path")
            files["data/"+resource.relative_to(data).as_posix()] = resource
    output.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        work = Path(tmp)/"physiology"
        hashes = {}
        for name, source in sorted(files.items()):
            require(source.is_file() and not source.is_symlink(), f"Invalid file {source}")
            dest = work/name
            dest.parent.mkdir(parents=True, exist_ok=True)
            if link_worker and name == "PulseWorker.exe":
                dest.hardlink_to(source)
            else:
                shutil.copyfile(source, dest)
            hashes[name] = digest(dest)
        manifest = work/"runtime.json"
        manifest.write_bytes(json.dumps(hashes, indent=2).encode())
        print("Pulse inventory SHA-256", digest(manifest))
        work.rename(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for name in ("worker", "data", "baseline", "output"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    stage_pulse(**vars(args))
