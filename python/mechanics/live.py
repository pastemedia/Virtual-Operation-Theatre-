"""Two bounded SOFA probes. Only the saved pipe receives protocol messages."""
import json
import math
import os
from pathlib import Path
import sys


# Synthetic compliant edges. The two tools independently load the nearest
# practice marker. Force and drag are held constant for one 20 ms window.
MARKERS = ((.034, .016), (.018, 0.), (.034, -.016))
REST = [(sign*.003, (.032-.004*j), 0.) for sign in (-1,1) for j in range(17)]


def loads(tips, velocities, positions):
    forces = []
    for i, sign in enumerate((-1, 1)):
        x, y = tips[i][:2]
        distance, centre = min((math.hypot(x-sign*w, y-h), h) for w,h in MARKERS)
        traction = .032 * max(0., 1.-(distance/.012)**2)
        for j in range(17):
            index = 17*i+j
            weight = max(0., 1.-((REST[index][1]-centre)/.016)**2)**2
            # Shear links connect adjacent masses on the same edge. Each
            # neighbour contributes the opposite force on its next evaluation.
            coupling = sum(.8*(positions[index+d][0]-positions[index][0])
                           for d in (-1,1) if 0 <= j+d < 17)
            forces.append([sign*traction*weight + coupling - .30*velocities[index][0], 0., 0.])
    return forces


def main():
    channel = os.fdopen(os.dup(sys.stdout.fileno()), 'w', buffering=1, encoding='ascii')
    os.dup2(sys.stderr.fileno(), sys.stdout.fileno())
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from trace import load_bindings
    info, handles = load_bindings(Path(sys.argv[1]).resolve(strict=True))
    import Sofa, Sofa.Simulation
    import SofaRuntime
    SofaRuntime.importPlugin("Sofa.Component.SolidMechanics.Spring")
    info["requested_plugins"] = info["requested_plugins"] + ["Sofa.Component.SolidMechanics.Spring"]
    scene = Sofa.Core.Node("OmegaLive")
    scene.dt = 0.001
    scene.gravity = [0, 0, 0]
    scene.addObject("DefaultAnimationLoop")
    scene.addObject("EulerExplicitSolver", symplectic=True)
    tools = scene.addObject("MechanicalObject", template="Vec3d",
                            position=[[-.05, 0, 0], [.05, 0, 0]])
    scene.addObject("UniformMass", totalMass=2.0)
    edge = scene.addChild("Pad")
    nodes = edge.addObject("MechanicalObject", template="Vec3d", position=REST)
    edge.addObject("UniformMass", totalMass=.34)
    edge.addObject("RestShapeSpringsForceField", stiffness=[4.0], points=list(range(34)))
    applied = edge.addObject("ConstantForceField", indices=list(range(34)), forces=[[0.,0.,0.]]*34)
    Sofa.Simulation.init(scene)
    try:
        if os.name == "nt":
            import inventory
            info["loaded_modules"] = inventory.modules(Path(sys.argv[1]).resolve())
        Path("mechanics.json").write_text(json.dumps(info, indent=2))
        print("READY 3 SOFA", round(scene.dt.value*1e9), file=channel, flush=True)
        expected = 1
        while True:
            line = sys.stdin.readline(256)
            if line == "STOP\n":
                break
            tokens = line.split()
            if len(tokens) != 7 or not line.endswith("\n") or tokens[:3] != ["ADVANCE", str(expected), "20"]:
                raise ValueError(f"Invalid mechanics request {tokens!r}")
            axes = list(map(float, tokens[3:]))
            if not all(-1 <= x <= 1 for x in axes):
                raise ValueError("Control outside range")
            pos = tools.position.value
            # Velocity in m/s. Keep both points inside the 200 by 120 mm field.
            velocity = [[max((-limit-pos[i][j])/.02, min((limit-pos[i][j])/.02, axes[2*i+j]*.08))
                         for j, limit in enumerate((.1, .06))] + [0.] for i in range(2)]
            applied.forces.value = loads(pos, nodes.velocity.value, nodes.position.value)
            tools.velocity.value = velocity
            for _ in range(20):
                Sofa.Simulation.animate(scene, scene.dt.value)
            points = [float(x) for row in tools.position.value for x in row[:2]]
            points.extend(float(row[0]-rest[0]) for row,rest in zip(nodes.position.value, REST, strict=True))
            if not all(math.isfinite(x) for x in points):
                raise RuntimeError("Invalid SOFA position")
            print("SOFA", expected, round(scene.time.value*1e9), *points, file=channel, flush=True)
            expected += 2
    finally:
        Sofa.Simulation.unload(scene)


if __name__ == "__main__":
    main()
