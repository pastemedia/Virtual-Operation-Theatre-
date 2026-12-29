"""Independent arithmetic check for the three reduced fixtures, with no SOFA imports."""
import argparse
from decimal import Decimal as D, localcontext
import json
from pathlib import Path


def oracle():
    """Recompute both 1 kg point masses using decimal arithmetic in SI units."""
    with localcontext() as context:
        context.prec = 50
        dt = D("0.001")
        traces = {}
        for scene in ("S01", "S02", "S03"):
            rows = []
            y, vy = D("0.02"), D(0)
            for step in range(1, 201):
                x = D("-0.05")
                if scene == "S03":
                    # Closed-form triangle, changing direction after step 100.
                    x += D("0.25") * dt * min(step, 200-step)
                else:
                    a = D("-9.81")
                    if scene == "S02" and y < 0:
                        # PlaneForceField scales its velocity damping by penetration.
                        a += (-y) * (10000 - 20*vy)
                    vy += a * dt
                    y += vy * dt
                rows.append(dict(step=step, ns=step*1000000,
                                 xyz_m=[[float(x), float(y), 0.0], [float(-x), float(y), 0.0]],
                                 penetration=scene == "S02" and y < 0,
                                 targets=scene == "S03" and abs(x) <= D("0.026")))
            traces[scene] = rows
        return traces


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with args.output.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(oracle(), stream, allow_nan=False)
