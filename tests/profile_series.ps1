# Validate multi-session console captures in capture order.
[CmdletBinding()]
param([Parameter(Mandatory)][string[]]$Logs,
      [ValidateRange(1,20)][int]$Expected=5)
$ErrorActionPreference='Stop'
$temporary=[IO.Path]::GetTempFileName()
$pending=@()
try {
    $trials=@(foreach ($log in $Logs) {
        foreach ($line in Get-Content -LiteralPath $log) {
            if ($line -match '^(STAGES|TIMING) ') { $pending += $line }
            if ($line -match '^LIVE PASS ([a-f0-9]{32}) ') {
                $session=$Matches[1]
                ($pending + $line) | Set-Content -LiteralPath $temporary
                $trial=& "$PSScriptRoot/../build/scripts/Measure-LiveTiming.ps1" -Log $temporary -Session $session
                if (-not $trial.stages) { throw 'Profile missing' }
                $trial
                $pending=@()
            }
        }
        if ($pending.Count) { throw 'Incomplete session in log' }
    })
    $summary=& "$PSScriptRoot/../build/scripts/Summarize-LiveTiming.ps1" -Trials $trials -Expected $Expected
    [pscustomobject]@{summary=$summary;trials=$trials} | ConvertTo-Json -Depth 5
} finally {
    [IO.File]::Delete($temporary)
}
