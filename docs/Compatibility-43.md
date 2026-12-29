# Omega Virtual OT 4.3 | Free-placement suturing

Open **Omega-Virtual-OT-4.3.html** in a desktop WebGL browser. The ZIP contains the same page in **evidence/dashboard.html**. If the browser restricts local files, run this command from the extracted project and open [the local dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The exercise uses synthetic material properties, positions and load indices. Its score has no clinical or credentialing validation.

## Try the exercise

1. Open **Suture & loop** with default settings. Choose **Free placement** before the first pass. This option is separate from two-hand support, adaptive needle levels, continuous arcs and proof-load exercises.
2. Select a material and depth. Hold the mouse button in the upper mint band. Keep the pointer within 1.2 model mm of the entry point. Release when the ring fills and the panel reads **Release now**.
3. Repeat in the lower band. Choose four pairs in any order. Each site needs 2 model mm of clearance from previous sites on the same side. The pad spans x = −30 to 30, with active sites from −26 to 26. Upper y ranges from 4.5 to 9. Lower y ranges from −9 to −4.5.
4. A strand crossing locks the pending pair and marks the intersection in amber. Reduce **Thread take-up** to 35% or less and choose **Withdraw crossed strand**. The upper entry stays in place. Choose a different lower point. Restore the desired take-up.
5. Monitor thread tension. A sustained high load causes a red damage mark and the affected site loses some ability to draw the edges together. Reducing tension stops additional damage after the load falls. Existing damage persists for the run.
6. After four pairs, complete the two alternating loop gestures. Drag around the circle in the indicated direction, then pull toward the mint ring without releasing. Choose **End & save** to review the score.

## Reproduce the sample

Use the practice pad and 4 model mm depth. The sample first clicks the gap to test rejection. Its accepted x coordinates are −19, −5, 7 and 18 on the upper side and −19, −6, 7 and 18 on the lower side. Both sides use a distance of 6 from center. The second pair initially targets −23 on the lower side to demonstrate a crossing, followed by withdrawal and recovery. The test briefly raises take-up to 100% after the fourth pair and returns it to 55% once damage appears. Damage varies with time under load.

Use **Practice history → Import report** to open **free.json**. Review **Strand crossed**, **Strand freed**, **Free stitch** and **Tension damage**. The recording contains the bite sites, depths, peak resistance, per-site damage and events. Replay shows sampled tool motion.

The recorded deliberate-error run scored **69/100**. It earned 32 placement points, 22 needle points, 15 handling points and 0 tissue preservation points. The comparison in **clean.json** earned **100/100**. It uses x coordinates −18, −6, 6 and 18 on both sides, depth 4 and the default 60% take-up.

## How the practice score works

The score appears after eight accepted bites and two loops. Each category is rounded to the nearest point and bounded below by zero.

| Category | Maximum | Deductions |
|---|---:|---|
| Placement | 35 | Sort the four pair midpoints by x. Deduct 0.8 per model mm of absolute deviation from −18, −6, 6 and 18. Deduct 1 per mm of lateral mismatch and unequal edge distance within each pair. |
| Needle control | 25 | Deduct one per model mm of depth deviation from 4 and three per rejected attempt. |
| Handling | 20 | Deduct five per crossing, including recovered crossings. |
| Tissue preservation | 20 | Deduct 20 times the sum of the four site damage indices. |

The needle uses a damped insertion model with separate puncture and sliding resistance. Thread endpoints follow the chosen sites. The crossing check uses projected straight segments between bite sites. It cannot distinguish overpasses at different depths or simulate arbitrary 3D knots. Each site starts accumulating damage after ten consecutive 50 Hz simulation steps above a thread tension index of 2.6. Each damage index is capped at one. This is a simplified loss of tissue support.

## Verify the package

From the extracted folder, use Node.js and Python 3.

```sh
node tests/free43.cjs
python tests/verify_free.py evidence
python tests/verify_support.py evidence
python tests/verify_branch.py evidence
```

Connected organ runs use separately configured SOFA and Pulse runtimes via `python build/scripts/anatomy.py`. Free-placement mechanics run in the browser. The ZIP excludes the third-party engines. The connected Linux exercises matched 64 Pulse samples against 302 worker frames. The unsigned Windows preflight checked 1,453 files and rejected an extra file. Native Windows 11 W01–W04, installation, signing and physical GPU measurements remain open.

## Self-review and regression checks

I used SOFA's separation of visual and mechanical state and Perfetto's ordered event traces as qualitative benchmarks. My first-pass rating was **7/10**. A completed loop sequence alone could conceal a misplaced stitch or an incorrect score. I added a separate Python verifier that computes all four categories from the saved exercise, compares them with the CSV and rejects altered records. The model tests also check all 24 orders of placing the same four pairs and distinguish parallel, crossed and overlapping strands. The revised rating is **8/10**. The simplified penetration model, projected crossing rule and lack of native hardware measurements limit fidelity.
