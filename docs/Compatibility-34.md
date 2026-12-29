# Omega Virtual OT 3.4 | Perfused volume lab

Open **Omega-Virtual-OT-3.4.html** in a desktop browser with WebGL. The ZIP includes the same page under **evidence/dashboard.html**. If local file restrictions interfere, run the command below in the extracted project and open [the dashboard](http://127.0.0.1:8190/dashboard.html).

```sh
python -m http.server 8190 --bind 127.0.0.1 --directory evidence
```

## Run the exercise

In **Scenario settings** select **Volume lab · perfused pad and traction**. Leave balanced separation and the complication drill off for a first run. Choose **Cut & separate**. The pad has two red tracks. The upper track is 4 model mm deep and the lower one is 8 model mm deep.

1. Select **Traction** and drag an intact area left of center. The grasper holds the pad when you release the pointer. Travel is limited to 6 mm. Select **Release** to relax the tissue.
2. Set a 2 mm blade depth and drag a curved path. Scroll down while holding the blade to deepen the next segment, or scroll up for a shallower cut. Scrolling outside a stroke controls zoom. A repeated shallow pass stays at the same depth relative to the original surface.
3. To exercise both channels, set 10 mm and cut from outside the upper edge through both tracks to beyond the lower edge. Finish the stroke. Each exposed supply contributes to the synthetic loss index. The pad relaxes when it separates or when the grip site is removed.
4. Select **Seal** and click each amber ring. Check that flow returns to zero. The forceps unlock once there are two major pieces and no open channels. Drag one piece outward by at least 6 mm, then end and save.

The three practice goals cover at least 1 mm of traction, two sealed channels without a missed seal and completed separation with flow stopped. A missed seal remains in the report after a successful retry.

## Review and evidence

Use **Import report** under **Practice history** to load **evidence/perfused.json**. The example includes a deliberate miss. Step through the channel events with **Next** and **Previous**. The sampled top view shows the tool paths, active channel count, flow and cumulative loss. A single stroke can open both tracks at the same timestamp. The instructor CSV includes vessel_hits, vessel_seals, loss_index, traction_mm and seal_misses.

The pad uses a local voxel model with a 1 mm in-plane grid and 1 or 0.5 mm depth increments. The blade follows a freehand path from the top surface. The grasper applies a bounded local displacement, and the cutting path is mapped back into material coordinates. Each channel has one simulated supply. A seal closes that entire supply. The index has no physical blood-volume calibration. Imported OBJ surfaces and the tensile fracture exercise use the standard volume lab. This pad runs independently of SOFA and Pulse. It does not perform arbitrary 3D FEM remeshing. All exercises are synthetic and have no clinical or credentialing validation.

## Verification

Run the model tests from the extracted project. For browser tests, copy the evidence directory contents to out/results34 and install Playwright with Chromium at /usr/bin/chromium. Use a fresh copy to preserve the original evidence.

```sh
node tests/perfusion.cjs
python tests/perfusion_browser.py
python tests/fracture_browser.py
python tests/progress_browser.py
```

The Windows installer test now reads 60 animated Godot frame intervals after five warm-up frames. It reports the median, nearest-rank 95th percentile and maximum in workstation.json. The Linux software OpenGL cube probe recorded 11.87 ms median, 21.81 ms at the 95th percentile and 24.10 ms maximum. This small rendering exercise cannot establish full simulator throughput. The unsigned staging preflight checked 1,453 files. Native Windows 11 installation, graphics hardware, signing and W01–W04 still need evidence.

## Self-review

I used SOFA's separation of mechanics and rendering and Perfetto's synchronization of events with measurements as qualitative benchmarks. My initial engineering-readiness rating was **7/10**. A single pass across both channels produced only one opening event. The revised replay identifies each channel by depth and pairs the event timeline with flow and loss. Reusing tools and markers during flow updates avoids rebuilding unchanged geometry. I rate the revision **8/10** given the remaining native hardware and model limitations.
