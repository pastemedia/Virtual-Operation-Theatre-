param(
    [Parameter(Mandatory)][string]$Runtime,
    [Parameter(Mandatory)][string]$GodotExe,
    [Parameter(Mandatory)][string]$Stage,
    [Parameter(Mandatory)][string]$Inventory
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
if ((Test-Path -LiteralPath $Stage) -or (Test-Path -LiteralPath $Inventory)) { throw 'Use new paths' }
$page = Join-Path $root 'evidence/dashboard.html'
if (-not (Test-Path -LiteralPath $page)) { $page = Join-Path $root 'out/results51/dashboard.html' }
$null = & "$PSScriptRoot/Test-Dashboard.ps1" -Page $page
foreach ($file in (Get-ChildItem -LiteralPath $Runtime -Force -Recurse)) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Linked files not supported' }
}
Copy-Item -LiteralPath $Runtime -Destination $Stage -Recurse
$Stage = (Resolve-Path -LiteralPath $Stage).Path
$expectedWorker = (Get-Content -Raw -LiteralPath "$Stage/workers/physiology/runtime.json" | ConvertFrom-Json).'PulseWorker.exe'
if (-not $expectedWorker) { throw 'Missing Pulse worker inventory' }
cmake --install "$root/out/windows" --config Release --prefix $Stage
if ($LASTEXITCODE) { throw 'Native installation failed' }
if ((Get-FileHash -LiteralPath "$Stage/workers/physiology/PulseWorker.exe" -Algorithm SHA256).Hash -ne $expectedWorker) {
    throw 'Installed worker differs from inventoried build. Regenerate the Pulse tree with the same executable.'
}
[IO.Directory]::CreateDirectory("$Stage/ui") | Out-Null
Copy-Item -LiteralPath $GodotExe -Destination "$Stage/ui/Godot.exe"
[IO.Directory]::CreateDirectory("$Stage/evidence") | Out-Null
Copy-Item -LiteralPath $page -Destination "$Stage/evidence/dashboard.html" -Force
foreach ($name in @('build/scripts/verify_fem.py','Anatomy.cmd','build/scripts/anatomy.py','Dashboard.cmd','apps/godot/dashboard.tscn','apps/godot/renderer_probe.gd','apps/godot/dashboard.gd','build/scripts/reports.py','FEM.cmd','apps/godot/fem.tscn','apps/godot/fem.gd','python/mechanics/fem.py',
    'Depth.cmd','apps/godot/scope.tscn','apps/godot/scope.gd','apps/godot/volume.gd',
    'Live.cmd','apps/godot/live.gd','apps/godot/live.tscn','apps/godot/project.godot',
    'build/scripts/live.py','build/scripts/verify_live.py','python/mechanics/live.py','third_party.lock.json','tests/fixtures/reference.json','python/mechanics/trace.py','python/mechanics/inventory.py','build/scripts/diagnose.py')) {
    $target = Join-Path $Stage $name
    [IO.Directory]::CreateDirectory((Split-Path $target)) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $name) -Destination $target
}
$files = @(Get-ChildItem -LiteralPath $Stage -Force -Recurse -File | Sort-Object FullName | ForEach-Object {
    [ordered]@{path=$_.FullName.Substring($Stage.Length+1).Replace('\','/'); sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash}
})
ConvertTo-Json -InputObject $files | Set-Content -LiteralPath $Inventory -Encoding UTF8
Write-Output 'Review inventory, rights and hashes independently before packaging.'
Get-FileHash -LiteralPath $Inventory -Algorithm SHA256
