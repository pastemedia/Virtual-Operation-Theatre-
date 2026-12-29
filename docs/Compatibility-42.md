# Omega Virtual OT 4.2 | Two-hand closure and simulated loads

Open **Omega-Virtual-OT-4.2.html** in a desktop WebGL browser. The ZIP contains the same application at **evidence/dashboard.html**. If the browser restricts local files, run this command from the extracted project and open [the local dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

DEMO uses local synthetic signals. The connected organ exercises require separately configured SOFA and Pulse runtimes. Run `python build/scripts/anatomy.py` and use the printed loopback address. Engine binaries are excluded from this archive. This engineering prototype has no clinical or credentialing validation.

## Try the recorded exercise

1. Open **Suture & loop**. Leave continuous needle path and adaptive needle levels off. Select **Two-hand closure** before the first pass. The conventional paired exercise remains available without this selection.
2. Focus the exercise and press **F** to grip the upper edge at the current stitch. The left tool follows the active pair automatically. Press **S** four times to draw the edge inward by 2 model mm. Each press moves 0.5 mm. Use **W** to ease the hold. **F** also releases it.
3. Within the exercise's 1.5–2.5 mm support window, click the upper amber ring and then the lower ring. The first target moves with the upper edge. Each completed pair releases the forceps and advances to the next site. Pausing releases the hold.
4. Repeat for four pairs. Leave thread take-up at 60% to reproduce the example. Watch how the thread settles and changes the gap. Follow the two alternating loop prompts and pull toward the mint marker after each turn.
5. Choose **End & save**. Under **Practice history**, use **Import report** to open **support.json**. Step through **Support missed** and **Supported stitch** cues. The recording includes two deliberate rejected attempts, one before gripping and one at 3 mm. Both left the pass count unchanged.

The recorded exercise completed eight passes and two loops. The mean gap fell from 7.20 to 2.91 model mm. This is the average distance between the rendered edges at the four stitch sites. The spring model combines the selected material, take-up and the displacement held at each completed pair. The gap changes during settling. The result is specific to this simulated run.

## Read the indicators

| Exercise | Left | Right |
|---|---|---|
| Two-hand closure | Load index derived from grip and inward displacement | Largest active thread tension divided by 2.3 |
| Kidney or liver | Traction displacement divided by 6 model mm | Larger of normalized grid indentation and coagulation hold progress |

The bars show simulated indices. They turn amber at 85% and fill at 100%. Text can exceed 100% during a transient load. They do not provide calibrated force measurements or physical haptic feedback. In the standard single-hand closure, the left index stays at zero.

The JSON field `handLoads` records simulation time in seconds and rounded left and right percentages at 5 Hz, up to 600 samples. CSV peak indices use fractions, so 0.96 means 96%. Peaks can fall between sampled times. The report also includes `supported_pairs`, `support_errors` and `mean_gap_mm`.

## Inspect the organ exercises

Select Kidney or Liver, then **Cut & separate**. The [4.1 guide](Compatibility-41.md) covers keyboard traction, a reproducible tear and the injury recording. Active sources now animate droplets and a ripple whose scale follows each branch's local rate. A seal stops emission while existing pooled fluid remains available for suction. The graphics reuse the branch model's flow values and contribute no extra volume. The client handles local branch physics. The connected organ monitor uses Pulse.

## Verify the package

Run these checks from the extracted project with Node.js and Python 3.

```sh
node tests/support42.cjs
python tests/verify_support.py evidence
python tests/verify_branch.py evidence
node tests/benchmark_contact.cjs
node tests/benchmark_clips.cjs
```

The Linux connected runs matched 64 Pulse samples against 306 worker frames. The unsigned Windows preflight checked 1,453 files and rejected an extra file. The dashboard checks reject missing left or right meters and a missing support control. Native Windows 11 W01–W04, installer execution, signing and physical GPU testing remain open.

## Self-review

I used SOFA's separation of rendering and mechanics and Perfetto's time-aligned traces as qualitative benchmarks. My first-pass score was **7/10**. Checking the final gap alone could miss a skipped grip, and a strict equality test rejected the initial gap due to floating-point rounding. The revised tests use a tolerance for the gap and check each supported pass, overload rejection, load samples, exported peaks and branch fluid balance. My revised score is **8/10**. The left forceps use guided sites in this exercise, and the load percentages have no hardware calibration.
