// Compare the newest eligible completion with the preceding one on the same setup.
// Fitted meshes have no persistent identity, so keep them out of paired comparisons.
function recentPair(rows){
 const groups=new Map();
 for(const r of rows.slice().sort((a,b)=>b.start-a.start)){
  const a=r.anatomy;
  if(!r.ended||!a?.completed||a.imported||a.actions?.length||a.freeMM>0)continue;
  const key=JSON.stringify([r.mode,r.slot||'A',!!a.live,a.scenario,!!a.layered,!!a.manual,
   a.leakAt,!!a.clearance,!!a.constrained,a.material,!!a.challenge,!!a.proof,!!a.manualDepth,a.plane,!!a.assessment,a.layerMM??1,!!a.organAttempts,a.course||'standard',!!a.balanced,!!a.perfused,a.organ||null,a.needleLevel||0,!!a.arc,!!a.supported,!!a.freePlacement,!!a.dynamic,!!a.running,!!a.precision,!!a.spatial,!!a.mechanical,!!a.repair,!!a.procedure]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 for(const group of groups.values()){
  if(group.length<2)continue;
  const [last,prior]=group;
  const times=group.slice(1).map(r=>r.seconds).sort((a,b)=>a-b);
  const mid=times.length>>1;
  const distance=r=>r.mm[0]+r.mm[1];
  return {count:group.length,last:last.start,prior:prior.start,seconds:last.seconds-prior.seconds,
   travel:distance(last)-distance(prior),
   ...(group.slice(0,5).every(r=>practiceScore(r.anatomy)!==null)?{scores:group.slice(0,5).reverse().map(r=>practiceScore(r.anatomy))}:{}),
   ...(times.length>=2?{baseline:(times[mid]+times[(times.length-1)>>1])/2,latest:last.seconds}:{}),
   ...(goalCount(last.anatomy)!==''?{goals:goalCount(last.anatomy)-goalCount(prior.anatomy),
    errors:attemptErrors(last.anatomy)-attemptErrors(prior.anatomy)}:{})};
 }
 return null;
}
if(typeof module!=='undefined')module.exports=recentPair;

function attemptErrors(a){
 return [a.lostView,a.interruptions,a.depthErrors,a.earlyCuts,a.misses,a.retries,a.aimMisses,a.partialCuts,a.earlyEnergy,a.knotSlips]
  .reduce((sum,n)=>sum+(Number.isSafeInteger(n)?n:0),0);
}
function needleLevel(rows){
 const run=rows.filter(r=>r.mode==='closure'&&r.ended&&r.anatomy?.completed&&
  [1,2,3].includes(r.anatomy.needleLevel)).sort((a,b)=>b.start-a.start)[0];
 if(!run)return 1;
 const errors=attemptErrors(run.anatomy);
 return Math.min(3,Math.max(1,run.anatomy.needleLevel+(errors===0?1:errors>=3?-1:0)));
}
if(typeof module!=='undefined')module.exports.needleLevel=needleLevel;

// Practice score uses only recorded events, independent of host speed.
function scoreParts(a){
 if(a?.course!=='exposure'||!a.completed||a.cuts!==9)return null;
 const counts=[a.partialCuts,a.lostView,a.earlyCuts,a.stops,a.scopeStops,a.collisions,a.earlyEnergy,a.wrongTool,a.flushTicks,a.verified];
 if(counts.some(n=>!Number.isSafeInteger(n)||n<0))return null;
 const release=Math.max(0,40-5*(a.partialCuts+a.lostView+a.earlyCuts));
 const field=(a.flushTicks>=25?15:0)+(a.verified>0&&!a.activeBleed&&!a.pool&&!a.rinsePool?15:0);
 const handling=Math.max(0,30-5*(a.stops+a.scopeStops+a.collisions+a.earlyEnergy+a.wrongTool));
 return {release,field,handling};
}
function practiceScore(a){
 const parts=scoreParts(a);
 return parts?parts.release+parts.field+parts.handling:null;
}
if(typeof module!=='undefined')module.exports.practiceScore=practiceScore;
const reviewTips=new Map([
 ['Circulation · Active loss','Compare loss and vital signs before and during the simulated leak.'],
 ['Circulation · Pressure','Check the recorded response during compression.'],
 ['Circulation · Recovering','Compare heart rate and pressure as the demo response settles.'],
 ['Circulation · Source closed','Review the unmodified Pulse observations after control.'],
 ['Contact stop','Check the free jaw and needle clearance before moving again.'],
 ['Needle settled','Locate the landing marker before attempting pickup.'],
 ['Pad punctured','Review the entry hold and transition into the arc.'],
 ['Needle contact','Compare jaw height and the exposed needle before closing the grip.'],
 ['Drive height missed','Set the right jaw to 8 mm for the guided pass.'],
 ['Needle dropped','Check which driver released the needle and where it landed.'],
 ['Pickup missed','Bring the original jaw within 1 mm of the marked grasp.'],
 ['Needle recovered','Resume from the saved needle angle and grip.'],
 ['Transfer missed','Check both jaw positions before pressing F.'],
 ['Needle caught','Follow the left driver from exit to entry.'],
 ['Needle returned','Check the right jaw before driving the next arc.'],
 ['Needle parked','Check the final transfer before the two loops.'],
 ['Strand crossed','Check the order of the entry and exit points.'],
 ['Strand freed','Compare the new route with the previous crossing.'],
 ['Incomplete bite','Review drift and insertion depth before release.'],
 ['Tissue tore','Look for lost support at the red notch and check the replacement sites.'],
 ['Knot slipped','Compare take-up and tail balance with the next seating attempt.'],
 ['Surface contact','Compare the moving surface strands with the buried paths.'],
 ['Tension damage','Review take-up and the duration of the high load.'],
 ['Free stitch','Compare alignment and spacing with adjacent stitches.'],
 ['Support missed','Check the left hold before the next needle pass.'],
 ['Supported stitch','Compare the wound gap before and after this pair.'],
 ['Tissue tear','Review sustained traction and the distance from the cut.'],
 ['Blade stopped','Check forceps clearance before restarting the blade.'],
 ['Site exposed','Check the opening before placing the clip.'],
 ['Clip placed','Check both ends of the same branch before division.'],
 ['Protected division','Review the blade path between the two clips.'],
 ['Lens cleaned','Compare visibility before and after cleaning.'],
 ...[3,5,7].map(d=>['Vessel injury · '+d+' mm','Review the cut depth and the branching path at this site.']),
 ['Coagulation interrupted','Keep the tool in the ring for a continuous hold.'],
 ['Coagulation complete','Check the number of open branches after this hold.'],
 ['Irrigation pulse','Compare heat and smoke before and after this rinse.'],
 ['Irrigation missed','Check the ring position and the three-pulse limit.'],
 ['Suction started','Review the pool level and the amount removed at this site.'],
 ['Fluid cleared','Compare cumulative loss with the drained amount.'],
 ['Field verified','Check the connected readings at field clearance.'],
 ['Monitor recovered','Compare the recovery interval with the preceding flow.'],
 ['Channel opened · 4 mm','Review the depth where the blade crossed the upper track.'],
 ['Channel opened · 8 mm','Check the deeper track and count both open rings.'],
 ['Seal missed','Center the tool on an amber ring before retrying.'],
 ['Channel sealed · 4 mm','Check the remaining flow before moving a piece.'],
 ['Channel sealed · 8 mm','Verify zero flow before switching to forceps.'],
 ['Shear depth stop','Compare intact layers with the depth setting. Increase depth to resume the same strip.'],
 ['Cut interrupted','Keep Shears centered until the link releases. Check traction if progress stops.'],
 ['Pressure stage required','Select the Pressure pad before energy in this exercise.'],
 ['Scenario leak','Watch the monitor and identify the active leak marker.'],
 ['Flow returned','Check the new flow and switch back to Pressure pad.'],
 ['Return pressure started','Compare the time of this response with the recurrent flow marker.'],
 ['Clear field verified','Review the final flow reading before resuming division.'],
 ['Scope clearance stop','Retract the scope or change the approach before retrying.'],
 ['Arc interrupted','Trace the complete curve without reversing.'],
 ['Support released','Maintain left support through the entire probe hold.']
]);
function coachingEvents(events,seconds){
 return events.filter(e=>Number.isFinite(e?.s)&&e.s>=0&&e.s<=seconds+.021&&reviewTips.has(e.name))
  .map(e=>({time:Math.min(e.s,seconds),name:e.name,tip:reviewTips.get(e.name)})).sort((a,b)=>a.time-b.time);
}
if(typeof module!=='undefined')module.exports.coachingEvents=coachingEvents;
function practiceGoals(a){
 if(a?.repair)return [
  ['Unaided identification',a.landmarks?.found===3&&a.landmarks.attempts===3&&!a.landmarks.hints],
  [a.procedure?'No unintended leaks or off-target cuts':'Clean release',a.cuts===9&&!a.offTarget&&(a.procedure?a.bleeds===a.induced:!a.bleeds)],
  ['Direct closure without retries',a.completed&&a.repair.paths?.length===4&&a.repair.loops===2&&!a.repair.retries]];
 if(a?.spatial)return [
  ['Four passes and two loops',a.arcs===4&&a.completed&&a.parked],
  ['No height errors or missed grips',!a.heightErrors&&!a.exchangeErrors&&!a.pickupMisses&&a.parked],
  ['No needle contacts',a.completed&&!a.needleContacts?.length]];
 if(a?.precision)return [
  ['Four complete curved passes',a.arcs===4&&!a.arcFailures],
  ['Seven clean handoffs',a.needleCatches===4&&a.needleReturns===3&&!a.exchangeErrors],
  ['No drops and needle parked',a.parked&&a.completed&&!a.needleDrops]];
 if(a?.running)return [
  ['Four complete curved passes',a.arcs===4&&!a.arcFailures],
  ['Seven clean handoffs',a.needleCatches===4&&a.needleReturns===3&&!a.exchangeErrors],
  ['Needle parked and loops secured',a.parked&&a.completed&&a.loops===2]];
 if(a?.dynamic)return [
  ['Knot held on first attempt',a.completed&&a.knotSlips===0],
  ['No buried snag or retry',a.completed&&!a.entanglements&&!a.needleRetries],
  ['No tension damage',a.completed&&!a.tissueDamage]];
 if(a?.freePlacement)return [
  ['Four pairs and two loops',a.completed&&a.passes===8&&a.loops===2],
  ['No crossings or retries',a.completed&&!a.entanglements&&!a.needleRetries],
  ['No tension damage',a.completed&&!a.tissueDamage]];
 if(a?.course==='recheck')return [
  ['54 strips without interruption',a.divided===54&&!a.partialCuts],
  ['two staged seals',a.seals>=2&&!a.earlyEnergy],
  ['return detected and cleared',a.completed&&a.recurrences===1&&a.verified>0&&!a.activeBleed&&!a.pool]];
 if(a?.course==='exposure')return [
  ['steady exposure through nine links',a.cuts===9&&!a.partialCuts&&!a.lostView&&!a.earlyCuts],
  ['combined flush and verified clearance',a.flushTicks>=25&&a.verified>0&&!a.activeBleed&&!a.pool&&!a.rinsePool],
  ['clear instruments and staged energy',a.completed&&!a.stops&&!a.scopeStops&&!a.collisions&&!a.earlyEnergy&&!a.wrongTool]];
 if(a?.arc)return [
  ['four complete arcs',a.arcs===4],
  ['no failed paths',a.arcs===4&&a.misses===0],
  ['two loops without a slip',a.completed&&a.loops===2&&!a.knotSlips]];
 if(a?.course==='team')return [
  ['three theatre checks',a.briefings===3],
  ['27 layers at correct depth',a.layers===9&&a.middleLayers===9&&a.surfaceLayers===9&&!a.depthErrors],
  ['steady support and nine cuts',a.completed&&a.cuts===9&&!a.interruptions&&!a.earlyCuts]];
 if(a?.needleLevel)return [
  ['eight aligned passes',a.passes===8&&a.rotationMisses===0],
  ['accurate bites',a.passes===8&&a.misses===0&&a.error<=8],
  ['two loops without slip',a.completed&&a.loops===2&&!a.knotSlips]];
 if(a?.course==='lavage')return [
  ['three sectors on target',a.sectors===3&&a.aimMisses===0],
  ['drained and verified',a.verified>0&&a.verified===a.seals&&!a.activeBleed&&!a.rinsePool&&!a.pool],
  ['continuous cuts and staged seal',a.cuts===9&&!a.partialCuts&&!a.earlyEnergy&&a.seals>0]];
 if(a?.organ&&a.vascularClips)return [
  ['Both branches protected',a.protectedBranches===2],
  ['Four clips without misses',a.vascularClips===4&&!a.prepMisses],
  ['Separated without flow',a.completed&&!a.vesselHits]];
 if(a?.organ)return [
  ['Branch exposed',a.vesselHits>0],
  ['Uninterrupted coagulation',a.vesselSeals>0&&!a.interruptions&&!a.sealMisses],
  ['Recovered and separated',a.completed&&a.recoveries>0&&!a.activeBleed]];
 if(a?.perfused)return [
  ['Controlled traction',a.traction>=1],
  ['Both supplies sealed',a.vesselSeals===2&&!a.sealMisses],
  ['Separated with flow stopped',a.completed&&!a.activeBleed]];
 if(a?.balanced)return [
  ['two major pieces',a.volumes?.length===2],
  ['45–55% split',a.smallerPct>=45&&a.smallerPct<=50],
  ['8–10 mm on first pull',a.completed&&a.moved>=8&&a.moved<=10&&a.retries===0]];
 if(a?.course==='visibility')return [
  ['continuous cuts',a.cuts===9&&a.partialCuts===0],
  ['pressure before energy',a.seals>0&&a.earlyEnergy===0],
  ['active smoke removal and verification',a.ventTicks>0&&a.verified>0&&!a.activeBleed&&!a.pool]];
 return [];
}
function goalCount(a){
 const goals=practiceGoals(a);
 return goals.length?goals.filter(([,ok])=>ok).length:'';
}
if(typeof module!=='undefined')module.exports.goalCount=goalCount;

// Input is newest first. Only a saved release can unlock its own closure.
function trainingCase(history,slot,organ,id){
 const matching=history.filter(r=>r.slot===slot&&r.caseOrgan===organ&&Number.isSafeInteger(r.caseId));
 const caseId=id??matching[0]?.caseId;
 const attempts=matching.filter(r=>r.caseId===caseId).reverse();
 const release=attempts.find(r=>r.mode===organ&&r.ended&&r.anatomy?.completed&&
  r.anatomy.landmarks?.found===3&&r.anatomy.cuts===9);
 const closure=release&&attempts.slice(attempts.indexOf(release)+1).find(r=>r.mode==='closure'&&
  r.ended&&r.anatomy?.completed&&r.anatomy.arc&&r.anatomy.arcs===4&&r.anatomy.loops===2);
 const a=release?.anatomy,b=closure?.anatomy;
 const goals=[
  ['Identify all three without help',a?a.landmarks.attempts===3&&a.landmarks.hints===0:null],
  ['Release without off-target cuts or leaks',a?a.offTarget===0&&a.bleeds===0:null],
  ['Finish four arcs without retries',b?b.arcFailures===0&&b.misses===0:null]
 ];
 return {slot,organ,caseId,attempts,release,closure,goals,
  next:closure?null:release?'closure':organ,
  seconds:attempts.reduce((n,r)=>n+r.seconds,0),
  travel:attempts.reduce((n,r)=>n+r.mm[0]+r.mm[1],0)};
}
if(typeof module!=='undefined')module.exports.trainingCase=trainingCase;

// Only committed offline closure boundaries can resume. Live engines have
// independent state and an unfinished stroke must never become a stitch.
function repairCheckpoint(r){
 const a=r?.anatomy,d=a?.repair;
 if(!r?.ended||!r.continuous||r.mode!==r.caseOrgan||!['renal','liver'].includes(r.mode)||
    r.hz!==50||!Number.isSafeInteger(r.steps)||r.steps<1||a?.live||a?.activeBleed||d?.tissue?.recovering||
    a?.completed||a?.landmarks?.found!==3||a?.cuts!==9||a?.tool!=='needle'||!d)return false;
 if(!!r.assessed!==!!a.procedure)return false;
 if(r.assessed){
  const valid=typeof module==='undefined'?verifiedDivisions:require('./procedure.js').verifiedDivisions;
  if(a.procedure.organ!==r.mode||!valid(a)||a.procedure.divisions[8].tick>r.steps)return false;
 }
 const c=a.circulation;
 if(c&&(c.source!=='demo'||!Array.isArray(c.trace)||!Number.isFinite(c.prior)||c.prior<0||c.prior>a.lossIndex||
    !Number.isFinite(c.burden)||c.burden<0||c.burden>1||!Number.isFinite(c.factor)||c.factor<.55||c.factor>1.35))return false;
 const vector=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<=40);
 if(d.tissue&&(!Array.isArray(d.tissue.hits)||d.tissue.recovered!==d.tissue.hits.length||
    !Number.isFinite(d.tissue.peak)||!Number.isSafeInteger(d.tissue.depthErrors)))return false;
 return Array.isArray(d.widths)&&d.widths.length===9&&d.widths.every(w=>Number.isFinite(w)&&w>=1&&w<=4)&&
  Array.isArray(d.paths)&&d.paths.length<=4&&d.paths.every((p,i)=>p?.x===-18+12*i&&
   Number.isFinite(p.depth)&&Math.abs(p.depth-[2,4,6,3][i])<=.5&&vector(p.rows)&&p.rows.every(v=>v>=0&&v<=1))&&
  (d.loops===0||(d.loops===1&&d.paths.length===4))&&Array.isArray(d.history)&&
  d.history.length===1+d.paths.length+d.loops&&d.history.every(h=>Number.isFinite(h?.mean))&&
  Array.isArray(d.tips)&&d.tips.length===2&&d.tips.every(vector)&&
  (!a.pool||vector(d.poolSite))&&Array.isArray(a.events)&&Array.isArray(a.vitals)&&Array.isArray(a.alarms);
}
if(typeof module!=='undefined')module.exports.repairCheckpoint=repairCheckpoint;
