# Omega Virtual OT 0.6 | Elastic practice pad

**Engineering preview. W01–W04 remain open.** I chose an elastic seam as the next step after the bilateral targeting exercise. The v0.6 release includes an offline HTML replay of a rendered session. Open evidence/replay.html locally, select Play or drag the slider. It needs no other files. The controls operate recorded samples only.

## Live session

Use the [Windows staging guide](Windows.md) and the [v0.5 native lab procedure](Compatibility-05.md) with the current sources. Launch Live.cmd from the assembled kit. Move the left tip with WASD and the right tip with the arrow keys. Approach a marker to pull that side outward. Hold both tips within 5 mm of the highlighted centres for 200 ms of virtual time to complete a pair. Withdraw to release. The display shows the largest increase in horizontal seam width at the current frame and the maximum since launch. The resting width is 6 mm.

Each edge consists of 17 SOFA point masses with 4 mm spacing and independent rest springs. Each mass is 10 g with stiffness 4 N/m. The nearest same-side marker within 12 mm applies a synthetic outward load, strongest at its centre. Maximum force per mass is 0.032 N with a 16 mm vertical spread. Viscous drag uses 0.30 N·s/m. Drag and loads use the start of each 20 ms window and remain fixed across twenty symplectic Euler steps. The independent reference reproduces that update using scalar arithmetic.

These engineering constants are uncalibrated. Neighbouring masses have no direct coupling. The connecting surface is a drawing. Proximity drives the load. There is no grasp, collision, tissue model, cutting, suturing, force feedback, trainee grade or clinical interpretation. Pulse runs independently. Use synthetic data only.

## Evidence

The updated SOFA handshake uses version 2 and the Godot adapter uses protocol 3. Each journal stores all 34 signed offsets in metres alongside positions, timing, alignment and Pulse readings. Use matched components. The independent verifier checks every offset, all three holds, release, session identity, clock alignment and channel values.

| Trial | Godot reply p95 | Wall time for 2 virtual seconds |
|---|---:|---:|
| Linux headless | 21 ms | 2.146 s |
| Linux Mesa software rendering | 54 ms | 3.466 s |
| Windows x64 under isolated Wine, first | 40 ms | 2.573 s |
| Windows x64 under isolated Wine, second | 41 ms | 2.597 s |

All four trials completed three pairs. Peak added width was 16.023 mm, final residual below 0.000006 mm and maximum reference error below 1.4e-17 m. The 400 frames matched all five channels of the respective platform's standalone reference. The probes and wine folders contain unchanged v0.5 reference runs. The live folder contains fresh v0.6 evidence. Additional Linux tests moved each tip independently. The loaded side approached 8 mm and the opposite side stayed within 1e-12 m of rest.

The 24 Python tests and native coordinator test passed. PowerShell syntax and WiX XML were checked. The replay logic was exercised with a simulated DOM in Node. Browser layout, sustained latency, human-operated controls and native GPU behaviour remain unverified. This release tested the portable Windows kit under Wine. The v0.5 installation rehearsal is historical. Native Windows 11, signed installer lifecycle, monitored networking, dependency review and independent scientific approval remain outstanding.

## Reproduce

From the source root with the reviewed Linux dependencies and environment variables described in [the Linux runbook](Compatibility-04.md), run the following. Set SESSION to the ID printed by Godot and use the matching external synthetic baseline.

```sh
OMEGA_TEST_LIVE=1 python -m unittest discover -s tests
godot --headless --path apps/godot live.tscn -- --live-check
python build/scripts/verify_live.py "out/live/$SESSION/live.sqlite" evidence/probes/pulse1.csv "$OMEGA_BASELINE"
python build/scripts/pad_replay.py "out/live/$SESSION/live.sqlite" evidence/probes/pulse1.csv "$OMEGA_BASELINE" replay.html
node tests/replay.cjs replay.html
```

Replay export accepts the scripted qualification path only. The source package omits engines, compiled builds, installers and baseline pending distribution review.

## Self-review

My engineering preview rating rose from 7/10 to 8/10. I used the plan's responsiveness goal, SOFA numerical example practices and Windows installer lifecycle expectations as qualitative benchmarks. I retained the prior rubric and awarded one additional point for responsiveness evidence across the rendered and headless clients with the new mechanics. The current breakdown is 2/2 for trace reproducibility, 2/2 for interaction feedback, 2/2 for measured short-run responsiveness, 0/2 for native qualification and 2/2 for fault checks. This judgment covers the short engineering test only. The rating is subjective and gives no clinical or release approval.
