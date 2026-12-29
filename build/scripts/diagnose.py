"""Offline evidence capture. Passing local checks never signs off Windows qualification."""
import argparse
import csv
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import subprocess
import sys
import uuid
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def check_mechanics(traces):
    require(set(traces) == {"S01", "S02", "S03"}, "Missing or unexpected scene")
    for scene, rows in traces.items():
        require(len(rows) == 200, "Truncated trace")
        for i, row in enumerate(rows, 1):
            require(row["ns"] == i*1000000 and row["step"] == i, "Mechanics clock")
            xyz = row["xyz_m"]
            require(len(xyz) == 2 and all(len(p) == 3 and all(math.isfinite(x) for x in p)
                                          for p in xyz), "Invalid geometry")
            if scene == "S01":
                expected = 0.02 - 9.81 * 1e-6 * i * (i+1) / 2
                require(all(abs(p[1]-expected) < 1e-10 for p in xyz), "Free movement regression")
    contact = traces["S02"]
    require(any(r["penetration"] for r in contact) and contact[-1]["xyz_m"][0][1] > 0, "No rebound")
    require(traces["S03"][99]["targets"] and not traces["S03"][-1]["targets"], "Target regression")


def compare(actual, reference, tolerance):
    require(math.isfinite(tolerance) and tolerance >= 0, "Invalid tolerance")
    check_mechanics(reference)
    max_error = 0
    for scene in reference:
        for a, b in zip(actual[scene], reference[scene], strict=True):
            require(all(a[k] == b[k] for k in ("ns", "step", "targets", "penetration")), "Event mismatch")
            for p, q in zip(a["xyz_m"], b["xyz_m"], strict=True):
                max_error = max(max_error, math.dist(p, q))
    require(max_error <= tolerance, f"Maximum deviation {max_error} m")
    return max_error


CHANNELS = ("heart_per_min", "resp_per_min", "systolic_mmHg", "diastolic_mmHg", "oxygen_fraction")


def check_baseline(path):
    state = json.loads(path.read_bytes())
    version = state.get("Version", "")
    require(version.split("-")[0] == "4.4.1", "Incompatible Pulse baseline")
    require(state["CurrentPatient"]["Name"] == "StandardMale", "Expected synthetic StandardMale")
    clock = state["SimulationTime"]["ScalarTime"]
    require(clock["Unit"] == "s" and clock.get("Value", 0) == 0, "Baseline time must be zero")
    return version


def verify_pulse(worker, data, baseline):
    root = worker.parent
    require(worker.name == "PulseWorker.exe" and data == root/"data" and
            baseline == data/"states/StandardMale.json", "Wrong Pulse runtime paths")
    manifest = root/"runtime.json"
    require(not manifest.is_symlink(), "Linked Pulse manifest")
    inventory = json.loads(manifest.read_text())
    require({"PulseWorker.exe", "data/states/StandardMale.json", "data/PulseConfiguration.json"} <= inventory.keys(),
            "Incomplete Pulse inventory")
    actual = {}
    for file in root.rglob("*"):
        require(not file.is_symlink() and not file.is_junction(), "Linked Pulse resource")
        if file.is_file() and file != manifest:
            actual[file.relative_to(root).as_posix()] = digest(file)
    require(actual == inventory, "Pulse runtime changed")
    return {"sha256": digest(manifest), "files": len(actual)}


def check_modules(modules, worker, windows):
    files = [Path(line).resolve() for line in modules.read_text(encoding="utf-8").splitlines()]
    require(worker in files and len(files) >= 2, "Missing Pulse module records")
    for file in files:
        require(file == worker or file.is_relative_to(windows), f"Unexpected worker module {file}")
    return len(files)


def check_pulse(rows):
    require(len(rows) == 100, "Truncated Pulse trace")
    dt = float(rows[0]["dt_s"])
    start = float(rows[0]["engine_s"]) - dt
    require(math.isfinite(dt) and dt > 0 and math.isfinite(start), "Invalid clock")
    for i, row in enumerate(rows, 1):
        require(int(row["step"]) == i and row["quality"] == "OK", "Missing or bad sample")
        require(float(row["dt_s"]) == dt and abs(float(row["elapsed_s"])-dt*i) < 1e-8
                and abs(float(row["engine_s"])-start-dt*i) < 1e-8, "Clock drift")
        require(all(math.isfinite(float(row[c])) for c in CHANNELS), "Unavailable channel")
        require(0 <= float(row["oxygen_fraction"]) <= 1, "Invalid fraction")


def run_worker(cmd, cwd, log):
    with log.open("wb") as dest:
        subprocess.run([str(c) for c in cmd], cwd=cwd, timeout=120, check=True,
                       stdin=subprocess.DEVNULL, stdout=dest, stderr=subprocess.STDOUT)
    check_log(log)


def check_log(log):
    messages = log.read_bytes().upper()
    require(not any(level in messages for level in (b"[ERROR]", b"[FATAL]")), f"Error in {log.name}")


def execution_host():
    if sys.platform != "win32":
        return platform.system()
    import ctypes
    ntdll = ctypes.WinDLL("ntdll")
    if hasattr(ntdll, "wine_get_version"):
        ntdll.wine_get_version.restype = ctypes.c_char_p
        return "Wine " + ntdll.wine_get_version().decode("ascii")
    return "Windows API (machine approval required)"


def verify_runtime(python, sofa, config):
    root = sofa.parent
    require(sofa == root/"sofa" and python == root/"python/python.exe", "Wrong private runtime paths")
    manifest = root/"runtime.json"
    require(digest(manifest) == config["inventory_sha256"], "Unrecognized runtime inventory")
    inventory = json.loads(manifest.read_text())
    found = set()
    for f in root.rglob("*"):
        require(not f.is_symlink() and not f.is_junction(), "Linked runtime entry")
        if not f.is_file() or f == manifest:
            continue
        name = f.relative_to(root).as_posix()
        require(name in inventory and digest(f) == inventory[name], f"Unexpected or modified runtime file {name}")
        found.add(name)
    require(found == inventory.keys(), "Missing runtime files")
    return len(found)


def check_inventory(info, python, sofa, config):
    require(Path(info["python"]) == python and info["architecture"].upper() == "AMD64", "Wrong interpreter")
    require(info["version"].startswith("3.12.10 ") and info["numpy"] == "1.26.4", "Unexpected ABI version")
    loaded = [Path(p) for p in info["loaded_modules"]]
    actual = {f.relative_to(sofa).as_posix().casefold() for f in loaded if f.is_relative_to(sofa)}
    expected = {p.casefold() for p in config["sofa_binaries"]}
    require(actual == expected, f"SOFA binary mismatch {sorted(actual ^ expected)}")
    return len(actual)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--output", required=True, type=Path)
    p.add_argument("--sofa", type=Path)
    p.add_argument("--mechanics-only", action="store_true")
    p.add_argument("--python", type=Path, default=Path(sys.executable))
    p.add_argument("--pulse", type=Path)
    p.add_argument("--data", type=Path)
    p.add_argument("--baseline", type=Path)
    p.add_argument("--reference", type=Path)
    p.add_argument("--tolerance-m", type=float)
    args = p.parse_args()
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=False)
    # Avoid platform.platform() on Windows. Its WMI lookup can initialize print services.
    if sys.platform == "win32":
        os_name = "Windows-" + ".".join(map(str, sys.getwindowsversion().platform_version))
        machine = "AMD64" if "(AMD64)" in sys.version else "unknown"
    else:
        os_name, machine = platform.platform(), platform.machine()
    report = dict(run=str(uuid.uuid4()), utc=datetime.now(timezone.utc).isoformat(),
                  host=execution_host(), platform=os_name, machine=machine,
                  dependency_lock=digest(ROOT/"third_party.lock.json"),
                  probes={}, gates={f"W{i:02}": "BLOCKED" if i <= 4 else "NOT_RUN" for i in range(1,17)})
    probes = report["probes"]
    report["mode"] = "mechanics-only" if args.mechanics_only else "dual-probe"
    for name in (("mechanics",) if args.mechanics_only else ("mechanics", "physiology")):
        try:
            if name == "mechanics":
                require(args.sofa, "Missing SOFA root")
                if sys.platform == "win32":
                    config = json.loads((ROOT/"third_party.lock.json").read_text())["mechanics"]
                    report["verified_files"] = verify_runtime(args.python.resolve(), args.sofa.resolve(), config)
                for n in (1, 2):
                    dest = out / f"sofa{n}"
                    log = out / f"sofa{n}.log"
                    run_worker([args.python.resolve(), "-I", "-B", ROOT/"python/mechanics/trace.py",
                                args.sofa.resolve(), dest], out, log)
                    values = json.loads((dest/"mechanics.json").read_text())
                    if sys.platform == "win32":
                        report["verified_sofa_binaries"] = check_inventory(
                            json.loads((dest/"inventory.json").read_text()), args.python.resolve(), args.sofa.resolve(), config)
                    check_mechanics(values)
                    if n == 1:
                        first = values
                    else:
                        report["repeat_max_error_m"] = compare(values, first, 0)
                if args.reference or args.tolerance_m is not None:
                    require(args.reference and args.tolerance_m is not None, "Supply reference and tolerance")
                    report["reference"] = dict(sha256=digest(args.reference), tolerance_m=args.tolerance_m,
                        error_m=compare(first, json.loads(args.reference.read_text()), args.tolerance_m))
            else:
                require(args.pulse and args.data and args.baseline, "Missing worker, data or baseline")
                if sys.platform == "win32":
                    report["pulse_inventory"] = verify_pulse(args.pulse.resolve(), args.data.resolve(), args.baseline.resolve())
                report["baseline_version"] = check_baseline(args.baseline)
                report["pulse_worker"] = digest(args.pulse)
                report["baseline"] = digest(args.baseline)
                for n in (1, 2):
                    trace = out / f"pulse{n}.csv"
                    run_worker([args.pulse.resolve(), args.baseline.resolve(), trace],
                               args.data.resolve(), out/f"pulse{n}.log")
                    check_log(Path(str(trace)+".log"))
                    with trace.open(newline="") as src:
                        reader = csv.DictReader(src)
                        require(reader.fieldnames == ["step", "engine_s", "elapsed_s", "dt_s", *CHANNELS, "quality"],
                                "Unexpected channel or unit")
                        rows = list(reader)
                        check_pulse(rows)
                    require(abs(float(rows[0]["engine_s"]) - float(rows[0]["dt_s"])) < 1e-8,
                            "Unexpected start time")
                    report["pulse_clock"] = dict(steps=len(rows), dt_s=float(rows[0]["dt_s"]),
                                                 elapsed_s=float(rows[-1]["elapsed_s"]))
                    if sys.platform == "win32":
                        report["pulse_modules"] = check_modules(Path(str(trace)+".modules"),
                            args.pulse.resolve(), Path(os.environ["SystemRoot"]).resolve())
                require(digest(out/"pulse1.csv") == digest(out/"pulse2.csv"), "Pulse repeat differs")
            probes[name] = {"status": "PASS"}
        except Exception as error:
            probes[name] = {"status": "FAIL", "reason": str(error)}
    report["files"] = {f.relative_to(out).as_posix(): digest(f) for f in sorted(out.rglob("*")) if f.is_file()}
    report["scope"] = "Engineering probes only. Windows installation, provenance and independent review outstanding."
    (out/"report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(probes))
    return 0 if all(v["status"] == "PASS" for v in probes.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
