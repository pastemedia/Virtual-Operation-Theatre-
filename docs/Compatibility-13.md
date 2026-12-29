# Omega Virtual OT 1.3 | Skills curriculum

## Start here

Open **evidence/dashboard.html** in a desktop WebGL browser and use a mouse or trackpad. This HTML contains the code for all exercises. The sample kidney OBJ is a separate optional file. The new volume and closure exercises run locally, including when the dashboard is served by the optional live anatomy host.

| Stage | Exercise | Recorded objective |
|---|---|---|
| 01 | Liver | Release the nine straight links and let go of the tab |
| 02 | Cut & separate | Divide the volume, select a major piece and move it outward |
| 03 | Kidney | Release the nine curved links and let go of the tab |
| 04 | Suture & loop | Place four paired stitches and complete two alternating loops |

The order is suggested. Every exercise remains available. End & save creates a completed or partial record. The progress display counts distinct completed stages among the last 20 retained browser runs. It can change as older runs expire. Browser storage depends on the origin and local file policy. Export JSON for individual runs and CSV for the current course history.

## Cut & separate

Drag the blade along the dashed guide from beyond one edge to beyond the other. The default synthetic pad is ten model mm thick. The default five mm setting leaves the base connected. Repeat at ten mm or more to divide the pad. Depth is measured from each column's original top. Dragging over the same place twice at the same setting does not deepen it.

After each stroke the program counts solid regions connected through shared faces. Edges and corners alone do not connect two regions. At least two parts must each retain 10% of the initial volume. Forceps then become active. Drag a substantial part away from its neighbour by at least six model mm and release. Movement is constrained to the line between the two part centres. Finish the run to review tool paths and the material removed. If very little material remains, end the partial trial and start another.

The cutting engine operates on a 72 × 44 × 16 lattice with one cubic model mm per voxel. It removes occupied cells along a swept vertical path and rebuilds exposed boundary faces. Piece movement is a rigid visual translation after the connectivity check. The display uses a fixed oblique projection, so select pieces away from a sloping edge. The tool uses top-plane coordinates. This local model does not simulate elastic fracture, deformation under forceps, collision between detached parts or SOFA remeshing.

## Import a surface

Before the first cut, choose **Import OBJ** and open **evidence/kidney.obj**. Try a vertical cut through its centre at depth 16. This procedural renal shape contains no patient data. The sample is reproducible with **build/scripts/synthetic_mesh.py**.

Use a single closed synthetic triangular surface with positive one-based indices that refer to vertices already declared. Limits are 2,000,000 bytes, 20,000 vertices, 30,000 triangles and three million projected cell checks. Each undirected edge must appear twice. The program pairs vertical ray crossings and checks that voxelization yields a single connected component with at least 100 cells. Failed imports leave the active pad intact. These checks cannot identify every self-intersection. External materials and textures are ignored.

The mesh fits inside 64 × 38 × 16 model units with a uniform scale. The shortest dimension should face Z. Thin features may disappear and sloped boundaries show visible steps. Dimensions in the report describe the fitted grid. The exported record includes the fitted volume, tool paths and actions. It omits the original mesh and filename. Keep your OBJ separately.

## Suture & loop

Use the needle driver to click the amber upper and lower marks in sequence. The pad edges draw together after each pair. Misses are counted. The mean offset covers accepted placements only.

Start the loop at the right amber mark. Hold the pointer down and move around the ring following the arrow. When the mint target appears, keep holding and pull right to that target. Release, then start again in the opposite direction. Leaving the ring or releasing too early resets the current gesture. A reverse sample counts a backwards angular step greater than 0.15 radians and depends on input sampling.

The drill measures target placement and winding direction. It uses scripted closure geometry and a gesture recognizer. It does not model needle penetration forces, thread friction, knot strength or surgical proficiency. No timing, tolerance or measurement in this package is a clinical standard.

## Instructor review

The review panel shows completion counts, median simulated time and mean combined tip travel for completed runs of each exercise. It pools local and live runs for a given exercise. Check the runtime column in the CSV before comparing records. The CSV contains completed, partial and interrupted runs with unused fields left blank. It excludes reports imported for read-only inspection. Simulated time can lag wall time. Fast pointer moves can be undersampled. Replay shows sampled instrument paths and events, with red marks for the recorded blade trace. It is not a reconstruction of each 3D frame. The browser history is independent of the Godot journals.

## Build and verify

The source archive supplies all trusted scene inputs in evidence. Use Python 3, Node.js and Playwright with Chromium. From the extracted root, run the following commands.

```sh
mkdir -p out/results13
python apps/dashboard/build.py evidence out/results13/dashboard.html
python build/scripts/synthetic_mesh.py out/results13/kidney.obj
node tests/skills.cjs
python tests/skills_browser.py
python tests/anatomy_browser.py
python tests/dashboard_browser.py out/results13/dashboard.html /usr/bin/chromium out/results13/legacy.png
```

The optional engine setup is described in [the live anatomy guide](Compatibility-12.md). The live host now looks for evidence/dashboard.html or out/results13/dashboard.html. Run tests/bridge_browser.py with configured engine dependencies. The v1.3 Godot launcher uses **Skills · Browser** for the offline dashboard. Use **Anatomy.cmd** in a staged runtime to start the live host.

The browser tests use an intercepted local test origin for standalone pages and a real loopback server for engine testing. The archive excludes vendor runtimes, executable installers and baseline data. Test logs and sample exports are under evidence.

## Self-review

My design assessment rose from **5.5/10 to 8/10** for the new curriculum. I used 3D Slicer's separation of surface and voxel representations, ParaView's component inspection and the Fundamentals of Laparoscopic Surgery distinction between task completion and errors as design references. This was a subjective review, with no clinical or proficiency validation.

On a two-point scale, import and geometry rose from 1 to 1.5, instrument feedback from 1 to 1.5, curriculum and reports from 1 to 2, test coverage from 1.5 to 2 and deployment readiness stayed at 1. I corrected the loop direction cue, smoothed the imported surface shading, added a synthetic mesh and kept irrelevant CSV measurements blank. Browser tests covered rejected input, the kidney import, two depth settings, separation, four stitch pairs, two opposite gestures, replay and the CSV contents.

The kidney example occupied 17,097 voxels after fitting. The two-pass test removed 658 and displaced a piece by eight model mm. The closure test deliberately missed once. These are scripted test fixtures. They do not establish the difficulty or effectiveness of the exercises.

## Windows evidence and remaining checks

A fresh, network-isolated Wine prefix installed the unsigned lab MSI. Wine reported a missing 32-bit rundll32 at startup. The 64-bit runtime proceeded through all 1,452 hash checks, both engine probes, the live Godot trial, dashboard, liver and renal worker trials, session export and removal. The uninstall test confirmed that installed files were removed and user evidence retained its hashes. See wine.txt, staging.txt and msi.txt.

Godot reported p95 response times of 104 ms for the installed run and 61 ms on a separate staged-kit repeat under Wine. The first missed the 100 ms engineering target. Both completed 100 windows with pause and resume. The worker-only p95 in sessions.csv covers a shorter interval. These are short compatibility measurements on Linux. They cannot establish sustained performance or native Windows behaviour. See repeat.txt.

Native Windows 11 qualification, W01–W04 closure, signed distribution and clinical validation remain open. The browser integration used Linux Chromium. The Wine tests exercised Windows executables without running a Windows browser.
