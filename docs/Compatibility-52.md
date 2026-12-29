# Omega Virtual OT 5.2 | Tissue layers and needle depth

Open the standalone HTML in a WebGL-capable desktop browser or open `evidence/dashboard.html` from the extracted archive. All dimensions, tissues, vessels and response values are synthetic. The controls below describe the simulator only.

## Complete a run

1. Select a trainee slot and choose **Kidney** or **Liver**. Select **Start continuous procedure**. Pick three requested structures on the organ, then choose **Begin release**.
2. Drag the mint ring to its guide. Select the nine amber links in order. Tap the grasper again after the final link. The cut edges now show three bands that move as the opening narrows.
3. In **Needle depth**, the slider changes the upcoming pass in half-millimetre increments. The default guide values are 2, 4, 6 and 3 model mm. Gold shows the projected path, mint tracks the tip and red marks a synthetic branch. Motion across the seam is projected onto the depth plane, so the return half of a sweep retraces the line.
4. Drag along the amber arc from entry to the mint exit in a single stroke. A completed path within 0.5 model mm of the guide advances if it avoids vessel contact. Each accepted pass anchors the tissue edges. An incomplete sweep or a depth error leaves the existing stitches intact.
5. For the two loops, start at the right ring. Circle counterclockwise and pull right to mint, then repeat clockwise. Choose **End & save** and **Export JSON** to keep a copy.

### Try the simulated complication

On the kidney's first pass, change the slider from 2 to 3.5 and follow the arc. A vessel contact stops that pass. Release the mouse. Hold the simulator's **Pressure** control until the indicator reaches completion. Releasing early resets the hold. Use **Suction** until the pool is empty. The guide depth resets. Retry the same pass. These controls and settings have no clinical meaning.

### Save a checkpoint

After release, use **End & save** between stitches or loops. Choose the same slot and model and select **Resume saved closure**. The latest eligible offline attempt retains completed passes, contact history, gap, samples and simulation time. An unfinished stroke and transient layer motion are discarded. Active bleeding and pending evacuation prevent resume. The browser keeps the most recent 20 runs across slots. Starting another continuous run on the same model and slot can supersede the checkpoint. Live engine state cannot be restored from this record.

## Reading the measurements

| Measurement | Interpretation |
|---|---|
| Needle depth panel load index | A dimensionless response to depth and the stiffness assigned to the current layer. Adjacent layers exchange compression and relax after the needle leaves. |
| Lower-left load index | The original traction and probe measurement. It can read zero while the needle encounters resistance. |
| Needle contacts | The number of passes that intersected a buried branch. The collision check uses movement between pointer samples in local tissue coordinates. |
| Depth errors | Completed arcs outside the guide band without a prior contact or path failure. |
| Recoveries | Contacts followed by control of the simulated source and complete evacuation. |
| Loss index | Accumulated synthetic inflow. The report separates retained, evacuated and spilled fluid. |
| Mean gap | Average distance between opposing edges at nine sample locations, in model mm. |

The organ surface and layered edges use simplified geometry. Buried branches are local cylindrical obstacles, separate from the visible surface vessel. The depth control sets the sweep amplitude. The model does not resolve volumetric fracture, real needle forces or blood loss in millilitres. The browser handles these local mechanics. No clinical or physiological validation is implied.

## Reproduce the checks

From the extracted source directory with Node and Python 3.10 or later, run the following commands.

```sh
node tests/layers52.cjs
node tests/continuous.cjs
python tests/verify_continuous.py evidence
python apps/dashboard/build.py evidence rebuilt.html
```

To repeat the browser workflow on Linux, copy the evidence directory to `out/results52` and run `python tests/continuous_browser.py` with Playwright and Chromium installed. The browser test intercepts a local test URL. The scripted kidney case includes a contact, evacuation and reload after the second successful stitch. The liver case uses guide depths and uninterrupted session storage. Both cases deliberately interrupt one stroke.

The Windows packaging checks use PowerShell fixtures and an unsigned staging inventory. The archive excludes native engine binaries and a signed installer. Windows 11 W01–W04 and physical GPU qualification remain open. See [the Windows runbook](Windows.md).

## Self-review

I used SOFA's separation of mechanical state and rendered surfaces and the discrete exercises of Fundamentals of Laparoscopic Surgery as qualitative benchmarks. My first rating was 7/10. The initial depth view lacked visible cut-edge layers, collision checks used the reduced recording samples, and the resume filter excluded valid off-centre depths. I added moving edge bands, checked every accepted pointer segment and tested recovery at the tolerance boundary. My revised rating is 8/10. The local layer model and scripted branch geometry limit realism.
