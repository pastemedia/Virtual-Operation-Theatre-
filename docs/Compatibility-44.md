# Omega Virtual OT 4.4 | Depth-aware suturing and stitch replacement

Open the offline HTML in a desktop WebGL browser. The ZIP includes the same file at `evidence/dashboard.html`. The needle, load, distance and scoring rules describe a synthetic practice pad. They have no clinical validation.

## Run the exercise

1. Open **Suture & loop** with default settings. Select **Free placement** before starting. Choose a needle depth from 1 to 8 model mm. Hold still inside the upper mint band until **Release now** appears. Repeat on the lower band.
2. If two buried strands come within 0.58 model mm, the new pair locks. The panel shows their closest separation. Reduce **Thread take-up** to 35% or less, choose **Withdraw crossed strand** and change the lower depth or position. The upper bite stays in place. A projected crossing with enough separation can pass.
3. Sustained tension above 2.6 damages the pad. Before the first loop, finish the current pair, reduce take-up to 35% or less and wait for the simulated slider value to settle. Choose **Remove damaged pair**. This removes the most damaged pair. Ties use placement order. Long diagonal strands can remain under load even at minimum take-up.
4. Place a replacement at least 2 model mm from the old sites marked with red rings. The old damage still counts toward the tissue penalty. The replacement can draw the edges together again. Repeat until four pairs are seated.
5. Trace two alternating loops and tighten each toward the mint ring. Choose **End & save**. Inspect the score and download the JSON. Instructor CSV includes clear crossing and removed pair counts. Counts cover the whole exercise, including subsequently removed strands.

## What the recordings show

| Run | Placement /35 | Needle /25 | Handling /20 | Tissue /20 | Total |
|---|---:|---:|---:|---:|---:|
| Clean | 35 | 25 | 20 | 20 | 100 |
| Rejected site, snag and overload | 32 | 22 | 15 | 0 | 69 |
| Replacement and rerouting | 20 | 21 | 15 | 9 | 65 |

These are separate runs. The scores depend on placement, depth and time under load. In the replacement recording a pair at x = −22 was removed at 25% take-up. Its replacement at x = −15 remained intact. A second pair crossed it at equal depth. Moving the lower bite from 4 to 8 model mm achieved 1.56 model mm of minimum separation. The off-centre layout and depth deviation cost points.

## Verification and limits

From the extracted project run `node tests/depth44.cjs`, `python tests/verify_free.py evidence` and `python tests/verify_repair.py evidence`. The repair verifier independently minimizes distance by interval search and recomputes the four scores. It rejects altered clearance, erased damage and removal above the allowed take-up.

The contact check uses straight segments between buried endpoints at placement time. The visible surface thread uses a spring model. It can appear crossed from above even when buried segments clear. Dynamic self-contact, tissue healing and clinical grading remain outside this model. Replacement restores mechanical support and leaves the damaged sites excluded.

Linux checks covered Chromium with software rendering, Godot script parsing, the native clock and local SOFA/Pulse worker tests. The unsigned installer preflight used existing Windows binaries and updated scripts and dashboard. It checked 1,452 inventoried files and rejected an extra file. The ZIP excludes engine binaries. W01–W04, signed installation and physical GPU timing still require a Windows 11 workstation.

## Self-review

Using SOFA's separation of visual and mechanical geometry and Perfetto's inspectable event history as qualitative benchmarks, I rated the first pass 7/10. A high residual load could prevent removal, and the first interface hid the clearance after a replacement. I corrected both, added independent geometry and score checks and tested rejection of duplicate controls. My revised rating is 8/10. The static buried geometry and lack of Windows hardware measurements limit fidelity.
