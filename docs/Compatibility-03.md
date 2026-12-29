# Omega Virtual OT 0.3 | Windows Pulse compatibility report

**Decision: retain the Windows x64 candidate for native qualification. W01–W04 remain open.** The lab exercised real Windows binaries under Wine 10.0 on Linux. No native Windows 11 VM, approved code-signing certificate or independent scientific sign-off was available.

## Results

| Gate | Evidence from this build | Required to close |
|---|---|---|
| W01 | Installed a 1,425-file unsigned x64 lab MSI inside a fresh, disconnected Wine prefix. Two launches completed. All file hashes matched before and after. Uninstall removed the application files and preserved user reports. | Signed WiX package, clean Windows 11 VM, standard account, offline and monitored tests, process cleanup and review |
| W02 | Verified 1,343 private mechanics files, 36 loaded SOFA binaries and 73 Pulse runtime files. The worker listed itself and four system libraries. | Inspect native MSVC and Windows DLLs, runtime prerequisites, build and rights inventory |
| W03 | Each pass recorded 200 steps per fixture. Maximum position error against the decimal model was 4.17 × 10⁻¹⁶ m or less. Linux and Windows fixture coordinates and events agreed exactly. | Approved comparator, tolerances and Windows traces. Resolve the separately recorded upstream scene warnings. |
| W04 | Pulse 4.4.1 loaded a synthetic StandardMale state and advanced 100 native 20 ms steps per pass. Both installed sessions returned identical readings, timestamps and quality. | Windows-native baseline and resource review, repeated measurements, approved scientific limits and reviewer sign-off |

Each launch ran each worker twice. The measurements come from independent diagnostics with no causal coupling. The 0.2-second mechanics fixtures and 2-second Pulse run do not demonstrate live synchronization. The 1e-12 m engineering regression limit has no clinical meaning.

## Pulse comparison

The same baseline hash was used on Linux and under Wine. All 100 timestamps matched. Maximum absolute differences were as follows.

| Channel | Unit | Difference |
|---|---|---:|
| Heart rate | per minute | 1.4211 × 10⁻¹⁴ |
| Respiratory rate | per minute | 0 |
| Systolic pressure | mmHg | 0 |
| Diastolic pressure | mmHg | 0 |
| Oxygen saturation | fraction | 1.2990 × 10⁻¹⁴ |

These are numerical observations from one synthetic state. They do not establish accuracy across scenarios or provide biomedical validation. The state was generated on Linux and carries the upstream version string 4.4.1- without a revision suffix. The state hash, selected engine revision and worker hash are recorded separately.

## Installation and network checks

The rehearsal used a separate lab product built with wixl 0.106. Its MSI SHA-256 was 9f0af8fe00d788ef26b4d1f6d980db6f7be6b80a45ff9c68efd2f8e11c4c9476. The production WiX recipe was syntax-checked only. The MSI and third-party runtimes remain internal pending review. Wine initialization reported a missing optional 32-bit rundll32.exe. The 64-bit installer and both x64 engines completed.

The disconnected run used a Linux network namespace with only the loopback interface. Its byte counters were zero before installation and after uninstall. A separate monitored run used the same staged binaries in a network-enabled Wine prefix. Socket tracing initially recorded loopback port 631 attempts from Python during system discovery. Replacing the Windows platform query with direct OS version and interpreter architecture checks removed those calls in the repeated trace. The original module snapshot also failed with tracing enabled. The revised worker enumerates its own loaded modules and passed the monitored run.

The final trace contained IPv4 socket activity from wineboot.exe and winedevice.exe, including two UDP port-zero connect calls to private addresses. It recorded no IPv4 or IPv6 socket calls from the Omega launcher, Python or Pulse. This is limited process-tree evidence. It cannot exclude indirect activity through system services or prove the network behavior of a native Windows installation.

## Evidence map

- evidence/wine and evidence/repeat contain the two final installed offline sessions.
- evidence/monitored and evidence/probes contain the monitored Windows-binary session and Linux comparison.
- evidence/install contains MSI logs, runtime inventories, hashes and a filtered network trace with private addresses redacted.
- evidence/linux-comparison.json, repeat-comparison.json and monitored-comparison.json contain the measured differences.
- evidence/port preserves the earlier independent research scene probe. That scene is excluded from the MSI.

For a read-only playback, open apps/godot with Godot 4.7.2, run it and select evidence/wine/report.json. Use the Windows runbook for the remaining acceptance work.
