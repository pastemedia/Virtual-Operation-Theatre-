# Omega Virtual OT 5.3 | Circulation during continuous procedures

Open the standalone HTML or extract the ZIP and open `evidence/dashboard.html` in a WebGL browser. Choose a trainee slot and organ, then **Start continuous procedure**. The upper monitor shows the source, heart rate, blood pressure, breathing rate and oxygen saturation. The new strip shows the bleeding state, cumulative loss and a 12-second comparison of heart rate in beats per minute and systolic pressure in mmHg. Both traces use a display range of 55–140. The numeric fields show the actual recorded values.

## Offline exercise

Choose **Kidney** and identify the three requested structures. Select **Begin release**. Drag the mint tab to the guide, divide the nine links in order and tap the grasper to release. Move the first pass slider to 3.5 model mm and follow the amber arc to trigger the synthetic vessel exercise. Watch the loss index and paired trends. Hold the simulator's pressure control to stop the leak and use suction to clear the pool. Retry at the guide depth, finish the four passes and tie two opposite loops.

**Demo signals** use a dimensionless loss index. Each new increment raises a bounded response that increases heart and breathing rates and lowers pressure. The preceding pressure observation influences the next visual flow calculation. After control the response decays while cumulative loss stays recorded. Removing pooled fluid does not undo loss. The **Settled** label refers only to the demo response. An offline closure checkpoint saves this response and the pressure multiplier along with the existing tissue and needle state.

The examples use synthetic timing and controls. Their values and alerts have no clinical interpretation.

## Live engine exercise

The standalone HTML runs offline. To run the existing local host on a configured Linux development machine, provide the project's SOFA, Pulse worker, data and baseline paths as described in the source setup, then run `python build/scripts/anatomy.py`. Open the temporary loopback URL printed by the host. A prepared Windows runtime uses `Anatomy.cmd`. Select **Start continuous procedure** and confirm that the monitor reads **PULSE**.

The host pairs 20 mechanics substeps with one Pulse step per 20 ms window. At the start of a pressure request it uses the preceding completed SOFA reading. A lowered right tip, force above 0.001 N and movement of at most 3 model mm are required for the reduced-flow command. A lifted or relocated tip cannot use stale force. The live continuous hold timer also requires a confirmed response with current right contact. The thresholds are engineering fixtures.

Pulse owns the displayed live vital signs and cumulative simulated mL. The original open, reduced and closed flow commands are discrete synthetic inputs. The local pool and visual flow use separate model units. The two loss scales cannot be converted or compared. **Source closed** describes the input to Pulse. It does not guarantee that vital signs have normalized. No artificial deterioration or recovery curve is applied to Pulse. Live sessions cannot resume from an offline checkpoint.

## Review and evidence

Choose **End & save** for peak heart rate, lowest systolic pressure and loss. Move the replay slider or jump to an event to inspect the latest retained observation at that time. **Export JSON** includes `anatomy.circulation.trace`. Each row contains elapsed seconds, applied level (0 closed, 1 pressure, 2 open), right force in N or null offline, cumulative loss in the source's units, heart rate, systolic pressure, diastolic pressure, respiratory rate and saturation in percent. The last 1,200 observations are retained at 5 Hz plus state transitions.

The archive includes all 127 paired windows in `live-windows.csv`. Each row identifies the requested and applied level, both tool forces and the Pulse channels. The archive contains a short Linux kidney contact trial in `live-run.json` and its worker channels in `live-observations.json`. This partial trial ends after the leak stops. The two full procedures are separate offline runs. The kidney demo includes vessel contact, alert clearance and a reload. The liver demo provides an uneventful comparison.

From the extracted directory, run these checks with Python 3.10 or later and Node.

```sh
python tests/verify_circulation.py evidence checked-windows.csv
python tests/verify_continuous.py evidence
node tests/circulation53.cjs
python apps/dashboard/build.py evidence rebuilt.html
```

To rerun browser tests copy the evidence directory to `out/results53`. Use Playwright and Chromium with `tests/continuous_browser.py` for offline runs or `tests/circulation_browser.py` with a configured Linux engine environment for the live contact trial. The ZIP excludes the native engines and signed installer. Native Windows 11 W01–W04 and physical GPU qualification remain open. See [the Windows runbook](Windows.md).

## Self-review

I used SOFA's contact-force reporting and Perfetto's time-aligned traces as qualitative benchmarks. My initial rating was 7/10. The header and monitor could display loss from different windows, and the pressure timer could advance without confirmed force. After synchronizing the displays, requiring confirmation and checking the browser report against the worker observations, my rating is 8/10. The short live trial confirms communication and source control. It cannot establish physiological accuracy or demonstrate a substantial live cardiovascular response.
