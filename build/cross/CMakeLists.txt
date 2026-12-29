cmake_minimum_required(VERSION 3.22)
project(OmegaPulseCross VERSION 4.4.1 LANGUAGES CXX)
if(NOT MINGW OR NOT CMAKE_SIZEOF_VOID_P EQUAL 8)
  message(FATAL_ERROR "Use the x64 LLVM-MinGW test toolchain")
endif()
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_SCAN_FOR_MODULES OFF)
set(CPP "${PULSE_SOURCE}/src/cpp")
set(DST_ROOT "${CMAKE_BINARY_DIR}/generated")
set(CDM_PACKAGE pulse/cdm/bind)
set(ENGINE_PACKAGE pulse/engine/bind)
set(STUDY_PACKAGE pulse/study/bind)
set(export_git_hash "c73bea45c4bc89ab18a20b09676b2250485724e4")
file(MAKE_DIRECTORY "${DST_ROOT}/cpp")
file(GLOB_RECURSE schemas RELATIVE "${PULSE_SOURCE}/src/schema" "${PULSE_SOURCE}/src/schema/*.proto")
execute_process(COMMAND "${PROTOC}" --version OUTPUT_VARIABLE protoc_version OUTPUT_STRIP_TRAILING_WHITESPACE COMMAND_ERROR_IS_FATAL ANY)
if(NOT protoc_version STREQUAL "libprotoc 3.21.12")
  message(FATAL_ERROR "Require native protoc 3.21.12")
endif()
foreach(schema IN LISTS schemas)
  string(REPLACE ".proto" ".pb.cc" cc "${schema}")
  string(REPLACE ".proto" ".pb.h" hh "${schema}")
  if(NOT EXISTS "${DST_ROOT}/cpp/${cc}" OR NOT EXISTS "${DST_ROOT}/cpp/${hh}"
      OR "${PULSE_SOURCE}/src/schema/${schema}" IS_NEWER_THAN "${DST_ROOT}/cpp/${cc}")
    execute_process(COMMAND "${PROTOC}" --cpp_out=${DST_ROOT}/cpp "${schema}"
        WORKING_DIRECTORY "${PULSE_SOURCE}/src/schema" COMMAND_ERROR_IS_FATAL ANY)
  endif()
endforeach()
# The upstream template selects localtime_r on non-MSVC platforms, including
# MinGW. Use the supplied localtime_s branch for this Windows-only target.
file(READ "${PULSE_SOURCE}/cmake/PulseBuildInformation.cpp.in" build_info)
string(REPLACE "#if defined(_MSC_VER)" "#if defined(_WIN32)" build_info "${build_info}")
string(CONFIGURE "${build_info}" build_info @ONLY)
file(CONFIGURE OUTPUT PulseBuildInformation.cpp CONTENT "${build_info}" @ONLY)
file(CONFIGURE OUTPUT "${DST_ROOT}/cpp/pulse_export.h" CONTENT "#pragma once\n#define PULSE_EXPORT\n")
function(build_worker)
  include("${CPP}/cdm/files.cmake")
  include("${CPP}/engine/files.cmake")
  include("${CPP}/bind/files.cmake")
  list(TRANSFORM CDM_CPP_FILES PREPEND "${CPP}/")
  list(TRANSFORM ENGINE_CPP_FILES PREPEND "${CPP}/")
  add_executable(PulseWorker ../../native/pulse_worker/main.cpp
      "${CMAKE_BINARY_DIR}/PulseBuildInformation.cpp"
      ${CDM_CPP_FILES} ${ENGINE_CPP_FILES} ${BIND_CPP_FILES})
  target_include_directories(PulseWorker PRIVATE "${CPP}" "${CPP}/cdm" "${CPP}/engine" "${CPP}/bind"
      "${DST_ROOT}/cpp" "${PROTO_SOURCE}/src" "${EIGEN_INCLUDE}")
  target_precompile_headers(PulseWorker PRIVATE <algorithm> <cmath> <fstream> <map>
      <memory> <sstream> <vector> <iostream> <string> <filesystem> <thread> <mutex>)
  target_link_libraries(PulseWorker PRIVATE "${PROTO_LIB}" ws2_32)
  target_link_options(PulseWorker PRIVATE -static)
endfunction()
build_worker()
add_library(OmegaClock SHARED ../../native/coordinator/bridge.cpp)
set_target_properties(OmegaClock PROPERTIES PREFIX "")
target_link_options(OmegaClock PRIVATE -static)

# Keep generated bindings cheap to compile on lab builders. Optimize the
# numerical kernels without reassociation or contraction of floating point.
set_source_files_properties(
  "${CPP}/cdm/circuit/SECircuitCalculator.cpp"
  "${CPP}/cdm/substance/SESubstanceTransport.cpp"
  "${CPP}/engine/common/system/physiology/Saturation.cpp"
  PROPERTIES SKIP_PRECOMPILE_HEADERS ON COMPILE_OPTIONS "-O2;-ffp-contract=off")
