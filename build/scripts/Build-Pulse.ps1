param(
    [Parameter(Mandatory)][string]$Source,
    [Parameter(Mandatory)][string]$DependencyPrefix,
    [Parameter(Mandatory)][string]$ProtobufSource,
    [Parameter(Mandatory)][string]$Output
)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $Output) { throw 'Select a clean build directory' }
$prefix = (Resolve-Path -LiteralPath $DependencyPrefix).Path
$proto = (Resolve-Path -LiteralPath $ProtobufSource).Path
$options = @("-DCMAKE_PREFIX_PATH=$prefix", "-Dprotobuf_SRC=$proto", "-DCMAKE_INSTALL_PREFIX=$Output/sdk",
    '-DPulse_SUPERBUILD=OFF','-DPulse_GEN_DATA=OFF','-DPulse_JAVA_API=OFF','-DPulse_PYTHON_API=OFF','-DPulse_DOWNLOAD_BASELINES=OFF')
cmake -G "Visual Studio 17 2022" -A x64 -S $Source -B $Output @options
if ($LASTEXITCODE) { throw 'Pulse configure failed' }
cmake --build $Output --target Pulse --config Release
if ($LASTEXITCODE) { throw 'Pulse build failed' }
