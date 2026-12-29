# Parse a single Godot trial separately from functional and platform acceptance.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Log,
      [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{32}$')][string]$Session)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$lines = Get-Content -LiteralPath $Log
$timing = @($lines | Where-Object { $_ -match '^TIMING ' })
$completed = @($lines | Where-Object { $_ -match '^LIVE PASS ' })
if ($timing.Count -ne 1 -or $completed.Count -ne 1 -or
    $completed[0] -notmatch "^LIVE PASS $Session 100 windows, 2 s, pause/resume, five channels$") {
    throw 'Expected one completed 100-window trial matching the requested session'
}
$stats = $timing[0].Substring(7) | ConvertFrom-Json
foreach ($name in 'p50_ms','p95_ms','p99_ms','wall_ms') {
    $value = $stats.$name
    if (($value -isnot [long] -and $value -isnot [int]) -or $value -lt 0) {
        throw "Invalid timing measurement $name"
    }
}
if ($stats.p50_ms -gt $stats.p95_ms -or $stats.p95_ms -gt $stats.p99_ms -or
    $stats.p99_ms -gt $stats.wall_ms -or $stats.wall_ms -eq 0) {
    throw 'Invalid timing order'
}
$components = @($lines | Where-Object { $_ -match '^STAGES ' })
$stages = $null
if ($components.Count) {
    if ($components.Count -ne 1) { throw 'Duplicate stage profile' }
    $stages = $components[0].Substring(7) | ConvertFrom-Json
    if ($stages.session -cne $Session -or $stages.windows -ne 100) { throw 'Stage profile mismatch' }
    foreach ($name in 'sofa_p95','pulse_p95','record_p95','other_p95') {
        $v = $stages.$name
        if (($v -isnot [double] -and $v -isnot [long] -and $v -isnot [int]) -or
            [double]::IsNaN($v) -or $v -lt 0 -or $v -gt ($stats.p95_ms + 2)) {
            throw "Invalid timing component $name"
        }
    }
}
[pscustomobject]@{stages=$stages; session=$Session; windows=100; p50_ms=$stats.p50_ms; p95_ms=$stats.p95_ms
    p99_ms=$stats.p99_ms; wall_ms=$stats.wall_ms; below100ms=($stats.p95_ms -lt 100)}
