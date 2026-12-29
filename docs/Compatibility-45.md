# Omega Virtual OT 4.5 | Dynamic closure

Open the offline HTML in a desktop browser with WebGL. The source archive includes the same page at `evidence/dashboard.html`. The exercise runs locally on a synthetic pad. These model distances, thresholds and practice scores have no clinical validation.

## Try the exercise

1. Open **Suture & loop** with the default settings and choose **Dynamic closure** before the first pass. **Free placement** retains the earlier rules for comparison.
2. Use **Tilt** to look across the strands and **Lamp** to adjust illumination. Right-drag pans the view. **Centre** restores the original camera position and angle.
3. Hold the needle steady in the upper mint band until **Release now** appears. Repeat in the lower band. Aim for four evenly spaced pairs. A buried route within 0.58 model mm of another strand locks the lower bite. Reduce take-up to 35% or less, withdraw the strand and change its depth or position.
4. Watch the tension index. Sustained load above 2.6 progressively damages an anchor. At full damage the pair releases, a red notch opens on each edge and the pad loses that pair's support. Finish a pending lower bite if needed. Set take-up to 35% or less, wait for slack and choose **Remove damaged pair**. Place a replacement away from the red rings. The damage stays in the score.
5. With four intact pairs, begin at the right amber dot and trace the indicated turn. Without releasing, pull to the mint ring. Reverse direction for the second loop. Start with balanced tails and 55–60% take-up. The seated knot needs a holding index of 1.45. A slip releases the second loop. Adjust take-up or tail balance and repeat that turn.
6. Choose **End & save**. The JSON includes the two turn angles, effective take-up, balance, wrap and holding index for each seating attempt. The instructor CSV summarizes tears, slips, contact time, peak tilt and the last holding index. A slip costs three handling points, down to zero.

## Read the example

In the recorded exercise the first pair tore. Its replacement restored support away from the scar. A depth change then cleared a buried crossing by 1.56 model mm. The moving surface strands still touched. The oblique view shows the difference.

| Seating attempt | Take-up | Tail balance | Holding index | Result |
|---|---:|---:|---:|---|
| First | 25% | 50 / 50 | 0.587 | Second loop slipped |
| Retry | 58% | 50 / 50 | 1.577 | Held |

The exercise scored **53/100** with 20 placement, 21 needle, 12 handling and 0 tissue points. Completion records a seated knot even if the final load is elevated. This recording includes an intentional overload, an off-centre replacement, a buried snag and a slip.

## Reproduce the checks

From the extracted project directory use Node.js and Python 3.12.

```sh
node tests/dynamic45.cjs
node tests/benchmark_dynamic.cjs
python tests/verify_dynamic.py evidence
python tests/verify_free.py evidence
python tests/verify_repair.py evidence
```

The Python verifier checks event order, compares tear locations to removed anchors, independently computes crossing clearance and both holding indices, and checks all score categories against the instructor CSV. It rejects ten altered records. Contact time counts 20 ms solver updates with inter-strand correction. The export does not contain every segment position, so the verifier can cross-check contact counts and time but cannot reconstruct each collision.

## Engineering limits

The model checks ten moving segments per visible strand with up to three correction passes per active physics update. It can miss contacts between updates. Buried routes stay fixed in pad coordinates. The visible knot uses measured turns and a capstan-style holding estimate. Tearing releases the anchor and changes the pad boundary. These simplifications omit continuous collision detection, full knot topology and volumetric fracture propagation.

The benchmark uses four strands, 100 warm-up steps and 500 measured steps per case. It excludes rendering. See `evidence/contact.csv` for the Linux measurements. Chromium used software rendering. Godot checks covered script parsing. The Python tests exercised local SOFA and Pulse workers separately from the browser exercise.

The installer preflight checked 1,452 files using existing Windows binaries and current scripts. It rejected an unlisted file. The archive excludes engine binaries. Native Windows 11 qualification remains open under the [Windows runbook](Windows.md).

| Gate | Remaining Windows evidence |
|---|---|
| W01 | Signed installation and offline completion on a clean VM |
| W02 | Private x64 interpreter, plugin inventory and loaded module paths |
| W03 | Synthetic SOFA trace within approved tolerances |
| W04 | Pulse baseline, advance timing, units and quality logs |

## Self-review

I used SOFA's separate mechanical and visual representations and Perfetto's inspectable event history as qualitative references. My first-pass rating was **7/10**. A tear left the next bite highlighted, and the loop display did not show the working tail during the turn. I blocked placement during mandatory replacement, added the moving tail and checked the recorded attempt history independently. The revised rating is **8/10**. Discrete contact, simplified fracture and missing physical GPU measurements remain the main limitations.
