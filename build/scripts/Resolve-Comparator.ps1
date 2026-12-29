# The bundled engineering trace is never an independent reference.
param([string]$Reference, [string]$ExpectedHash, [string]$Reviewer, [string]$Tolerance)
$ErrorActionPreference='Stop'
$fixture=Join-Path $PSScriptRoot '../../tests/fixtures/reference.json'
$local=(Get-FileHash -LiteralPath $fixture -Algorithm SHA256).Hash
if (!$Reference -and !$ExpectedHash -and !$Reviewer -and !$Tolerance) {
    return [pscustomobject]@{Path=$fixture;Hash=$local;Tolerance='1e-12';Source='local-fixture';Reviewer=$null}
}
if (!$Reference -or $ExpectedHash -notmatch '^[a-fA-F0-9]{64}$' -or [string]::IsNullOrWhiteSpace($Reviewer)) {
    throw 'Provide the reference, preapproved SHA256, reviewer and tolerance in metres together'
}
$value=0.0
if (![double]::TryParse($Tolerance,[Globalization.NumberStyles]::Float,[Globalization.CultureInfo]::InvariantCulture,[ref]$value) -or
    [double]::IsInfinity($value) -or [double]::IsNaN($value) -or $value -lt 0) { throw 'Invalid tolerance' }
$path=(Resolve-Path -LiteralPath $Reference).Path
$hash=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash
if ($hash -ne $ExpectedHash -or $hash -eq $local) { throw 'Unexpected digest or bundled reference' }
[pscustomobject]@{Path=$path;Hash=$hash;Tolerance=$Tolerance;Source='external-pending-review';Reviewer=$Reviewer}
