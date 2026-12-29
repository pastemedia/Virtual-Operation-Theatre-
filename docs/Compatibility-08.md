# Omega Virtual OT 0.8 | Depth and transfer lab

## Start

Open evidence/depth.html in a WebGL-enabled desktop browser with a mouse and keyboard. The single file embeds Three.js 0.160.0 under its MIT licence and requires no network resources. For the desktop scene use Godot 4.7.2 with the command below. The assembled Windows lab kit includes Depth.cmd. Live.cmd still launches the previous planar SOFA and Pulse exercise.

```sh
godot --path apps/godot scope.tscn
```

The 3D mode is a synthetic tabletop laparoscopic trainer. Both implementations use a local volumetric spring lattice. The 3D scene has no live physiology, SOFA backend, procedural anatomy, scoring or clinical validation.

## Transfer

The two tips start above their matching beads. Move one hand at a time to avoid keyboard rollover.

| Action | Mint A | Amber B |
|---|---|---|
| Planar motion | WASD | Arrow keys |
| Raise / lower | Q / Z | U / J |
| Hold to grasp | E | Enter |

1. Lower to approximately 3 mm, then hold the grip key. The tip must be within 5 mm of the bead centre.
2. Keep holding and lift to about 16 mm. Cross the raised bridge with S or Down. The bridge blocks held beads below 13 mm.
3. Align with the matching ring and release. A bead settles under simulated gravity. The target tolerance is 6 mm. Repeat on the other side.
4. Press C to see a section through the lattice row closest to A. Press Z away from the bridge to indent the surface, then Q to watch recovery. The unloaded top is at 0 mm. Interior shift reports the greatest vertical displacement on the two inner layers.

Drag to steer the perspective camera, Shift-drag to pan and scroll to move closer. Double-click to centre. Space pauses, R resets in Godot and the browser has a Reset button. Motion uses fixed tray axes even when the camera rotates. The scope is an orbit camera with constrained angles and distance. It does not model lens distortion, a physical trocar or a calibrated endoscope.

## Mechanics and validation

The 128 × 80 × 24 mm block has 17 × 11 × 4 nodes on an 8 mm grid. A fixed base supports 561 movable nodes. The 6,555 links include structural, face-diagonal and body-diagonal springs. Equal and opposite spring accelerations, damping and one-sided surface contact advance in fixed 1/240 s simulation steps. The tip loads nearby top nodes with a parabolic contact profile. The surface mesh and section use the resulting positions. The fixed numerical step does not guarantee real-time execution on the user's computer.

The model is an engineering approximation. It lacks incompressibility constraints, a calibrated material law, shaft collisions, bead-to-bead friction and force feedback. Beads attach kinematically to matching tips. Surface height uses interpolation on the original horizontal grid. The tests cover specified inputs only.

| Test | Result |
|---|---|
| Node.js exercise | Rejected pickup at 12 mm, blocked low crossing, cleared after lift, placed both beads |
| Fixed pressure at (−32, −6, 16) mm for 480 ticks | Browser model, Linux Godot and Windows Godot under Wine agreed to within 0.001 mm on 5.552 mm peak indentation and 2.262 mm interior shift |
| Release for 960 ticks | Both displacements below 0.01 mm |
| Chromium using software WebGL | Orbit, pan, zoom, centre, cutaway, keyboard depth, pause, reset and scripted two-bead transfer passed |
| Linux Godot | Rendered scene inspected, keyboard cutaway and numerical test passed |
| Existing diagnostics | 28 Python tests, C++ coordinator test and live 2D engine smoke test passed |

The browser test supplied the file contents to Chromium in memory. The installed application, native Windows 11 graphics performance and input devices remain unqualified. Wine ran the Windows x64 headless depth check in an isolated network namespace. W01–W04 remain open. Follow [Windows.md](Windows.md) for the private runtime, package review, signing and native lab procedure. The archive excludes native binaries and engine payloads.

## Reproduce

Run from the extracted project root. The browser test requires Playwright and Chromium. Supply the local executable path as the second argument. To rebuild the HTML, unpack the npm distribution of three@0.160.0 and supply its package directory. The builder checks the renderer digest.

```sh
node tests/scope.cjs
godot --headless --path apps/godot scope.tscn -- --depth-check
python tests/scope_browser.py evidence/depth.html /usr/bin/chromium angle.png
python apps/scope/build.py out/three/package depth.html
```

## Self-review

I used the depth and transfer skills illustrated by laparoscopic box trainers, numerical recovery checks and the project's offline deployment requirements as qualitative benchmarks. My assessment for this specific 3D brief rose from 3/10 for the previous planar mode to 8/10 for this preview. The five criteria, each worth two points, were perspective and camera control (0 to 2), independent movement in depth (0 to 2), internal deformation (0 to 1.5), interaction feedback (1.5 to 1.5) and reproducibility (1.5 to 1). The lower reproducibility rating reflects the lack of a saved 3D session journal. This scale differs from the 0.7 readiness assessment. It is subjective and confers no clinical qualification.
