// Synthetic case definitions. Link numbers are one-based.
const procedurePlans={
 renal:{name:'Kidney · Curved dissection',links:[3,6],leak:3,
  zones:['Lateral exposure','Curved vessel bed','Medial margin']},
 liver:{name:'Liver · Linear dissection',links:[2,5,8],leak:6,
  zones:['Left margin','Central vessel bed','Right margin']}
};
// Validate the cut and recovery timeline before resuming or assigning a total.
function verifiedDivisions(a){
 const p=a?.procedure,plan=procedurePlans[p?.organ];
 if(!Array.isArray(plan?.links)||!Array.isArray(p.divisions)||p.divisions.length!==9||
    a.cuts!==9||a.layers!==9||a.surfaceLayers!==9||a.flowChecks!==plan.links.length||
    !Array.isArray(a.clips)||a.clips.length!==2*plan.links.length||
    a.induced!==1||!(a.controls>=1&&a.verified>=1))return false;
 let previous=0,checks=0;
 for(const [i,cut] of p.divisions.entries()){
  const link=i+1;
  if(cut?.link!==link||!Number.isSafeInteger(cut.tick)||cut.tick<=previous)return false;
  if(plan.links.includes(link)){
   const pair=a.clips.slice(2*checks,2*checks+2);
   const target=(p.organ==='renal'?20:15)*(i%2?-1:1);
   for(const c of pair){
    if(c?.link!==link||!Number.isSafeInteger(c.tick)||c.tick<previous+25||
       !Number.isFinite(c.angle)||Math.abs(c.angle-target)>5)return false;
    previous=c.tick;
   }
   if(![-1,1].every(side=>pair.some(c=>c.side===side))||cut.tick<previous+15)return false;
   checks++;
  }
  if(cut.checks!==checks||cut.clips!==2*checks)return false;
  previous=cut.tick;
 }
 const leak=p.divisions[plan.leak-1].tick;
 return p.leakAt===leak/50&&Number.isFinite(p.clearAt)&&p.clearAt>=(leak+25)/50&&
  p.clearAt<=p.divisions[plan.leak].tick/50;
}
function procedureReview(a){
 const p=a?.procedure,plan=procedurePlans[p?.organ];
 if(!plan||!Array.isArray(plan.links)||!Array.isArray(p.divisions)||!Array.isArray(a.clips))return null;
 const secured=plan.links.filter(link=>[-1,1].every(side=>a.clips.some(c=>c?.link===link&&c.side===side))).length;
 const mark=a.landmarks||{},repair=a.repair||{};
 const stages=[
  ['Identification',mark.found===3,5*(mark.hints||0)+3*Math.max(0,(mark.attempts||0)-3),
   (mark.found||0)+'/3 structures · '+(mark.hints||0)+' highlights'],
  ['Dissection',a.surfaceLayers===9&&a.layers===9&&a.cuts===9,
   2*a.depthErrors+2*a.interruptions+4*a.earlyCuts+3*a.offTarget+2*a.slips,
   a.surfaceLayers+' surface · '+a.layers+' deep · '+a.cuts+'/9 cuts'],
  ['Vessel control',secured===plan.links.length&&a.flowChecks===plan.links.length,
   5*a.unsecuredCuts+2*(a.clipErrors+a.angleErrors+a.releases),
   secured+'/'+plan.links.length+' clip pairs · '+a.flowChecks+' flow checks'],
  ['Leak recovery',Number.isFinite(p.clearAt)&&!a.activeBleed&&!a.pool,
   5*Math.max(0,a.bleeds-a.induced)+Math.min(10,Math.ceil(a.spill*2)),
   Number.isFinite(p.clearAt)?(p.clearAt-p.leakAt).toFixed(2)+' s to clear · '+a.controls+' controlled':'Scheduled after link '+plan.leak],
  ['Direct closure',a.completed&&repair.paths?.length===4&&repair.loops===2,
   2*repair.retries,(repair.paths?.length||0)+'/4 stitches · '+(repair.loops||0)+'/2 loops']
 ].map(([name,met,cost,detail])=>({name,detail,points:met&&Number.isFinite(cost)?Math.max(0,20-cost):null}));
 const complete=a.completed&&verifiedDivisions(a)&&stages.every(row=>row.points!==null);
 return {title:plan.name,stages,score:complete?stages.reduce((n,row)=>n+row.points,0):null};
}
if(typeof module!=='undefined')module.exports={procedurePlans,procedureReview,verifiedDivisions};

// Recompute the emergency result from simulation ticks, including after reload.
function emergencyScore(e){
 if(!e||!Array.isArray(e.controlled)||!Array.isArray(e.decisions)||e.stable!==100||
    ![e.start,e.team,e.clear,e.end,...e.controlled].every(Number.isSafeInteger)||
    e.start<0||e.team<e.start||e.clear<e.team||e.end<e.clear+99||
    e.controlled[0]<=e.start||e.clear<e.controlled.at(-1)||
    e.burden!==0||e.oxygen!==0||!Number.isSafeInteger(e.errors)||e.errors<0||e.errors>10)return null;
 const ticks=name=>e.decisions.filter(d=>d?.choice===name).map(d=>d.tick);
 const once=(name,tick)=>ticks(name).length===1&&ticks(name)[0]===tick;
 if(!once('team',e.team)||!once('clear',e.clear)||!once('stable',e.end)||
    ticks('continue').length!==e.errors||ticks('control').length!==e.controlled.length||
    e.controlled.some((t,i)=>t!==ticks('control')[i])||
    e.decisions.some((d,i)=>!Number.isSafeInteger(d?.tick)||d.tick<(i?e.decisions[i-1].tick:e.start)||d.tick>e.end))return null;
 if(e.escalation===null){
  if(e.controlled.length!==1||e.returned!==null||e.team-e.start>=400||e.controlled[0]-e.start>400)return null;
 }else{
  const name=e.escalation==='instructor'?'escalate':'delay';
  const at=ticks(name)[0];
  if(!['instructor','delay'].includes(e.escalation)||!once(name,at)||
     (name==='delay'&&at!==e.start+400)||e.controlled.length!==2||
     !Number.isSafeInteger(e.returned)||e.returned!==e.returnAt||!once('secondary leak',e.returned)||
     e.returned<Math.max(at,e.controlled[0])+100||e.controlled[1]<=e.returned)return null;
 }
 return Math.max(0,100-10*e.errors-10*Number(e.team-e.start>250)
  -15*Number(e.controlled[0]-e.start>400)-10*Number(e.returned!==null&&e.controlled[1]-e.returned>400));
}
if(typeof module!=='undefined')module.exports.emergencyScore=emergencyScore;
