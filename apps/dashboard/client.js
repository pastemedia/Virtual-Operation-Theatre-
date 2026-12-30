const ui=id=>document.getElementById(id);
const key='omega.practice.v1', names={volume:"Cut & separate",closure:"Suture & loop",liver:"Liver · Linear release",renal:"Kidney · Curved release",depth:'Depth & transfer',transfer:'Two-hand alignment',review:'Force & deformation'};
const course=['liver','volume','renal','closure'];
let runs=[], current, frame, previous, stride, blocked;
function warn(){
 ui('storage').textContent='Local storage unavailable. Export before closing this page.';
}
try{
 const saved=JSON.parse(localStorage.getItem(key)||'[]');
 runs=saved.filter(r=>r && ['depth','transfer',...course].includes(r.mode) && Array.isArray(r.samples)&&r.samples.length>0
   && r.samples.every(a=>Array.isArray(a)&&a.length===7&&a.every(Number.isFinite))
   && Array.isArray(r.mm)&&r.mm.length===2&&r.mm.every(Number.isFinite)
   && Number.isFinite(r.seconds)&&Number.isFinite(r.start)).slice(0,20);
}catch{warn()}
function persist(){
 try{localStorage.setItem(key,JSON.stringify(runs))}catch{warn()}
}
function selectedRuns(){return runs.filter(r=>(r.slot||'A')===ui('slot').value)}
function recentOrgan(){
 ui('caseOrgan').value=selectedRuns().find(r=>['renal','liver'].includes(r.caseOrgan))?.caseOrgan||'renal';
}
recentOrgan();
ui('slot').onchange=()=>{recentOrgan();render()};
function activeCase(){
 return trainingCase(runs,ui('slot').value,ui('caseOrgan').value);
}
function caseAction(c){
 if(!c.next)return 'Start another case';
 if(c.next==='closure')return c.attempts.at(-1)?.mode==='closure'?'Retry closure':'Continue to closure';
 return c.attempts.length?'Retry identification & release':'Start guided case';
}
ui('assessed').onclick=()=>{
 const mode=ui('caseOrgan').value;
 openScene(mode,{continuous:true,caseOrgan:mode,assessed:true});
};
ui('continuous').onclick=()=>{
 const mode=ui('caseOrgan').value;
 openScene(mode,{caseOrgan:mode,continuous:true});
};
function renderCase(){
 const model=ui('caseOrgan').value,plan=procedurePlans[model];
 ui('assessmentPlan').textContent=plan.name+' · Open two layers per link. Clip both sides at links '+plan.links.join(', ')+'. Control a simulated leak after link '+plan.leak+' and close the same tissue.';
 const latest=selectedRuns().find(r=>r.mode===model&&r.assessed);
 const points=procedureReview(latest?.anatomy)?.score;
 ui('assessmentLast').textContent=!latest?'':latest.ended&&points!=null?'Latest assessment · '+points+'/100':'Latest assessment · Incomplete';
 const lastRepair=selectedRuns().find(r=>r.mode===ui('caseOrgan').value&&r.continuous);
 ui('resumeOrgan').hidden=hosted||!repairCheckpoint(lastRepair);
 ui('resumeOrgan').onclick=()=>{
  if(!hosted&&repairCheckpoint(lastRepair))openScene(lastRepair.mode,{continuous:true,assessed:!!lastRepair.assessed,caseOrgan:lastRepair.mode},lastRepair);
 };
 const lastData=lastRepair?.anatomy?.repair;
 ui('repairSummary').textContent=lastData?.paths?
  (lastRepair.ended&&lastRepair.anatomy.completed?'Complete':'Partial')+' · '+lastData.paths.length+'/4 stitches · '+lastData.loops+'/2 loops':'One organ · Four stitches · Two loops';
 const c=activeCase(), a=c.release?.anatomy,b=c.closure?.anatomy;
 const labels=['Identify landmarks',c.organ==='renal'?'Curved release':'Linear release','Close a separate pad'];
 const details=[a?a.landmarks.attempts+' picks · '+a.landmarks.hints+' highlighted':'Find three structures',
  a?a.cuts+' links · '+a.offTarget+' off target · '+a.bleeds+' leaks':'Retract, divide nine links, release',
  b?b.arcs+' arcs · '+b.arcFailures+' retries · '+b.loops+' loops':'Sweep four arcs and tie two loops'];
 const score=c.goals.filter(([,pass])=>pass).length;
 ui('caseTitle').textContent=c.closure?'Case complete · '+score+'/3 practice goals':a?'Release saved · Closure next':'From anatomy to closure';
 ui('pathway').replaceChildren(...c.goals.map(([goal,pass],i)=>{
  const item=document.createElement('li'),title=document.createElement('b'),detail=document.createElement('div');
  title.textContent='0'+(i+1)+'　'+labels[i];
  detail.textContent=details[i];
  item.append(title,detail,pass===null?goal:pass?'✓ Goal met':'Review · '+goal);
  if(pass!==null)item.className=pass?'met':'review';
  return item;
 }));
 ui('caseStart').textContent=caseAction(c);
 ui('caseExport').hidden=!c.attempts.length;
 ui('caseTotals').textContent=c.attempts.length?c.attempts.length+' recorded runs · '+c.seconds.toFixed(1)+' s simulated · '+c.travel.toFixed(0)+' mm tool travel':'Fixed settings · Assisted tools';
 const last=c.attempts.at(-1);
 ui('caseCoach').textContent=last&&last!==(c.closure||c.release)?
  (last.mode==='closure'&&!a?'Release no longer in history. Start again with identification.':'Partial run saved. Repeat this exercise to advance.') :
  c.closure?'Export before the next case. Totals include retries in local history.':
  'Use End & save after each exercise. The closure pad starts fresh. Scenario settings apply to standalone practice.';
}
ui('caseOrgan').onchange=renderCase;
ui('caseStart').onclick=()=>{
 const c=activeCase(),mode=c.next||c.organ;
 openScene(mode,{caseOrgan:c.organ,caseId:c.next&&c.attempts.some(r=>r.mode===c.organ)?c.caseId:Date.now()});
};
ui('caseExport').onclick=()=>{
 const {release,closure,...summary}=activeCase();
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([JSON.stringify({version:'5.0',...summary},null,2)],{type:'application/json'}));
 link.download='Omega-case-'+summary.organ+'-'+summary.caseId+'.json';
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
};
function render(){
 renderCase();
 const visible=selectedRuns();
 const done=course.filter(mode=>visible.some(r=>r.mode===mode&&r.ended&&r.anatomy?.completed));
 const next=course.find(mode=>!done.includes(mode));
 ui('progress').textContent=done.length+'/4 completed in history · '+(next?'Next — '+names[next]:'All exercises complete');

 if(!ui("summary").hidden)compare();
 const list=ui('history');
 list.replaceChildren();
 if(!visible.length){
  const empty=document.createElement('div');
  empty.id='empty';
  empty.textContent='Your first practice run will appear here with both instrument paths.';
  list.append(empty);
 }
 for(const r of visible){
  const row=document.createElement('button'), title=document.createElement('b');
  title.textContent=r.emergency?'Emergency · '+r.mode:names[r.mode];
  row.className='row';
  row.append(title,new Date(r.start).toLocaleString(),r.seconds.toFixed(2)+' s',r.ended?(r.anatomy?(finishedRun(r)?'Completed →':'Partial →'):'View report →'):'Interrupted →');
  row.onclick=()=>report(r);
  list.append(row);
 }
}
let timer;
function stopPlay(){
 clearInterval(timer);ui('playRun').textContent='Play';
}
ui('report').onclose=stopPlay;
function replay(r){
 stopPlay();
 const seek=ui('seekRun');
 seek.max=r.seconds;seek.value=r.seconds;
 const traceRows=Array.isArray(r.anatomy?.trace)?r.anatomy.trace.slice(-1200).filter(row=>
  Array.isArray(row)&&row.length===6&&row.every(Number.isFinite)&&row[0]>=0&&row[0]<=r.seconds+.021):[];
 const readings=traceRows.length?traceRows:Array.isArray(r.anatomy?.physics)?r.anatomy.physics.slice(0,600).filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=r.seconds&&p[1]>=0&&p[1]<=20):[];
 const xAt=t=>6+428*t/Math.max(r.seconds,.02);
 ui('plot').hidden=readings.length<2;
 if(readings.length>=2){
  const closure=r.mode==='closure',max=Math.max(closure?5:4,...readings.map(p=>p[1]));
  ui('plotLabel').textContent=traceRows.length?'LOAD INDEX · 0 TO '+max.toFixed(1):closure?'TENSION INDEX · DASHED LINE AT 2.30':'PEAK DEFLECTION · MODEL MM';
  const yAt=v=>65-58*v/max;
  ui('threshold').setAttribute('d',closure?'M6 '+yAt(2.3)+'H434':'');
  ui('series').setAttribute('d',readings.map(([sec,v],i)=>(i?'L':'M')+xAt(sec)+' '+yAt(v)).join(' '));
 }
 const events=Array.isArray(r.anatomy?.events)?r.anatomy.events:[];
 const widths=Array.isArray(r.anatomy?.widths)?r.anatomy.widths:[];
 const padTrace=Array.isArray(r.anatomy?.padTrace)?r.anatomy.padTrace.slice(-1200).filter(p=>
  Array.isArray(p)&&[4,7,11,17,20].includes(p.length)&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=r.seconds+.021):[];
 const circulation=r.anatomy?.circulation;
 const cardio=Array.isArray(circulation?.trace)?circulation.trace.slice(-1200).filter(row=>
  Array.isArray(row)&&row.length===9&&row.every((n,i)=>Number.isFinite(n)||(i===2&&n===null))&&
  row[0]>=0&&row[0]<=r.seconds+.021):[];
 const cues=coachingEvents(events,r.seconds);
 const flow=Array.isArray(r.anatomy?.flowTrace)?r.anatomy.flowTrace.slice(-1200).filter(p=>
  Array.isArray(p)&&[6,7].includes(p.length)&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=r.seconds+.021):[];
 let index=0;
 ui('coach').hidden=!cues.length;
 function cue(i,move=true){
  if(!cues.length)return;
  index=Math.max(0,Math.min(i,cues.length-1));
  const c=cues[index];
  ui('cueIndex').textContent=(index+1)+' / '+cues.length;
  ui('feedbackCue').textContent=c.time.toFixed(2)+' s · '+c.name+' — '+c.tip;
  ui('previousCue').disabled=index===0;ui('nextCue').disabled=index===cues.length-1;
  if(move){stopPlay();seek.value=c.time;draw()}
 }
 ui('previousCue').onclick=()=>cue(index-1);
 ui('nextCue').onclick=()=>cue(index+1);
 ui('reviewCue').onclick=()=>{
  const c=cues[index];if(!c)return;
  stopPlay();seek.value=Math.max(0,c.time-1.5);draw();playUntil(Math.min(r.seconds,c.time+1.5));
 };
 cue(0,false);
 const marks=new Map();
 ui('bladeMarks').replaceChildren();
 if(widths.length)for(const width of [1.2,1.8,3]){
  const mark=document.createElementNS('http://www.w3.org/2000/svg','path');
  mark.setAttribute('stroke-width',width);marks.set(width,mark);ui('bladeMarks').append(mark);
 }
 ui('incision').style.opacity=marks.size?'0':'1';
 const jump=ui('jumpRun');
 jump.replaceChildren(new Option('Jump to event',''));
 for(const e of events)if(Number.isFinite(e?.s)&&typeof e.name==='string')
  jump.add(new Option(e.s.toFixed(2)+' s · '+e.name.slice(0,100),String(e.s)));
 jump.disabled=jump.options.length===1;
 jump.onchange=()=>{
  if(jump.value==='')return;
  stopPlay();seek.value=jump.value;draw();jump.selectedIndex=0;
 };
 ui('speedRun').value='1';ui('speedRun').onchange=stopPlay;
 function draw(){
  const t=Number(seek.value);
  const sampleFlow=flow.findLast(p=>p[0]<=t+.00001);
  ui('flowReadout').textContent=sampleFlow?'BP '+Math.round(sampleFlow[1])+'/'+Math.round(sampleFlow[2])+' mmHg · flow index '+sampleFlow[3].toFixed(2)+' · strips '+sampleFlow[5]+'/54'+(sampleFlow.length===7?' · bonds '+sampleFlow[6]+'/162':''):'';
  const obs=cardio.findLast(p=>p[0]<=t+.00001);
  if(obs){
   const pulse=circulation.source==='Pulse';
   ui('flowReadout').textContent=(pulse?'Pulse':'Demo')+' · '+['Closed','Pressure','Open'][obs[1]]+
    ' · '+(pulse?'Loss ':'Loss index ')+obs[3].toFixed(2)+(pulse?' mL':'')+
    ' · BP '+Math.round(obs[5])+'/'+Math.round(obs[6])+' mmHg'+
    (pulse&&obs[2]!==null?' · Right tool '+obs[2].toFixed(3)+' N':'');
  }
  const padSample=padTrace.findLast(p=>p[0]<=t+.00001);
  if(padSample)ui('flowReadout').textContent='Open channels '+padSample[3]+' · Flow '+padSample[1].toFixed(2)+' · Loss index '+padSample[2].toFixed(2);
  if(padSample?.length>=7)ui('flowReadout').textContent+=(r.anatomy.live?' · Pulse HR ':' · Demo HR ')+Math.round(padSample[4])+' · SYS '+Math.round(padSample[5])+' · Hold '+Math.floor(padSample[6]*100/30)+'%';
  if(padSample?.length>=11)ui('flowReadout').textContent+=' · Pool '+padSample[7].toFixed(2)+' · Drained '+padSample[8].toFixed(2)+' · Heat '+padSample[9].toFixed(2)+' · Damage '+padSample[10].toFixed(2);
  if(padSample?.length>=17)ui('flowReadout').textContent+=' · Smoke '+Math.round(padSample[11]*100)+'% · Rinse '+padSample[13].toFixed(2)+' · Tilt '+Math.round(padSample[15])+'° · Lamp '+padSample[16]+'%';
  if(padSample?.length===20)ui('flowReadout').textContent+=' · Lens '+Math.round(100*padSample[17])+'% · Clips '+padSample[18]+' · Wipes '+padSample[19];
  const row=traceRows.findLast(p=>p[0]<=t+.00001);
  ui('readout').textContent=row?'Load '+row[1].toFixed(2)+' · Pool '+row[2].toFixed(2)+
   ' · Lateral '+row[3].toFixed(1)+' mm · HR '+Math.round(row[4])+' · SpO₂ '+row[5].toFixed(1)+'%':
   traceRows.length?'No retained sample at this time':'';
  const path=r.samples.filter(a=>a[0]<=t+.00001);
  if(!path.length)path.push(r.samples[0]);
  ui('timeRun').textContent=t.toFixed(2)+' s';
  const strokes=Array.isArray(r.anatomy?.strokes)?r.anatomy.strokes:[];
  const trace=strokes.filter(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&p[0]<=t);
  ui('incision').setAttribute('d',trace.map(([s,x,y])=>'M'+x+' '+(-y)+'h.01').join(' '));
  for(const [width,mark] of marks){
   const d=trace.map(([s,x,y],i)=>([1.2,1.8,3].includes(widths[i])?widths[i]:1.8)===width?'M'+x+' '+(-y)+'h.01':'').join('');
   mark.setAttribute('d',d);
  }
  const last=events.filter(e=>e&&Number.isFinite(e.s)&&e.s<=t).at(-1);
  ui('eventRun').textContent=last?last.s.toFixed(2)+' s · '+last.name:'Start of trial';
  ui('cursor').setAttribute('d','M'+xAt(t)+' 5V67');
  if(readings.length&&!traceRows.length){
   const sample=readings.filter(p=>p[0]<=t).at(-1);
   if(sample)ui('eventRun').textContent+=(r.mode==='volume'?' · Peak mm ':' · Tension ')+sample[1].toFixed(2);
  }
  document.querySelectorAll('polyline').forEach((p,i)=>{
   const x=1+3*i,dot=document.querySelectorAll('circle')[i];
   dot.setAttribute('cx',path.at(-1)[x]);dot.setAttribute('cy',path.at(-1)[x+2]);
   p.setAttribute('points',path.map(a=>a[x]+','+a[x+2]).join(' '));
  });
 }
 seek.oninput=()=>{stopPlay();draw()};
 ui('playRun').onclick=()=>{
  if(ui('playRun').textContent==='Pause'){stopPlay();return}
  if(+seek.value>=r.seconds-.01)seek.value=0;
  playUntil(r.seconds);
 };
 function playUntil(end){
  const speed=+ui('speedRun').value;
  const start=performance.now()-Number(seek.value)*1000/speed;
  ui('playRun').textContent='Pause';
  timer=setInterval(()=>{
   const elapsed=(performance.now()-start)*speed/1000;
   seek.value=Math.min(end,elapsed);draw();
   if(elapsed>=end)stopPlay();
  },40);
 };
 draw();
}
function flags(r){
 const a=r.anatomy;
 return [(!r.ended||!finishedRun(r))&&'incomplete',r.seconds>+ui('limit').value&&'time',
  (a.activeBleed||(a.complication&&a.complication!=='none'&&!a.recovered))&&'unresolved',
  a.lostView&&'exposure lost',a.braceBreaks&&'support lost',a.arcFailures&&'arc interrupted',a.rotationMisses&&'needle rotation',a.aimMisses&&'nozzle aim',a.rinsePool>0&&'rinse remaining',a.balanced&&a.smallerPct<45&&'uneven split',a.scopeStops&&'scope stop',a.partialCuts&&'partial cut',a.earlyEnergy&&'early energy',a.angleErrors&&'jaw angle',a.releases&&'grip released',a.unsecuredCuts&&'unsecured cut',a.clipErrors&&'clip miss',a.depthErrors&&'probe depth',a.branchHits&&'branch',a.trunkHits&&'trunk',(a.offTarget||a.misses)&&'miss', (a.slips||a.knotSlips)&&'slip',a.wrongTool&&'tool',a.earlyCuts&&'early cut',a.damage>0&&'overload',a.collisions&&'tip contact',(a.shaftContacts||a.stops)&&'shaft',a.tearMM&&'tear',Array.isArray(a.alarms)&&a.alarms.some(e=>e?.ack===null)&&'unacknowledged',a.clearance&&a.pool>0&&'pool',
  a.bleeds>(a.induced||0)&&'vessel contact'].filter(Boolean);
}
ui('limit').onchange=()=>compare();
ui('setup').onchange=()=>{
 ui('adaptive').disabled=ui('arc').checked;
 ui('perfused').disabled=!!ui('organLab').value;
 ui('leak').disabled=['recheck','exposure','lavage','visibility','recovery'].includes(ui('course').value);
 ui('preset').textContent=[ui('course').value==='standard'?'':ui('course').selectedOptions[0].textContent,ui('scenario').value==='none'?'':ui('scenario').selectedOptions[0].textContent,ui('constrained').checked?'Shaft guard':'',ui('manual').checked?'Manual tools':'Assisted tools',
  ['recheck','exposure','lavage','visibility','recovery'].includes(ui('course').value)?'Organ-specific leak':+ui('leak').value===37?'Two leaks + suction':+ui('leak').value?'Leak at '+ui('leak').value:'',ui('arc').checked?'Continuous path':ui('adaptive').checked?'Needle level '+needleLevel(selectedRuns()):'',ui('balanced').checked?'Balanced split':'',ui('fine').checked?'0.5 mm layers':'',ui('assessment').checked?'Assessment':ui('proof').checked?'Load check':''].filter(Boolean).join(' · ');
};
function compare(){
 const visible=selectedRuns();
 const summary=ui('summary');
 summary.replaceChildren();
 const exportButton=document.createElement('button');
 exportButton.textContent='Export course CSV';exportButton.id='courseCSV';
 exportButton.onclick=()=>{
  const columns=['scenario','start_utc','runtime','status','seconds','left_mm','right_mm','guided_links','leaks','removed_mm3','components','moved_mm','needle_passes','misses','mean_offset_mm','loops','peak_deflection_mm','peak_tension_index','high_tension_s','material','drill','recovery','manual','leak_link','induced','exchanges','wrong_tool','load_checks','loop_slips','hold_index','clearance_drill','tip_contacts','peak_pool','evacuated','spill','remaining','clears','thread_height','wrap_rad','shaft_contacts','shaft_s','peak_shift_mm','tear_mm','manual_depth','depth_misses','shaft_stops','room_visits','last_hr','last_spo2_pct','fractured_mm3','tail_balance','plane_deg','probe_peak_mm','probe_seconds','alarms','unacknowledged','layers_opened','paired_seconds','early_cuts','peak_response','load_index','damage_pct','overload_s','instructor_events','sections','peak_lateral_mm','landmarks','landmark_attempts','assessment','branch_hits','trunk_hits','organs_identified','organ_attempts','layer_mm','stages_passed','course','surface_layers','clips','clip_errors','unsecured_cuts','probe_depth_errors','contact_breaks','flow_checks','jaw_errors','grip_releases','partial_cuts','scope_stops','max_insertion','early_energy','verified_fields','balanced','smaller_pct','grip_retries','peak_haze','haze_s','vent_s','left_peak','right_peak','mesh_builds','warps','build_ms','goals_of_3','needle_level','rotation_misses','sectors','aim_misses','rinse_added','rinse_drained','rinse_remaining','peak_tear_width_mm','briefings','fascia_layers','support_breaks','continuous_path','arcs','arc_failures','arc_peak_error_mm','exposed_s','lost_view','flush_s','rinse_spill','peak_rinse_fraction','practice_score','strips_divided','recurrent_leaks','return_response_s','separated_bonds','depth_stops','peak_gap_mm','vessel_hits','vessel_seals','loss_index','traction_mm','seal_misses','demo_peak_hr','demo_min_sys','coagulation_stops','recoveries','downstream_closed','drained_index','residual_index','peak_heat','thermal_damage','pulse_peak_hr','pulse_min_sys','irrigant_added','irrigant_removed','irrigation_misses','max_tilt_deg','lamp_pct','left_wrist_deg','exposed_sites','vascular_clips','protected_branches','prep_misses','peak_lens','lens_wipes','peak_strain','blade_stops','peak_conductance_change','left_moves','dual_moves','tear_mm3','tear_steps','left_peak_index','right_peak_index','supported_pairs','support_errors','mean_gap_mm','crossings','needle_retries','penetration_peak','tissue_damage','placement_points','needle_points','handling_points','tissue_points','closure_score','clear_crossings','removed_pairs','surface_contact_s','torn_pairs','slipped_knots','seating_index','scope_tilt_deg','needle_catches','needle_returns','transfer_misses','needle_parked','connector_peak','needle_drops','needle_recoveries','pickup_misses','height_changes','height_errors','needle_contacts','wrist_changes','contact_stops','needle_falls','peak_resistance','slot','limit_s','flags','assessed_organ','assessment_points','clearance_seconds','emergency_status','support_s','first_control_s','escalation','stable_s','emergency_score'];
  const lines=[columns.join(',')];
  for(const r of visible.filter(r=>course.includes(r.mode)&&r.anatomy)){
   const a=r.anatomy;
   const block=r.mode==='volume',seam=r.mode==='closure';
   const metrics=[r.seconds,...r.mm,a.cuts,a.bleeds,block?a.removed:null,block?a.pieces:null,
    block?a.moved:null,seam?a.passes:null,seam?a.misses:null,seam&&a.passes?a.error/a.passes:null,seam?a.loops:null,
    block?a.peakIndent:null,seam?a.peakLoad:null,seam?a.overTicks/50:null];
   lines.push([r.mode,new Date(r.start).toISOString(),a.live?'live':a.imported?'fitted':'local',
    !r.ended?'interrupted':finishedRun(r)?'complete':'partial',
    ...metrics.map(n=>Number.isFinite(n)?Number(Number(n).toFixed(3)):''),
    ['pad','hepatic','renal'].includes(a.material)?a.material:'',
    a.challenge?'on':a.skill?'off':'',a.challenge?(a.recovered?'cleared':'unresolved'):'',
    typeof a.manual==='boolean'?Number(a.manual):'',
    ...[a.leakAt,a.induced,a.exchanges,a.wrongTool,a.checks,a.knotSlips,a.capacity,typeof a.clearance==="boolean"?Number(a.clearance):null,a.collisions,a.peakPool,a.evacuated,a.spill,a.pool,a.clears,a.threadHeight,a.wrap,a.shaftContacts,a.shaftTicks/50,a.peakShift,a.tearMM,typeof a.manualDepth==="boolean"?Number(a.manualDepth):null,a.depthMisses,a.stops,a.roomVisits,a.lastVitals?.[1],a.lastVitals?.[5],a.fractured,a.balance,a.plane,a.peakDent,a.probeTicks/50,a.alarms?.length,Array.isArray(a.alarms)?a.alarms.filter(e=>e?.ack===null).length:null,a.layered?a.layers:null,a.pairedTicks/50,a.earlyCuts,a.peakResponse,a.peakLoadIndex,a.damage*100,a.overloadTicks/50,a.actions?.length,a.sections,a.peakLateral,a.landmarks?.found,a.landmarks?.attempts,Number(!!a.assessment),a.branchHits,a.trunkHits,a.organsIdentified,a.organAttempts,a.layerMM,a.stages].map(v=>Number.isFinite(v)?Number(v.toFixed(3)):''),
    ['standard','paired','extended','flow','recovery','visibility','lavage','team','exposure','recheck'].includes(a.course)?a.course:'',
    ...[a.surfaceLayers,a.clips?.length,a.clipErrors,a.unsecuredCuts,a.depthErrors,a.interruptions,a.flowChecks,a.angleErrors,a.releases,a.partialCuts,a.scopeStops,a.maxInsertion,a.earlyEnergy,a.verified].map(v=>Number.isSafeInteger(v)?v:''),
    a.balanced?1:0,...[a.smallerPct,a.retries,a.peakSmoke,a.hazeTicks/50,a.ventTicks/50,a.peakLeft,a.peakRight,a.builds,a.warps,a.buildMS].map(v=>Number.isFinite(v)?v:''),
    goalCount(a),...[a.needleLevel,a.rotationMisses,a.sectors,a.aimMisses,a.rinseAdded,a.rinseOut,a.rinsePool,a.tearPeak,a.briefings,a.middleLayers,a.braceBreaks,a.arc?1:0,a.arcs,a.arcFailures,a.arcPeak,a.exposedTicks/50,a.lostView,a.flushTicks/50,a.rinseSpill,a.peakMix,r.ended?practiceScore(a):null,a.divided,a.recurrences,Number.isSafeInteger(a.responseTicks)?a.responseTicks/50:null,a.separated,a.depthStops,a.peakGap,a.vesselHits,a.vesselSeals,a.padLoss,a.traction,a.sealMisses,a.live?null:a.peakHR,a.live?null:a.minBP,a.organ?a.interruptions:null,a.recoveries,a.occluded,a.drained,a.residual,a.peakHeat,a.thermalDamage,a.live?a.peakHR:null,a.live?a.minBP:null,a.irrigant,a.irrigantOut,a.rinseMisses,a.maxTilt,a.lamp,a.gripWrist,a.exposedSites,a.vascularClips,a.protectedBranches,a.prepMisses,a.peakLens,a.lensWipes,a.peakStrain,a.bladeStops,a.peakFlowChange,a.leftMoves,a.dualMoves,a.tearVolume,a.tearSteps,a.leftPeakIndex,a.rightPeakIndex,a.supportedPairs?.length,a.supportErrors,a.meanGapMM,a.entanglements,a.needleRetries,a.penetrationPeak,a.tissueDamage,a.freeScore?.placement,a.freeScore?.needle,a.freeScore?.handling,a.freeScore?.tissue,a.freeScore?.total,a.clearances?.length,a.repairs?.length,a.contactTicks/50,a.tornPairs,a.dynamic?a.knotSlips:null,a.dynamic?a.capacity:null,a.dynamic?a.maxTilt:null,a.needleCatches,a.needleReturns,a.exchangeErrors,a.running?Number(a.parked):null,a.peakLinkLoad,a.needleDrops,a.needleRecoveries,a.pickupMisses,a.heightMoves?.length,a.heightErrors,a.needleContacts?.length,a.wristPoses?.length,a.contactStops?.length,a.needleFalls?.length,a.peakResistance].map(n=>Number.isFinite(n)?n:''),ui('slot').value,ui('limit').value,flags(r).join('|'),a.procedure&&['renal','liver'].includes(r.mode)?r.mode:'',
     r.ended?procedureReview(a)?.score??'':'',Number.isFinite(a.procedure?.clearAt)?(a.procedure.clearAt-a.procedure.leakAt).toFixed(2):'',
     r.emergency?(finishedRun(r)?'stable':'incomplete'):'',
     elapsedEmergency(a.emergency,a.emergency?.team),elapsedEmergency(a.emergency,a.emergency?.controlled?.[0]),
     ['delay','instructor'].includes(a.emergency?.escalation)?a.emergency.escalation:'',
     elapsedEmergency(a.emergency,a.emergency?.end),r.emergency&&finishedRun(r)?a.emergency.score:''].join(','));
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));
  link.download='Omega-course.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
 };
 const total=visible.filter(r=>course.includes(r.mode)&&r.anatomy);
 const overview=document.createElement('h2');
 overview.textContent=total.filter(r=>flags(r).length).length+' of '+total.length+' runs flagged for review';
 summary.append(overview,exportButton);
 for(const mode of course){
  const rows=visible.filter(r=>r.mode===mode&&r.anatomy);
  const normal=rows.filter(r=>!r.emergency),drills=rows.filter(r=>r.emergency);
  const valid=normal.filter(r=>r.ended&&r.anatomy.completed);
  const info=document.createElement('p');
  info.textContent=names[mode]+' · '+valid.length+' completed / '+normal.length+' recorded';
  if(drills.length)info.textContent+=' · Emergency drills '+drills.filter(r=>r.ended&&finishedRun(r)).length+'/'+drills.length+' stable';
  if(valid.length){
   const times=valid.map(r=>r.seconds).sort((a,b)=>a-b);
   const mid=Math.floor(times.length/2);
   const median=(times[mid]+times[times.length-1-mid])/2;
   const travel=valid.reduce((n,r)=>n+r.mm[0]+r.mm[1],0)/valid.length;
   info.textContent+=' · Median '+median.toFixed(1)+' s · Mean travel '+travel.toFixed(1)+' mm';
  }
  summary.append(info);
  const pair=recentPair(rows);
  if(pair){
   const change=document.createElement('div');
   change.className='comparison';
   const signed=v=>(v>0?'+':'')+v.toFixed(1);
   change.textContent='Slot '+ui('slot').value+' · '+pair.count+' comparable completions · latest vs previous: '+
    signed(pair.seconds)+' s · '+signed(pair.travel)+' mm travel';
   if(pair.goals!==undefined)change.textContent+=' · '+signed(pair.goals)+' goals · '+signed(pair.errors)+' errors';
   if(pair.baseline!==undefined)change.textContent+=' · previous median '+pair.baseline.toFixed(1)+' s ('+(pair.count-1)+' runs) · '+signed(pair.latest-pair.baseline)+' s vs median';
   if(pair.scores){
    const chart=document.createElement('div');
    chart.textContent='Retraction practice · oldest to newest ';
    for(const score of pair.scores){
     const bar=document.createElement('meter');
     bar.max=100;bar.value=score;bar.style.width='56px';
     bar.setAttribute('aria-label','Practice score '+score+' of 100');
     chart.append(bar,' '+score+'  ');
    }
    change.append(chart);
   }
   summary.append(change);
  }
  for(const r of rows){
   const a=r.anatomy,button=document.createElement('button');
   button.className='row';
   button.textContent=[new Date(r.start).toLocaleString(),a.live?'Live':'Local',
    !r.ended?'Interrupted':finishedRun(r)?'Complete':'Partial',r.seconds.toFixed(2)+' s',
    r.emergency?'Emergency · '+(finishedRun(r)?a.emergency.score+'/100':'Incomplete'):mode==='volume'?a.pieces+' parts · '+a.removed+' mm³ removed':mode==='closure'?a.passes+'/8 passes · '+'misses '+a.misses:a.cuts+'/9 links · '+Number(a.freeMM||0).toFixed(1)+' mm free · '+a.bleeds+' leaks',(goalCount(a)!==''?goalCount(a)+'/3 goals · ':'')+(flags(r).join(' · ')||'No flags'),'Replay →'].join('　');
   button.onclick=()=>report(r);summary.append(button);
  }
 }
}
ui('loadRun').onclick=()=>ui('runFile').click();
ui('runFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file)return;
 try{
  if(file.size>1000000)throw Error();
  const r=JSON.parse(await file.text());
  if(!course.includes(r.mode)||!r.anatomy||typeof r.anatomy!=='object'||
     !Number.isFinite(r.start)||!Number.isFinite(r.seconds)||r.seconds<0||
     !Array.isArray(r.mm)||r.mm.length!==2||!r.mm.every(Number.isFinite)||
     !Array.isArray(r.samples)||!r.samples.length||r.samples.length>1200||
     r.samples.some(a=>!Array.isArray(a)||a.length!==7||!a.every(Number.isFinite))||
     !Array.isArray(r.anatomy.events)||r.anatomy.events.length>500||
     (r.anatomy.strokes?.length||0)>1500)throw Error();
  report(r);
  ui('title').textContent+=' · Imported';
  ui('storage').textContent='Imported for review only. Source and results are unverified.';
 }catch{ui('storage').textContent='Choose an Omega skills or anatomy JSON export under 1 MB.'}
};
ui('instructor').onclick=()=>{
 ui('summary').hidden=!ui('summary').hidden;
 ui('history').hidden=!ui('summary').hidden;
 ui('criteria').hidden=ui('summary').hidden;
 ui('instructor').textContent=ui('summary').hidden?'Instructor review':'All sessions';
 compare();
};
function finishedRun(r){
 if(!r.emergency)return r.anatomy?.completed;
 const a=r.anatomy,e=a?.emergency;
 return r.ended&&!a?.activeBleed&&!a?.pool&&Number.isFinite(e?.score)&&emergencyScore(e)===e.score;
}
function elapsedEmergency(e,tick){
 return Number.isFinite(tick)&&Number.isFinite(e?.start)?((tick-e.start)/50).toFixed(2):'';
}
function report(r){
 const card=ui('scorecard'),review=procedureReview(r.anatomy);
 card.replaceChildren();card.hidden=!review;
 if(review){
  const title=document.createElement('h3');
  title.textContent=review.title+' · '+(r.ended&&review.score!==null?review.score+'/100':'Incomplete');
  card.append(title);
  const a=r.anatomy;
  const reasons=[
   [[a.landmarks?.hints,'highlights'],[a.landmarks?.attempts-3,'extra attempts']],
   [[a.depthErrors,'depth errors'],[a.interruptions,'interruptions'],[a.earlyCuts,'early cuts'],[a.offTarget,'off target'],[a.slips,'slips']],
   [[a.unsecuredCuts,'premature cut attempts'],[a.clipErrors,'clip errors'],[a.angleErrors,'angle errors'],[a.releases,'interrupted holds']],
   [[a.bleeds-a.induced,'extra leaks'],[a.spill,'spill index']],
   [[a.repair?.retries,'retries']]
  ];
  for(const [i,row] of review.stages.entries()){
   const line=document.createElement('div'),result=document.createElement('b');
   line.className='row';result.textContent=row.points===null?'Pending':row.points+'/20';
   line.append(row.name,result);
   const detail=document.createElement('p');detail.textContent=row.detail;
   if(row.points!==null&&row.points<20){
    const causes=reasons[i].filter(([n])=>n>0).map(([n,label])=>label+' '+Number(Number(n).toFixed(3)));
    detail.textContent+=' · −'+(20-row.points)+' for '+causes.join(', ');
   }
   card.append(line,detail);
  }
 }
 const next=course.find(m=>!runs.some(x=>x.mode===m&&x.ended&&x.anatomy?.completed));
 ui('nextRun').hidden=!next||!runs.includes(r)||!r.ended||!r.anatomy?.completed;
 ui('nextRun').textContent='Next · '+(names[next]||'');
 ui('nextRun').onclick=()=>{ui('report').close();ui(next).click()};
 if(r.continuous)ui('nextRun').hidden=true;
 if(r.caseId&&runs.includes(r)){
  const c=trainingCase(runs,r.slot,r.caseOrgan);
  ui('nextRun').hidden=c.caseId!==r.caseId;
  ui('nextRun').textContent=c.next?caseAction(c):'Review case';
  ui('nextRun').onclick=()=>{
   ui('report').close();ui('caseOrgan').value=c.organ;renderCase();
   if(c.next)ui('caseStart').click();else ui('guided').scrollIntoView({block:'center'});
  };
 }
 ui('title').textContent=names[r.mode];
 ui('details').textContent=(r.ended?'Saved':'Interrupted')+' · '+r.seconds.toFixed(2)+' simulated seconds · '+r.placed+'/2 placed · '+r.blocks+' blocked movements · '+
 (r.mode==='depth'?Number(r.peak).toFixed(2)+' mm peak indentation':r.pairs+'/3 pairs aligned');
 if(r.anatomy){
  const a=r.anatomy;
  ui('details').textContent=[
   (r.ended?(a.completed?'Completed':'Partial'):'Interrupted')+' · '+r.seconds.toFixed(2)+' s · '+a.cuts+'/9 released',
   'Target accuracy '+(a.accuracy==null?'—':a.accuracy+'%')+' · '+a.offTarget+' off target · '+a.blocked+' blocked',
   'Stable traction '+(a.stablePercent||0)+'% of hold time · '+'slips '+a.slips+' · '+Number(a.peakPull).toFixed(1)+' mm peak pull',
   'Leaks '+a.bleeds+' · controlled '+a.controls+' · '+Number(a.bleedingSeconds).toFixed(2)+' s bleeding · index '+Number(a.lossIndex).toFixed(2),
   'Free cut '+Number(a.freeMM||0).toFixed(1)+' mm · '+(a.removedFaces||0)+' faces removed · seals '+(a.seals||0),
   a.live?'SOFA peak '+Number(a.live.peakN).toFixed(3)+' N · Pulse loss '+Number(a.live.lossML).toFixed(2)+' mL':'Local simulation',
   a.activeBleed?'Leak still active at exit.':a.slips?'Next run, reduce pull before reaching 18 mm.':a.bleeds>(a.induced||0)?'Next run, trace the amber links clear of the vessel.':a.offTarget?'Next run, center the shears on the amber ring.':''
  ].join('\n');
 }
 if(r.mode==='closure'||r.mode==='volume'){
  const a=r.anatomy;
  const state=(r.ended?(a.completed?'Completed':'Partial'):'Interrupted')+' · '+r.seconds.toFixed(2)+' s';
  ui('details').textContent=(r.mode==='closure'?
   [state,a.passes+'/8 placements · '+a.loops+'/2 loops · misses '+a.misses,
    'Mean target offset '+(a.passes?(a.error/a.passes).toFixed(2)+' mm':'—')+' · Reverse samples '+a.reverse]:
   [state,a.imported?'Fitted OBJ · Scale normalized':a.organ==='renal'?'Synthetic kidney':a.organ==='hepatic'?'Synthetic liver':'Synthetic block',a.strokesCount+' blade strokes · '+a.removed+' of '+a.initial+' mm³ removed',
    a.pieces+' components · '+Number(a.moved).toFixed(1)+(a.balanced?' mm relative travel':' mm displacement')]).join('\n');
 }
 const skill=r.anatomy;
 if(skill?.freePlacement){
  const s=skill.freeScore;
  if(skill.dynamic)ui('details').textContent+='\nDynamic closure · contact '+(skill.contactTicks/50).toFixed(2)+' s · tears '+skill.tornPairs+' · slips '+skill.knotSlips+' · seating '+(skill.capacity?.toFixed(2)??'pending');
  if(skill.repairs)ui('details').textContent+='\nClear crossings '+skill.clearances.length+' · removed pairs '+skill.repairs.length;
  ui('details').textContent+='\nFree placement · crossings '+skill.entanglements+' · retries '+skill.needleRetries+' · damage '+Number(skill.tissueDamage).toFixed(2);
  if(s)ui('details').textContent+='\nClosure score '+s.total+'/100 · placement '+s.placement+'/35 · needle '+s.needle+'/25 · handling '+s.handling+'/20 · tissue '+s.tissue+'/20';
 }
 if(Number.isFinite(skill?.meanGapMM))ui('details').textContent+='\nSupported pairs '+skill.supportedPairs?.length+' · support errors '+skill.supportErrors+' · mean gap '+skill.meanGapMM.toFixed(2)+' mm';
 if(Number.isFinite(skill?.leftPeakIndex)&&Number.isFinite(skill.rightPeakIndex))ui('details').textContent+='\nPeak simulated load · L '+Math.round(100*skill.leftPeakIndex)+'% · R '+Math.round(100*skill.rightPeakIndex)+'%';
 if(Number.isFinite(skill?.leftMoves))ui('details').textContent+='\nLeft moves '+skill.leftMoves+' · during right contact '+skill.dualMoves+' · tear '+Number(skill.tearVolume).toFixed(2)+' mm³';
 if(Number.isFinite(skill?.peakFlowChange))ui('details').textContent+='\nPeak conductance change '+(100*skill.peakFlowChange).toFixed(1)+'% · 3D contacts '+skill.collisions;
 if(Number.isFinite(skill?.peakStrain))ui('details').textContent+='\nPeak vessel length change '+(100*skill.peakStrain).toFixed(1)+'% · Blade stops '+skill.bladeStops;
 if(Number.isFinite(skill?.vascularClips))ui('details').textContent+='\nExposed sites '+skill.exposedSites+' · clips '+skill.vascularClips+' · protected branches '+skill.protectedBranches+' · misses '+skill.prepMisses+'\nPeak lens obstruction '+Math.round(skill.peakLens*100)+'% · wipes '+skill.lensWipes;
 if(skill?.organ&&Number.isFinite(skill.irrigant))ui('details').textContent+='\nIrrigation '+skill.irrigant.toFixed(2)+' · removed '+Number(skill.irrigantOut).toFixed(2)+' · peak smoke '+Math.round(skill.peakSmoke*100)+'% · max tilt '+Math.round(skill.maxTilt)+'°';
 if(skill?.organ&&skill.live)ui('details').textContent+='\nPulse loss '+Number(skill.live.lossML).toFixed(2)+' mL · SOFA peak '+Number(skill.live.peakN).toFixed(3)+' N';
 if(skill?.engineFailed)ui('details').textContent+='\nEngine disconnected · partial evidence';
 if(skill?.organ&&Number.isFinite(skill.drained))ui('details').textContent+='\nDrained '+skill.drained.toFixed(2)+' · residual '+Number(skill.residual).toFixed(2)+' · peak heat '+Number(skill.peakHeat).toFixed(2)+' · damage index '+Number(skill.thermalDamage).toFixed(2);
 if(skill?.organ)ui('details').textContent+=(skill.live?'\nPulse peak HR ':'\nDemo peak HR ')+Math.round(skill.peakHR)+' · lowest SYS '+Math.round(skill.minBP)+' · recoveries '+skill.recoveries+' · interrupted holds '+skill.interruptions+' · downstream closed '+skill.occluded;
 if(skill?.perfused)ui('details').textContent+=(skill.organ?'\nBranching flow':'\nPerfused pad')+' · vessels '+skill.vesselHits+' · sealed '+skill.vesselSeals+' · misses '+skill.sealMisses+
  '\nLoss index '+Number(skill.padLoss).toFixed(2)+' · peak traction '+Number(skill.traction).toFixed(1)+' mm · depth changes '+skill.depthChanges;
 if(skill?.skill&&['volume','closure'].includes(r.mode)){
  const metric=r.mode==='volume'?'Peak deflection '+Number(skill.peakIndent).toFixed(2)+' mm':
   'Peak tension index '+Number(skill.peakLoad).toFixed(2)+' · '+(skill.overTicks/50).toFixed(2)+' s high';
  ui('details').textContent+='\n'+metric+' · '+skill.material+
    (skill.challenge?'\nDrill · '+(skill.recovered?'recovered':'unresolved'):'');
 }
 if(typeof skill?.manual==='boolean'){
  ui('details').textContent+='\n'+(skill.manual?'Manual':'Assisted')+' · '+skill.exchanges+' exchanges · '+skill.wrongTool+' wrong tool attempts'+
   (skill.clearance&&!skill.leakAt?' · Links 3 + 7 · '+skill.clears+' cleared':skill.leakAt?' · Leak at link '+skill.leakAt+' ('+(skill.induced?'triggered':'pending')+')':'');
 }
 if(Number.isFinite(skill?.pool))ui('details').textContent+='\nTip contacts '+skill.collisions+
  ' · Pool index '+skill.pool.toFixed(2)+' · evacuated '+Number(skill.evacuated).toFixed(2)+' · spill '+Number(skill.spill).toFixed(2);
 if(Number.isFinite(skill?.shaftContacts))ui('details').textContent+='\nShaft contacts '+skill.shaftContacts+' · '+(skill.shaftTicks/50).toFixed(2)+' s · peak shift '+Number(skill.peakShift).toFixed(2)+' mm · tear '+Number(skill.tearMM).toFixed(2)+' mm';
 if(Array.isArray(skill?.actions)&&Number.isFinite(skill.peakLoadIndex)&&Number.isFinite(skill.damage)){
  ui('details').textContent+='\nPeak load index '+skill.peakLoadIndex.toFixed(2)+' · damage '+(100*skill.damage).toFixed(1)+'% · overload '+(skill.overloadTicks/50).toFixed(2)+' s';
  for(const action of skill.actions.slice(0,50))if(action)ui('details').textContent+='\nInstructor · '+action.kind+' · '+action.start+' s to '+(action.end===null?'unfinished':action.end+' s');
 }
 if(Number.isFinite(skill?.peakLateral))ui('details').textContent+='\nPeak lateral retraction '+skill.peakLateral.toFixed(2)+' mm · exchanges '+skill.exchanges;
 const cv=skill?.circulation;
 if(cv&&[cv.peakHR,cv.minSYS,cv.prior,cv.episodes].every(Number.isFinite)){
  ui('details').textContent+='\n'+(cv.source==='Pulse'?'Pulse loss '+cv.prior.toFixed(2)+' mL':'Demo loss index '+cv.prior.toFixed(2))+
   ' · '+cv.episodes+' bleeding episodes · peak HR '+Math.round(cv.peakHR)+' bpm · lowest systolic '+Math.round(cv.minSYS)+' mmHg';
 }
 if(skill?.repair&&Array.isArray(skill.repair.history)){
  const d=skill.repair;
  ui('details').textContent+='\nDirect closure · '+d.paths.length+'/4 stitches · '+d.loops+'/2 loops · '+d.retries+' retries';
  if(d.tissue)ui('details').textContent+='\nNeedle contacts '+d.tissue.hits.length+' · recoveries '+d.tissue.recovered+' · depth errors '+d.tissue.depthErrors+' · peak load index '+d.tissue.peak.toFixed(2);
  if(d.history.length)ui('details').textContent+='\nMean gap '+Number(d.history[0].mean).toFixed(2)+' → '+Number(d.history.at(-1).mean).toFixed(2)+' model mm';
 }
 if((r.caseId||r.continuous)&&skill?.landmarks)ui('details').textContent+='\nHighlighted targets '+skill.landmarks.hints;
 if(skill?.landmarks?.attempts)ui('details').textContent+='\nLandmarks '+skill.landmarks.found+'/3 · '+skill.landmarks.attempts+' attempts';
 if(['paired','extended','flow'].includes(skill?.course)){
  const required=skill.clipGoal??(skill.course==='paired'?4:6);
  if(skill.course==='flow')ui('details').textContent+='\nFlow checks '+skill.flowChecks+'/'+required/2+' · jaw errors '+skill.angleErrors+' · interrupted holds '+skill.releases;
  ui('details').textContent+='\nSurface lifts '+skill.surfaceLayers+'/9 · clips '+(skill.clips?.length||0)+'/'+required+
   '\nClip errors '+skill.clipErrors+' · unsecured cuts blocked '+skill.unsecuredCuts+
   '\nDepth errors '+skill.depthErrors+' · contact breaks '+skill.interruptions;
 }
 if(Number.isFinite(skill?.scopeStops))ui('details').textContent+='\nScope stops '+skill.scopeStops+' · peak insertion '+skill.maxInsertion+' mm';
 if(skill?.course==='recheck')ui('details').textContent+='\nStrips '+Number(skill.divided)+'/54 · recurrent leaks '+Number(skill.recurrences)+' · response '+(Number.isSafeInteger(skill.responseTicks)?(skill.responseTicks/50).toFixed(2)+' s':'pending');
 if(Number.isSafeInteger(skill?.separated))ui('details').textContent+='\nBonds '+skill.separated+'/162 · depth stops '+skill.depthStops+' · peak gap '+Number(skill.peakGap).toFixed(2)+' mm';
 if(skill?.course==='exposure'){
  const parts=r.ended&&scoreParts(skill);
  ui('details').textContent+=parts?'\nPractice score '+practiceScore(skill)+'/100 · release '+parts.release+'/40 · field '+parts.field+'/30 · handling '+parts.handling+'/30':'\nPractice score unavailable';
  ui('details').textContent+='\nExposure losses '+Number(skill.lostView)+' · flush '+(skill.flushTicks/50).toFixed(2)+' s';
  ui('details').textContent+='\nRinse added / drained / spilled '+[skill.rinseAdded,skill.rinseOut,skill.rinseSpill].map(v=>Number(v).toFixed(2)).join(' / ');
 }
 if(skill?.course==='team')ui('details').textContent+='\nTheatre checks '+Number(skill.briefings)+'/3 · fascia '+Number(skill.middleLayers)+'/9 · support breaks '+Number(skill.braceBreaks);
 if(skill?.mechanical)ui('details').textContent+='\nMechanical needle · stops '+skill.contactStops.length+' · falls '+skill.needleFalls.length+' · peak resistance '+skill.peakResistance.toFixed(2);
 if(skill?.spatial)ui('details').textContent+='\nSpatial needle · height changes '+skill.heightMoves.length+' · height errors '+skill.heightErrors+' · contacts '+skill.needleContacts.length;
 if(skill?.precision)ui('details').textContent+='\nPrecision needle · drops '+skill.needleDrops+' · recovered '+skill.needleRecoveries+' · missed pickups '+skill.pickupMisses;
 if(skill?.running)ui('details').textContent+='\nRunning suture · catches '+skill.needleCatches+' · returns '+skill.needleReturns+' · missed transfers '+skill.exchangeErrors+' · peak connector load '+skill.peakLinkLoad.toFixed(2);
 if(skill?.arc)ui('details').textContent+='\nNeedle arcs '+Number(skill.arcs)+'/4 · retries '+Number(skill.arcFailures)+' · peak radial error '+Number(skill.arcPeak).toFixed(2)+' mm';
 if(skill?.needleLevel)ui('details').textContent+='\nNeedle level '+Number(skill.needleLevel)+' · rotation misses '+Number(skill.rotationMisses);
 if(skill?.course==='lavage')ui('details').textContent+='\nSectors '+Number(skill.sectors)+'/3 · aim misses '+Number(skill.aimMisses)+' · rinse in / out '+Number(skill.rinseAdded).toFixed(2)+' / '+Number(skill.rinseOut).toFixed(2);
 const goals=practiceGoals(skill);
 if(goals.length)ui('details').textContent+='\nPractice goals '+goalCount(skill)+'/3 · '+goals.map(([label,ok])=>(ok?'✓ ':'Retry ')+label).join(' · ');
 if(skill?.balanced&&Number.isFinite(skill.smallerPct))ui('details').textContent+='\nSmaller piece '+skill.smallerPct.toFixed(1)+'% · '+(Array.isArray(skill.volumes)?skill.volumes.map(Number).join(' / '):'—')+' mm³';
 if(skill?.peakSmoke>0)ui('details').textContent+='\nPeak haze '+Math.ceil(skill.peakSmoke*100)+'% · above 20% for '+(skill.hazeTicks/50).toFixed(2)+' s';
 if(['recovery','visibility','lavage','exposure','recheck'].includes(skill?.course))ui('details').textContent+='\nInterrupted cuts '+skill.partialCuts+' · early energy '+skill.earlyEnergy+' · fields verified '+skill.verified;
 if(skill?.layered)ui('details').textContent+='\nLayers opened '+skill.layers+'/9 · paired contact '+(skill.pairedTicks/50).toFixed(2)+' s · premature cuts '+skill.earlyCuts;
 if(skill?.scenario==='loss')ui('details').textContent+='\nPeak demo response '+Math.round(skill.peakResponse*100)+'%';
 if(Array.isArray(skill?.alarms)){
  ui('details').textContent+='\nProbe peak '+Number(skill.peakDent).toFixed(2)+' mm · '+(skill.probeTicks/50).toFixed(2)+' s contact · alerts '+skill.alarms.length;
  for(const a of skill.alarms.slice(0,5))if(a)ui('details').textContent+='\n'+a.kind+' at '+Number(a.start).toFixed(2)+' s · '+(a.ack===null?'unacknowledged':'acknowledged after '+(a.ack-a.start).toFixed(2)+' s');
 }
 if(Number.isFinite(skill?.plane))ui('details').textContent+='\nCut guide '+skill.plane+'° from vertical';
 if(Number.isFinite(skill?.stops))ui('details').textContent+='\nShaft guard '+(skill.constrained?'on':'off')+' · '+skill.stops+' stops · theatre visits '+skill.roomVisits;
 if(Array.isArray(skill?.lastVitals)){
  const v=skill.lastVitals;
  ui('details').textContent+='\n'+(skill.monitorSource==='Pulse'?'Pulse':'Demo')+' · final HR '+Math.round(v[1])+' bpm · SpO₂ '+Number(v[5]).toFixed(1)+'%';
 }
 if(skill?.assessment)ui('details').textContent+='\nAssessment · '+(skill.proof?skill.stages+' / 3 loads held':'Branch contacts '+skill.branchHits+' · trunk contacts '+skill.trunkHits);
 if(skill?.organAttempts)ui('details').textContent+='\nOrgan identification '+skill.organsIdentified+' / 2 in '+skill.organAttempts+' attempts';
 if(skill?.layerMM)ui('details').textContent+='\nLayer thickness '+skill.layerMM+' mm';
 if(Number.isFinite(skill?.fractured))ui('details').textContent+='\nFracture '+skill.fractured+' mm³ · peak spread '+Number(skill.spread).toFixed(2)+' mm';
 if(skill?.proof&&Number.isFinite(skill.balance))ui('details').textContent+='\nLeft tail share '+skill.balance+'%';
 if(Array.isArray(skill?.depths))ui('details').textContent+='\n'+(skill.manualDepth?'Manual':'Assisted')+' depth · '+skill.depthMisses+' depth misses · '+skill.depths.slice(0,8).join(' / ')+' mm';
 if(Number.isFinite(skill?.threadHeight))ui('details').textContent+='\nPeak thread height '+skill.threadHeight.toFixed(2)+' model mm';
 if(skill?.proof)ui('details').textContent+='\nLoad checks '+skill.checks+' · slips '+skill.knotSlips+
  ' · last hold index '+(Number.isFinite(skill.capacity)?skill.capacity.toFixed(2):'—')+' / 1.45';
 ui('details').style.whiteSpace='pre-line';
 ui('replay').hidden=!r.anatomy;
 replay(r);
 ui('travel').textContent='Travel · Left (mint) '+r.mm[0].toFixed(1)+' mm · Right (amber) '+r.mm[1].toFixed(1)+' mm. Paths show a sampled top view.'+(r.anatomy?.strokes?.length?' Red marks the incision.':'')+'';
 ui('download').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(r)],{type:'application/json'}));
  a.download='Omega-'+r.mode+'-'+r.start+'.json';
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 };
 if(r.emergency){
  const e=r.anatomy?.emergency;
  ui('title').textContent='Emergency response · '+(r.mode==='renal'?'Kidney':'Liver');
  ui('details').textContent=!e?'Awaiting instructor start':[
   finishedRun(r)?e.score+'/100 · Stable for 2 s':'Incomplete · No score',
   'Support '+(elapsedEmergency(e,e.team)||'—')+' s · First control '+(elapsedEmergency(e,e.controlled?.[0])||'—')+' s',
   'Escalation '+(e.escalation||'none')+' · Deferrals '+e.errors,
   'Demo peak HR '+Math.round(e.peakHR)+' · Low SpO₂ '+Number(e.minSat).toFixed(1)+'% · Low systolic '+Math.round(e.minSys),
   'Deductions · 10 per deferral, 10 for support after 5 s, 15 for first control after 8 s, 10 for secondary control after 8 s.',
   ...(Array.isArray(e.decisions)?e.decisions.map(d=>elapsedEmergency(e,d.tick)+' s · '+d.choice):[])
  ].join('\n');
 }
 ui('report').showModal();
 ui('report').scrollTop=0;
}
ui('close').onclick=()=>ui('report').close();
function sample(){
 current.samples.push([current.seconds,...previous.flat().map(n=>Math.round(n*100)/100)]);
 if(current.samples.length>=1200){
  current.samples=current.samples.filter((_,i)=>i%2===0);
  stride*=2;
 }
}
function measure(tips,placed,hit,indent,pairs,stats){
 const r=current;
 if(!r)return;
 if(stats)r.anatomy=stats;
 if(!previous&&r.steps>0&&r.continuous){
  previous=tips;
  runs=[r,...runs.filter(x=>x.start!==r.start||x.slot!==r.slot||x.mode!==r.mode)];
  ui('status').textContent='Resumed · '+r.seconds.toFixed(2)+' s simulated';
  return;
 }
 if(previous){
  tips.forEach((p,i)=>r.mm[i]+=Math.hypot(...p.map((v,j)=>v-previous[i][j])));
  r.steps++;
 }
 previous=tips;
 r.seconds=r.steps/r.hz;
 if(hit&&!blocked)r.blocks++;
 blocked=hit;
 r.placed=placed.filter(Boolean).length;
 r.peak=Math.max(r.peak,indent);
 r.pairs=pairs;
 if(r.steps%stride===0)sample();
 if(r.steps%r.hz===0){
  ui('status').textContent='● Recording locally　 ·　 '+r.seconds+' s simulated';
  if(!r.steps)runs=[r,...runs].slice(0,20);
  if(r.seconds%5===0)persist();
 }
}
const hooks={
 volume:"start('volume',parent.takeVolume())",closure:"start('closure')",
 liver:"start('liver')",renal:"start('renal')",
 depth:`mode(false);switcher.remove();$('reset').remove();
 function capture(){
  parent.measure(lab.tips.map(t=>[t.x,t.y,t.z]),lab.beads.map(b=>b.placed),lab.blocked,lab.pad.indent,0);
 }
 const step=lab.step.bind(lab);
 lab.step=input=>{step(input);capture()};capture();`,
 transfer:`el('mode').click();el('mode').remove();el('reset').remove();
 function capture(){
  const q=exercise;
  parent.measure([0,2].map(i=>[q.tips[i]*1000,0,-q.tips[i+1]*1000]),q.states.map(s=>s==='placed'),q.blocked,0,q.pairs);
 }
 const advanceModel=simulate;
 simulate=(...args)=>{advanceModel(...args);capture()};capture();`,
 review:'switcher.remove();'
};
const hosted=document.documentElement.dataset.engines==='1';
ui('emergencyLaunch').hidden=hosted;
ui('emergency').onclick=()=>{if(!hosted)openScene(ui('caseOrgan').value,{emergency:true})};
if(hosted){
 ui('edition').textContent='LIVE ANATOMY · LOCAL HOST';
 ui('scenario').disabled=true;
 ui('scenario').parentElement.hidden=true;
}
window.engineUID=null;
async function exchange(body){
 const response=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw new Error('Engine session unavailable');
 return response.json();
}
let lastSurface=null;
function decodeSurface(reply,previous){
 const valid=v=>Number.isInteger(v)&&v>=-32768&&v<=32767;
 if(Array.isArray(reply.um)&&reply.um.length===187&&reply.um.every(valid)&&!('patch' in reply))return reply.um;
 const p=reply.patch;
 if('um' in reply||!previous||reply.base!==previous.tick||reply.tick!==reply.base+1||
    !Array.isArray(p)||p.length%2||p.length>=187)throw Error('Invalid mesh update');
 if(!p.length)return previous.um;
 const next=previous.um.slice();
 for(let i=0;i<p.length;i+=2){
  if(!Number.isInteger(p[i])||p[i]<0||p[i]>=187||(i&&p[i]<=p[i-2])||!valid(p[i+1]))throw Error('Invalid height');
  next[p[i]]=p[i+1];
 }
 return next;
}
async function engineStep(tick,tips,level){
 const uid=window.engineUID;
 const reply=await exchange({op:'step',uid,tick,tips,level,base:lastSurface?.tick});
 if(uid!==window.engineUID||reply.tick!==tick)throw new Error('Window mismatch');
 if(!Array.isArray(reply.pulse)||reply.pulse.length!==6||!reply.pulse.every(Number.isFinite)||
    reply.pulse[4]<0||reply.pulse[4]>1||reply.pulse[5]<(lastSurface?.pulse[5]??0)||
    !Array.isArray(reply.force)||reply.force.length!==2||!reply.force.every(x=>Number.isFinite(x)&&x>=0)||
    reply.requested!==level||!(reply.applied===level||level===1&&reply.applied===2))throw Error('Invalid engine observation');
 reply.um=decodeSurface(reply,lastSurface);
 lastSurface=reply;
 return reply;
}
async function openScene(mode,plan=null,saved=null){
 const checkpoint=saved?structuredClone(saved):null;
 window.drillOptions=Object.freeze(plan?{checkpoint,emergency:!!plan.emergency,assessed:!!plan.assessed,continuous:!!plan.continuous,caseOrgan:plan.caseOrgan,arc:mode==='closure',needleLevel:0,course:'standard',scenario:'none',leakAt:0}:{detail:ui('detail').checked,organLab:ui('organLab').value,perfused:ui('perfused').checked,arc:ui("arc").checked,needleLevel:!ui("arc").checked&&ui("adaptive").checked?needleLevel(selectedRuns()):0,course:ui('course').value,layered:ui('layered').checked,scenario:ui('scenario').value,constrained:ui('constrained').checked,manual:ui('manual').checked,leakAt:+ui('leak').value,assessment:ui('assessment').checked,balanced:ui('balanced').checked,fine:ui('fine').checked,proof:ui('assessment').checked||ui('proof').checked});
 const replay=mode==='review';
 const anatomyMode=mode==='volume'?({renal:'renal',hepatic:'liver'})[window.drillOptions.organLab]:mode;
 if(hosted&&['liver','renal'].includes(anatomyMode)){
  ui('storage').textContent='Starting SOFA and Pulse…';
  ['assessed','continuous','caseStart','slot','caseOrgan',...Object.keys(names)].forEach(k=>ui(k).disabled=true);
  try{
   lastSurface=null;
   window.engineUID=(await exchange({op:'start',mode:anatomyMode})).uid;
   ui('storage').textContent='';
  }catch{
   ui('storage').textContent='Could not start the engines. Check host logs or close another trial.';return;
  }finally{['assessed','continuous','caseStart','slot','caseOrgan',...Object.keys(names)].forEach(k=>ui(k).disabled=false)}
 }
 ui('library').hidden=true;
 ui('stage').hidden=false;
 ui('status').textContent=replay?'Recorded trial · Read only':'Preparing practice…';
 ui('finish').textContent=replay?'Back to library':'End & save';
 if(!replay){
  previous=null;blocked=false;
  stride=mode==='depth'?24:5;
  current={...plan,mode,slot:ui('slot').value,start:Date.now(),ended:false,hz:stride*10,steps:0,seconds:0,mm:[0,0],blocks:0,peak:0,pairs:0,placed:0,
   columns:'seconds, left x y z mm, right x y z mm',samples:[]};
  if(checkpoint){
   current=checkpoint;current.ended=false;
   stride=current.sampleStride||5;
  }
 }
 const source=new TextDecoder().decode(Uint8Array.from(atob(pages[['closure','volume'].includes(mode)?'skills':mode==='transfer'?'transfer':['renal','liver'].includes(mode)?'anatomy':'fem']),c=>c.charCodeAt(0)));
 frame=document.createElement('iframe');
 frame.title=names[mode];
 frame.onload=()=>{
  if(!frame)return;
  frame.contentWindow.focus();
  if(current&&!previous)ui('status').textContent='Scene unavailable. Check WebGL or use 2D practice.';
 };
 frame.srcdoc=source.replace('</html>','<script>'+hooks[mode]+'<\/script></html>');
 ui('stage').append(frame);
}
let pendingVolume=null;
window.takeVolume=()=>{
 const copy=pendingVolume;pendingVolume=null;return copy;
};
window.startVolume=cells=>{
 if(hosted||!current||current.emergency||current.continuous||current.caseId||!['renal','liver'].includes(current.mode)||!previous)return;
 pendingVolume=new Uint8Array(cells);
 finishRun(false);
 openScene('volume');
};
ui('finish').onclick=()=>finishRun(true);
function finishRun(showReport){
 if(window.engineUID){
  exchange({op:'stop',uid:window.engineUID}).catch(()=>{ui('storage').textContent='Engine host disconnected.'});
  window.engineUID=null;
 }
 frame.remove();frame=null;
 ui('stage').hidden=true;
 ui('library').hidden=false;
 if(current&&previous){
  current.ended=true;current.sampleStride=stride;
  if(current.assessed)current.assessment=procedureReview(current.anatomy);
  if(current.samples.at(-1)[0]!==current.seconds)sample();
  persist();render();if(showReport)report(current);
 }
 current=null;
};
window.addEventListener('pagehide',()=>{if(current&&previous)persist();
 if(window.engineUID)navigator.sendBeacon(location.pathname,new Blob([JSON.stringify({op:'stop',uid:window.engineUID})],{type:'application/json'}))});
for(const mode of Object.keys(names))ui(mode).onclick=()=>openScene(mode);
render();
