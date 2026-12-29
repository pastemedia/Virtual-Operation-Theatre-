# Run as an ordinary user on the disconnected acceptance VM, after MSI installation.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Inventory,
      [Parameter(Mandatory)][string]$Msi,
      [Parameter(Mandatory)][string]$MsiSha256,
      [Parameter(Mandatory)][string]$Certificate,
      [Parameter(Mandatory)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$InventorySha256,
      [ValidateRange(2,20)][int]$TrialCount=2)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
if ($os.ProductType -ne 1 -or [int]$os.BuildNumber -lt 22000 -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') {
    throw 'Requires Windows 11 x64'
}
if ((Test-Path 'HKCU:\Software\Wine') -or (Test-Path 'HKLM:\Software\Wine')) {
    throw 'Use a clean native Windows VM'
}
$workstation = & "$PSScriptRoot/Get-WorkstationEvidence.ps1"
$package = & "$PSScriptRoot/Test-Package.ps1" -Msi $Msi -MsiSha256 $MsiSha256 -Certificate $Certificate
if (([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Start the test under a standard account'
}
if (Get-NetAdapter | Where-Object Status -eq 'Up') { throw 'Disconnect the VM first' }
if ((Get-FileHash -LiteralPath $Inventory -Algorithm SHA256).Hash -ne $InventorySha256) { throw 'Inventory digest mismatch' }
$base = Join-Path $env:ProgramFiles 'Omega\VirtualOT Diagnostics'
function Test-Inventory {
    $expected = @{}
    foreach ($file in (Get-Content -Raw -LiteralPath $Inventory | ConvertFrom-Json)) {
        $expected.Add($file.path,$file.sha256)
    }
    foreach ($file in (Get-ChildItem -LiteralPath $base -Force -Recurse -File)) {
        $relative = $file.FullName.Substring($base.Length+1).Replace('\','/')
        if ($expected[$relative] -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
            throw "Installation mismatch $relative"
        }
        $expected.Remove($relative)
    }
    if ($expected.Count) { throw 'Missing installed files' }
}
Test-Inventory
$dashboardCheck = & "$PSScriptRoot/Test-Dashboard.ps1" -Page "$base/evidence/dashboard.html"
$folder = Join-Path $env:LOCALAPPDATA 'Omega/VirtualOT/diagnostics'
$existing = @()
if (Test-Path -LiteralPath $folder) { $existing = @(Get-ChildItem -Directory -LiteralPath $folder | Select-Object -ExpandProperty Name) }
& "$base/OmegaDiagnostics.exe"
if ($LASTEXITCODE) { throw "Diagnostics failed $LASTEXITCODE" }
$new = @(Get-ChildItem -Directory -LiteralPath $folder | Where-Object { $_.Name -notin $existing })
if ($new.Count -ne 1) { throw 'Expected one fresh evidence folder' }
$report = Get-Content -LiteralPath (Join-Path $new[0].FullName 'report.json') -Raw | ConvertFrom-Json
if ($report.probes.mechanics.status -ne 'PASS' -or $report.probes.physiology.status -ne 'PASS') { throw 'Incomplete probes' }
Start-Sleep -Seconds 2
if (Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$base\*" }) { throw 'Residual worker' }
if (Get-NetAdapter | Where-Object Status -eq 'Up') { throw 'Unexpected active adapter' }
Write-Output "Disconnected probe complete. Preserve $($new[0].FullName) and separately review monitored network traffic."
$evidence = $new[0].FullName
$renderLog = Join-Path $evidence 'renderer.log'
$arguments = '--audio-driver Dummy --log-file "{0}" --path "{1}\apps\godot" --script res://renderer_probe.gd' -f $renderLog,$base
$renderer = Start-Process -FilePath "$base/ui/Godot.exe" -ArgumentList $arguments -PassThru
$null = $renderer.Handle
if (!$renderer.WaitForExit(60000)) {
    $renderer.Kill()
    throw 'Renderer readback timed out'
}
if ($renderer.ExitCode -ne 0) { throw 'Godot framebuffer check failed' }
$readback = & "$PSScriptRoot/Read-RendererEvidence.ps1" -Log $renderLog
if ($readback.softwareDetected) { Write-Warning 'Software renderer detected. Hardware qualification remains open.' }
$workstation.rendererTested = $true
$workstation | Add-Member -NotePropertyName renderer -NotePropertyValue $readback
$workstation | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$evidence/workstation.json" -Encoding UTF8
$dashboardCheck | ConvertTo-Json | Set-Content -LiteralPath "$evidence/dashboard-structure.json" -Encoding UTF8
$live = Join-Path $env:LOCALAPPDATA 'Omega/VirtualOT/live'
$reference = Join-Path $evidence 'pulse1.csv'
$baseline = "$base/workers/physiology/data/states/StandardMale.json"
$timings = @()
foreach ($trial in 1..$TrialCount) {
    $before = @()
    if (Test-Path -LiteralPath $live) { $before = @(Get-ChildItem -Directory -LiteralPath $live | Select-Object -ExpandProperty Name) }
    $log = Join-Path $evidence "godot-$trial.log"
    $arguments = '--headless --log-file "{0}" --path "{1}\apps\godot" live.tscn -- --live-check' -f $log,$base
    $godot = Start-Process -FilePath "$base/ui/Godot.exe" -ArgumentList $arguments -PassThru
    $null = $godot.Handle
    if (-not $godot.WaitForExit(180000)) {
        $godot.Kill()
        throw 'Godot timed out'
    }
    if ($godot.ExitCode -ne 0) { throw 'Godot live test failed' }
    $fresh = @(Get-ChildItem -Directory -LiteralPath $live | Where-Object { $_.Name -notin $before })
    if ($fresh.Count -ne 1 -or $fresh[0].Name -notmatch '^[0-9a-f]{32}$') { throw 'Expected one new session' }
    if (-not (Select-String -LiteralPath $log -SimpleMatch "LIVE PASS $($fresh[0].Name) ")) { throw 'Missing Godot completion' }
    Start-Sleep -Seconds 2
    if (Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$base\*" }) { throw 'Residual live process' }
    $journal = Join-Path $fresh[0].FullName 'live.sqlite'
    $summary = & "$base/workers/mechanics/python/python.exe" -I -B "$base/build/scripts/verify_live.py" $journal $reference $baseline
    if ($LASTEXITCODE) { throw 'Journal failed validation' }
    $verified = ($summary -join [Environment]::NewLine) | ConvertFrom-Json
    if ($verified.placed -ne 2 -or $null -eq $verified.pad -or $verified.completed_pairs -ne 3 -or $verified.baseline_sha256 -ne $report.baseline) {
        throw 'Missing deformation, wrong phantom or baseline'
    }
    $stats = & "$PSScriptRoot/Measure-LiveTiming.ps1" -Log $log -Session $fresh[0].Name
    if (-not $stats.stages) { throw 'Missing installed runtime stage profile' }
    $timings += $stats
    if (-not $stats.below100ms) { Write-Warning 'Missed engineering p95 latency goal' }
    $summary | Set-Content -LiteralPath "$evidence/live-$trial.json" -Encoding UTF8
    Write-Output "Preserve $($fresh[0].FullName)"
}
$depthLog = Join-Path $evidence 'depth.log'
$arguments = '--headless --log-file "{0}" --path "{1}\apps\godot" scope.tscn -- --depth-check' -f $depthLog,$base
$depth = Start-Process -FilePath "$base/ui/Godot.exe" -ArgumentList $arguments -PassThru
$null = $depth.Handle
if (-not $depth.WaitForExit(120000)) {
    $depth.Kill()
    throw 'Depth lab timed out'
}
if ($depth.ExitCode -ne 0 -or -not (Select-String -LiteralPath $depthLog -SimpleMatch 'DEPTH PASS')) {
    throw 'Depth transfer or volume checks failed'
}

$femLog = Join-Path $evidence 'fem.log'
$previous = @(Get-ChildItem -Directory -LiteralPath $live | Select-Object -ExpandProperty Name)
$arguments = '--headless --log-file "{0}" --path "{1}\apps\godot" fem.tscn -- --fem-check' -f $femLog,$base
$fem = Start-Process -FilePath "$base/ui/Godot.exe" -ArgumentList $arguments -PassThru
$null = $fem.Handle
if (-not $fem.WaitForExit(180000)) {
    $fem.Kill()
    throw 'FEM test timed out'
}
$fresh = @(Get-ChildItem -Directory -LiteralPath $live | Where-Object { $_.Name -notin $previous })
if ($fem.ExitCode -ne 0 -or $fresh.Count -ne 1 -or -not (Select-String -LiteralPath $femLog -SimpleMatch "FEM STOP $($fresh[0].Name) frames 100")) {
    throw 'Missing complete FEM session'
}
Start-Sleep -Seconds 2
if (Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$base\*" }) { throw 'Residual FEM worker' }
$journal = Join-Path $fresh[0].FullName 'live.sqlite'
$result = & "$base/workers/mechanics/python/python.exe" -I -B "$base/build/scripts/verify_fem.py" $journal $reference $baseline
if ($LASTEXITCODE) { throw 'FEM journal verification failed' }
$result | Set-Content -LiteralPath "$evidence/fem.json" -Encoding UTF8
Write-Output "Preserve $($fresh[0].FullName)"

$dashboardLog = Join-Path $evidence 'dashboard.log'
$arguments = '--headless --log-file "{0}" --path "{1}\apps\godot" dashboard.tscn -- --dashboard-check' -f $dashboardLog,$base
$dashboard = Start-Process -FilePath "$base/ui/Godot.exe" -ArgumentList $arguments -PassThru
$null = $dashboard.Handle
if (-not $dashboard.WaitForExit(60000)) {
    $dashboard.Kill()
    throw 'Dashboard timed out'
}
if ($dashboard.ExitCode -ne 0 -or -not (Select-String -LiteralPath $dashboardLog -Pattern 'DASHBOARD PASS rows [1-9]')) {
    throw 'Missing dashboard history'
}
$rows = & "$base/workers/mechanics/python/python.exe" -I -B "$base/build/scripts/reports.py"
if ($LASTEXITCODE) { throw 'Session summary failed' }
$latest = @(($rows -join [Environment]::NewLine | ConvertFrom-Json) | Where-Object { $_.session -eq $fresh[0].Name })
if ($latest.Count -ne 1 -or $latest[0].mode -ne 'fem' -or $latest[0].status -ne 'finished' -or $latest[0].seconds -ne 2) {
    throw 'Dashboard missing verified FEM trial'
}
$latest | ConvertTo-Json | Set-Content -LiteralPath "$evidence/dashboard.json" -Encoding UTF8
Test-Inventory
if (Get-NetAdapter | Where-Object Status -eq 'Up') { throw 'Unexpected active adapter' }
$performance=& "$PSScriptRoot/Summarize-LiveTiming.ps1" -Trials $timings -Expected $TrialCount
if (-not $performance.allTimingTargetsMet) {
    Write-Warning "Timing targets missed. $($performance.bothTargetsMet) of $TrialCount sessions met both targets."
}
[ordered]@{ package=$package; gpu=@(Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion)
    cpu=@(Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores)
    memoryBytes=(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory
    timing=$timings
    timingSummary=$performance
    bothBelow100ms=($timings[0].below100ms -and $timings[1].below100ms)
    allBelow100ms=(@($timings | Where-Object { -not $_.below100ms }).Count -eq 0)
    build=$os.BuildNumber; os=$os.Caption; inventory=$InventorySha256; trials=$TrialCount; utc=[datetime]::UtcNow.ToString('o') } |
    ConvertTo-Json -Depth 4 | Set-Content -LiteralPath "$evidence/live-host.json" -Encoding UTF8
Write-Output 'Installed functional checks passed. See live-host.json for timing results. Independent review required.'
