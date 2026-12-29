# Omega Virtual OT 4.8 | Spatial needle

Open the standalone HTML in a desktop WebGL browser. The extracted ZIP includes the same page at `evidence/dashboard.html`. With default settings, select **Suture & loop → Spatial needle**. Choose **Precision needle** to repeat the earlier exercise without independent jaw heights.

## Controls

| Input | Action |
|---|---|
| Mouse | Move the right driver. Hold and drag to drive an arc or tie a loop. |
| W, A, S, D | Move the left jaw. Shift increases the step from 1 to 3 model mm. |
| R / V | Raise / lower the left jaw by 1 model mm. |
| T / B | Raise / lower the right jaw by 1 model mm. |
| Q / E | Rotate the needle in 5° steps. |
| Z / X | Adjust the grasp along the needle. |
| G | Release the held needle between strokes. |
| F | Catch, return, recover or park the needle. |

### Using the height gauges

The white tick marks the target height. Each bar turns mint when its jaw matches the target. The jaws move independently between 2 and 14 model mm. Adjust height between strokes. The height controls are separate from the curved pass depth.

1. Start with the right jaw at 8 mm. Hold the upper gold ring and trace the gold arc. The tip follows the mint path. Release at the lower endpoint.
2. Set both jaws to 8 mm. Bring the receiving jaw to the small mint ring while keeping the holding jaw over the large ring. Press **F**. Carry the needle to the next site and repeat the transfer in reverse.
3. A red needle and contact warning indicate contact between the free jaw and the needle. Separate them, using height to clear the needle before approaching the intended grasp. Contact is recorded even if the jaw finishes the move clear.
4. For recovery practice, press **G**. Move the releasing jaw at least 2 mm from its release position, horizontally or vertically. Lower that jaw to 3 mm and return within 1 mm of the amber mark. Press **F**. Restore the working height before the next drive or transfer.
5. After the fourth catch, lower the left jaw to 3 mm, line up with the tray ring and press **F**. Secure both loops. Choose **End & save** to review the exercise and export JSON. The instructor CSV includes height changes, height errors and contact counts.

## Read the recorded example

The spatial exercise deliberately includes four height errors. Two pickup attempts were too high, one drive began too low and one transfer had mismatched jaws. Both dropped needles were recovered. The participant completed four arcs, seven handoffs, parking and two loops. The exercise awarded the completion goal. The other two goals require clean handling and no needle contacts. The separate precision recording checks the earlier control scheme.

From the extracted project directory run these checks with Node.js and Python 3.12.

```sh
node tests/spatial48.cjs
python tests/verify_spatial.py evidence
python tests/verify_precision.py evidence
```

The independent spatial verifier checks the 27 height changes, pickup and handoff outcomes, and distances for reported contact segments. It compares counters against the CSV and rejects seven altered records. The export does not contain every intervening jaw pose, so these checks cannot establish that every possible contact was captured.

## Model and qualification limits

The contact test sweeps a point representing the free jaw relative to 40 needle segments, using a 0.75 model mm clearance threshold. The sweep restarts after changes to needle angle, grasp, ownership or drive depth. Intended grasps and the initial departure of a releasing jaw are excluded. Detection provides feedback without a physical collision impulse. The needle uses a guided arc and a fixed recovery plane. The exercise does not simulate ballistic drops, full shaft contact or six-axis tracking. Its metrics have no clinical validation.

Linux checks covered software-rendered Chromium, Godot script parsing, the C++ coordinator and Python tests including local SOFA and Pulse workers. The unsigned staging preflight checked 1,452 files and rejected an extra file. The archive excludes third-party engine binaries. The Windows runbook in `docs/Windows.md` covers outstanding W01–W04 qualification. Native installation, signing and physical GPU timing remain open.

## Self-review

I used SOFA's separation of contact geometry from rendering and Perfetto's event traces as qualitative benchmarks. I rated the first pass 7/10. The original readout made it hard to compare jaw heights, and the releasing jaw could register a contact immediately after a valid handoff. I added two target gauges, excluded initial departure and tested a subsequent collision. The revised rating is 8/10. Guided motion, incomplete sweep coverage during pose changes and missing native hardware measurements limit fidelity.
