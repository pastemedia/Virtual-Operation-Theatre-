# Omega Virtual OT 3.9 | Free clip placement and forceps clearance

Open **Omega-Virtual-OT-3.9.html** in a desktop WebGL browser. The archive includes the same page in **evidence/dashboard.html**. If the browser restricts local files, run this command from the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page uses synthetic DEMO signals. The connected mode needs separately configured SOFA and Pulse runtimes. Run `python build/scripts/anatomy.py` and open its printed loopback address. Engine binaries are excluded from this archive.

## Reproduce the recorded simulation

1. Expand **Scenario settings**. Under **Volume anatomy**, choose Kidney or Liver. Select the optional 0.25 mm layers. Leave balanced separation and complication drills off. Open **Cut & separate**.
2. Select **Clip prep** before the first blade stroke. Click a red middle branch to expose a site. Click the mint ring to place a clip. The amber rings are suggestions. Each branch accepts two sites. Keep the intended division inside both pairs. If the pairs do not bracket the center, the default center stroke can open a vessel.
3. To match the example, use positions 5.75 model mm left and 2.6 mm right of center on each branch. In the exported data the origin is the field center. Positive y points up. Sites must be at least 3 mm apart along a branch, at least 3 mm from the common fork and 1.5 mm from the outer fork. Clicks snap within 1.35 mm. A collision with a clip site or a cut outside the protected interval can cause simulated loss.
4. Choose **Traction**. Drag intact tissue toward the right. Check how clips rotate and vessel paths bend. The displayed peak is the largest absolute change in branch length relative to its resting length. Releasing tension restores resting lengths while preserving this peak.
5. Select **Blade**. With the forceps still holding the tissue, start outside the organ and sweep across the forceps tip. The stop count increases once. The guard rejects the intersecting segment and the rest of that stroke. It preserves cuts already made before contact.
6. Choose **Release**. Set depth to 12 model mm. Divide through the center with one vertical stroke, then move a separated piece outward at least 6 mm. Select **End & save**. Check for four clips, two protected branches, one blade stop and zero simulated loss.

To exercise the injury path, omit preparation and follow the [3.8 injury exercise](Compatibility-38.md). Lens cleaning, irrigation and suction have independent effects.

## Model limits

These exercises use synthetic geometry and have no clinical or credentialing validation. The surface texture is procedural. In-plane spacing remains 1 mm. The two middle branches accept free placement along their centerlines. The model tests each injured voxel against the span between clips in resting coordinates. Length estimates use 16 intervals per branch. They do not change flow rates. The SOFA worker retains fixed topology. The browser handles cuts and traction.

The blade guard checks the swept 2D blade tip against a 2.5 model mm radius around the holding tip during traction. It does not model shaft contact, depth clearance, haptics or every instrument combination.

## Inspect results

Under **Practice history**, use **Import report** with **kidney-clips.json** or **liver-clips.json**. Compare the **Blade stopped** and **Protected division** cues. The replay shows sampled motion. Use the JSON for exact coordinates. Each entry in `clipSites` contains branch number, x and y in resting coordinates. The CSV columns `peak_strain` and `blade_stops` store the fractional peak length change and stop count. The connected injury recordings are **live-kidney.json** and **live-liver.json**.

Recheck the model and recordings with Node.js and Python 3 from the extracted directory.

```sh
node tests/clips.cjs
python tests/verify_branch.py evidence
node tests/benchmark_clips.cjs
```

The model benchmark uses five warmups and 40 measured trials per configuration. At 0.25 mm, median preparation and division took 20.50 ms for kidney and 20.33 ms for liver. See **benchmark.csv** for p95 results. Timings exclude rendering, initialization and engine communication.

## Qualification and self-review

The two Linux runs with SOFA and Pulse matched 62 monitor samples to 293 worker frames. The two offline protected runs each measured 17.7% peak absolute length change and one blocked sweep, with zero simulated loss. The placement checks exercise 48 combinations of organ, branch, pull and placement order. The unsigned Windows staging preflight checked 1,453 files and rejected an extra file. Native Windows 11 installation, signing, physical GPU measurements and W01–W04 remain open.

I used SOFA's separation of visual and mechanical state and Perfetto's timestamped event traces as qualitative benchmarks. My initial engineering score was **7/10**. A simple count of four clips could accept duplicate sites, and a stop event alone could conceal an unintended cut. The revised checks require a site on each side of both branches and reject removed samples along the blocked sweep. My revised score is **8/10**. The planar guard and simplified deformation model limit fidelity.
