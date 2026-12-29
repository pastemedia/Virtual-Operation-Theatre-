# Omega Virtual OT 4.9 | Mechanical needle

Open the standalone HTML in a desktop browser with WebGL or open `evidence/dashboard.html` in the extracted archive. Use default settings and choose **Suture & loop → Mechanical needle**. **Spatial needle** retains the v4.8 exercise.

## Controls

| Action | Input |
|---|---|
| Position the left and right drivers | WASD for left, mouse for right. Shift increases the left step to 3 model mm. |
| Raise or lower | R/V for left, T/B for right |
| Select a wrist | 1 for left, 2 for right |
| Adjust yaw, pitch or roll | J/L, K/I or U/O in 5° steps |
| Reset the selected wrist | 0 |
| Rotate the held needle or slide the grasp | Q/E or Z/X |
| Release | G between strokes, at least 3 model mm high |
| Catch, return, recover or park | F |

### Practice sequence

1. Select the practice material before starting. Set the right jaw height to 8 mm. The gold curve shows the right jaw route and the mint curve shows the needle tip route.
2. Press and hold at the upper gold ring. Keep the jaw still until **Drive the arc** appears, then trace the gold curve to the lower endpoint. Moving more than 1.2 model mm before puncture interrupts the entry. Release and restart that pass.
3. Match both heights at 8 mm. Bring the left jaw to the small mint ring. Press F to catch, carry the needle to the next site and return it to the right driver. Repeat for four passes. A blocked lateral move increments **Stops**. Retreat or adjust the height to gain clearance.
4. To practise recovery, press G. A moving release can land away from the original position. Wait for the needle to settle, withdraw the releasing jaw at least 2 mm and return to the amber mark at 3 mm height. Press F, then restore the working height.
5. After the last catch, lower the left jaw to 3 mm and place it at the tray ring. Press F to park. Complete two alternating loops and choose **End & save**. Download the recording and instructor CSV.

## Interpreting the measurements

Both drivers have independent XYZ position and distal yaw, pitch and roll. The wrist rotates around the jaw centre. Yaw is limited to ±60°, pitch to ±45° and roll to ±90°. The needle angle and grasp remain separate controls. The insertion model uses right-wrist pitch and synthetic material stiffness. Pitch reduces the rate of normal loading. After puncture the force index falls to a sliding value. These indices have no clinical calibration.

The collision model clips lateral travel at the first 0.75 mm clearance boundary between the free jaw point and 40 needle segments. A deliberate, aligned grasp and initial withdrawal are exempt. A **stop** counts a blocked command. **Contacts** count separate overlap episodes. A stop can prevent an overlap. Height changes, posture changes and the entire shafts are outside the lateral stop solver.

Drops use 1 ms gravity steps, damped vertical rebound and tangential velocity loss at a fixed 3 mm plane. The simulator records frames every 20 ms and at settlement. Release velocity is estimated from recent commands and limited to 35 mm/s per horizontal axis. The model omits angular tumbling, tissue-dependent landing geometry and force-feedback hardware. The needle drive remains guided.

## Reproduce the checks

Run from the extracted project directory with Node.js and Python 3.12.

```sh
node tests/mechanical49.cjs
python tests/verify_mechanical.py evidence
python tests/verify_spatial.py evidence
```

The demonstration deliberately includes a collision stop, height errors and two stationary drops. The independent verifier checks both wrist sequences, reconstructs the clearance boundary, calculates each stationary drop from its release height and compares puncture timing and load with the report. The model tests separately cover moving release, orientation, rebound, retreat and the three materials. The demonstration is a regression fixture. Clinical proficiency has not been validated.

The Linux checks use software-rendered Chromium, Godot script parsing, a C++ clock test, Python tests with local SOFA and Pulse workers, and Windows packaging fixtures. The browser exercise executes locally. The unsigned preflight checked 1,452 files and rejected an extra file. The ZIP excludes third-party engine binaries. See `docs/Windows.md` for open native Windows 11 W01–W04 qualification, installation, signing and GPU checks.

## Self-review

I used SOFA's separation of contact and visual geometry and Perfetto's event ordering as qualitative references. My first-pass rating was 7/10. An interrupted entry could still display the drive prompt, and a stopped jaw retained velocity for the next release. I corrected both paths, added a stop warning and checked the mechanics against recorded geometry and timing. The revised rating is 8/10. The guided path, limited contact geometry and fixed landing plane remain the main constraints.
