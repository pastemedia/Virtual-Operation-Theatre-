"""Run selected upstream scene code only from a reviewed research checkout."""
import math
import random


def controllable():
    import Sofa, Sofa.Simulation
    from sofa_env.scenes.controllable_object_example.scene_description import createScene

    seed = 714
    rng = random.Random(seed)
    root = Sofa.Core.Node("research")
    root.dt = 0.01
    scene = createScene(root)
    Sofa.Simulation.init(root)
    sphere = scene["controllable_sphere"]
    rows = []
    try:
        for i in range(1, 61):
            pose = sphere.get_pose().copy()
            # No Gym step, reward or frame skip. Preserve the quaternion.
            pose[0] -= rng.uniform(0.25, 0.5)
            sphere.set_pose(pose)
            Sofa.Simulation.animate(root, root.dt.value)
            actual = sphere.get_physical_pose().tolist()
            ns = round(root.time.value * 1e9)
            if ns != i*10000000 or not all(map(math.isfinite, actual)):
                raise RuntimeError("Invalid upstream scene trace")
            rows.append(dict(ns=ns, command=pose.tolist(), physical=actual))
        if rows[-1]["physical"][0] >= rows[0]["physical"][0]:
            raise RuntimeError("Sphere did not move towards control")
        return dict(seed=seed, units="upstream scene units", samples=rows)
    finally:
        Sofa.Simulation.unload(root)
