param([Parameter(Mandatory)][string]$Log)
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$rows=@(Get-Content -LiteralPath $Log | Where-Object { $_ -cmatch '^OMEGA_RENDER ' })
if ($rows.Count -ne 1) { throw 'Expected one renderer readback' }
$r=$rows[0].Substring('OMEGA_RENDER '.Length) | ConvertFrom-Json
if ($r.display -ne 'Windows' -or $r.verifiedFrames -isnot [long] -and $r.verifiedFrames -isnot [int] -or
    $r.verifiedFrames -ne 2 -or !$r.adapter -or !$r.api -or !$r.driver) {
    throw 'Missing native Windows renderer evidence'
}
if ($r.intervalsUs -isnot [array] -or $r.intervalsUs.Count -ne 60) { throw 'Expected 60 frame intervals' }
foreach ($sample in $r.intervalsUs) {
    if (($sample -isnot [int] -and $sample -isnot [long]) -or $sample -le 0) { throw 'Invalid frame interval' }
}
$ordered=@($r.intervalsUs | Sort-Object)
[pscustomobject]@{
    frameSamples=$ordered.Count
    over60HzBudget=@($ordered | Where-Object { $_ -gt (1000000.0/60) }).Count
    over30HzBudget=@($ordered | Where-Object { $_ -gt (1000000.0/30) }).Count
    medianFrameMs=(($ordered[29]+$ordered[30])/2000.0)
    p95FrameMs=($ordered[56]/1000.0)
    maxFrameMs=($ordered[59]/1000.0)
    adapter=$r.adapter
    api=$r.api
    driver=$r.driver
    display=$r.display
    verifiedFrames=$r.verifiedFrames
    softwareDetected=($r.adapter -match 'llvmpipe|softpipe|swiftshader|basic render|GDI Generic|WARP')
    hardwareReviewRequired=$true
}
