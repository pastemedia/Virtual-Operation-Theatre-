[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$SofaRoot,
    [Parameter(Mandatory)][string]$PulseWorker,
    [Parameter(Mandatory)][string]$PulseData,
    [Parameter(Mandatory)][string]$Baseline,
    [Parameter(Mandatory)][string]$Output
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
if ($os.ProductType -ne 1 -or [int]$os.BuildNumber -lt 22000 -or
    $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Windows 11 x64 required' }
$Python = (Resolve-Path -LiteralPath $Python).Path
$SofaRoot = (Resolve-Path -LiteralPath $SofaRoot).Path
$PulseWorker = (Resolve-Path -LiteralPath $PulseWorker).Path
if (Test-Path -LiteralPath $Output) { throw 'Choose a new evidence folder' }
$workstation = & "$PSScriptRoot/Get-WorkstationEvidence.ps1"
$oldPath = $env:Path
try {
    $env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
    & $Python -I -B "$PSScriptRoot\diagnose.py" --sofa $SofaRoot --python $Python --pulse $PulseWorker --data $PulseData --baseline $Baseline --output $Output --reference "$PSScriptRoot/../../tests/fixtures/reference.json" --tolerance-m 1e-12
    $status = $LASTEXITCODE
    if (-not (Test-Path -LiteralPath "$Output\report.json")) { throw 'Incomplete evidence' }
    [ordered]@{
        Workstation = $workstation
        OS = $os.Caption
        Build = $os.BuildNumber
        GPU = @(Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion)
        CPU = @(Get-CimInstance Win32_Processor | Select-Object Name, NumberOfCores)
        RAM = (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory
        Administrator = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        Binaries = @(Get-FileHash -LiteralPath @($Python,$PulseWorker) -Algorithm SHA256)
    } | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 "$Output\windows.json"
    if ($status -ne 0) { throw "Probe failed. Inspect $Output" }
    Write-Output 'Engine probes completed. W01-W04 require separate evidence review.'
} finally {
    $env:Path = $oldPath
}
