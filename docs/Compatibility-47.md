# Omega Virtual OT 4.7 | Precision needle

Open the offline HTML in a desktop WebGL browser. The archive includes the same page at `evidence/dashboard.html`. With default settings, choose **Suture & loop → Precision needle**. Choose **Running suture** for the earlier guided handoff exercise.

## Controls

| Input | Action |
|---|---|
| Mouse | Position the right jaw. Hold and drag to drive the needle. |
| W, A, S, D | Move the left jaw by 1 model mm. Hold Shift for 3 mm. |
| Q / E | Rotate the held needle through 360° in 5° steps. |
| Z / X | Move the grasp toward the point or tail in 5 percentage point steps, between 15% and 85% of arc length from the tip. |
| F | Catch, return, recover or park the needle. |
| G | Release the needle inside the practice field while between strokes. |

## Practice sequence

1. Move the mouse over the field. Rotate the needle or slide the grasp before the pass. The **gold arc** guides the right jaw. The **mint arc** shows the path the tip must trace. The offset changes with angle and grasp. Start in the gold ring, hold the mouse button and follow the right half of the circle to the lower endpoint.
2. Keep the right jaw inside the large ring. Move the left jaw to the small mint ring on the needle and press **F**. The tip must be within 1.5 model mm of the bite site, the receiving jaw within 1 mm of its grasp point and the jaws at least 1.4 mm apart. A missed transfer leaves the current driver holding the needle.
3. Carry the needle with the left driver to the next large ring. Use the mouse to bring the right jaw to the small ring and press **F**. The receiving grasp is at 85% when the holding grasp is at or below 50%, and at 15% otherwise.
4. Repeat for four passes. After the fourth catch, place the left jaw over the tray's mint ring and press **F**. Complete two alternating loops and select **End & save**.
5. To practice recovery, press **G** between strokes. Move the releasing jaw at least 2 model mm from the amber mark. Bring that same jaw back within 1 mm and press **F**. Angle and grasp stay fixed until recovery. The exercise resumes at the interrupted stage.

## Recorded exercise

The right driver completed passes at 10°, 5°, 0° and 355°. The recording includes two intentional releases, a missed pickup, a missed transfer, seven successful transfers, parking and both loops. It earned one of three practice goals for completing all four arcs without a retry. The other goals require clean handoffs and a drop-free finish.

The JSON stores drive poses, jaw coordinates, transfer results and timed release, withdrawal and pickup events. The instructor CSV adds drops, recoveries and missed pickups. Distances and loads are synthetic and have no clinical validation.

## Verification

From the extracted project directory, use Node.js and Python 3.12.

```sh
node tests/precision47.cjs
python tests/verify_precision.py evidence
python tests/verify_running.py evidence
```

The Python verifier checks the supplied demonstration using chord lengths and bearings to reconstruct the needle tip and receiving grasp. It checks transfer order, both recovery sequences and the CSV, and rejects seven altered records. The model tests cover rotation, grip bounds, separated jaws, failed pickups, ownership and parking.

## Engineering limits and review

The exercise uses planar jaw positions, guided depth and a quarter-circle needle. Release places the needle at the projected grasp point. The model omits free-flight dynamics, six-axis instrument tracking and needle contact with surrounding anatomy. The earlier running-suture rules remain available separately.

The Linux checks covered software-rendered Chromium, Godot script parsing, the C++ coordinator and Python tests including local SOFA and Pulse workers. The unsigned Windows preflight checked 1,452 staged files and rejected an unlisted file. Third-party engines are excluded from the archive. Native Windows 11 W01–W04 qualification, signing and physical GPU measurements remain open. See `docs/Windows.md` in the archive.

I used SOFA's separation of mechanical and visual state and Perfetto's ordered event traces as qualitative benchmarks. My first-pass rating was 7/10. Immediate pickup allowed recovery without moving the releasing jaw, and inactive rings competed with the recovery marker. I added withdrawal tracking, simplified the display and verified recovery on both hands. My revised rating is 8/10. Guided depth and the simplified drop model limit realism.
