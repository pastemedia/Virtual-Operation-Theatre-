param([Parameter(Mandatory)][string]$Page)
$ErrorActionPreference='Stop'
$test = Join-Path $PSScriptRoot '../build/scripts/Test-Dashboard.ps1'
$report = & $test -Page $Page
if ($report.scenes -ne 4) { throw 'Expected four embedded scenes' }
$report | ConvertTo-Json
$html = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $Page).Path)
$temp = [IO.Path]::GetTempFileName()
$caseNumber=0
try {
    foreach ($bad in @($html.Replace('content="5.5.0"','content="3.1.0"'),
                       $html.Replace("skills:'","skills:'!"),
                       $html.Replace("anatomy:'","missing:'"),
                       $html.Replace('value="exposure"','value="missing"'),
                       $html.Replace('id="reviewCue"','id="absent"'),
                       $html.Replace('id="perfused"','id="absent"'),
                       $html.Replace('id="organLab"','id="absent"'),
                       $html.Replace('id="detail"','id="absent"'),
                       $html.Replace('id="emergency"','id="absent"'),
                       $html.Replace('id="assessed"','id="absent"'),
                       $html.Replace('id="scorecard"','id="absent"'),
                       $html.Replace('id="continuous"','id="absent"'),
                       $html.Replace('id="resumeOrgan"','id="absent"'),
                       $html.Replace('id="caseStart"','id="absent"'),
                       $html.Substring(0,$html.Length-50))) {
        $caseNumber++
        [IO.File]::WriteAllText($temp,$bad)
        $rejected=$false
        try { $null = & $test -Page $temp } catch { $rejected=$true }
        if (-not $rejected) { throw "Unexpectedly accepted altered dashboard case $caseNumber" }
    }
    $start=$html.IndexOf("anatomy:'",[StringComparison]::Ordinal)+9
    $encoded=$html.Substring($start,$html.IndexOf("'",$start)-$start)
    $scene=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encoded))
    foreach ($id in 'trigger','callTeam','escalate','caseRoute','biteDepth','buried','bloodState','pressureLine') {
        $changed=$scene.Replace(('id="{0}"' -f $id),'id="missing"')
        $body=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($changed))
        [IO.File]::WriteAllText($temp,$html.Replace($encoded,$body))
        $rejected=$false
        try { $null=& $test -Page $temp } catch { $rejected=$_.Exception.Message -eq 'Missing organ repair' }
        if (!$rejected) { throw "Missing control accepted $id" }
    }
    'PASS rejected missing depth, vessel and circulation controls'
    $start=$html.IndexOf("skills:'",[StringComparison]::Ordinal)+8
    $encoded=$html.Substring($start,$html.IndexOf("'",$start)-$start)
    $scene=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($encoded))
    foreach ($id in 'mechanicalNeedle','poseRead','spatialNeedle','jawDepth','precisionNeedle','runningSuture','dynamicClosure','freePlace','untangle','replacePair','biteStatus','strandGap') {
        $marker='id="{0}"' -f $id
        foreach ($replacement in 'id="missing"',("$marker $marker")) {
            $changed=$scene.Replace($marker,$replacement)
            $body=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($changed))
            [IO.File]::WriteAllText($temp,$html.Replace($encoded,$body))
            $rejected=$false
            try { $null=& $test -Page $temp } catch { $rejected=$_.Exception.Message -eq 'Missing or duplicate closure control' }
            if (!$rejected) { throw "Invalid closure control accepted $id" }
        }
    }
    'PASS rejected missing and duplicate closure controls'
    foreach ($id in 'support' ,'leftLoad','rightLoad','leftHand','withdraw','clearance','strain','prepare','wipe','lens','irrigate','lamp','tilt','leftJoint') {
        $changed=$scene.Replace(('id="{0}"' -f $id),'id="missing"')
        $body=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($changed))
        [IO.File]::WriteAllText($temp,$html.Replace($encoded,$body))
        $rejected=$false
        try { $null=& $test -Page $temp } catch { $rejected=$_.Exception.Message -eq 'Missing vascular controls' }
        if (!$rejected) { throw "Missing control accepted $id" }
    }
    'PASS rejected missing free placement, untangling, support, load meters, left hand, withdrawal, clearance, strain, clip prep, lens overlay, wipe, irrigation, lamp, tilt and left wrist controls in decoded scene'
    'PASS rejected stale version, invalid encoding, missing lab, missing course, missing replay and truncation'
} finally {
    [IO.File]::Delete($temp)
}
