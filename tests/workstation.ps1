# Isolated CIM fixtures exercise classification and real temporary file readback.
$ErrorActionPreference='Stop'
$originalPath=$env:LOCALAPPDATA
$arch=$env:PROCESSOR_ARCHITECTURE
$dir=[IO.Directory]::CreateDirectory((Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString('N'))))
function Get-CimInstance([string]$ClassName) {
    switch ($ClassName) {
        'Win32_OperatingSystem' { [pscustomobject]@{ProductType=1;BuildNumber=$build} }
        'Win32_VideoController' { [pscustomobject]@{Name='Fixture';DriverVersion='1.0';CurrentHorizontalResolution=1920;CurrentVerticalResolution=$height;CurrentRefreshRate=60;ConfigManagerErrorCode=$code} }
        default { throw 'Unexpected query' }
    }
}
try {
    $env:LOCALAPPDATA=$dir.FullName
    $env:PROCESSOR_ARCHITECTURE='AMD64'
    $test=Join-Path $PSScriptRoot '../build/scripts/Get-WorkstationEvidence.ps1'
    $build=22631
    $height=1080
    $code=0
    $a=& $test
    if ($a.activeAdapterCount -ne 1 -or !$a.localWriteReadback -or $a.rendererTested -or $a.availableBytes -le 0) { throw 'Unexpected evidence' }
    $code=43
    if ((& $test).activeAdapterCount -ne 0) { throw 'Faulted GPU counted' }
    $height=0
    $code=0
    if ((& $test).displayEvidence -ne 'review-required') { throw 'Missing display accepted' }
    $build=19045
    $rejected=$false
    try { $null=& $test } catch { $rejected=$_.Exception.Message -eq 'Windows 11 x64 required' }
    if (!$rejected -or $dir.GetFiles().Length) { throw 'OS or cleanup check failed' }
    'PASS fixture display mode, driver failure, absent mode, old OS, file readback and cleanup'
} finally {
    $env:LOCALAPPDATA=$originalPath
    $env:PROCESSOR_ARCHITECTURE=$arch
    $dir.Delete()
}
$log=[IO.Path]::GetTempFileName()
try {
    $reader=Join-Path $PSScriptRoot '../build/scripts/Read-RendererEvidence.ps1'
    $row='OMEGA_RENDER {"adapter":"llvmpipe","api":"4.5","driver":"opengl3","display":"Windows","verifiedFrames":2}'
    $row=$row.Replace('"verifiedFrames"', '"intervalsUs":[' + ((1..60) -join ',') + '],"verifiedFrames"')
    Set-Content -LiteralPath $log -Value $row

    $result=& $reader $log
    if ($result.p95FrameMs -ne 0.057 -or $result.medianFrameMs -ne 0.0305 -or $result.maxFrameMs -ne 0.060) { throw 'Bad percentile' }
    Set-Content -LiteralPath $log -Value $row.Replace('[1,2,3,4,','[16666,16667,33333,33334,')
    $boundary=& $reader $log
    if ($boundary.over60HzBudget -ne 3 -or $boundary.over30HzBudget -ne 1) { throw 'Bad frame budget counts' }
    'PASS frame budgets at 60 and 30 Hz'
    if (!$result.softwareDetected -or !$result.hardwareReviewRequired) { throw 'Software adapter missed' }
    foreach ($bad in @($row.Replace('[1,','['),$row.Replace('[1,','[0,'),$row.Replace('[1,','["1",'),'',"$row`n$row",$row.Replace('Windows','X11'),$row.Replace(':2}',':1}'),$row.Replace(':2}',':"2"}'))) {
        Set-Content -LiteralPath $log -Value $bad
        $rejected=$false
        try { $null=& $reader $log } catch { $rejected=$true }
        if (!$rejected) { throw "Invalid renderer log accepted $bad" }
    }
    'PASS renderer fixtures, software warning, duplicate, missing, non-Windows and invalid frame count'
} finally { [IO.File]::Delete($log) }
