# Omega Virtual OT 4.6 | Running suture

Open the standalone HTML in a desktop WebGL browser, or open `evidence/dashboard.html` from the extracted archive. With the default settings, select **Suture & loop → Running suture**. The exercise uses a synthetic pad and dimensionless load indices. Its practice goals have no clinical validation.

## Controls

| Control | Action |
|---|---|
| Mouse | Position the right driver |
| Hold and drag | Drive a needle arc or trace a loop |
| W, A, S, D | Move the left driver by one model millimetre |
| Shift and a movement key | Move the left driver by three model millimetres |
| F | Catch, return or park the needle |
| Thread take-up | Adjust tension across the connected stitch line |

### First pass and handoff

1. Hold the mouse button in the upper amber ring. Trace the right half of the circle and release inside the lower mint ring. Follow the side view to see the modeled depth. If you leave the guide or release early, restart the same pass.
2. Keep the right driver at the exit. Use **WASD** to move the left driver to the mint ring. From the starting position, two **Shift+D** and two **Shift+W** presses reach the first exit.
3. Press **F** when the jaws align. Both must be within 1.5 model mm of the target and within 1.5 model mm of each other. A miss keeps the needle in the current jaw.
4. Carry the needle with the left driver to the next upper ring. Four **Shift+D** and four **Shift+W** presses cover the distance from an exact exit. Move the right driver there too and press **F** to return the needle.
5. Repeat the drive and catch at each site. After the fourth catch, move the left driver to the tray and press **F**. The right driver can now trace two alternating loops. Finish each turn by pulling toward the mint ring before releasing.
6. Choose **End & save** to review practice goals and download the recording. The instructor CSV contains catches, returns, transfer misses, parking state and peak connector load.

## Recorded exercise

The recording includes one deliberate missed catch and a pause. Four successful catches and three returns moved the needle between instruments seven times. Parking was a separate action. Four complete passes and both loops satisfied two of three goals. The missed catch cost the clean handoff goal. The measured peak connector load was about 0.764 at 60% take-up.

The four guided drives use target depths of 2, 4, 6 and 3 model mm. Each follows a projected half circle with sinusoidal depth. Three elastic spans connect successive exits and entries. Each span pulls on both endpoints using the same force in opposite directions. The left load meter estimates tension during carry. The right meter tracks the highest stitch load. The readings have different meanings.

## Verify the archive

Run these commands from the extracted project directory using Node.js and Python 3.12.

```sh
node tests/running46.cjs
python tests/verify_running.py evidence
python tests/verify_dynamic.py evidence
```

The running-suture verifier is specific to this recorded exercise. It checks the arc geometry, jaw locations, event sequence, simulated times and export fields. It recomputes the stored connector loads from the sampled endpoints. It does not reconstruct the entire physical trajectory between samples. Eight negative cases cover altered positions, timing, handoff results, depth, span, load, parking and event order.

## Limits and qualification

The drivers use planar proximity gates. The model constrains needle depth along a guided arc and couples adjacent stitches with elastic spans. It does not simulate free six-axis gripping, thread sliding through every bite or physical knot security. The separate **Dynamic closure** exercise retains its tear and slip mechanics.

The Linux checks cover Chromium software rendering, the C++ coordinator, Godot script parsing, SOFA and Pulse worker tests and Windows packaging fixtures. The unsigned preflight reused existing Windows binaries and checked 1,452 files. The archive excludes third-party engine binaries. The Windows runbook in `docs/Windows.md` covers open W01–W04 evidence for clean offline installation, private module loading, SOFA trace agreement and Pulse timing and quality. Signing and physical GPU testing remain open.

## Self-review

I used SOFA's mechanical coupling and Perfetto's ordered event traces as qualitative benchmarks. My initial rating was 7/10. The left meter stayed idle during carry, and each movement key added a simulated step. I added a carry load estimate, kept the physics clock independent of key presses and recorded timestamped handoffs and the peak connector sample. The revised rating is 8/10. The guided depth model and lack of native hardware measurements still limit fidelity.
