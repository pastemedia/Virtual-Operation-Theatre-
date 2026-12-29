# Standalone engineering probe. Inventory supplied by the locked mechanics builder.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Runtime,
    [Parameter(Mandatory)][string]$Output
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/../..").Path
$Runtime = (Resolve-Path -LiteralPath $Runtime).Path
if (Test-Path -LiteralPath $Output) { throw 'Choose a new evidence path' }
$lock = Get-Content -Raw -LiteralPath "$root/third_party.lock.json" | ConvertFrom-Json
$manifest = Join-Path $Runtime 'runtime.json'
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $manifest).Hash -ne $lock.mechanics.inventory_sha256) {
    throw 'Runtime inventory digest mismatch'
}
$entries = (Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json).PSObject.Properties
$count = 0
foreach ($file in Get-ChildItem -Recurse -LiteralPath $Runtime -Force) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected reparse point' }
    if ($file.PSIsContainer -or $file.FullName -eq $manifest) { continue }
    $key = $file.FullName.Substring($Runtime.Length+1).Replace('\','/')
    if (-not $entries[$key] -or $entries[$key].Value -ne (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash) {
        throw "Runtime changed at $key"
    }
    $count++
}
if ($count -ne @($entries).Count) { throw 'Incomplete runtime' }
if ($env:PROCESSOR_ARCHITECTURE -ne 'AMD64' -or [Environment]::OSVersion.Version.Build -lt 22000) {
    throw 'Run the standalone test on Windows 11 x64'
}
$python = Join-Path $Runtime 'python/python.exe'
$reference = Join-Path $root 'tests/fixtures/reference.json'
$oldPath = $env:Path
try {
    $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
    & $python -I -B "$PSScriptRoot/diagnose.py" --mechanics-only --sofa "$Runtime/sofa" --output $Output --reference $reference --tolerance-m 1e-12
    if ($LASTEXITCODE) { throw "Diagnostic probe failed. See $Output" }
    Write-Output "Probe evidence saved to $Output. W02 and W03 require independent review."
} finally { $env:Path = $oldPath }
