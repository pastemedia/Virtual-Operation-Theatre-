# Omega Virtual OT 0.5 | Bimanual practice pad

**Engineering preview. All four Windows gates remain open.** Linux and Wine 10 were available. The native Windows 11 lab, publisher certificate, approved scientific limits and independent review were unavailable.

## Using the phantom

Run Live.cmd from a prepared 0.5 kit. Move the mint tip A with WASD and the amber tip B with the arrow keys. Align both with the highlighted pair of rings. Hold both centres within 5 mm of their respective targets for ten consecutive 20 ms frames. Leaving either ring resets the hold. The arc shows progress. A filled pair marks completion. Work from top to bottom, then end the session. Launch again to repeat.

![Rendered practice pad](../evidence/phantom.png)

The pad represents a synthetic practice surface with a central seam. SOFA simulates the two point positions. The shafts, seam and pad are visual guides. There is no tissue deformation, cutting, suturing physics, force feedback, skill grade or physiological response to tool movements. Pulse supplies independent synthetic observations. The exercise is an experimental C0 coordination test. It has no clinical or training validation.

Each frame records both positions, input axes, five channels, clocks and alignment state in a single SQLite transaction before publication. Pause suspends the virtual clock. An interrupted attempt stays incomplete. Live protocol 2 requires a matching adapter and Godot scene. Package these together.

## Benchmarks

The performance reference is the plan's proposed p95 control acknowledgement below 100 ms. Godot measures command dispatch through receipt of a committed frame. It excludes physical input, scanout and startup. The performance comparison alternated three Linux runs of each worker with the same 0.5 client, 100-frame input path and baseline. The control uses the previous unoptimized Pulse build. The optimized builds compile SECircuitCalculator.cpp, SESubstanceTransport.cpp and Saturation.cpp with -O2 and -ffp-contract=off. The Windows cross-build recipe sets those options. The Linux experiment rebuilt the same three translation units in the static Pulse library. The other lab translation units retained -O0. The native MSVC Release configuration requires separate benchmarking.

| Run | Trials | Reply p50 | Reply p95 | Reply p99 | Wall time for 2 s virtual |
|---|---:|---:|---:|---:|---:|
| Linux control | 3 | 34 ms | 48 ms | 85 ms | 3.636 s |
| Linux optimized | 3 | 14 ms | 21 ms | 38 ms | 2.213 s |
| Windows portable under Wine | 3 | 20 ms | 41 ms | 49 ms | 2.560 s |
| Windows installed under Wine | 1 | 14 ms | 27 ms | 28 ms | 2.166 s |
| Linux software rendering | 1 | 35 ms | 75 ms | 112 ms | 4.309 s |

Each multi-trial figure is the median of the three corresponding run statistics. The Linux p95 fell 56%. The optimized Linux p95 values were 90, 21 and 21 ms. The first trial reached 198 ms at p99. The short tests did not establish sustained real-time performance. Only the rendered trial exercised graphics. Physical keyboard and native GPU testing remain open.

All 11 scripted trials reached three pairs, paused and resumed at 500 ms and ended at 2 seconds. The independent verifier checked 1,100 frames including target entry, hold resets between pairs, controls, time, trajectory and channels. All five measurements matched each platform's standalone trace exactly. Linux and Wine produced identical fixture coordinates. The maximum cross-platform Pulse difference was 1.43e-14 or less in the respective channel units. See evidence/timing.json, comparison.json, installed-comparison.json, live and tests.txt. Source builds also reported Eigen maybe-uninitialized warnings and a CMake protobuf tool version warning. Review these before native release.

## Qualification record

| Gate | Evidence gathered | Open requirements |
|---|---|---|
| W01 | Unsigned wixl rehearsal in a fresh network-isolated Wine prefix. All 1,434 files matched before and after both probes and the phantom. Uninstall removed application files and preserved user evidence. | Signed WiX MSI on clean Windows 11 x64, standard account, monitored traffic, manual controls, process cleanup and rollback |
| W02 | Private inventory checked 1,343 mechanics files, 36 loaded SOFA binaries and five Pulse modules including the worker. | MSVC build, native module-load trace including Godot and clock, prerequisites and rights review |
| W03 | Three 200-step fixtures repeated. Maximum position error against the engineering reference was 4.17e-16 m or less. | Independent comparator and preapproved tolerances, native traces, review of solver and build warnings |
| W04 | Synthetic zero-time baseline, 100 steps at 20 ms, five channels, exact repeat on the same platform. | Native baseline provenance, quality and resource review, approved criteria and model-owner sign-off |

Wine reported a missing optional 32-bit rundll32 during initialization. The 64-bit checks ran successfully. Disabled networking cannot rule out attempted traffic. The rehearsal package is distinct from the signed production recipe.

## Native lab run

Follow [Windows.md](Windows.md) for acquisition, build and staging. Use the 0.5 source tree. The portable kit command in [the prior runbook](Compatibility-04.md) still applies. The source download omits engines, baseline, unsigned MSI and compiled binaries pending redistribution review. Use externally approved hashes, certificate thumbprint and inventory. Never derive expected values from the untrusted files being checked.

Run the preflight before installation. Preserve its output. On the disconnected Windows 11 x64 VM install the approved MSI with verbose logging as administrator, then run the second command from a standard account with the same independently pinned values.

```powershell
$package = @{
    Msi = 'C:\Lab\OmegaDiagnostics.msi'
    MsiSha256 = $approvedMsiDigest
    Certificate = $approvedSignerThumbprint
}
.\build\scripts\Test-Package.ps1 @package
.\build\scripts\Test-Installed.ps1 @package -Inventory C:\Lab\inventory.json -InventorySha256 $approvedInventoryDigest
```

The scripts check the installer signature, signer, hash, installed inventory, probes, two phantom sessions, baseline identity, journal completion, latency and residual processes. They record OS, processor, RAM and display driver information. PowerShell syntax and digest rejection were tested on Linux. Authenticity verification and native execution are pending. If offline trust validation fails, resolve the certificate chain on the approved lab image before proceeding.

Repeat manual controls, simultaneous entry, exit during hold, pause, loss of focus, worker loss and uninstall. Capture module loads, startup and memory during extended operation. Repeat separately on the monitored VM and review network events. Preserve logs and data before restoring snapshots. Keep each gate open until its reviewer signs off.

## Rechecking a run

With the same externally staged baseline, replace SESSION with the journal folder name. Use evidence/wine for portable Windows trials and evidence/installed for the installed trial.

```sh
python -I build/scripts/verify_live.py evidence/live/linux-2/SESSION/live.sqlite evidence/probes/pulse1.csv "$OMEGA_BASELINE"
python build/scripts/compare_runs.py evidence/probes evidence/wine
```

## Self-review

My engineering-readiness rating increased from **5/10 to 7/10**. The rubric gives two points each for reproducible traces, interactive task feedback, measured responsiveness, native qualification and fault handling. The starting assessment was 2, 0, 1, 0, 2. The current assessment is 2, 2, 1, 0, 2. I used SOFA's numerical example workflow, Godot's interactive rendering and timing practices, and Microsoft Windows Installer lifecycle checks as qualitative references. This is a self-assessment, with no independent certification or head-to-head product comparison. The main remaining gaps are native evidence, latency tails and manual interaction testing.
