$ErrorActionPreference='Stop'
$scriptPath="$PSScriptRoot/../build/scripts/Measure-LiveTiming.ps1"
$session='a'*32
$log=[System.IO.Path]::GetTempFileName()
$complete="LIVE PASS $session 100 windows, 2 s, pause/resume, five channels"
$valid='TIMING {"p50_ms":23,"p95_ms":99,"p99_ms":126,"wall_ms":3000}'
try {
    $stage='STAGES {"windows":100,"sofa_p95":12.1,"pulse_p95":15,"record_p95":3,"other_p95":2,"session":"'+$session+'"}'
    $stage,$valid,$complete | Set-Content -LiteralPath $log
    $profile=& $scriptPath -Log $log -Session $session
    if ($profile.stages.sofa_p95 -ne 12.1) { throw 'Stage profile lost' }
    foreach ($invalid in $stage.Replace('12.1','-1'),$stage.Replace('12.1','120'),$stage.Replace('100','99'),$stage.Replace($session,('c'*32)),"$stage`n$stage") {
        $invalid,$valid,$complete | Set-Content -LiteralPath $log
        $rejected=$false
        try { $null=& $scriptPath -Log $log -Session $session } catch { $rejected=$true }
        if (-not $rejected) { throw 'Accepted invalid stage profile' }
    }
    Write-Output 'PASS timing profile, bounds, count, duplicates and session binding'
    foreach ($p95 in 99,100,101) {
        $valid.Replace('99,',"$p95,"),$complete | Set-Content -LiteralPath $log
        $result=& $scriptPath -Log $log -Session $session
        if ($result.below100ms -ne ($p95 -lt 100)) { throw 'Incorrect threshold' }
    }
    foreach ($bad in @($valid.Replace('99,','5,'),$valid.Replace('99,','"99",'),
            $valid.Replace('23,','-1,'),"$valid`n$valid",'TIMING {}','')) {
        $bad,$complete | Set-Content -LiteralPath $log
        $rejected=$false
        try { $null=& $scriptPath -Log $log -Session $session } catch { $rejected=$true }
        if (-not $rejected) { throw "Accepted invalid data $bad" }
    }
    $valid,$complete | Set-Content -LiteralPath $log
    $rejected=$false
    try { $null=& $scriptPath -Log $log -Session ('b'*32) } catch { $rejected=$true }
    if (-not $rejected) { throw 'Accepted wrong session' }
    Write-Output 'PASS timing threshold, measurement types, ordering, missing and duplicate records and session binding'
} finally {
    [System.IO.File]::Delete($log)
}
$summarize="$PSScriptRoot/../build/scripts/Summarize-LiveTiming.ps1"
$a=[pscustomobject]@{ session='a'*32; windows=100; below100ms=$true; p95_ms=65; wall_ms=1980 }
$b=[pscustomobject]@{ session='b'*32; windows=100; below100ms=$false; p95_ms=102; wall_ms=3020 }
$summary=& $summarize -Trials @($a,$b) -Expected 2
if ($summary.windows -ne 200 -or $summary.withinTwoSeconds -ne 1 -or
    $summary.missedSessions[0] -ne $b.session -or $summary.worstP95ms -ne 102 -or
    $summary.bestP95ms -ne 65) { throw 'Incorrect timing summary' }
foreach ($case in @(@($a,$a),@($a,$b,$a))) {
    $rejected=$false
    try { $null=& $summarize -Trials $case -Expected 2 } catch { $rejected=$true }
    if (-not $rejected) { throw 'Accepted duplicate or incorrect trial count' }
}
Write-Output 'PASS repeated sessions, trial count, p95 range and duration summary'
$c=[pscustomobject]@{ session='c'*32; windows=100; below100ms=$true; p95_ms=99; wall_ms=2001 }
$d=[pscustomobject]@{ session='d'*32; windows=100; below100ms=$false; p95_ms=100; wall_ms=2000 }
$r=& $summarize -Trials @($a,$c,$d) -Expected 3
if ($r.bothTargetsMet -ne 1 -or $r.allTimingTargetsMet -or $r.slowSessions[0] -ne $c.session) { throw 'Incorrect combined gate' }
$c.wall_ms=2000
$r=& $summarize -Trials @($a,$c) -Expected 2
if (-not $r.allTimingTargetsMet) { throw 'Incorrect exact duration boundary' }
foreach ($value in 0,1,'1999',-20) {
    $c.wall_ms=$value
    $rejected=$false
    try { $null=& $summarize -Trials @($a,$c) -Expected 2 } catch { $rejected=$true }
    if (-not $rejected) { throw 'Accepted invalid wall time' }
}
Write-Output 'PASS combined timing criteria, exact boundaries and invalid duration rejection'
