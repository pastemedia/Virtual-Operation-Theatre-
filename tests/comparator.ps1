$ErrorActionPreference='Stop'
$test="$PSScriptRoot/../build/scripts/Resolve-Comparator.ps1"
$local=& $test
if ($local.Source -ne 'local-fixture') {throw 'Wrong default'}
$inputPath="$PSScriptRoot/comparator.ps1"
$hash=(Get-FileHash -LiteralPath $inputPath).Hash
if ((& $test $inputPath $hash 'Fixture' '1e-6').Source -ne 'external-pending-review') {throw 'Unexpected provenance'}
foreach ($argsList in @(@($local.Path,$local.Hash,'Fixture','0'),@($inputPath,$hash,'','1'),@($inputPath,$hash,'Fixture','NaN'),@($inputPath,$hash,'Fixture','-1'),@($inputPath,$local.Hash,'Fixture','0'))) {
    $failed=$false
    try { $null=& $test @argsList } catch { $failed=$true }
    if (!$failed) {throw 'Invalid comparator accepted'}
}
'PASS default, external metadata, digest, tolerance and reviewer controls'
