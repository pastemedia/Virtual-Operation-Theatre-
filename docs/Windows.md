# Windows 11 x64 qualification runbook

Keep the connected acquisition machine, offline builder, clean VM and monitored VM separate. Use synthetic fixtures only. The scripts are candidates awaiting native execution. A failure, skipped test or missing approval leaves the corresponding gate open.

## Standalone mechanics kit for W02 and W03

On a trusted connected staging computer with Python 3.12, run the first command to acquire the locked Windows packages. The second command also works on a disconnected builder with the transferred cache. Use fresh folder names and short paths.

```powershell
python build/scripts/cache.py C:\OmegaCache --mechanics-only --acquire
python build/scripts/kit.py C:\OmegaCache C:\OmegaKit
```

The builder checks archive digests, rejects unapproved paths and verifies the x64 PE machine type. It extracts the private CPython 3.12.10 runtime, the NumPy 1.26.4 wheel and a reduced SOFA 26.06 tree. It checks the resulting 1,345 files against the locked inventory hash. Runtime DLL resolution still needs qualification on a Windows machine with the appropriate Microsoft runtime. The standalone kit does not include the official VC redistributable.

For the optional launcher, build with cmake --preset win64-release-offline followed by cmake --build --preset win64-release. Supply --launcher out/windows/Release/OmegaDiagnostics.exe to kit.py. The launcher creates a supervised Windows job. Use OmegaDiagnostics.exe --mechanics-only with this kit. Default invocation requests both engines and requires the additional Pulse payload.

Keep the kit inventory digest in an independent build record. Before executing, verify the kit against the trusted record, including the scripts and launcher. Transfer the complete kit to a clean Windows 11 x64 lab machine, disable networking and use a standard account. From the kit root run:

```powershell
.\build\scripts\Test-Mechanics.ps1 -Runtime .\workers\mechanics -Output "$env:LOCALAPPDATA\Omega\Test01"
```

The script checks installed files before starting the private interpreter. On a new run, select a fresh output directory. Open report.json with the Godot project from the source bundle. The kit is an internal test artifact. No production signatures or rights approval are implied.

## 1. Prepare the full builder

Use Python 3.12 x64 to acquire the three research archives on connected staging. Transfer them with the independently reviewed lock. Verify on the disconnected builder.

```powershell
python build/scripts/cache.py C:\OmegaCache --acquire
python build/scripts/cache.py C:\OmegaCache
```

The cache must contain exactly the five archives. The lock covers SOFA, sofa_env, Pulse, Windows CPython and NumPy. The candidate source revisions are recorded separately. The exact bundled SofaPython3 commit has not been established from the binary. Do not assume this cache includes the toolchain, all optional scene wheels, Microsoft runtime libraries, Pulse data files or complete legal notices.

For the full runtime use python build/scripts/mechanics.py C:\OmegaCache C:\Lab\runtime\workers\mechanics to build the required private tree. Retain runtime.json unchanged. The separate research scene needs its own environment with Numba and llvmlite. Inspect dependency paths on the target. Reject mixed ABIs, user-site dependencies, missing transitive DLLs and unapproved plugins. Use a private interpreter that supports isolated mode and importing the approved binding directory.

## 2. Build native programs

Provision matching x64 MSVC Release Eigen, protobuf 21.12 and protoc locally. Retain the matching protobuf source root. Build Pulse 4.4.1 with its superbuild disabled. Source and dependency paths below are examples.

```powershell
.\build\scripts\Build-Pulse.ps1 -Source C:\Lab\Pulse -DependencyPrefix C:\Lab\deps -ProtobufSource C:\Lab\protobuf -Output C:\Lab\pulse-build
$env:CMAKE_PREFIX_PATH = 'C:\Lab\deps'
.\build\scripts\Build-Native.ps1 -PulseDir C:\Lab\pulse-build
```

The Pulse build deliberately excludes data generation. Provision matching reviewed synthetic data from the upstream authoring workflow. In a writable lab copy of the Pulse data directory use PulseWorker.exe --author C:\Lab\StandardMale.json to generate a new synthetic baseline if needed. Check the log for errors, record provenance, obtain approval and store it under states. Never generate a state during end-user installation. The worker uses its data directory as the working directory and writes logs beside its output file.

Run Test-Compatibility.ps1 with -Python, -SofaRoot, -PulseWorker, -PulseData, -Baseline and a fresh -Output folder. Review the two inventories, worker logs and hardware metadata. A pre-install developer run cannot close W01.

### Select a W03 reference

The default comparison uses the bundled engineering fixture at 1e-12 m. For a qualification run supply all four additional arguments to `Test-Compatibility.ps1` from the approved comparison record.

| Argument | Required value |
|---|---|
| `-Reference` | Independent SOFA trace JSON in the same fixture format |
| `-ExpectedHash` | SHA-256 recorded before execution |
| `-Reviewer` | Reviewer identifier from the approval record |
| `-Tolerance` | Preapproved finite nonnegative tolerance in metres, for example in scientific notation |

`Resolve-Comparator.ps1` rejects incomplete metadata, the bundled digest supplied as external, invalid tolerance and a digest mismatch. The runner records the selection in `windows.json` and checks the hash reported by the probe. A matching digest establishes file identity only. Verify provenance, reviewer approval and the selected tolerance separately. Keep both scripts together in the source checkout. The PowerShell tests in `tests/comparator.ps1` cover metadata handling with fixtures.

## 3. Stage both workers and sign the diagnostic package

Use the same built PulseWorker.exe for inventory generation and native installation. The physiology builder accepts a directory of matching Pulse JSON resources and the lab-authorized synthetic zero-second state. It selects the config, ecg, substances, environments and nutrition folders plus PulseConfiguration.json. The runtime snapshot must include a version 4.4.1 state for StandardMale. The validator accepts a version suffix and records the actual state hash. The state name and version checks alone cannot establish provenance.

```powershell
python build/scripts/physiology.py out/windows/Release/PulseWorker.exe C:\Lab\PulseData C:\Lab\StandardMale.json C:\Lab\runtime\workers\physiology
```

For an internal dual-engine rehearsal without an installer, assemble a fresh portable folder directly from the cache and the reviewed resources.

```powershell
python build/scripts/kit.py C:\OmegaCache C:\Lab\DualKit --launcher out/windows/Release/OmegaDiagnostics.exe --pulse-worker out/windows/Release/PulseWorker.exe --pulse-data C:\Lab\PulseData --baseline C:\Lab\StandardMale.json
```

Verify the printed kit digest against an independent build record and verify each file listed in SHA256SUMS before execution. Run OmegaDiagnostics.exe with no arguments for both workers. This does not qualify MSI installation. The current Windows Pulse check expects a self-contained engine with system DLLs, so use static Pulse and protobuf and a provisioned Microsoft runtime. A DLL outside the Windows tree other than the worker itself fails the check. Any extra DLLs require separate qualification and an explicit change to this policy.

For MSI staging, retain both runtime.json files. Verify the signed installer and independently approved inventory before execution. Runtime inventories are integrity checks anchored by external package review, not publisher signatures.


Prepare an input tree at C:\Lab\runtime containing only approved runtime dependencies.

```text
workers/mechanics/python/python.exe  plus private libraries
workers/mechanics/sofa/              extracted distribution
workers/physiology/                  PulseWorker.exe and runtime.json
workers/physiology/data/             Pulse resources and states/StandardMale.json
licences/                            reviewed rights and notices
```

Include approved app-local Microsoft runtime files if needed. There is no online prerequisite installer. Use a new stage and a separate inventory path. Independently review the sorted path and SHA-256 inventory before signing. Record its authenticated digest in the external build record. Use WiX 5+ and Windows SDK signtool with an authorized code-signing certificate on a controlled signing host.

```powershell
.\build\scripts\Stage-Runtime.ps1 -GodotExe C:\Lab\Godot_v4.7.2-stable_win64.exe -Runtime C:\Lab\runtime -Stage C:\Lab\stage -Inventory C:\Lab\inventory.json
.\build\scripts\Build-Installer.ps1 -Stage C:\Lab\stage -Inventory C:\Lab\inventory.json -InventorySha256 $reviewedDigest -Certificate $thumbprint -Output C:\Lab\OmegaDiagnostics.msi
```

The installer script verifies each staged file and signs the MSI. The thumbprint selects a local certificate. Offline revocation freshness, trusted timestamping, in-app verification and production code signing are unresolved. Do not distribute this candidate.

## 4. Record acceptance

- **W01-A** Restore a clean Windows 11 x64 VM, disable networking, verify MSI publisher and digest, install elevated with verbose MSI logging, then switch to a standard local account. Use Test-Package.ps1 before installation and Test-Installed.ps1 after installation with the pinned inputs in [the 0.5 runbook](Compatibility-05.md). Keep the output under LocalAppData/Omega/VirtualOT/diagnostics. Check no installed files changed, no worker remains and uninstall is clean. Repeat on a monitored connected VM and inspect attempted DNS, HTTP and other outbound activity for the process tree. Retain the full logs. Disabled networking alone cannot establish absence of attempts.
- **W02** Review loaded Python modules, DLLs, plugin logs and actual paths. Capture independent module-load records for both workers and compare with the approved inventory. Reject any unexpected module or mismatched CRT. The Python inventory covers the mechanics process only.
- **W03** Acquire an independent reference from the approved comparator. Freeze configuration, reference hash, fixture versions, tolerance and reviewer before the run. Pass --reference and --tolerance-m to diagnose.py. Inspect upstream scene warnings separately. Repeated local runs alone cannot close this gate.
- **W04** Check baseline and data hashes, elapsed and absolute time, step count, units, finite values and repeatability. Obtain model-owner approval. Capture cold-start and repeat timings on the intended hardware.

Preserve evidence with build identity, UTC, machine description, reviewer and pass/fail rationale. W01-B requires the future interactive client. The diagnostic MSI is insufficient for W01-B.
