# Omega Virtual OT 0.4 | Live diagnostics

**Decision.** The live engineering path passed four short headless trials. W01–W04 remain open. The available computer runs Linux. Wine 10 exercised Windows x64 binaries. No native Windows 11 VM, signing certificate, graphics test or independent scientific approval was available.

## What ran

Godot 4.7.2 launches a Python adapter with a dedicated native C++ clock. Two persistent subprocesses run SOFA 26.06 and Pulse 4.4.1. Godot sends four normalized control axes. SOFA advances two mechanical points through twenty 1 ms steps. Pulse independently advances a synthetic state by one 20 ms step. The adapter checks actual times and sequences, commits both results to SQLite and then publishes a single frame. Tool motion has no physiological effect. This tests synchronization and input handling only.

The prototype uses inherited process pipes with bounded messages and one outstanding request. Windows uses a kill-on-close job for the adapter and its workers. The plan's named-pipe transport, GDExtension, authenticated launch, signed configuration and remote rejection tests remain future work. Use a trusted isolated lab tree. Do not deploy this prototype for patient care or assessment.

## Evidence in the source archive

Each directory under evidence/live contains a Godot log, a per-session SQLite journal and check.json. The reference files in evidence/probes and evidence/wine come from the earlier standalone 0.3 diagnostics on the corresponding platform. All runs used the same baseline digest. The comparison used the first standalone Pulse trace per platform.

| Directory | Host and launch | Committed frames | Worker pair p95 |
|---|---|---:|---:|
| linux | Linux | 100 | 35.55 ms |
| wine | Windows x64 under Wine | 100 | 30.03 ms |
| isolated | Wine in a network namespace, path with spaces | 100 | 32.56 ms |
| isolated-repeat | Same isolation with explicit Godot log | 100 | 25.51 ms |

Each run paused and resumed at 500 ms, reversed the probes at one second and ended at two seconds of virtual time. Both engine clocks matched at all 400 frames. Maximum coordinate error was 7.64 × 10⁻¹⁶ m or less. All five channels matched the corresponding standalone samples exactly. The verifier uses engineering limits of 1e-9 m and 1e-10 in each channel's native units. These limits carry no biomedical approval.

Worker timings exclude durable commit and UI rendering. Every p95 exceeded the 20 ms virtual step. No sustained real-time or input-latency claim follows from these results. Network isolation does not measure attempted traffic. The tests drove Godot programmatically. Manual keyboard controls, window focus, GPU rendering, extended sessions and Windows fault recovery still need testing.

The 19 Python tests included forced loss of the Linux Pulse child while paused. The journal remained incomplete with one frame. The coordinator C++ test passed. PowerShell and WiX XML parsed. The Windows embedded Python verifier also checked the isolated journal under Wine.

## Windows lab procedure

Follow [Windows.md](Windows.md) for acquisition, native builds, baseline creation, runtime staging and signing. Use the official Godot 4.7.2 stable win64 build. The tested archive SHA-256 was 731980f9608d61333e5baf54a2ef17210acc7a538446c0cb9969f002aca1e953. Verify the download against the publisher independently. The tested EXE digest is in evidence/live/kit-hashes.txt. Include the applicable notices in the stage.

For a portable lab run, adapt the following to the verified inputs. Use the data directory containing PulseConfiguration.json. Keep the baseline and build records external to the source delivery.

```powershell
python build/scripts/kit.py C:\OmegaCache C:\OmegaLive --launcher out/windows/Release/OmegaDiagnostics.exe --pulse-worker out/windows/Release/PulseWorker.exe --pulse-data C:\Lab\data --baseline C:\Lab\StandardMale.json --clock out/windows/Release/OmegaClock.dll --godot-exe C:\Lab\Godot_v4.7.2-stable_win64.exe
```

Verify the inventory against a separately trusted record before running Live.cmd. Move A using WASD and B with the arrow keys. Pause freezes virtual time. Resume continues from the same frame. End session closes the workers. Relaunch to start a fresh session. A fault requires a new session. Pauses are limited to five minutes. Preserve the session folder under %LOCALAPPDATA%\Omega\VirtualOT\live, including any SQLite sidecars and fault.txt.

For installed qualification use a clean disconnected Windows 11 x64 VM. Install the independently verified signed MSI and switch to a standard local account. From the trusted source directory run the following with the approved digest.

```powershell
.\build\scripts\Test-Installed.ps1 -Inventory C:\Lab\inventory.json -InventorySha256 $reviewedDigest
```

The script checks installed hashes, runs the standalone probes and two new live trials, checks Godot completion, validates each journal against the fresh standalone trace, checks for residual processes and rechecks installed hashes. Save both live folders and the diagnostics folder. Also complete the monitored network, uninstall and manual checks in Windows.md.

| Gate | Still required |
|---|---|
| W01 | Signed MSI installation, offline execution, monitored traffic, cleanup and rollback on native Windows |
| W02 | Native MSVC build and loaded DLL review including Godot and the clock, runtime rights and prerequisites |
| W03 | Native fixture and live control traces, approved scientific comparator and tolerances, resolution of known fixture warnings |
| W04 | Native baseline provenance, resources, timing, units, quality and repeated channel review with scientific approval |

## Linux reproduction

Build PulseWorker and OmegaClock into out/pulse with OMEGA_WITH_PULSE enabled. Set SOFA_ROOT, OMEGA_DATA and OMEGA_BASELINE to the reviewed SOFA installation, Pulse data directory and StandardMale.json. Use Python 3.12 with NumPy and expose the matching libpython, SOFA lib and plugins/SofaPython3/lib directories on LD_LIBRARY_PATH. Run from the source root.

```sh
export OMEGA_PYTHON="$(command -v python)"
OMEGA_TEST_LIVE=1 python -m unittest discover -s tests
godot --headless --path apps/godot live.tscn -- --live-check
python -I build/scripts/verify_live.py "out/live/$SESSION/live.sqlite" evidence/probes/pulse1.csv "$OMEGA_BASELINE"
```

Set SESSION to the ID printed by LIVE PASS. For interactive use omit --headless and the final two arguments. Verification requires the identical synthetic baseline. The source archive omits third-party runtimes, state files, compiled builds and installers pending redistribution review.
