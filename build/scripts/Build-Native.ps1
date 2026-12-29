param([Parameter(Mandatory)][string]$PulseDir)
$ErrorActionPreference = 'Stop'
$PulseDir = (Resolve-Path -LiteralPath $PulseDir).Path
Push-Location "$PSScriptRoot\..\.."
try {
    cmake --preset win64-release-offline -DOMEGA_WITH_PULSE=ON "-DPulse_DIR=$PulseDir"
    if ($LASTEXITCODE) { throw 'Configure failed' }
    cmake --build --preset win64-release
    if ($LASTEXITCODE) { throw 'Build failed' }
    ctest --preset win64-contract
    if ($LASTEXITCODE) { throw 'Coordinator tests failed' }
} finally { Pop-Location }
