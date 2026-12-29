"""SOFA-only, state-only numerical test. Run in a private interpreter."""
import argparse
import json
import math
import os
from pathlib import Path
import platform
import sys

PLUGINS = ["Sofa.Component.StateContainer", "Sofa.Component.Mass",
           "Sofa.Component.ODESolver.Forward", "Sofa.Component.MechanicalLoad",
           "Sofa.Component.AnimationLoop"]


def fixture(name):
    import Sofa
    root = Sofa.Core.Node("Omega")
    root.dt = 0.001
    root.gravity = [0, -9.81 if name != "S03" else 0, 0]
    root.addObject("DefaultAnimationLoop")
    root.addObject("EulerExplicitSolver", symplectic=True)
    tools = root.addObject("MechanicalObject", template="Vec3d",
                           position=[[-0.05, 0.02, 0], [0.05, 0.02, 0]],
                           velocity=[[0, 0, 0], [0, 0, 0]])
    root.addObject("UniformMass", totalMass=2.0)
    if name == "S02":
        root.addObject("PlaneForceField", normal=[0, 1, 0], d=0, stiffness=10000, damping=20)
    Sofa.Simulation.init(root)
    rows = []
    try:
        for step in range(1, 201):
            if name == "S03" and step in (1, 101):
                v = 0.25 if step == 1 else -0.25
                tools.velocity.value = [[v, 0, 0], [-v, 0, 0]]
            Sofa.Simulation.animate(root, root.dt.value)
            positions = tools.position.value.tolist()
            t = round(root.time.value * 1e9)
            if t != step * 1000000 or not all(math.isfinite(x) for p in positions for x in p):
                raise RuntimeError("Invalid solver output")
            rows.append(dict(step=step, ns=t, xyz_m=positions,
                             penetration=name == "S02" and positions[0][1] < 0,
                             targets=name == "S03" and all(abs(p[0]) <= 0.026 for p in positions)))
        return rows
    finally:
        Sofa.Simulation.unload(root)


def load_bindings(root):
    handles = []
    plugin = root / "plugins/SofaPython3"
    os.environ.update(SOFA_ROOT=str(root), SOFAPYTHON3_ROOT=str(plugin))
    if os.name == "nt":
        if sys.version_info[:2] != (3, 12) or "(AMD64)" not in sys.version or sys.maxsize < 2**32:
            raise RuntimeError("Track B requires x64 CPython 3.12")
        handles = [os.add_dll_directory(str(d)) for d in [root/"bin", plugin/"bin"]]
    sys.path.insert(0, str(plugin/"lib/python3/site-packages"))
    import Sofa, SofaRuntime, Sofa.Simulation
    modules = {m.__name__: str(Path(m.__file__).resolve()) for m in [Sofa, Sofa.Core, SofaRuntime, Sofa.Simulation]}
    if any(not Path(f).is_relative_to(root) for f in modules.values()):
        raise RuntimeError("Unexpected binding path")
    for name in PLUGINS:
        SofaRuntime.importPlugin(name)
    import numpy
    info = dict(numpy=numpy.__version__, python=sys.executable, version=sys.version, modules=modules, requested_plugins=PLUGINS,
                architecture="AMD64" if os.name == "nt" else platform.machine(), platform=sys.platform)
    return info, handles


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--port", type=Path)
    args = parser.parse_args()
    root = args.root.resolve(strict=True)
    info, handles = load_bindings(root)
    args.output.mkdir(parents=True, exist_ok=True)
    if not args.port:
        rows = {name: fixture(name) for name in ("S01", "S02", "S03")}
    if os.name == "nt":
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        import inventory
        info["loaded_modules"] = inventory.modules(root)
    (args.output/"inventory.json").write_text(json.dumps(info, indent=2))
    if args.port:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        sys.path.append(str(args.port.resolve(strict=True)))
        from port import controllable
        (args.output/"controllable.json").write_text(json.dumps(controllable(), allow_nan=False))
        return
    (args.output/"mechanics.json").write_text(json.dumps(rows, allow_nan=False))


if __name__ == "__main__":
    main()
