#!/usr/bin/env bash
# Isolated Linux-to-Windows build, with no dependency fetching.
set -euo pipefail
: "${PULSE_SOURCE:?Extract Pulse 4.4.1 first}"
: "${PROTO_SOURCE:?Extract protobuf 21.12 first}"
: "${EIGEN_INCLUDE:?Set Eigen 3.4 include directory}"
: "${PULSE_ARCHIVE:?Supply the pinned Pulse archive}"
: "${PROTO_ARCHIVE:?Supply the pinned protobuf archive}"
here=$(cd "$(dirname "$0")" && pwd)
out=$(realpath -m "${1:-$here/../../out/cross}")
jobs=${JOBS:-4}
echo "0bf2eef8272a96d8e069076532b0353cc19b155fbb513495e3405c1d43a4c85f  $PULSE_ARCHIVE" | sha256sum -c -
echo "22fdaf641b31655d4b2297f9981fa5203b2866f8332d3c6333f6b0107bb320de  $PROTO_ARCHIVE" | sha256sum -c -
common=(-G Ninja -DCMAKE_SYSTEM_NAME=Windows -DCMAKE_SYSTEM_PROCESSOR=AMD64
  -DCMAKE_CXX_COMPILER=x86_64-w64-mingw32-clang++
  -DCMAKE_RC_COMPILER=x86_64-w64-mingw32-windres
  '-DCMAKE_CXX_FLAGS_RELEASE=-O0 -DNDEBUG' -DCMAKE_BUILD_TYPE=Release
  -DCMAKE_POLICY_VERSION_MINIMUM=3.5)
cmake "${common[@]}" -S "$PROTO_SOURCE" -B "$out/lib" -DCMAKE_C_COMPILER=x86_64-w64-mingw32-clang \
  -Dprotobuf_BUILD_TESTS=OFF -Dprotobuf_BUILD_PROTOC_BINARIES=OFF -Dprotobuf_WITH_ZLIB=OFF
cmake --build "$out/lib" --parallel "$jobs" --target libprotobuf
cmake "${common[@]}" -S "$here" -B "$out/engine" -DPULSE_SOURCE="$PULSE_SOURCE" \
  -DPROTO_SOURCE="$PROTO_SOURCE" -DPROTO_LIB="$out/lib/libprotobuf.a" \
  -DEIGEN_INCLUDE="$EIGEN_INCLUDE" -DPROTOC="$(command -v protoc)"
cmake --build "$out/engine" --parallel "$jobs" --target PulseWorker OmegaClock
sha256sum "$out/engine/PulseWorker.exe"
