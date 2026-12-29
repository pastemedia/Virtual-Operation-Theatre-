# Lab diagnostics only. Use WiX 5+, Windows SDK signtool and a reviewed runtime tree.
[CmdletBinding(DefaultParameterSetName='Build')]
param(
    [Parameter(Mandatory)][string]$Stage,
    [Parameter(Mandatory)][string]$Inventory,
    [Parameter(Mandatory)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$InventorySha256,
    [Parameter(Mandatory,ParameterSetName='Build')][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$Certificate,
    [Parameter(Mandatory,ParameterSetName='Build')][string]$Output,
    [Parameter(Mandatory,ParameterSetName='Check')][switch]$CheckOnly
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$Stage = (Resolve-Path -LiteralPath $Stage).Path.TrimEnd('\')
if ($PSCmdlet.ParameterSetName -eq 'Build') {
    if (Test-Path -LiteralPath $Output) { throw 'Output already exists' }
    if ([IO.Path]::GetExtension($Output) -ne '.msi') { throw 'Expected .msi output' }
}
if ((Get-FileHash -LiteralPath $Inventory -Algorithm SHA256).Hash -ne $InventorySha256) {
    throw 'Inventory digest mismatch'
}
$expected = @{}
foreach ($entry in (Get-Content -Raw -LiteralPath $Inventory | ConvertFrom-Json)) {
    $expected.Add($entry.path, $entry.sha256)
}
$fileCount = $expected.Count
$required = @('evidence/dashboard.html','build/scripts/verify_fem.py','Anatomy.cmd','build/scripts/anatomy.py','Dashboard.cmd','apps/godot/dashboard.tscn','apps/godot/dashboard.gd','build/scripts/reports.py','FEM.cmd','apps/godot/fem.tscn','apps/godot/fem.gd','python/mechanics/fem.py',
    'Depth.cmd','apps/godot/scope.tscn','apps/godot/scope.gd','apps/godot/volume.gd',
    'Live.cmd','apps/godot/live.gd','apps/godot/live.tscn','apps/godot/project.godot',
    'build/scripts/live.py','build/scripts/verify_live.py','python/mechanics/live.py','core/OmegaClock.dll','ui/Godot.exe',
    'OmegaDiagnostics.exe','third_party.lock.json','tests/fixtures/reference.json','build/scripts/diagnose.py',
    'python/mechanics/trace.py','python/mechanics/inventory.py',
    'workers/mechanics/runtime.json','workers/mechanics/python/python.exe','workers/physiology/PulseWorker.exe','workers/physiology/runtime.json',
    'workers/physiology/data/states/StandardMale.json',
    'workers/mechanics/sofa/plugins/SofaPython3/lib/python3/site-packages/Sofa/Core.cp312-win_amd64.pyd')
foreach ($name in $required) {
    if (-not $expected.ContainsKey($name)) { throw "Required file missing $name" }
}
foreach ($file in (Get-ChildItem -LiteralPath $Stage -Force -Recurse)) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked input rejected' }
    if ($file.PSIsContainer) { continue }
    $relative = $file.FullName.Substring($Stage.Length+1).Replace('\','/')
    if ($expected[$relative] -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
        throw "Unexpected or changed file $relative"
    }
    $expected.Remove($relative)
}
if ($expected.Count) { throw 'Incomplete stage' }
$dashboard = & "$PSScriptRoot/Test-Dashboard.ps1" -Page "$Stage/evidence/dashboard.html"
[xml]$manifest = Get-Content -Raw -LiteralPath "$PSScriptRoot/../installer/Diagnostics.wxs"
if ($dashboard.version -ne $manifest.Wix.Package.Version) { throw 'Dashboard and installer version mismatch' }
if ($PSCmdlet.ParameterSetName -eq 'Check') {
    if (-not $CheckOnly) { throw 'Specify CheckOnly or supply build parameters' }
    [pscustomobject]@{
        version=$dashboard.version
        scenes=$dashboard.scenes
        dashboardSha256=$dashboard.sha256
        inventorySha256=$InventorySha256
        files=$fileCount
        signed=$false
    }
    return
}
$temp = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString() + '.msi')
wix build "$PSScriptRoot\..\installer\Diagnostics.wxs" -arch x64 -d "Stage=$Stage" -o $temp
if ($LASTEXITCODE) { throw 'WiX build failed' }
signtool sign /fd SHA256 /sha1 $Certificate $temp
if ($LASTEXITCODE) { throw 'Signing failed' }
signtool verify /pa $temp
if ($LASTEXITCODE) { throw 'Installer verification failed' }
Move-Item -LiteralPath $temp -Destination $Output
Get-FileHash -LiteralPath $Output -Algorithm SHA256
