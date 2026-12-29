# Summarize independent validated trials without pooling or averaging percentiles.
[CmdletBinding()]
param([Parameter(Mandatory)][object[]]$Trials,
      [Parameter(Mandatory)][ValidateRange(1,20)][int]$Expected)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($Trials.Count -ne $Expected) { throw 'Incomplete trial series' }
$seen = @{}
foreach ($trial in $Trials) {
    if ($trial.session -notmatch '^[a-f0-9]{32}$' -or $seen.ContainsKey($trial.session)) {
        throw 'Missing or repeated session'
    }
    $seen[$trial.session] = $true
    foreach ($field in 'p95_ms','wall_ms') {
        $value=$trial.$field
        if (($value -isnot [long] -and $value -isnot [int]) -or $value -lt 0) {
            throw "Invalid trial measurement $field"
        }
    }
    if ($trial.wall_ms -lt 1 -or $trial.wall_ms -lt $trial.p95_ms -or $trial.below100ms -isnot [bool]) {
        throw 'Invalid elapsed time or status'
    }
    if ($trial.windows -ne 100 -or $trial.below100ms -ne ($trial.p95_ms -lt 100)) {
        throw 'Inconsistent timing status'
    }
}
$range = $Trials | Measure-Object -Property p95_ms -Minimum -Maximum
[pscustomobject]@{
    trials=$Trials.Count
    windows=100*$Trials.Count
    bestP95ms=$range.Minimum
    worstP95ms=$range.Maximum
    missedSessions=@($Trials | Where-Object { -not $_.below100ms } | ForEach-Object { $_.session })
    slowSessions=@($Trials | Where-Object { $_.wall_ms -gt 2000 } | ForEach-Object { $_.session })
    bothTargetsMet=@($Trials | Where-Object { $_.below100ms -and $_.wall_ms -le 2000 }).Count
    allTimingTargetsMet=(@($Trials | Where-Object { -not $_.below100ms -or $_.wall_ms -gt 2000 }).Count -eq 0)
    withinTwoSeconds=@($Trials | Where-Object { $_.wall_ms -le 2000 }).Count
}
