# Omega Virtual OT 4.0 | Instrument exchange and tissue response

Open **Omega-Virtual-OT-4.0.html** in a desktop WebGL browser. The ZIP includes the same application under **evidence/dashboard.html**. If the browser restricts local files, run the command below from the extracted project and open [the local dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

The standalone page generates DEMO readings. For PULSE mode, configure the local SOFA and Pulse runtimes, run `python build/scripts/anatomy.py` and open the printed loopback address. Third-party engine binaries are excluded. The exercises use synthetic anatomy and have no clinical or credentialing validation.

## Try the manual exchange exercise

1. Under **Scenario settings**, choose Kidney or Liver, **Manual tool exchange** and 0.25 mm layers. Leave the complication and balanced separation options off. Open **Cut & separate**.
2. The right port starts with a blade. Select **Withdraw**, then **Clip prep**. Selecting a different right-hand instrument while the port is occupied counts as an incorrect attempt. The sample recordings include one deliberate attempt.
3. Click a middle branch to expose a site and click the mint ring to place a clip. Repeat until each middle branch has two clips around the intended cut. The amber rings are suggestions. The recordings use positions 5.75 model mm left and 2.6 mm right of center.
4. Select **Withdraw**, then **Blade**. Set cut depth to 12 model mm. The two exchanges are complete. The left forceps operate independently.
5. Choose **Traction**. Drag tissue on the right half outward and slightly up. Release the pointer to maintain tension. Select **Blade** and sweep across the held jaw from outside the organ. The guard stops the stroke, increments the contact count and records the instrument parts involved. Material already removed before contact stays removed.
6. Select **Release**. Draw a vertical center stroke through the organ between the clip pairs. Move a separated piece outward at least 6 model mm. End and save the session.

With manual exchange off, selecting another right instrument switches directly. To reproduce the injury exercise, omit clipping, divide centrally, interrupt one coagulation hold and then complete both. Clean the lens, irrigate one site, suction both pools and move a piece after verification. In manual mode, withdraw before switching between the blade, coagulator, irrigation and suction. Lens cleaning does not require an exchange.

## What the model measures

- **Contact** uses 3D capsules for the shaft, wrist and working end against a stationary left instrument holding tissue. The moving blade, coagulator and suction tool are sampled at intervals of at most 0.4 model mm. Clip and irrigation clicks test the placement pose. The guard does not solve continuous mesh contact, free-space motion between clicks, camera collisions or force feedback.
- **Tissue response** adds a relaxing spring and nonlinear resistance to the voxel grid in the organ exercises. Probe an intact area and release to see recoil. The client computes deformation and cuts. SOFA retains fixed topology.
- **Peak stretch change** is the greatest absolute fractional change in a branch's length. **ΔG** is the greatest absolute fractional change in the simulated flow multiplier, displayed as a percentage. Each branch uses its resting length divided by stretched length, cubed and bounded between 0.45 and 1.6. Releasing traction restores a multiplier of one. Only open branches contribute to simulated loss. The multiplier does not modify Pulse's internal vascular model.

## Inspect and reproduce

Under **Practice history**, choose **Import report**. The two **-clips.json** files show the manual workflow. The **live-kidney.json** and **live-liver.json** files show connected assisted runs. The report records contact pairs and simulated times in `contacts3D` for up to 100 events. The CSV includes `exchanges`, `wrong_tool`, `tip_contacts`, `blade_stops` and `peak_conductance_change`. The last field stores a fraction. The legacy tip contact column includes shaft and wrist contacts for these exercises.

Run these checks from the extracted directory with Node.js and Python 3.

```sh
node tests/mechanics40.cjs
node tests/clips.cjs
python tests/verify_branch.py evidence
node tests/benchmark_clips.cjs
node tests/benchmark_contact.cjs
```

## Verification and Windows readiness

The Linux connected runs matched 30 kidney and 29 liver Pulse samples to their corresponding ticks across 278 worker frames. The manual exercises each recorded two exchanges, one rejected switch, one edge-to-jaw contact and zero simulated loss. Model checks cover three layer resolutions, recovery after probing, unequal flow during traction and restored conductance after release. The controlled two-branch test starts at 2.4 flow units at rest and gives 1.3519 at the same pressure under the prescribed pull. This is a synthetic model result.

The unsigned Windows package preflight verified 1,453 files. It rejected an unexpected file. Dashboard checks rejected missing withdrawal and contact controls. The Godot dashboard passed its Linux headless check. Native Windows 11 W01–W04, installer execution, signing and physical GPU testing remain open.

The two Node.js benchmarks exclude display and engine latency. **benchmark.csv** uses 40 trials after five warmups per combination of organ and depth resolution. **contact.csv** uses 200 trials after 20 warmups per 42 mm sweep. The clear path tests the entire stroke. The intersecting path exits at the first contact. Neither timing is a frame rate.

## Self-review

I used SOFA's separation of mechanical and visual state and Perfetto's timestamped traces as qualitative references. I rated the first pass **7/10**. Checking the contact total alone could accept an unrelated contact, and exchange counts alone could conceal the wrong insertion order. I added checks for the exact edge and jaw pair, the stop timestamp, the ordered insertions and the absence of cuts from the blocked sweep. The revised score is **8/10**. The sampled collision geometry and lack of native Windows hardware measurements limit the result.
