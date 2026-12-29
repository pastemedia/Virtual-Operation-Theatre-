# Reproducing the engineering probes

The recorded test used Linux x86-64 for development. No Linux component is intended for the Windows runtime. The source archive excludes third-party binaries, synthetic baseline files, dependency caches and signing credentials. The paths in the evidence identify the build machine and may differ on a fresh host.

## Local engines

Use the candidate revisions and archive hashes in third_party.lock.json. For the Linux-only comparator the additional upstream SOFA asset was SOFA_v26.06.00_Linux_Python3.12.zip, SHA-256 2a5c80dd012a433c36bae11ed06df701eb447387b6d2657410b2ef76ff2e32be. Obtain that asset from the official SOFA v26.06.00 release. The tested Python interpreter was CPython 3.12.14 with NumPy 2.3.5. The optional port used Numba 0.63.1 and llvmlite 0.46.0. Use a private Python environment with these dependencies already installed. Do not execute the upstream installation hooks.

The lab build used GCC 14.2, CMake 4.5.2, Ninja 1.13.2, Eigen 3.4, protobuf 3.21.12, OpenJDK 21 and Pulse REL_4_4_1. Provide source and dependency directories via environment variables. The native Pulse build uses the supplied protobuf packages and protoc. Keep the version consistent between compiler, headers, bindings and linked library.

```sh
cmake -S "$PULSE_SOURCE" -B "$LAB/pulse-build" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_FLAGS_RELEASE="-O0 -DNDEBUG" \
  -DCMAKE_INSTALL_PREFIX="$LAB/sdk" -DCMAKE_PREFIX_PATH="$DEPS" \
  -Dprotobuf_SRC="$PROTOBUF_SOURCE" -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
  -DPulse_SUPERBUILD=OFF -DPulse_GEN_DATA=OFF \
  -DPulse_JAVA_API=OFF -DPulse_PYTHON_API=OFF
cmake --build "$LAB/pulse-build" --target Pulse --parallel 5
cmake -S . -B out/pulse -DOMEGA_WITH_PULSE=ON \
  -DPulse_DIR="$LAB/pulse-build" -DCMAKE_PREFIX_PATH="$DEPS"
cmake --build out/pulse --target PulseWorker
```

On this host CMake additionally needed explicit Protobuf_LIBRARY and Protobuf_INCLUDE_DIR settings for the split system library and temporary SDK. Build-tree generated headers came from the Pulse build's src/cpp folder. This was an unoptimized build. Do not use these results as a performance benchmark.

## Synthetic data preparation

Use matching upstream synthetic resources in the Pulse data root. For the local research run, generate Java bindings from the pinned source's src/schema/pulse proto files with protoc --java_out. Compile com/kitware/pulse/dataset/DataSetReader.java using those bindings, the bundled src/java/jar dependencies and matching protobuf-java and protobuf-java-util JARs. Run the reader in the SDK bin folder using run.config pointing to the pinned source's data directory. It reads Data.xlsx and creates patient, substance, configuration and other engine resources.

The lab used a temporary JNI unit-conversion library for DataSetReader. It compiled src/java/jni/CommonDataModelJNI.cpp without its three unused CommonDataModelTest driver methods (lines 23–49 in this exact revision), together with cdm/utils/unitconversion sources excluding UnitConversionDriver.cpp. This adaptation was confined to a temporary authoring build. The engine source and numerical model were unchanged. The generator reported a missing optional verification directory and fell back to the working directory. It completed data generation. Requalify with the official full authoring pipeline before distribution.

```sh
worker="$PWD/out/pulse/PulseWorker"
(cd "$LAB/sdk/bin" && "$worker" --author "$LAB/StandardMale.json")
export LD_LIBRARY_PATH="$(python -c 'import sys; print(sys.prefix)')/lib:$SOFA_ROOT/lib:$SOFA_ROOT/plugins/SofaPython3/lib"
python build/scripts/diagnose.py --output out/new-run --sofa "$SOFA_ROOT" \
  --pulse "$worker" --data "$LAB/sdk/bin" --baseline "$LAB/StandardMale.json"
python build/scripts/journal.py out/new-run out/measurements.sqlite
godot --headless --path apps/godot --quit-after 5 -- "$PWD/out/new-run/report.json" --check
```

Use a new evidence path for every invocation. The private interpreter must be able to import NumPy in isolated mode. Pulse state files are engine-version-specific. Only use the synthetic baseline in the approved test context.

## Optional upstream research scene

Extract the pinned sofa_env checkout with its Python packages and controllable_object_example meshes. Run twice with distinct output directories and inspect plugin messages.

```sh
python -I python/mechanics/trace.py "$SOFA_ROOT" out/research1 --port "$SOFA_ENV_ROOT"
python -I python/mechanics/trace.py "$SOFA_ROOT" out/research2 --port "$SOFA_ENV_ROOT"
```

The adapter calls the upstream scene constructor, preserves the sphere quaternion and directly steps SOFA with a seed-714 command sequence. The upstream Gym wrapper references an undefined done variable in the reward path and adds a quaternion component to each pose. The probe avoids both paths. It does not test the entire Gym environment, training rewards or rendering.

Both captured 60-step traces had identical hashes. Review the CG solver threshold, BoxROI rest-position, camera default, showColor and handleSeams warnings before accepting the scene. The observed movement is insufficient to validate collision fidelity or deformable response.

## Windows-binary rehearsal for 0.2

The isolated test used Debian Wine 10.0 with x64 zlib in a temporary prefix. CPython 3.12.10 and the NumPy 2.3.5 Windows wheel stopped because Wine did not implement ucrtbase.crealf. NumPy 1.26.4 worked with the Windows binding. This is a test-host compatibility decision, not evidence of a defect on Windows 11. Review the Python patch level and package maintenance status before selecting a production runtime.

The first reduced SOFA extraction omitted etc/sofa.ini and caused an engine error even though traces were written. The locked builder now includes this file. The traced runtime loaded 36 SOFA-related binaries, including transitive modules. A changed configuration file in a separate runtime copy caused the expected refusal recorded in rejected-config.json.

The launcher was built with Zig 0.14.1 targeting x86_64-windows-gnu using -municode, shell32, ole32 and uuid. The Windows run in evidence/wine used the launcher with --mechanics-only. Its output root was inside Wine's LocalAppData. No system Python, pip or downloaded packages were needed during that invocation. This rehearsal does not establish the absence of network attempts or native Windows usability.

## Decimal regression reference

The reference generator uses 50-digit decimal arithmetic and the documented symplectic point-mass recurrence. At negative height y, the contact acceleration includes (-y) × (10000 − 20 × vertical velocity). This follows the penetration-scaled damping term in [PlaneForceField](https://github.com/sofa-framework/sofa/blob/v26.06.00/Sofa/Component/MechanicalLoad/src/sofa/component/mechanicalload/PlaneForceField.inl). The third scene uses a closed-form triangular trajectory. Regenerate with python build/scripts/reference.py new-reference.json. The test suite checks equality to the checked-in fixture.

The 1e-12 metre limit is an engineering floating-point regression check for these inputs. It has no biomedical approval. This arithmetic comparison cannot establish real-world accuracy or qualify the full upstream scene. The bundled Linux run uses the same reference. The optional port and its warnings are preserved from 0.1.

## Windows Pulse cross-build for 0.3

Use an isolated Linux x86-64 lab builder. Supply the LLVM-MinGW 20261215 UCRT Ubuntu 22.04 x86-64 release, CMake 4.5.2, Ninja, native protoc 3.21.12 and Eigen 3.4 headers. Extract the pinned Pulse source and protobuf v21.12 archive from https://codeload.github.com/protocolbuffers/protobuf/tar.gz/refs/tags/v21.12 into separate clean directories. The archive digests are checked by build/cross/build.sh. Supply unmodified extracted source directories corresponding to those archives. The script assumes these inputs and the lab toolchain are trusted. It does not attest the extracted trees.

Set PULSE_SOURCE, PROTO_SOURCE and EIGEN_INCLUDE to the absolute paths of the Pulse source root, protobuf source root and Eigen include directory. Set PULSE_ARCHIVE and PROTO_ARCHIVE to the downloaded archives. Put the toolchain and native protoc on PATH. Use a fresh build folder.

```sh
build/cross/build.sh "$PWD/out/cross"
python build/scripts/kit.py "$CACHE" "$PWD/out/lab-kit" \
  --launcher "$LAUNCHER" --pulse-worker "$PWD/out/cross/engine/PulseWorker.exe" \
  --pulse-data "$LAB/sdk/bin" --baseline "$LAB/StandardMale.json"
python build/cross/lab_msi.py "$PWD/out/lab-kit" "$PWD/out/omega-lab.msi"
```

LAUNCHER is the lab x64 OmegaDiagnostics.exe described above. The lab CMake recipe uses Pulse's source lists and native protoc output, builds static protobuf and selects the template's localtime_s branch on Windows for the build timestamp. No engine equation changes are applied. The build uses -O0. It is unsuitable for performance acceptance. The WiX v3-compatible XML generator is for wixl 0.106 and produces a separate unsigned product named Omega Diagnostics Lab. It must not be substituted for the signed Windows release process.

To inspect the recorded measurements without rebuilding the engines, run these commands from the extracted delivery root.

```sh
python build/scripts/compare_runs.py evidence/probes evidence/wine
python build/scripts/compare_runs.py evidence/wine evidence/repeat
python build/scripts/journal.py evidence/wine out-review.sqlite
```

Use a new database or one that has not already imported the same run ID.
