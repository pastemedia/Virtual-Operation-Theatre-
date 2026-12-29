# Omega Virtual OT 0.7 | Two-hand bead transfer

Open **evidence/transfer.html** in a desktop browser. Play or scrub the recorded run, or select **Try practice** for local keyboard control. The browser uses a JavaScript simulation in practice mode. It hides the recorded Pulse monitor. It makes no network requests. The downloadable source omits compiled engines, the baseline and installer.

## Practice

1. Move the mint tip with WASD and the amber tip with the arrow keys. Start at the two beads in the top row.
2. Hold E for the left bead and Enter for the right. Each tip picks up its matching bead within 5 mm. Carry one at a time if simultaneous key presses are difficult.
3. Keep both tips at each highlighted pair for 200 ms. Move through the centre to the bottom pair. Release both keys within 5 mm of the respective destinations. You can pick up misplaced beads again.
4. If movement is blocked, move the tips apart. Alignment tracks the tips independently of the beads. Completion requires all three alignments and two released beads at the bottom.

The Godot client uses the same controls. Assemble the 0.7 kit using [Windows.md](Windows.md) and launch Live.cmd. The adapter uses protocol 4, SOFA uses handshake 3 and SQLite uses schema 4. Replace the components together. Each committed frame includes grip requests, four bead coordinates, individual states and blocked movement. A pause freezes the last committed state.

## Model boundaries

The two spring banks from [0.6](Compatibility-06.md) now include horizontal shear links between consecutive masses within each edge. The link coefficient is 0.8 N/m. Link loads use the previous committed positions and stay constant during twenty SOFA substeps. The edges remain independent of each other. Instrument proximity drives traction, independently of grip.

The adapter attaches a bead to the matching tip on pickup and holds the last position on release. It checks closest approach along each proposed linear move. A tip separation below 8 mm or bead separation below 10 mm cancels both moves for that step. This is a planar kinematic approximation. There is no shaft collision, cross-hand exchange, friction, tissue cutting, volumetric mechanics or force feedback. Pulse remains independent. The synthetic exercise has no medical or assessment validation.

## Measured results

| Run | Godot reply p95 | p99 | Wall time for 2 virtual seconds |
|---|---:|---:|---:|
| Linux headless | 27 ms | 41 ms | 2.187 s |
| Linux software rendering | 65 ms | 147 ms | 4.027 s |
| Windows x64 via isolated Wine 1 | 60 ms | 95 ms | 3.026 s |
| Windows x64 via isolated Wine 2 | 27 ms | 43 ms | 2.271 s |

All four runs placed both beads and completed all three pairs. Peak added width was 15.332 mm. The independent scalar calculation agreed within 1.3e-17 m. Each frame matched the five standalone Pulse values for its platform. The probes and wine reference directories are unchanged 0.5 data. The live directories are new 0.7 sessions.

The 28 Python tests include isolated pickup, release and regrasp, crossing paths, blocked motion, separation, invalid inputs and worker loss. C++ coordinator tests and PowerShell syntax checks passed. The browser calculation reproduced all 100 scripted samples within 1e-9 m for displacement and position, including matching grasp states and alignment. Headless Chromium completed a keyboard transfer, reset and switched back to replay using the HTML loaded in memory. The managed browser blocked direct file navigation. Local file handling and keyboard rollover on other devices remain unverified.

## Reproduction and status

Use the Linux environment in [the earlier runbook](Compatibility-04.md). From the extracted root, run the following with the matching external baseline.

```sh
OMEGA_TEST_LIVE=1 python -m unittest discover -s tests
godot --headless --path apps/godot live.tscn -- --live-check
python build/scripts/pad_replay.py evidence/live/rendered/*/live.sqlite evidence/probes/pulse1.csv "$OMEGA_BASELINE" transfer.html
node tests/replay.cjs transfer.html
```

The HTML exporter accepts verified scripted runs only. For installed checks follow the [native lab procedure](Compatibility-05.md). W01–W04 remain open. No native Windows 11 host or signing certificate was available. Signed installation, monitored network activity, native dependencies, scientific comparator and baseline approvals remain pending.

## Self-review

My short-run engineering assessment remains **8/10 before and 8/10 after** on the 0.6 rubric. Reproducible traces, interaction feedback, measured short-run responsiveness and fault checks each retained two points. Native qualification remains at zero of two. The browser practice mode improves access and makes the mechanics independently testable. All four short runs met the plan's proposed p95 below 100 ms, but rendered p99 increased from 76 to 147 ms across single trials. These limited measurements cannot establish sustained performance or explain the difference. This is a self-review against the project's numerical, responsiveness and Windows lifecycle criteria.
