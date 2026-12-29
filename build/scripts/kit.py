"""Assemble a portable, mechanics or dual-engine lab kit from a local verified cache."""
import argparse
from pathlib import Path
import shutil
import tempfile
from physiology import stage_pulse
from mechanics import stage, check_amd64
from diagnose import ROOT, digest, require

FILES = ("third_party.lock.json", "python/mechanics/trace.py", "python/mechanics/inventory.py",
         "build/scripts/diagnose.py", "build/scripts/Test-Mechanics.ps1", "tests/fixtures/reference.json")


def assemble(cache, output, launcher=None, pulse_worker=None, pulse_data=None, baseline=None, clock=None, godot_exe=None, link_godot=False, link_worker=False):
    require(not (clock or godot_exe) or (clock and godot_exe and baseline), "Live kit requires clock, Godot and dual runtime")
    require(not link_godot or godot_exe, "Linking needs a Godot executable")
    dual = (pulse_worker, pulse_data, baseline)
    require(not any(dual) or all(dual), "Supply worker, data and baseline together")
    require(not all(dual) or launcher, "Dual kit requires the supervisor executable")
    require(not output.exists(), "Choose a fresh kit directory")
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as work:
        kit = Path(work)/"Omega"
        stage(cache, kit/"workers/mechanics")
        if all(dual):
            stage_pulse(pulse_worker, pulse_data, baseline, kit/"workers/physiology", link_worker=link_worker)
        extra = ()
        if clock:
            for source, dest in ((clock, "core/OmegaClock.dll"), (godot_exe, "ui/Godot.exe")):
                check_amd64(source)
                (kit/dest).parent.mkdir(exist_ok=True)
                if link_godot and dest == "ui/Godot.exe":
                    (kit/dest).hardlink_to(source)
                else:
                    shutil.copyfile(source, kit/dest)
            extra = ("python/mechanics/live.py", "build/scripts/live.py", "build/scripts/verify_live.py", "Live.cmd", "Depth.cmd",
                     "build/scripts/verify_fem.py","Anatomy.cmd","build/scripts/anatomy.py","Dashboard.cmd","apps/godot/dashboard.tscn","apps/godot/renderer_probe.gd","apps/godot/dashboard.gd","build/scripts/reports.py","FEM.cmd","apps/godot/fem.tscn","apps/godot/fem.gd","python/mechanics/fem.py",
                     "apps/godot/scope.tscn", "apps/godot/scope.gd", "apps/godot/volume.gd",
                     "apps/godot/project.godot", "apps/godot/live.gd", "apps/godot/live.tscn")
        for f in FILES + extra:
            (kit/f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT/f, kit/f)
        if clock:
            page = ROOT/"evidence/dashboard.html"
            if not page.exists():
                page = ROOT/"out/results51/dashboard.html"
            (kit/"evidence").mkdir(exist_ok=True)
            shutil.copyfile(page,kit/"evidence/dashboard.html")
        if launcher:
            check_amd64(launcher)
            shutil.copyfile(launcher, kit/"OmegaDiagnostics.exe")
        paths = sorted((p for p in kit.rglob("*") if p.is_file()), key=lambda p: p.relative_to(kit).as_posix())
        inventory = kit/"SHA256SUMS"
        with inventory.open("w", encoding="utf-8", newline="\n") as dest:
            for f in paths:
                dest.write(f"{digest(f)}  {f.relative_to(kit).as_posix()}\n")
        print("Record this kit inventory digest separately:", digest(inventory))
        kit.rename(output)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("cache", type=Path)
    p.add_argument("output", type=Path)
    p.add_argument("--launcher", type=Path, help="Optional trusted locally built Windows x64 launcher")
    p.add_argument("--pulse-worker", type=Path)
    p.add_argument("--pulse-data", type=Path)
    p.add_argument("--baseline", type=Path)
    p.add_argument("--clock", type=Path)
    p.add_argument("--godot-exe", type=Path)
    p.add_argument("--link-godot", action="store_true", help="Temporary local tests only. Share the immutable Godot executable on the same filesystem.")
    p.add_argument("--link-worker", action="store_true", help="Temporary local tests only. Share the immutable Pulse worker on the same filesystem.")
    assemble(**vars(p.parse_args()))
