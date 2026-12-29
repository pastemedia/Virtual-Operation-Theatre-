# Capture configuration without device serial numbers, account names or user paths.
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
if ($os.ProductType -ne 1 -or [int]$os.BuildNumber -lt 22000 -or
    $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw 'Windows 11 x64 required' }
$video = @(Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion,
    CurrentHorizontalResolution,CurrentVerticalResolution,CurrentRefreshRate,ConfigManagerErrorCode)
$active = @($video | Where-Object {
    $_.CurrentHorizontalResolution -gt 0 -and $_.CurrentVerticalResolution -gt 0 -and
    $_.ConfigManagerErrorCode -eq 0 -and $_.DriverVersion
})
$local = [IO.Path]::GetFullPath($env:LOCALAPPDATA)
$drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($local))
$probe = Join-Path $local ('Omega-write-' + [guid]::NewGuid().ToString('N') + '.tmp')
$stream = [IO.File]::Open($probe,'CreateNew','ReadWrite','None')
try {
    $stream.WriteByte(42)
    $stream.Flush()
    $stream.Position = 0
    if ($stream.ReadByte() -ne 42) { throw 'Local application data readback failed' }
} finally {
    $stream.Dispose()
    [IO.File]::Delete($probe)
}
[pscustomobject]@{
    utc=[datetime]::UtcNow.ToString('o')
    build=$os.BuildNumber
    architecture=$env:PROCESSOR_ARCHITECTURE
    localWriteReadback=$true
    availableBytes=$drive.AvailableFreeSpace
    adapters=$video
    activeAdapterCount=$active.Count
    displayEvidence=if ($active.Count) { 'mode-reported' } else { 'review-required' }
    rendererTested=$false
}
