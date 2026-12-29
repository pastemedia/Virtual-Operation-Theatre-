$ErrorActionPreference='Stop'
foreach ($file in Get-ChildItem "$PSScriptRoot/../build/scripts/*.ps1") {
    $parseErrors=$null
    [void][System.Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$null,[ref]$parseErrors)
    if ($parseErrors) { throw ($parseErrors | Out-String) }
    Write-Output "Parsed $($file.Name)"
}
[xml]$wix = Get-Content -Raw "$PSScriptRoot/../build/installer/Diagnostics.wxs"
if ($wix.Wix.Package.Scope -ne 'perMachine') { throw 'Expected machine installation' }
