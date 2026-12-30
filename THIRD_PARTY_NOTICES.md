# Candidate dependencies and distribution status

All third-party software, data, scenes and assets require a distribution review. No vendor SDK or runtime is included in the source delivery. The evidence contains outputs from the synthetic research runs. This list tracks provenance only and is incomplete for redistribution.

| Source | Use | Review needed |
|---|---|---|
| [SOFA](https://github.com/sofa-framework/sofa) and [SofaPython3](https://github.com/sofa-framework/SofaPython3) | Numerical fixtures and bindings | Per-plugin terms and runtime redistribution |
| [sofa_env](https://github.com/ScheiklP/sofa_env) | Selected example and assets | Code, meshes and derived content |
| [Pulse](https://gitlab.kitware.com/physiology/engine) | Physiology worker, synthetic state and data | Apache 2.0 and upstream NOTICE, resources, Java dependencies |
| [Godot](https://godotengine.org/) | Source viewer project | Include engine and third-party notices if exporting |
| CPython, NumPy, Numba, llvmlite and SQLite | Diagnostic and research tooling | Interpreter, wheels and transitive components |
| MSVC runtime, WiX, protobuf, Eigen | Build or runtime dependencies | Pin approved build and redistribution terms |
| [Three.js r160](https://threejs.org/) | WebGL laparoscopic viewport (`third_party/three/three.min.js`) | MIT license bundled in `third_party/three/LICENSE` (SHA-256 pinned) |

The source and archive candidates are listed in third_party.lock.json. W15 remains open pending a full SBOM, notices and rights ledger.
