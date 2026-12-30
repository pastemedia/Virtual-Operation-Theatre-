# Structural deployment check. The signed inventory is verified separately.
param([Parameter(Mandatory)][string]$Page)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$path = (Resolve-Path -LiteralPath $Page).Path
$html = [IO.File]::ReadAllText($path)
if (-not $html.TrimEnd().EndsWith("</script></html>",[StringComparison]::Ordinal)) { throw "Truncated dashboard" }
foreach ($marker in @('<meta name="omega-version" content="5.5.0">','id="emergency"','id="assessed"','id="scorecard"','id="continuous"','id="resumeOrgan"','id="caseStart"','id="arc"','value="team"','value="exposure"','value="recheck"','id="reviewCue"','id="perfused"','id="organLab"','id="detail"','Content-Security-Policy','</html>')) {
    if (-not $html.Contains($marker)) { throw "Dashboard missing $marker" }
}
$checks = @{ skills='id="arcTip"'; anatomy='id="bite"'; transfer='Content-Security-Policy'; fem='Content-Security-Policy' }
foreach ($name in $checks.Keys) {
    $token = $name + ":'"
    $begin = $html.IndexOf($token,[StringComparison]::Ordinal)
    if ($begin -lt 0) { throw "Missing scene $name" }
    $begin += $token.Length
    $end = $html.IndexOf("'",$begin)
    if ($end -le $begin) { throw "Truncated scene $name" }
    $data = [Convert]::FromBase64String($html.Substring($begin,$end-$begin))
    $scene = [Text.Encoding]::UTF8.GetString($data)
    if ($name -eq 'anatomy' -and (!$scene.Contains('id="trigger"') -or !$scene.Contains('id="callTeam"') -or !$scene.Contains('id="escalate"') -or !$scene.Contains('id="caseRoute"') -or !$scene.Contains('id="bloodState"') -or !$scene.Contains('id="pressureLine"') -or !$scene.Contains('id="biteDepth"') -or !$scene.Contains('id="buried"') -or !$scene.Contains('class OrganRepair') -or !$scene.Contains('value="needle"'))) { throw 'Missing organ repair' }
    if ($name -eq 'skills') {
        foreach ($id in 'mechanicalNeedle','poseRead','spatialNeedle','jawDepth','precisionNeedle','runningSuture','dynamicClosure','freePlace','untangle','replacePair','biteStatus','strandGap') {
            if ([regex]::Matches($scene, ('id="{0}"' -f $id)).Count -ne 1) { throw 'Missing or duplicate closure control' }
        }
    }
    if ($name -eq 'skills' -and (!$scene.Contains('id="sealSite"') -or !$scene.Contains('id="monitor"') -or !$scene.Contains('class BranchFlow') -or !$scene.Contains('id="drain"') -or !$scene.Contains('id="thermal"') -or !$scene.Contains('id="prepare"') -or !$scene.Contains('id="wipe"') -or !$scene.Contains('id="freePlace"') -or !$scene.Contains('id="untangle"') -or !$scene.Contains('id="support"') -or !$scene.Contains('id="leftLoad"') -or !$scene.Contains('id="rightLoad"') -or !$scene.Contains('id="leftHand"') -or !$scene.Contains('id="withdraw"') -or !$scene.Contains('id="clearance"') -or !$scene.Contains('id="strain"') -or !$scene.Contains('id="lens"') -or !$scene.Contains('id="irrigate"') -or !$scene.Contains('id="tilt"') -or !$scene.Contains('id="lamp"') -or !$scene.Contains('id="leftJoint"') -or !$scene.Contains('parent.engineStep('))) { throw 'Missing vascular controls' }
    if ($name -eq 'anatomy' -and (!$scene.Contains('id="flush"') -or !$scene.Contains('id="brief"'))) { throw 'Missing combined flush control' }
    if (-not $scene.Contains($checks[$name]) -or -not $scene.Contains('</html>')) {
        throw "Invalid scene $name"
    }
}
[pscustomobject]@{version='5.5.0'; scenes=$checks.Count; sha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash}
