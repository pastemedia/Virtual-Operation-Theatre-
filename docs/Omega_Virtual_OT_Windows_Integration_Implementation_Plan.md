# Omega Virtual OT — Native Windows Offline Integration Implementation Plan

**Version 1.0 | 28 December 2026 | Companion to Master Plan 2.0**

**Scope:** Windows 11 x64, offline installation, launch and synthetic medical training. This is an engineering specification, not tested software or clinical validation. No actual surgical robot control, patient-specific clinical predictions or real-world treatment recommendations.

## 1. Architectural decision and compatibility audit

The original Godot 4 interface will communicate with an isolated SOFA/LapGym mechanics worker and an isolated C++ Pulse physiology worker. A coordinator owns virtual time, state transitions, event evidence, and assessment integrity. No browser, network server, cloud model, WSL, Docker or external licence check is necessary in the delivered application.

LapGym provides research scene patterns and reference environments, not ready-to-use validated clinical procedures. Use SOFA for authoritative numerical mechanics; Pulse for supported physiological observations; Godot for presentation and human input; coordinator for coupling and provenance.

| Component | Documented requirement / limitation | Decision |
|---|---|---|
| sofa_env | Current README specifies Python 3.10.15, SKIP_SOFA installer bypass; historical setup tested on Linux/WSL | Port a controlled subset to native Windows |
| SOFA | Official Windows x64 packages; newer releases require Python 3.12 for SofaPython3, older release series 3.10 | Exact ABI matching; no system Python |
| sofa_godot | Tested on Ubuntu with Godot 3.4.5/3.5.1; scene authoring and Python export | Reference for authoring only, not a Godot 4 runtime dependency |
| Godot 4 | godot-cpp revision/API and export templates must match engine | Original UI and small native IPC GDExtension |
| Pulse | Native C++ engine with explicit time advancement and supported state/data files | Isolated single-owner thread; prepack approved baseline states |

### 1.1 Two compatibility tracks and fallback

A: reproduce LapGym using Python 3.10.15 x64 and a compatible SOFA/SofaPython3 Windows release from the Python 3.10-era series (investigate v24.06). Select matching LapGym commit. Reproduce controllable-object example and fixed-seed trace. Review retained security and redistribution risks.

B: maintained production candidate, SOFA v26.06.00 Windows x64 with documented Python 3.12 dependencies for selected release; explicitly port LapGym scene components and templates. Test APIs, native plugin imports, numerical results, packaging and performance. Prefer this path if verified.

C: if native sofa_env integration fails, implement a limited native C++ SOFA worker based on approved generic task patterns, retain LapGym as an independent research comparator. Do not claim the complete LapGym suite has been integrated. No hidden Linux or WSL fallback for the product.

Do not mix Python 3.10 and 3.12 bindings or arbitrary SOFA plugins. Upstream Windows support for SOFA alone does not establish LapGym Windows compatibility. No exact combined version matrix has been tested.

## 2. Native architecture and ownership

```mermaid
flowchart TB
 L[OmegaLauncher] --> C[Coordinator]
 L --> G[Godot Windows Client]
 L --> M[SOFA / LapGym worker]
 L --> P[Pulse C++ worker]
 G <-->|Local named pipes| C
 C <-->|Commands and events| M
 C <-->|Clock and observations| P
 M --> S[Local visual snapshot mapping]
 S --> G
 C --> E[SQLite event journal]
 C --> R[Checkpoints and reports]
 A[Signed offline packs] --> C
```

| Process | Technology | Exclusive role |
|---|---|---|
| Launcher | C++ Win32 | integrity, child supervision, runtime paths and clean shutdown |
| Coordinator | C++20 | simulation time, scheduling, input order, workflow, event journal, assessment |
| Mechanics | private CPython + SOFA + selected LapGym code; potential C++ worker | scene, solver, instrument controls, quality flags |
| Physiology | Pulse C++ | baseline, native time advancement, observations, approved scenario events |
| UI | Godot 4/GDScript/GDExtension | rendering, camera, interaction, reports |
| Pack verifier | native library/tool | signatures, hashes, schema, asset rights and model compatibility |
| Authoring | restricted lab tools | scene creation, offline tests, content approval |

Use Windows Job Object with kill-on-close to prevent residual processes. Launch children with explicit executable paths and private environment; assign to job before they start work. Process isolation prevents ABI collisions and contains failures but is not full security sandbox. UI cannot call arbitrary engine functions or load scripts. No TCP listener or remote pipe clients. Each session receives a fresh epoch and identity. No medical hardware actuation.

## 3. Repository and runtime layout

```text
omega-virtual-ot/
  apps/launcher/
  apps/godot/
  native/{coordinator,ipc,pulse_worker,sofa_worker,packverify}/
  python/mechanics/{omega_mechanics,ports/lapgym}/
  schemas/{ipc,scene,case,event,observation,report}/
  authoring/
  packs/phantom/
  vendor/receipts/
  locks/
  build/{cmake,scripts,installer}/
  tests/{contract,science,e2e,offline,security,replay}/
  docs/adr/
  CMakeLists.txt
  CMakePresets.json
  third_party.lock.json
  THIRD_PARTY_NOTICES.md
```

Installation under C:/Program Files/Omega/VirtualOT or approved per-user location:

```text
OmegaLauncher.exe
ui/OmegaOT.exe
ui/OmegaOT.pck
ui/omega_ipc.dll
core/Coordinator.exe
workers/mechanics/python/
workers/mechanics/sofa/
workers/mechanics/app/
workers/physiology/PulseWorker.exe
workers/physiology/bin/
workers/physiology/data/
packs/approved/
manifests/
licences/
```

Mutable data: %LOCALAPPDATA%/Omega/VirtualOT/{settings,sessions,logs,cache,recovery}. Use absolute paths resolved from launcher location. Do not rely on global PATH, current working directory, system Python or writable Program Files. Separate DLL search directories within each child. Enable safe DLL search; reject arbitrary library paths. Keep data files and caches versioned and hashed.

## 4. Build toolchain, version lock and offline supply

Development candidate: Visual Studio 2022 C++ Build Tools and appropriate Windows SDK, CMake, Ninja or MSBuild, Git, pinned CPython, SCons, Godot editor and exact export templates. Use Windows clean VM as authoritative build/test platform. Version-lock fields: repository, exact commit/tag, archive SHA-256, Python ABI, compiler/CRT, build flags, plugin list, transitive tools, asset/data permissions, approved patch, build hash and owner.

Acquire dependencies and complete submodules/archive on connected staging machine only. Include local Microsoft VC redistributable, Python wheels and build wheels, Godot export templates, Pulse data and CMake superbuild dependencies. Use a signed bundle manifest. Offline development may use local Git mirror. No mandatory third-party downloads at runtime.

Example connected wheel preparation (requirements file must be a reviewed fully pinned hash lock):

```powershell
python -m pip download --only-binary=:all: --require-hashes -r .\locks\mechanics-win64.txt -d .\offline-cache\wheelhouse
Get-ChildItem .\offline-cache\wheelhouse -File | Get-FileHash -Algorithm SHA256
```

Run with target Python version; obtain or compile missing wheels in controlled build process. Do not trust the CPython embeddable archive to support normal pip; stage a tested private interpreter layout with complete modules and correct search paths. Preinstall wheels during build, not user installation.

In offline clean VM verify all cache files, refuse unknown dependency and block network. Inspect FetchContent, ExternalProject and custom upstream scripts. Patch each downloader to use local pinned source archives/directories. FETCHCONTENT_FULLY_DISCONNECTED alone does not block all upstream download logic.

Illustrative project-owned commands, to be implemented:

```powershell
.\build\scripts\Verify-VendorCache.ps1 -Root C:\OmegaCache
cmake --preset win64-release-offline
if ($LASTEXITCODE) { throw "Configure failed" }
cmake --build --preset win64-release
if ($LASTEXITCODE) { throw "Build failed" }
ctest --preset win64-contract
if ($LASTEXITCODE) { throw "Tests failed" }
```

Preset defines native toolchain and local deps. Build runtime binaries in consistent x64 release config; do not mix incompatible CRT or debug DLLs within process. Record native dependency analysis, PDB symbols separately, SBOM, licence notices, reproducible artifact hashes and signatures. No unverified upstream CMake flags invented here.

## 5. SOFA / LapGym implementation

### 5.1 Port sequence

1. Load minimal SOFA Windows example with matching private Python binding.
2. Inspect exact sofa_env setup.py and references; disable installer networking by audited local patch. Verify documented SKIP_SOFA behavior.
3. Build local audited sofa_env wheel and lock all dependencies. Test controllable-object example in native Windows. Record imports, plugin lists and actual runtime.
4. Reproduce supported fixed-seed synthetic trace. Compare numerical data with independent upstream reference within pre-approved tolerances.
5. Audit Linux-only assumptions: bash, conda, paths, EGL/OpenGL contexts, subprocess behavior, asset/compliance cache, .so/.dll extensions.
6. Port narrowly; maintain upstream commit and patch diff. Use controlled headless scene if supported; do not assume EGL headless works on Windows.
7. Compare Track A/B in identical phantom. Record performance, numerical health, rights and deployment friction. Choose ADR-001. If neither passes use native SOFA contingency.

Example after private paths have been correctly configured and verified:

```powershell
$py = 'C:\OmegaBuild\mechanics\python\python.exe'
& $py -c 'import sys, platform; print(sys.version, platform.machine())'
& $py -c 'import Sofa, Sofa.Core, Sofa.Simulation; print(Sofa.Core.__file__)'
$env:SKIP_SOFA = '1'
$env:PIP_NO_INDEX = '1'
& $py -m pip install --no-index --find-links C:\OmegaCache\wheelhouse --require-hashes -r .\locks\mechanics-win64.txt
```

Example requires matching pre-staged package files; the SKIP_SOFA flag applies only where confirmed in selected upstream setup. Validate imports and all necessary scene components before shipping. No setup-time network fallback.

### 5.2 Refactor LapGym for human interaction

Separate scene construction, action mapping, numerical stepping and observations from Gym reward, RL policies and episode termination. Start with approved synthetic coordination/targeting or pick-and-place-style tasks, not full surgical operation. RL rewards are not medical skill scores. Build scene-specific calibrated input controls. Limit supported actions and positions according to validated phantom parameters.

Internal wrapper pseudocode (not upstream public API names):

```python
class MechanicsEngine:
    def load(self, verified_pack, seed): ...
    def advance(self, requested_steps, input_batch): ...
    def save_state(self, destination): ...
    def shutdown(self): ...
```

Each advance returns request ID, actual solver steps and time, quality, contact/interaction events, snapshot and topology generation. Engine thread owns root scene graph; I/O thread queues inputs; read post-step consistent state. If Gym step includes action repeat/frame skip, account for actual numerical substeps; never call both Gym and raw solver for same interval. Use actual chosen SOFA bindings and API discovered in port.

Rendering mesh separate from collision and finite element meshes; validate mapping, transforms, units, laterality, normal orientation and index bounds. Do not implement tissue injury or fluid effects using arbitrary contact count. Precomputed compliance matrices must be keyed by mesh, material, engine, timestep and applicable conditions; invalidate when simulation topology/other conditions make them stale. Checkpoint only supported state; otherwise view-only replay and restart.

## 6. Pulse physiology worker

### 6.1 Native build

Use official source https://gitlab.kitware.com/physiology/engine linked from project website. Inspect exact CMake superbuild and dependencies, vendor local sources; build native x64 release library and project-owned PulseWorker executable. Link its dependencies inside worker. Keep Pulse protobuf runtime separate from Omega's protocol runtime. Bundle approved matching data files and synthetic patient baselines with data roots resolved explicitly. Do not assume baseline file portability across Pulse versions. Validate compatibility and rights. Generate reviewed baseline states during authoring if allowed, to avoid fresh stabilization delays at user launch.

### 6.2 Interface

```cpp
// Project-owned adapter pseudocode, not actual upstream signatures.
struct StepRequest {
    uint64_t request_id;
    int64_t target_virtual_ns;
    std::vector<ApprovedScenarioEvent> events;
};
struct StepReply {
    uint64_t request_id;
    int64_t actual_virtual_ns;
    Quality quality;
    std::vector<Observation> observations;
};
class IPulseAdapter {
public:
    virtual bool load_approved_baseline(const BaselineRef&) = 0;
    virtual StepReply advance_to(const StepRequest&) = 0;
    virtual bool checkpoint(const std::filesystem::path&) = 0;
    virtual ~IPulseAdapter() = default;
};
```

Use chosen Pulse PhysiologyEngine interface for explicit AdvanceModelTime, supported action processing and output retrieval. Exact methods, return semantics, state serialization and unit interfaces verified against pinned headers. Single owner thread performs engine calls; no concurrent GUI queries. Poll or log unsupported events and numerical failures. Determine native step and actual time behavior at handshake; report actual engine time, not guessed requested time.

Monitor channels: simulated heart rate, respiration, blood pressure and oxygenation where supported. Each observation contains channel, value or missing reason, unit, source, tick, model version, quality and applicability. No default normal values for unavailable channels. Do not translate tool motion directly into clinical responses. Baseline only adult synthetic cases supported by chosen model.

### 6.3 Coupling maturity

| Level | Scope | Allowed claim |
|---|---|---|
| C0 | Phantom mechanics and independently labelled monitor | Integration demo only |
| C1 | Shared simulation clock and expert-approved instructor events | Coordinated synthetic training |
| C2 | Calibrated and independently validated interaction-to-physiology mapping | Applicable virtual model only |
| C3 | Clinical outcome research model | Research only, separate approval gates |

Implement C0 first. In C1 approved scenario event gets unique ID and applied boundary record. C2 depends on independent biomedical evidence; arbitrary mesh contacts cannot estimate actual bleeding, damage or recovery. No real-patient outcome calculation in retail application.

## 7. Local IPC and security

Win32 CreateNamedPipeW: PIPE_REJECT_REMOTE_CLIENTS, explicit restricted DACL, overlapped I/O and private unique per-session endpoint. Verify process role, version, build hash and session nonce through controlled launch/handshake; unpredictable name alone is not authorization. Use bounded I/O queues and cancellation. No public listener, no remote named pipe, no arbitrary command or path. Test remote rejection. Workers inherit only necessary handles; launcher owns supervision job.

Initial format: length-prefixed binary header and schema-validated JSON body; geometry uses separate bounded transport.

```text
uint32 magic
uint16 protocol_major
uint16 protocol_minor
uint16 message_type
uint16 flags
uint32 payload_len
uint64 sequence
uint64 request_id
payload bytes
```

Encode each field explicitly little-endian, not raw compiler-dependent struct bytes. Read-exact handles partial reads. Bounds check before allocation (e.g. proposed 256 KiB command limit), message schema, enums, session/epoch, sequence and payload lengths. No opaque executing code. Version incompatibility refuses start. Request IDs and acknowledgement correlation mandatory.

| Message | Direction / semantics |
|---|---|
| HELLO/ACK | role, identity, capabilities, protocol and version |
| LOAD_CASE/READY | coordinator supplies signed pack reference; worker returns verified step quantum and features |
| INPUT | calibrated tool/camera command and device quality |
| ADVANCE_MECHANICS | request ID, step count, bounded input batch |
| MECHANICS_RESULT | actual time, events, snapshot generation, quality |
| ADVANCE_PHYSIOLOGY | supported virtual boundary and approved event IDs |
| PHYSIOLOGY_RESULT | actual time, applied events and quality-tagged observations |
| SNAPSHOT_READY | topology, buffer generation, checksum and virtual tick |
| PAUSE/RESUME/RESET | epoch and valid transition |
| CHECKPOINT | approved destination slot and request ID |
| HEARTBEAT | worker liveness, not evidence of solver completion |
| FAULT/SHUTDOWN | reason and outstanding commands |

Do not blindly retry mutating steps after timeout; execution may have happened. Mark session uncertain, invalidate assessment and restore only confirmed joint checkpoint. Read-only queries can retry with correlation. Record applied scenario event IDs to prevent double execution.

### 7.1 Visual data transport

First use bounded copied arrays on dedicated local channel. Introduce file mapping only after profiling. Share fixed capacity slots with explicit ACL; Godot read-only. Use validated cross-process synchronization (initially mutex-protected copy or slot ownership). Do not use unsynchronized shared memory or raw Python/C++ structs. If abandoned mutex or corrupted buffer, freeze and invalidate.

Header: session UUID, epoch, generation, topology ID, sim time, mesh count, counts/offsets, payload size, checksum, quality. Validate bounds, finite floats, index validity and mesh generation. Position-only updates must match topology; new topology requires full connectivity. Drop old visual snapshots only, never assessment events. Example bandwidth: 20,000 vertices × 12 bytes × 30 updates/sec = 7.2 MB/s positions alone; normals double it, topology and copying add overhead.

## 8. Coordinated clocks and scheduler

Coordinator is sole authority of virtual time, using integer monotonic timestamps and engine-native step counts. Each worker reports supported step quantum and actual time. Start both at relative time zero from approved baselines. Select macro-window containing integral verified native steps of both engines where possible. If non-commensurate, use tested rational accumulator, known boundary delay and actual timestamp; do not force scientific timestep to satisfy render loop. Illustration only: validated mechanics 10ms and Pulse 20ms would support 40ms window (4 mechanics and 2 physiology steps), not recommended biological parameters.

```mermaid
sequenceDiagram
 participant G as Godot
 participant C as Coordinator
 participant M as SOFA
 participant P as Pulse
 G->>C: Input
 C->>M: Advance validated steps
 M-->>C: Actual time / quality / events
 C->>P: Advance supported boundary + approved events
 P-->>C: Observations / actual time / quality
 C->>C: Commit complete window
 C-->>G: Monitor and snapshot reference
```

Scheduler pseudocode:

```text
require both READY and compatible versions
while running:
  wait for next bounded pacing window
  drain validated input
  step mechanics
  if failed: freeze_and_invalidate()
  translate only approved model events
  step physiology to supported boundary
  if failed or clocks invalid: freeze_and_invalidate()
  persist coherent window with applied event IDs
  publish quality-tagged state
  if checkpoint_due: request both states and verify hashes
```

Initial sequential windows avoid race conditions. Pipeline only after proving ordering and correctness. Do not silently skip time or scientific calculations to meet FPS. Slow virtual time explicitly or pause. Renderer interpolates visual transforms only where appropriate, never fabricates physiological measurements. Use monotonic time for pacing, UTC for audit logs. State machine: BOOT -> SELF_TEST -> IDLE -> LOADING -> READY -> RUNNING / PAUSED -> FINISH -> REVIEW; any invalid state -> FAULT -> verified recovery or shutdown. Reset increments epoch and creates new attempt, discards old input and restores both baseline states.

## 9. Godot 4 implementation

Original UI; legacy sofa_godot only aids offline scene research. Godot client contains no SOFA or Pulse DLL. Use GDScript screens plus a small C++ GDExtension using matching godot-cpp interface.

```text
res://screens/{home,case_library,setup,theatre,debrief}/
res://theatre/{camera,tool_view,monitor,anatomy}/
res://services/{session_proxy,input_mapper,snapshot_router}/
res://addons/omega_ipc/omega_ipc.gdextension
```

Native extension owns pipe/mapping reader thread. Deliver immutable messages to main thread via queue/deferred callback. Do not mutate active scene tree or rendering resources from I/O threads. For stable topology use ArrayMesh updates with verified format/stride; update normals, bounds and material attributes safely; new topology builds complete mesh and swaps at frame boundary. Use mapping from solver to reduced render mesh. Explicit coordinate transforms and SI-to-world units, validate left/right and camera pose. Godot collision is visual/selection aid only; SOFA authoritative.

Input: calibrated two-tool desktop control, separate camera intent, keyboard/mouse/optional controller, handedness and sensitivity; focus loss disengages and pauses. Overlay model stale status, virtual clock, supported scenario labels, accessibility options, no external analytics. Variable visual quality never silently changes exam mechanics. Native renderer target 30–60 FPS on tested machine, with independent solver rate. Future VR/haptics separate adapters, no real robot control.

Illustrative export using installed matching local templates:

```powershell
& C:\OmegaTools\godot\Godot.exe --headless --path .\apps\godot --export-release 'Windows Desktop' C:\OmegaStage\ui\OmegaOT.exe
if ($LASTEXITCODE) { throw 'Export failed' }
```

The Windows Desktop preset and paths must be created in this project. Use pinned SCons/godot-cpp template for extension build and appropriate release DLL declaration.

## 10. Approved content packs and persistence

Pack layout:

```text
phantom.coordination.1.0.0.otp
  manifest.json
  signature.json
  mechanics/scene-config.json
  mechanics/meshes/
  anatomy/phantom.glb
  physiology/baseline.ref.json
  workflow.json
  rubric.json
  evidence.json
  tests/fixture.json
```

Schema: ID, version, exact compatible build hashes, plugin/scene allowlist, asset hashes and sizes, canonical units, coordinate frame, timestep profile, baseline reference, coupling level, seed, rubric, references, redistribution classification and approval. Verify signature against trusted local key, check every asset hash. Reject path traversal, symlinks, alternate streams, path case collisions, zip bombs, oversized content and unknown dependencies. No dynamically executed Python/DLL in untrusted packs. Authoring tools generate reviewed scene config. Pack can never self-approve.

SQLite WAL; single writer, atomic transaction per completed window and separate immutable event IDs. Store recorded snapshots in checksum-protected files with temporary-file flush and atomic rename; commit DB reference only after file verification. Record actual per-engine time, action acknowledgements, applied event IDs, model and rubric versions. Report incomplete if crash or disk-full. Joint checkpoint with engine states, hashes, virtual clocks, seed, epoch and package versions. If either engine cannot checkpoint, limit recovery to replay and restart. Two replay modes: recorded snapshots and validated matched-version re-simulation; no bitwise cross-hardware claims. Export only local authorised reports; no real patient records in retail. Retention choices and backup/restore documented.

## 11. One-click offline installer and update

Use WiX or Inno Setup after per-user/enterprise requirements. Single signed installer or offline signed bundle includes:
- Godot export and GDExtension.
- Coordinator/launcher/workers.
- Private Python interpreter and installed wheel packages.
- SOFA compiled plugins and data; Pulse libraries, matching resources and baselines.
- Local VC redistributable and necessary approved runtimes.
- Signed approved phantom package, docs, schemas and notices.

No web bootstrapper, pip/conda, online activation, WSL, Docker or GPU-driver fetch at install/run time. Test preflight OS, x64, storage, display capability, user write area and worker readiness. Ordinary user privileges for training. Launch shortcut runs supervisor and self-test; no manual server. Signed offline activation file only if licensing required; no mandatory cloud account. Do not claim offline verification of current certificate revocation; document trust policy.

Offline updates imported from controlled media: verify signature and hashes; stage new version, run self-test, switch launcher pointer, retain prior version and backup database before migration. Rollback only with validated schema compatibility or restore. Preserve user reports, matching replay data and old package versions as needed. Uninstall offers explicit keep/remove user data choice; never deletes unrelated folders. No residual background process.

## 12. Engineering acceptance and verification matrix

| ID | Test | Expected evidence |
|---|---|---|
| W01 | Clean Windows VM, network disabled | installer launch, self-test, session complete offline |
| W02 | Private ABI import | x64 version logs, approved plugins, correct module paths |
| W03 | Synthetic SOFA trace | stable result within preapproved scientific tolerances |
| W04 | Pulse baseline/advance | actual times, defined units, quality and logs |
| W05 | Coordinated independent C0 | clock agreement, no unapproved physiological coupling |
| W06 | Godot mesh stream | correct topology, transforms and bounded frame time |
| W07 | Malformed IPC | rejects sizes, unknown types, duplicates, truncation |
| W08 | Remote client/security | pipe access rejected, no TCP listener |
| W09 | Worker termination/timeout | freeze, score invalid, no orphan process |
| W10 | Cache/topology mismatch | safe rejection, no invalid geometry |
| W11 | Disk full/interrupted update | honest partial session, restore and rollback |
| W12 | Pack tampering | signature/hash rejection, safe extraction |
| W13 | 10 repeated local runs | no online dependency, journal integrity |
| W14 | Replay | raw report matches recorded accepted events within documented limits |
| W15 | Rights | component/data/asset approval, SBOM and notices |
| W16 | Faculty usability | clear simulation boundary; no misleading diagnosis/score |

Proposed engineering performance goals: desktop 30 FPS supported / 60 desired, p95 control acknowledgement below 100 ms on declared phantom machine, bounded memory and secure IPC. These are unmeasured design goals. Use modern 8-core CPU, 16 GB RAM baseline test and separate lower tier; record GPU/driver. Measure p50/p95/p99 frame/solver timings, Pulse latency, virtual-to-wall ratio, copies, memory, handles, queue depth, install/startup, and cache growth. Scientific acceptance tolerances require biomedical approval; frame rate alone is not fidelity. Benchmark identical scene and seed on candidate builds, record machine and artifact hashes.

Test network-disabled VM AND monitored connected environment for attempted outbound DNS/HTTP/telemetry; no private data in logs. Use synthetic fixtures for CI. Perform process/DLL loading attacks, malformed archive and rollback tests. Verify invalid state suppresses scores. Test display scaling, focus loss, repeated sessions and per-user ACL behavior.

## 13. Twelve-week implementation schedule

| Week | Owner | Demo / gate |
|---|---|---|
| 1 | Architect, data/licence lead | versions and rights ledger; intended-use and synthetic scope |
| 2 | Mechanics engineer | Windows SOFA + exact Python import and scene health |
| 3 | Mechanics and QA | native sofa_env port experiment, comparison traces, ADR |
| 4 | Native engineer | supervisor, IPC, failure tests and mock workers |
| 5 | Godot engineer | original theatre shell, mapping and visual tests |
| 6 | Mechanics engineer | human-controlled phantom, snapshots, quality |
| 7 | Physiology engineer | Pulse baseline worker and supported observations |
| 8 | Scientific lead | clock scheduler, C0 independent integrated demo |
| 9 | Clinical/technical leads | approved C1 scenario events, coupling evidence boundaries |
| 10 | QA | journal/replay, pack signature tests, debrief |
| 11 | Build engineer | offline Windows installer, rollback, clean VM |
| 12 | All | rights clearance, benchmark report, independent reviewer gate |

This is an indicative feasibility schedule and may extend when native platform compatibility or validation fails. No surgical procedure authored by clinicians or biomedical evidence assumed. Later expand to clinician-authored reviewed procedure packages; do not scale operation count ahead of scientific gate.

### Coding-agent issue backlog

ADR-001 compatibility matrix and reproducible lock; ADR-002 local process/DLL isolation; ADR-003 native clocks. IPC-001 secure framing + fuzz tests. SOFA-001 phantom scene bridge. PULSE-001 baseline worker. GUI-001 original view + transform tests. COUPLE-001 independent C0 and approved C1, no unsupported inference. PACK-001 signed configuration + tamper rejection. RELEASE-001 offline packaging and rollback. Every issue requires tested code, evidence, exact reproduction instructions, risk assessment and reviewer.

## 14. Failure risks / fallback

| Risk | Resolution |
|---|---|
| LapGym native Windows fails | targeted scene port or approved native SOFA worker; retain research comparator |
| Python ABI mismatch | exact private compatible stack, never import wrong DLL |
| legacy Godot plugin incompatible | separate Godot 4 integration; reference scene authoring only |
| Pulse downloads in superbuild | complete offline cache and reviewed local source patches |
| headless rendering assumption | verified native scene without upstream rendering dependency |
| scientific clock drift | actual time reporting, bounded phase offset, fault on mismatch |
| invalid virtual tissue effect | quality signal, pause, invalidate assessment |
| slow solver | reduce approved scenario complexity, disclose slower time; do not silently falsify state |
| licence conflict | replace or secure rights before distribution |
| unsupported real-world claim | restrict synthetic training context; separate research and regulatory process |

## 15. Primary references

- LapGym: https://github.com/ScheiklP/lap_gym
- sofa_env setup and Python requirement: https://github.com/ScheiklP/sofa_env
- Historical test platforms: https://scheiklp.github.io/sofa_env/setting_up_sofa.html
- Scene creation: https://scheiklp.github.io/sofa_env/getting_started.html
- sofa_godot legacy editor: https://github.com/ScheiklP/sofa_godot
- SOFA release notes and Windows packages: https://github.com/sofa-framework/sofa/releases ; https://www.sofa-framework.org/download/
- SofaPython3: https://github.com/sofa-framework/SofaPython3
- Pulse official project and interfaces: https://pulse.kitware.com/ ; https://pulse.kitware.com/_docs.html ; https://pulse.kitware.com/physeng.html ; https://gitlab.kitware.com/physiology/engine
- Godot GDExtension: https://docs.godotengine.org/en/stable/tutorials/scripting/cpp/gdextension_cpp_example.html
- Godot C++ bindings: https://github.com/godotengine/godot-cpp
- Godot thread safety: https://docs.godotengine.org/en/stable/tutorials/performance/thread_safe_apis.html
- ArrayMesh: https://docs.godotengine.org/en/stable/classes/class_arraymesh.html
- Godot command line export: https://docs.godotengine.org/en/stable/tutorials/editor/command_line_tutorial.html
- Win32 named pipes: https://learn.microsoft.com/windows/win32/api/namedpipeapi/nf-namedpipeapi-createnamedpipew ; https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights
- File mapping: https://learn.microsoft.com/en-us/windows/win32/memory/file-mapping-security-and-access-rights
- Job objects: https://learn.microsoft.com/en-us/windows/desktop/ProcThread/job-objects

## 16. Technical self-review

| Criterion | Concept outline | Upgraded specification |
|---|---:|---:|
| Compatibility | 6.0 | 9.5 |
| IPC and process boundaries | 7.0 | 9.6 |
| Offline dependency strategy | 6.5 | 9.7 |
| Clock synchronization/fault handling | 7.0 | 9.6 |
| Implementation/test readiness | 6.5 | 9.5 |
| Mean | 6.6 | 9.6 |

Planning self-assessment against official upstream documentation, not evidence of measured performance or validated clinical model. Improvements: exact compatibility tracks, restricted native IPC, operation without dependencies being fetched, deterministic command ordering, explicit partial-step recovery, signed data package and rigorous offline tests. Remaining gaps: no confirmed combined revision lock, no actual Windows build or benchmarks, no validated scientific coupling, no final distribution permissions or independent medical review. Examples are illustrative internal interfaces and commands; project-owned presets and scripts need implementation.

Next action: perform Windows compatibility spikes and W01–W04; only after passing them implement the first C0 native fully offline phantom demonstration.

**END OF TECHNICAL IMPLEMENTATION PLAN**
