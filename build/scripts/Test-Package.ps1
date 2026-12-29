# Run on the trusted signing host and again on the lab VM before installation.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Msi,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$MsiSha256,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{40}$')][string]$Certificate
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$package = Get-Item -LiteralPath $Msi
if ($package.Extension -ne '.msi' -or ($package.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'A regular MSI is required'
}
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $package.FullName).Hash
if ($hash -ne $MsiSha256) { throw 'Unexpected installer digest' }
$signature = Get-AuthenticodeSignature -LiteralPath $package.FullName
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $Certificate) {
    throw 'Unexpected installer signer or untrusted package'
}
[pscustomobject]@{ installer=$hash; signer=$signature.SignerCertificate.Thumbprint; checkedUtc=[datetime]::UtcNow.ToString('o') }
