# Omega Virtual OT 5.1 | Continuous organ repair

Open the standalone HTML or extract the ZIP and open `evidence/dashboard.html` in a desktop browser with WebGL. Choose a trainee slot, select **Kidney** or **Liver**, then choose **Start continuous procedure**. The original two-exercise route with a separate closure pad remains available below it.

## One procedure

1. Pick the three requested landmarks. A highlight helps locate the current structure and is counted in the report. Choose **Begin release**.
2. Drag the lower mint ring to the upper guide. Select the nine amber links in order. If a simulated leak occurs, follow the recovery prompt. Tap the grasper again after the last link.
3. Stay on the same organ. The right tool switches to a needle driver. Drag from the amber entry ring along the curve to the mint exit ring without lifting. Repeat four times. The projected guide follows the kidney curve or the straight liver seam. An incomplete or reversed pass counts as a retry and leaves the gap unchanged.
4. Start on the right ring. Circle counterclockwise, then pull to the mint ring on the right without lifting. Repeat clockwise. Both loops are required for completion.
5. Choose **End & save**. Review the practice goals, number of retries, initial and final mean gap and tool paths. **Export JSON** saves the complete run including the projected needle samples and gap history.

### Resume offline

After the grasper is released, finish the current stroke and choose **End & save** to pause a partial repair. In the same browser, select the original slot and model and choose **Resume saved closure**. The latest eligible run continues with the same cut widths, stitch anchors, committed loops, tool positions, simulated clock, samples and recorded events. An unfinished stroke is discarded. Only the latest continuous attempt for that slot and model is offered. Starting another run can supersede it.

This checkpoint covers offline closure only. It does not restore early dissection, live worker state or an arbitrary interrupted frame. The browser keeps 20 runs across slots. Browser storage restrictions and clearing or moving files can prevent recovery. Export important records. Slots do not provide access control.

## What the model measures

The synthetic tissue surface over each organ has two deformable edges. Each cut retains a local opening based on traction and the simulator damage value. Releasing the grasper removes elastic traction. Stitches bind material positions on those same edges. Each accepted pass narrows the gap locally and both finishing loops add tension. The displayed mean is the average separation at nine link locations in model mm. A residual gap remains.

Depth is assisted at 2, 4, 6 and 3 model mm. The projected strokes, material deformation and tightening use simplified rules. They do not model full volumetric needle contact, vessel penetration or clinical wound strength. Closure runs in the browser even when a live engine host supplies other observations. This is an engineering exercise without clinical validation.

## Evidence and reproduction

The archive includes the tested dashboard, two continuous run exports, screenshots, test logs and build inputs. From the extracted repository root use Node and Python 3.10 or later.

```sh
node tests/continuous.cjs
python tests/verify_continuous.py evidence
python apps/dashboard/build.py evidence rebuilt.html
```

To repeat the pointer tests, copy the evidence directory to `out/results51` and run `python tests/continuous_browser.py` with Playwright and Chromium on Linux. The test serves only local bytes through an intercepted test URL. The kidney fixture includes a save and reload after stitch two. The liver fixture runs without a reload. Each deliberately interrupts one stroke. The independent verifier checks event order, projected paths, assisted depths, time and seven gap measurements per organ.

## Windows 11 qualification

The source includes the Windows compatibility runner and a reference selection check. See [Windows.md](Windows.md) for the command inputs, evidence collection and required reviews. No native Windows 11 machine was available for this build. PowerShell fixture tests, Linux worker tests and unsigned staging checks cannot close W01–W04. The ZIP contains source and browser evidence. It excludes native engine binaries and a signed installer.

## Self-review

I used the Fundamentals of Laparoscopic Surgery approach to observable skills and SOFA's separation of material and display coordinates as qualitative references. My first pass scored 7/10. The visible anchors depended on the nearest link and the procedure could only continue within one session. I stored material coordinates at each bite, added closure checkpoints and checked the nine gap values across reload. My revised score is 8/10. Assisted paths and the simplified tissue model remain important limitations.
