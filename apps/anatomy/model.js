// Screen plane in model mm. One tick = 1/50 simulated second.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Endpoints match the rendered cannulas, including the articulated right wrist.
function shaftAxis([x,y],i,wrist,left=0){
 const port=[i?49:-49,-34];
 const angle=Math.atan2(x-port[0],port[1]-y)+(i?wrist:left);
 return [[x-4*Math.sin(angle),y+4*Math.cos(angle)],port,angle];
}
function shaftDistance([a,b],[c,d]){
 const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
 function gap(p,q,r){
  const x=r[0]-q[0],y=r[1]-q[1];
  const t=clamp(((p[0]-q[0])*x+(p[1]-q[1])*y)/(x*x+y*y||1),0,1);
  return distance(p,[q[0]+t*x,q[1]+t*y]);
 }
 return Math.min(gap(a,c,d),gap(b,c,d),gap(c,a,b),gap(d,a,b));
}
// Use the existing arc/loop solver in coordinates relative to the cut centreline.
// Half-widths are material memory at the nine links, in synthetic model mm.
class OrganRepair {
 constructor(m,Closure){
  this.m=m;this.needle=new Closure();this.active=false;
  this.data=m.stats.repair={widths:[],paths:[],loops:0,retries:0,history:[]};
  this.initLayers();
 }
 // Layer boundaries and stiffnesses are synthetic, in local seam coordinates.
 initLayers(){
  this.layers=this.m.renal?[1,3.5,9]:[.75,3,9];
  this.stiffness=this.m.renal?[1.3,.65,1.05]:[1.1,.52,.88];
  this.compression=[0,0,0];this.tip=null;this.load=0;this.message='';
  this.data.tissue??={layers:this.layers,peak:0,hits:[],depthErrors:0,recovered:0};
 }
 get depth(){return this.setting??this.needle.depthTarget}
 setDepth(depth){
  if(this.drawing||this.blocked||!this.needle.target||!Number.isFinite(depth)||depth<1||depth>9)return false;
  this.setting=depth;this.message='';return true;
 }
 get blocked(){return !!(this.m.wound||this.data.tissue.recovering)}
 get vessel(){
  const i=this.data.paths.length;
  return {x:-12+12*i,depth:[3.5,5.5,7.5,4.5][i],radius:this.m.renal?.65:.55};
 }
 // Intersect the swept needle segment with a buried cylindrical branch.
 // Its axis follows the transverse coordinate of the synthetic tissue patch.
 penetrate(){
  const a=this.needle.path;
  if(!a||a.failed)return;
  // Sample every accepted movement, even when the trace recorder bins it.
  const [u,w]=a.end;
  const p=[u,w,-a.depth*Math.abs(u-a.x)/Math.hypot(u-a.x,w)];
  const last=this.tip??p,v=this.vessel;
  const dx=p[0]-last[0],dz=p[2]-last[2];
  const t=clamp(((v.x-last[0])*dx+(-v.depth-last[2])*dz)/(dx*dx+dz*dz||1),0,1);
  const x=last[0]+t*dx,z=last[2]+t*dz;
  this.tip=p;
  const depth=-p[2],layer=this.layers.findIndex(h=>depth<=h);
  this.load=this.stiffness[layer]*(.25+.75*depth/9);
  a.peakLoad=Math.max(a.peakLoad||0,this.load);
  const tissue=this.data.tissue;
  tissue.peak=Math.max(tissue.peak,this.load);
  if(Math.hypot(x-v.x,z+v.depth)>v.radius)return;
  const m=this.m,y=last[1]+t*(p[1]-last[1]);
  a.failed=true;
  m.wound=[x,y+m.line(x)];m.tips[1]=m.wound.slice();m.press=m.heat=0;
  m.flowScale=1.8*v.radius**2;m.stats.bleeds++;m.stats.activeBleed=true;
  tissue.recovering=true;
  tissue.hits.push({s:m.tick/50,site:(a.x+18)/12,depth:-z,setting:a.depth,point:[...m.wound,z],lossStart:m.stats.lossIndex});
  m.event('Needle vessel contact');
 }
 step(){
  const d=this.data.tissue,m=this.m;
  if(!d.recovering&&!this.tip&&!this.compression.some(Boolean))return;
  // Neighbour coupling transfers compression across layer boundaries.
  const prev=this.compression;
  const index=this.tip?this.layers.findIndex(h=>-this.tip[2]<=h):-1;
  this.compression=prev.map((c,i)=>{
   const force=(i===index?this.load:0)+.2*((prev[i-1]??c)+(prev[i+1]??c)-2*c);
   const next=clamp(c+.22*(force-this.stiffness[i]*c),0,1.5);
   return next<.0001?0:next;
  });
  if(!m.wound&&d.recovering&&!m.volume){
   d.recovering=false;d.recovered++;m.stats.tool='needle';
   const hit=d.hits.at(-1);
   hit.loss=m.stats.lossIndex-hit.lossStart;hit.cleared=m.tick/50;
   this.setting=null;this.message='Field clear. Retry the pass at guide depth.';
   m.event('Needle injury cleared');
  }
 }
 recordCut(){
  this.data.widths.push(1.4+.06*this.m.pull+.3*this.m.stats.damage);
 }
 gap(x){
  const d=this.data;
  const u=clamp((x+20)/5,0,d.widths.length-1),i=Math.floor(u);
  const rest=d.widths[i]+(u-i)*((d.widths[i+1]??d.widths[i])-d.widths[i]);
  let support=0;
  for(const {x:anchor} of d.paths)support+=Math.exp(-((x-anchor)**2)/62);
  return rest*Math.exp(-support*(1.65+.5*d.loops));
 }
 snapshot(){
  const d=this.data;
  d.gaps=this.m.sites.map(([x])=>2*this.m.gap(x));
  d.history.push({s:this.m.tick/50,mean:d.gaps.reduce((a,b)=>a+b,0)/9});
 }
 // Invert the same material-to-screen mapping as deform() at placement.
 biteRows(x){
  return [-1,1].map(side=>{
   let lo=0,hi=1;
   const width=this.m.width(x,side),gap=this.m.gap(x);
   for(let i=0;i<16;i++){
    const v=(lo+hi)/2;
    if(width*v+gap*(1-v)**2<6)lo=v;else hi=v;
   }
   return hi;
  });
 }
 restore(run){
  const m=this.m,d=run.anatomy.repair;
  this.data=d;this.active=true;this.initLayers();
  m.stats=run.anatomy;m.pressureFactor=m.stats.circulation?.factor??1;m.count=9;m.tick=run.steps;m.tips=d.tips.map(p=>p.slice());
  m.poolSite=d.poolSite;m.peripheral=d.peripheral;
  m.heldTicks=d.heldTicks;m.stable=d.stable;
  m.over=Math.round(m.stats.overSeconds*50);
  this.needle.pass=2*d.paths.length;this.needle.loops=d.loops;
  m.event('Resume direct closure');
 }
 start(){
  this.active=true;this.m.stats.tool='needle';
  this.data.heldTicks=this.m.heldTicks;this.data.stable=this.m.stable;
  this.snapshot();this.m.event('Direct closure');
 }
 local([x,y]){return [x,y-this.m.line(x)]}
 world([x,y,z]){return [x,y+this.m.line(x),z]}
 begin(p){
  if(!this.active||this.blocked||this.drawing||this.m.done)return;
  this.message="";
  this.drawing=true;this.m.tips[1]=p.slice();
  const n=this.needle;
  this.previousLoops=n.loops;
  if(n.target){
   if(n.beginArc(this.local(p),n.depthTarget)){
    n.path.depth=this.depth;this.penetrate();
   }
  }
  else n.trace(p);
 }
 move(p){
  if(!this.drawing||this.blocked)return;
  const n=this.needle;
  this.m.tips[1]=p.slice();
  if(n.target){n.advanceArc(this.local(p));this.penetrate()}
  else if(n.loops===this.previousLoops)n.trace(p);
 }
 end(cancel=false){
  if(!this.drawing)return;
  this.drawing=false;
  const n=this.needle,d=this.data;
  const before=d.paths.length+d.loops;
  if(n.target){
   const a=n.path;
   if(a&&!cancel&&!a.failed&&a.angle>=Math.PI-.2&&Math.abs(a.depth-n.depthTarget)>.5){
    a.failed=true;d.tissue.depthErrors++;
    this.message='Depth outside the guide band. Adjust and retry.';
   }
   this.tip=null;this.load=0;
   if(n.finishArc(cancel)){
    this.setting=null;
    d.paths.push({x:a.x,depth:a.depth,peakLoad:a.peakLoad,rows:this.biteRows(a.x),points:a.points.map(p=>this.world(p))});
    this.m.event('Organ stitch '+d.paths.length);
   }else this.retry();
  }else{
   if(cancel&&n.loops>this.previousLoops){n.loops--;n.turns.pop()}
   n.release();
   if(n.loops===this.previousLoops)this.retry();
   else {d.loops=n.loops;this.m.event('Organ loop '+d.loops)}
  }
  if(d.paths.length+d.loops>before)this.snapshot();
  if(n.done){
   this.m.done=this.m.stats.completed=true;
   this.m.event('complete');
  }
 }
 retry(){this.data.retries++;this.m.event('Repair retry')}
}

class Phantom {
 constructor(mode,options={}){
  this.emergencyMode=!!options.emergency&&!options.live&&!options.assessed;
  if(this.emergencyMode)options={};
  this.renal=mode==='renal';
  if(options.assessed){
   const plans=typeof module==='undefined'?procedurePlans:require('../dashboard/procedure.js').procedurePlans;
   this.plan=plans[mode];
   options={continuous:true,course:'flow',leakAt:this.plan.leak,live:options.live};
  }
  this.sites=Array.from({length:9},(_,i)=>[(i-4)*5,this.line((i-4)*5)]);
  this.anchor=[-12,9];
  this.tips=[this.anchor.slice(),[26,6]];
  this.vessel=this.renal?[[24,12],[21,12],[13,9],[6,9],[-1,11]]:
    [[-25,-10],[-16,-10],[-4,-8],[6,-10],[19,-13]];
  this.branch=options.assessment?(this.renal?[[13,9],[10,6.8],[7,6.5]]:[[-4,-8],[2,-5],[8,-4]]):null;
  this.flowScale=1;
  this.tick=this.count=this.press=this.over=this.stable=this.heldTicks=0;
  this.held=this.pressing=this.done=false;
  this.wound=this.poolSite=null;
  this.flowRate=0;this.peripheral=0;this.phase=0;
  this.suction=false;this.collision=false;
  this.marks=[];
  this.free=this.energy=false;
  this.organShift=0;this.organSpeed=0;this.tearTicks=0;this.tearStopped=false;
  this.shaftHit=false;this.wrist=0;
  this.heat=0;
  this.statsPath=[];
  this.left=0;this.probing=false;this.depth=2;this.dent=0;this.dentSite=[0,0];
  this.opening=0;this.response=0;
  this.live=!!options.live;
  this.challenge=null;this.load=0;this.margin=0;
  this.previousTool='probe';this.widthMM=1.8;this.lateral=0;
  this.angle=0;this.squeezing=0;this.hold=0;this.confirm=0;
  this.flowCourse=options.course==='flow';
  this.recheck=options.course==='recheck';
  this.bite=3;
  this.seam=this.recheck?new LayerSeam():null;
  this.fibres=Array(9).fill(0);
  this.pendingReturn=false;this.returnTick=null;this.pressureFactor=1;
  this.exposure=options.course==='exposure';
  this.aperture=0;this.flushing=false;
  this.team=options.course==='team';this.braced=false;
  this.lavage=options.course==='lavage';
  this.visibility=this.exposure||this.lavage||options.course==='visibility';
  this.rinsing=false;this.nozzle=0;this.washSite=null;this.sectorTicks=0;
  this.recovery=this.recheck||this.visibility||options.course==='recovery';
  this.smoke=0;this.source=null;this.rightLoad=0;this.leftLoad=0;
  this.slicing=false;this.sliceTicks=0;this.recoil=0;this.velocity=0;
  this.scope=[0,0,0];this.scopeStopUntil=0;
  this.stabilized=false;this.verify=0;
  const courses={recheck:[],exposure:[],team:[],lavage:[],visibility:[],recovery:[],flow:this.renal?[3,6]:[2,5,8],paired:[3,6],extended:[2,5,8]};
  const course=Object.hasOwn(courses,options.course)?options.course:'standard';
  this.clipLinks=this.plan?.links||courses[course]||[];
  this.stats={course,divided:0,recurrences:0,responseTicks:null,flowTrace:[],flushTicks:0,rinseSpill:0,exposedTicks:0,lostView:0,peakMix:0,briefings:0,middleLayers:0,braceBreaks:0,rinseAdded:0,rinseOut:0,rinsePool:0,sectors:0,aimMisses:0,tearPeak:0,peakSmoke:0,hazeTicks:0,ventTicks:0,peakRight:0,peakLeft:0,partialCuts:0,scopeStops:0,maxInsertion:0,earlyEnergy:0,verified:0,peakRecoil:0,flowChecks:0,angleErrors:0,releases:0,clipGoal:this.clipLinks.length*2,clips:[],clipErrors:0,unsecuredCuts:0,depthErrors:0,interruptions:0,surfaceLayers:0,peakFlow:0,peakPeripheral:0,widths:[],peakLateral:0,trace:[],damage:0,peakLoadIndex:0,overloadTicks:0,actions:[],sections:0,layered:this.team||!!options.layered||this.clipLinks.length>0,layers:0,pairedTicks:0,earlyCuts:0,peakResponse:0,
   scenario:['rate','oxygen','loss'].includes(options.scenario)?options.scenario:'none',
   alarms:[],peakDent:0,probeTicks:0,leftDegrees:0,rightDegrees:0,constrained:this.exposure||!!options.constrained,stops:0,roomVisits:0,vitals:[],shaftContacts:0,shaftTicks:0,tearMM:0,peakShift:0,manual:!!options.manual,leakAt:this.recovery?(this.renal?4:6):[3,6,9].includes(options.leakAt)?options.leakAt:0,
   clearance:this.recovery||options.leakAt===37,pool:0,evacuated:0,peakPool:0,clears:0,collisions:0,spill:0,
   induced:0,tool:'shears',exchanges:0,wrongTool:0,strokes:this.statsPath,freeMM:0,seals:0,energySeconds:0,removedFaces:0,cuts:0,attempts:0,offTarget:0,blocked:0,grips:0,slips:0,
   assessment:!!this.branch,branchHits:0,trunkHits:0,activeBleed:false,accuracy:null,stablePercent:0,overSeconds:0,bleeds:0,bleedingSeconds:0,lossIndex:0,peakPull:0,controls:0,completed:false,events:[]};
  if(this.plan){
   this.stats.procedure={organ:mode,divisions:[],leakAt:null,clearAt:null};
   this.stats.clearance=true;
  }
  if(options.continuous)this.repair=new OrganRepair(this,
   typeof module==='undefined'?OrganNeedle:require('../skills/model.js').Closure);
  if(this.recheck)Object.assign(this.stats,{depthStops:0,separated:0,peakGap:0});
 }
 equip(tool){
  if(this.repair?.active){
   if((this.wound&&tool==='pad')||(!this.wound&&this.repair.blocked&&tool==='suction'))this.stats.tool=tool;
   return;
  }
  if(this.done||!['shears','pad','bipolar','suction','probe','clip'].includes(tool))return;
  if(tool==='clip'&&!this.clipLinks.length)return;
  if(this.stats.tool===tool)return;
  this.cancelSlice();this.cancelGrip();this.endProbe();this.press=this.heat=0;this.flushing=this.rinsing=this.suction=this.energy=this.pressing=false;
  this.previousTool=this.stats.tool;this.stats.tool=tool;this.stats.exchanges++;this.event('Equip '+tool);
 }
 requireTool(tool){
  if(!this.stats.manual)this.equip(tool);
  if(this.stats.tool===tool)return true;
  this.stats.wrongTool++;this.stats.blocked++;this.event('Requires '+tool);return false;
 }
 line(x){return this.renal?3.5*Math.sin(x/7):0}
 width(x,side){
  return 16.5-7*(x/28)**6+side*1.1*Math.sin(x*.28);
 }
 get pull(){return this.held?distance(this.anchor,this.tips[0]):0}
 get guide(){return [this.exposure?[-17,-12,-7][Math.min(2,Math.floor(this.count/3))]:this.stats.layered?[-16,-12,-8][Math.min(2,Math.floor(this.count/3))]:-12,20]}
 get briefing(){return this.team&&this.count<9&&this.stats.briefings<=Math.floor(this.count/3)}
 brief(){
  if(!this.briefing||this.wound||this.clearing||this.done)return false;
  this.stats.briefings++;this.event('Theatre check '+this.stats.briefings);return true;
 }
 get plane(){
  return this.stats.surfaceLayers===this.count?0:this.stats.middleLayers===this.count?1:2;
 }
 get band(){return [[.5,1],[1.5,2],[2.5,3.25]][this.plane]}
 get alignedGrip(){return this.held&&distance(this.tips[0],this.guide)<=2.5}
 get ready(){
  return (!this.exposure||(this.alignedGrip&&this.aperture>=.8))&&!this.briefing&&this.held&&this.tips[0][1]>=16&&this.pull<=15&&
   (!this.stats.layered||distance(this.tips[0],this.guide)<=2.5);
 }
 get needsLayer(){return this.stats.layered&&this.target&&this.stats.layers===this.count}
 get superficial(){
  return (this.team||this.clipLinks.length>0)&&this.needsLayer&&this.stats.surfaceLayers===this.count;
 }
 get clipRequired(){return this.clipLinks.includes(this.count+1)}
 clipPoint(i,side){
  const [x,y]=this.sites[i];
  return [x,y+side*2.6];
 }
 get pendingClips(){
  if(!this.clipRequired||this.needsLayer)return [];
  return [-1,1].filter(side=>!this.stats.clips.some(c=>c.link===this.count+1&&c.side===side));
 }
 // Local synthetic compression of the two ends. The two paths feed
 // the exposed link independently. Scheduled leaks remain separate.
 get targetAngle(){return (this.renal?20:15)*(this.count%2?-1:1)}
 get aligned(){return Math.abs(this.angle-this.targetAngle)<=5}
 get checking(){return this.flowCourse&&this.clipRequired&&!this.needsLayer&&!this.pendingClips.length&&this.confirm<15}
 compression(side){
  if(this.stats.clips.some(c=>c.link===this.count+1&&c.side===side))return 1;
  return this.squeezing===side?this.hold/25:0;
 }
 get perfusion(){
  return ((1-this.compression(-1))**4+(1-this.compression(1))**4)/2;
 }
 cancelGrip(){
  if(this.hold){this.stats.releases++;this.event('Compression interrupted')}
  this.squeezing=this.hold=0;
 }
 advanceGrip(){
  if(!this.flowCourse||!this.clipRequired||this.needsLayer)return;
  const stable=this.ready&&!this.wound&&!this.clearing;
  if(this.squeezing){
   const side=this.squeezing;
   if(!stable||!this.aligned||this.stats.tool!=='clip'||distance(this.tips[1],this.clipPoint(this.count,side))>1.35){
    this.cancelGrip();return;
   }
   if(++this.hold===25){
    this.stats.clips.push({link:this.count+1,side,tick:this.tick,angle:this.angle});
    this.squeezing=this.hold=0;this.event('Compression sealed');
   }
   return;
  }
  if(this.checking){
   if(!stable||this.perfusion!==0){this.confirm=0;return}
   if(++this.confirm===15){this.stats.flowChecks++;this.event('Flow check passed')}
  }
 }
 applyClip(){
  if(this.squeezing||this.done||this.wound||this.clearing||!this.clipLinks.length||!this.requireTool('clip'))return;
  const s=this.stats;
  const side=this.pendingClips.find(k=>distance(this.tips[1],this.clipPoint(this.count,k))<=1.35);
  if(!this.ready||!side){
   s.clipErrors++;s.blocked++;this.event('Clip missed or blocked');return;
  }
  if(this.flowCourse){
   if(!this.aligned){s.angleErrors++;s.blocked++;this.event('Align jaws');return}
   this.squeezing=side;return;
  }
  s.clips.push({link:this.count+1,side,tick:this.tick});
  this.event('Clip seated · link '+(this.count+1));
 }
 endProbe(){
  if(this.opening&&(this.team||this.clipLinks.length))this.stats.interruptions++;
  this.depthBlocked=false;this.opening=0;this.probing=false;
 }
 separate(){
  const s=this.stats;
  if(!this.needsLayer||!this.ready||this.wound||this.clearing||!this.probing||
     s.tool!=='probe'||distance(this.tips[1],this.target)>2.2){
   if(this.opening&&(this.team||this.clipLinks.length))s.interruptions++;
   this.opening=0;this.depthBlocked=false;return;
  }
  if(this.team&&!this.braced){
   if(this.opening){s.braceBreaks++;s.interruptions++;this.event('Support released')}
   this.opening=0;return;
  }
  const valid=this.team?this.depth>=this.band[0]&&this.depth<=this.band[1]:this.clipLinks.length?(this.superficial?this.depth>=.5&&this.depth<=1.5:this.depth>=2&&this.depth<=3):this.depth>=1;
  if(!valid){
   if((this.team||this.clipLinks.length)&&!this.depthBlocked){s.depthErrors++;this.event('Probe outside depth band')}
   this.depthBlocked=true;this.opening=0;return;
  }
  this.depthBlocked=false;s.pairedTicks++;
  if(++this.opening===20){
   this.opening=0;
   if(this.superficial){
    s.surfaceLayers++;this.probing=false;this.event('Surface lifted '+s.surfaceLayers);return;
   }
   if(this.team&&this.plane===1){
    s.middleLayers++;this.probing=false;this.event('Fascia lifted '+s.middleLayers);return;
   }
   s.layers++;this.event('Layer opened '+s.layers);
  }
 }
 get target(){return this.sites[this.count]}
 event(name){
  if(this.stats.events.length<500)this.stats.events.push({s:this.tick/50,name,xy:this.tips[1].slice()});
 }
 get washing(){return this.lavage&&!!this.verify&&!this.wound&&!this.stats.pool&&!this.obscured}
 get aim(){return [-30,0,30][this.stats.sectors]}
 get onAim(){return Number.isFinite(this.nozzle)&&Math.abs(this.nozzle-this.aim)<=5}
 startRinse(){
  if(!this.washing||this.done||this.aim===undefined||!this.requireTool('suction'))return false;
  if(!this.move(1,...this.washSite))return false;
  if(!this.onAim){this.stats.aimMisses++;this.event('Nozzle off target');return false}
  this.suction=false;this.rinsing=true;return true;
 }
 advanceWash(){
  const s=this.stats;
  if(!this.washing||s.tool!=='suction'||distance(this.tips[1],this.washSite)>3){
   this.rinsing=false;return;
  }
  if(this.suction){
   const drained=Math.min(s.rinsePool,.055);
   s.rinsePool-=drained;s.rinseOut+=drained;
   if(!s.rinsePool)this.suction=false;
  }else if(this.rinsing){
   if(!this.onAim){this.rinsing=false;return}
   // Fifteen metered pulses per fan sector. Release pauses the dose.
   s.rinsePool+=.04;s.rinseAdded+=.04;
   if(++this.sectorTicks===15){
    this.rinsing=false;this.sectorTicks=0;s.sectors++;this.event('Sector rinsed');
   }
  }
 }
 // Keep component inventories separate even when they occupy one well-mixed pool.
 get volume(){return this.stats.pool+(this.exposure?this.stats.rinsePool:0)}
 withdraw(amount,overflow=false){
  const s=this.stats,total=this.volume;
  if(!total)return;
  const fraction=Math.min(1,amount/total);
  const blood=s.pool*fraction,water=this.exposure?s.rinsePool*fraction:0;
  s.pool-=blood;s.rinsePool-=water;
  if(overflow){s.spill+=blood;s.rinseSpill+=water}
  else{s.evacuated+=blood;s.rinseOut+=water}
 }
 flush(){
  if(!this.exposure||!this.wound||this.done||!this.requireTool('suction'))return false;
  if(!this.move(1,...this.wound))return false;
  this.flushing=true;this.suction=true;return true;
 }
 get obscured(){return this.visibility&&this.smoke>.2}
 get clearing(){return this.stats.clearance&&!this.wound&&(this.volume>0||this.verify>0)}
 // Six strips span each attachment. Interrupted motion retains fully divided strips.
 get cutFloor(){
  return this.recheck&&this.target?Math.ceil((this.seam.cut-this.count*18)*this.cutDuration/18):0;
 }
 get cutDuration(){return this.renal?18:24}
 cancelSlice(){
  if(this.sliceTicks&&this.slicing){this.stats.partialCuts++;this.event('Cut interrupted')}
  this.sliceTicks=0;this.slicing=false;
 }
 advanceSlice(){
  if(!this.recovery)return;
  // Damped opening of a partially divided attachment followed by elastic recoil.
  if(this.slicing){
   if(!this.ready||this.wound||this.clearing||!this.target||this.stats.tool!=='shears'||distance(this.tips[1],this.target)>2.2){
    this.cancelSlice();
   }else{
    if(this.recheck&&this.seam.cut%3>=this.bite){
     this.stats.depthStops++;this.event('Shear depth stop');this.cancelSlice();return;
    }
    this.sliceTicks++;
    if(this.recheck){
     const cells=Math.floor(18*this.sliceTicks/this.cutDuration);
     this.seam.cut=this.count*18+cells;
     this.stats.separated=this.seam.cut;
     const n=Math.floor(cells/3);
     this.stats.divided+=n-this.fibres[this.count];this.fibres[this.count]=n;
    }
    if(this.sliceTicks===this.cutDuration){
     this.sliceTicks=0;this.slicing=false;this.recoil=this.velocity=0;
     this.releaseLink();
    }
   }
  }
  this.velocity=.74*this.velocity+.12*(this.sliceTicks/this.cutDuration-this.recoil);
  this.recoil=clamp(this.recoil+this.velocity,0,1);
  if(!this.slicing&&this.recoil<.001)this.recoil=this.velocity=0;
  this.stats.peakRecoil=Math.max(this.stats.peakRecoil,this.recoil);
 }
 // Insertion 0..12 models the final approach. A distal disc enters the
 // instrument plane at 8. Leave a safety margin above the synthetic tissue.
 hitsScope(tips,wrist,left,[x,y,z]=this.scope){
  if(z<8)return false;
  const p=[x,y];
  return tips.some((tip,i)=>{
   const shaft=shaftAxis(tip,i,wrist,left);
   return shaftDistance([p,p],shaft)<3.4||shaftDistance([p,p],[tip,shaft[0]])<3.4;
  });
 }
 scopeStop(){
  if(this.tick>=this.scopeStopUntil){this.stats.scopeStops++;this.event('Scope clearance stop')}
  this.scopeStopUntil=this.tick+15;return false;
 }
 positionScope(x,y,z){
  if(![x,y,z].every(Number.isFinite)||Math.abs(x)>30||Math.abs(y)>18||z<0||z>12)return false;
  const [a,b,c]=this.scope,n=Math.max(1,Math.ceil(Math.hypot(x-a,y-b,z-c)*2));
  for(let i=1;i<=n;i++){
   const u=i/n,p=[a+(x-a)*u,b+(y-b)*u,c+(z-c)*u];
   if(p[2]>10||this.hitsScope(this.tips,this.wrist,this.left,p))return this.scopeStop();
  }
  this.scope=[x,y,z];this.stats.maxInsertion=Math.max(this.stats.maxInsertion,z);return true;
 }
 aspirate(){
  if(this.washing&&this.stats.rinsePool){
   if(this.requireTool('suction')&&this.move(1,...this.washSite)){
    this.rinsing=false;this.suction=true;
   }
   return;
  }
  if(this.done||!this.poolSite||(!this.volume&&!this.obscured)||!this.requireTool('suction'))return;
  if(this.move(1,...this.poolSite))this.suction=true;
 }
 // Reject a motion if any sampled configuration penetrates a shaft capsule.
 clearance(tips,wrist,left=this.left){
  const a=shaftAxis(tips[0],0,0,left),b=shaftAxis(tips[1],1,wrist);
  const shafts=shaftDistance(a,b);
  if(!this.exposure)return shafts;
  const u=[tips[0],a[0]],v=[tips[1],b[0]];
  // Distal sections and the two tip discs also participate in the swept stop.
  return Math.min(shafts,shaftDistance(a,v),shaftDistance(u,b),shaftDistance(u,v),
    distance(...tips)-.36);
 }
 stop(){
  if(this.stopUntil===undefined||this.tick>=this.stopUntil){
   this.stats.stops++;this.event('Shaft motion stopped');
  }
  this.stopUntil=this.tick+15;return false;
 }
 setWrist(value,left=false){
  if(!Number.isFinite(value)||Math.abs(value)>Math.PI*55/180)return false;
  const start=left?this.left:this.wrist;
  if(this.stats.constrained||this.scope[2]>=8){
   const n=Math.ceil(Math.abs(value-start)/.05);
   for(let j=1;j<=n;j++){
    const candidate=start+(value-start)*j/n;
    if(this.hitsScope(this.tips,left?this.wrist:candidate,left?candidate:this.left))return this.scopeStop();
    if(this.stats.constrained&&this.clearance(this.tips,left?this.wrist:candidate,left?candidate:this.left)<2.24)return this.stop();
   }
  }
  this[left?'left':'wrist']=value;
  this.stats[left?'leftDegrees':'rightDegrees']=Math.round(value*180/Math.PI);
  return true;
 }
 // All emergency timers use 50 Hz simulation ticks. No Pulse observations enter this drill.
 beginEmergency(){
  const s=this.stats;
  if(!this.emergencyMode||this.live||this.done||s.emergency||this.wound||this.volume)return false;
  const e=s.emergency={start:this.tick,team:null,escalation:null,returnAt:null,returned:null,
   controlled:[],clear:null,stable:0,end:null,errors:0,decisions:[],score:null,
   burden:0,oxygen:0,peakHR:0,minSat:100,minSys:120};
  s.actions.push({kind:'emergency',start:this.tick/50,end:null});
  this.openEmergencyLeak(2);
  return true;
 }
 openEmergencyLeak(site){
  const s=this.stats;
  this.wound=this.vessel[site].slice();s.induced++;s.bleeds++;s.activeBleed=true;
  this.press=this.heat=0;this.pressing=this.energy=this.suction=false;
  this.event(site===2?'Emergency started':'Secondary leak');
 }
 emergencyDecision(choice){
  const e=this.stats.emergency;
  if(!e||this.live||this.done||e.decisions.length>=100)return false;
  if(choice==='escalate'){
   if(e.escalation||e.clear!==null)return false;
   e.escalation='instructor';
  }else if(choice==='team'){
   if(e.team!==null)return false;
   e.team=this.tick;
  }else if(choice==='continue'){
   if(e.team!==null||e.errors>=10)return false;
   e.errors++;
  }else return false;
  this.recordDecision(choice);
  return true;
 }
 recordDecision(choice){
  this.stats.emergency.decisions.push({choice,tick:this.tick});
  this.event('Emergency · '+choice);
 }
 advanceEmergency(){
  const e=this.stats.emergency;
  if(!e||this.done)return;
  if(!e.escalation&&this.tick-e.start>=400&&(e.team===null||this.wound)){
   e.escalation='delay';this.recordDecision('delay');
  }
  if(!this.wound&&e.controlled.length===Number(e.returned!==null)){
   e.controlled.push(this.tick);this.recordDecision('control');
  }
  if(e.escalation&&e.controlled.length===1&&e.returned===null){
   e.returnAt??=this.tick+100;
   if(this.tick>=e.returnAt){
    e.returned=this.tick;this.recordDecision('secondary leak');
    this.openEmergencyLeak(this.renal?3:1);
   }
  }
  const clear=!this.wound&&!this.volume&&!this.obscured&&(!e.escalation||e.returned!==null);
  if(clear&&e.team!==null&&e.clear===null){
   e.clear=this.tick;this.recordDecision('clear');
  }
  // Dimensionless teaching signals, independent of the live engine.
  e.burden=clamp(e.burden+(this.wound?this.flowRate*.006:-.004),0,1);
  e.oxygen=clamp(e.oxygen+(e.team===null?.008:-.006),0,1);
  e.stable=e.clear!==null&&clear&&e.burden===0&&e.oxygen===0?e.stable+1:0;
  if(e.stable===100){
   e.end=this.tick;this.done=true;
   this.stats.actions[0].end=this.tick/50;
   this.recordDecision('stable');
   const score=typeof module==='undefined'?emergencyScore:require('../dashboard/procedure.js').emergencyScore;
   e.score=score(e);
  }
 }
 // Only the local phantom accepts instructor events. Each event uses simulation ticks.
 inject(kind){
  const s=this.stats;
  if(this.emergencyMode||this.plan||this.live||this.done||this.challenge||s.actions.length>=50||
     !['leak','desaturation','combined'].includes(kind))return false;
  if(kind!=='desaturation'){
   if(this.wound||this.clearing)return false;
   this.wound=this.vessel[2].slice();this.press=this.heat=0;
   s.induced++;s.bleeds++;s.activeBleed=true;
  }
  this.challenge={kind,start:this.tick/50,end:null};
  s.actions.push(this.challenge);this.event('Instructor '+kind);
  return true;
 }
 acknowledge(){
  const alarm=this.stats.alarms.find(a=>a.ack===null);
  if(!alarm||this.done)return;
  alarm.ack=this.tick/50;this.event('Acknowledged '+alarm.kind);
 }
 checkAlarm(t,kind,active){
  const list=this.stats.alarms;
  const current=list.find(a=>a.kind===kind&&a.end===null);
  if(active&&!current&&list.length<100){
   list.push({kind,start:t,ack:null,end:null});this.event('Alert '+kind);
  }else if(!active&&current){
   current.end=t;this.event('Cleared '+kind);
  }
 }
 // Continuous runs use separate sources. Demo loss is a dimensionless
 // accumulator. Pulse owns all measurements in live mode, including mL.
 circulation(pulse,frame){
  const s=this.stats,live=!!pulse;
  const c=s.circulation??={source:live?'Pulse':'demo',burden:0,prior:0,phase:'Baseline',
   peakHR:0,minSYS:null,unconfirmed:0,trace:[],factor:1,episodes:0};
  if((c.source==='Pulse')!==live)throw Error('Changed observation source');
  const loss=live?pulse[5]:s.lossIndex;
  const delta=loss-c.prior;
  if(!Number.isFinite(delta)||delta<0)throw Error('Invalid cumulative loss');
  c.prior=loss;
  const level=live?frame.applied:!this.wound?0:this.press?1:2;
  if(live){
   this.confirmedPressure=level===1&&frame.force[1]>.001;
   if(frame.requested===1&&level!==1)c.unconfirmed++;
  }
  if(!live){
   // Only new loss adds stress. Once controlled, compensation relaxes
   // over simulated time. Cumulative loss never goes backwards.
   c.burden=clamp(c.burden+delta/4.5,0,1);
   if(!level)c.burden*=Math.exp(-.02/3);
  }
  return {c,level,loss};
 }
 monitor(pulse,frame){
  // Offline trends are illustrative signals. Only live samples come from Pulse.
  const t=this.tick/50,s=this.stats,loss=Math.min(12,s.lossIndex);
  const coupled=this.repair?this.circulation(pulse,frame):null;
  let [hr,rr,sys,dia,sat]=pulse||[72+1.8*Math.sin(t*.7)+loss,12+Math.sin(t*.35),
   114+2*Math.sin(t*.54)-loss,74+Math.sin(t*.5)-loss*.5,.98+.002*Math.sin(t*.3)];
  if(coupled&&!pulse){
   const stress=coupled.c.burden;
   hr+=48*stress-loss;rr+=9*stress;
   sys+=loss-40*stress;dia+=loss*.5-21*stress;
  }
  if(pulse){s.scenario='none';this.live=true}
  const action=this.challenge;
  if(!pulse&&action){
   const elapsed=t-action.start;
   if(action.kind!=='leak')sat-=.12*clamp(Math.min(elapsed,10-elapsed)/2,0,1);
   if((action.kind==='leak'||elapsed>=10)&&(action.kind==='desaturation'||!this.wound)){
    action.end=t;this.challenge=null;this.event('Instructor event ended');
   }
  }
  const ramp=clamp(Math.min(t-2,14-t)/2,0,1);
  if(!pulse&&!coupled&&(s.scenario==='loss'||this.response>0)){
   hr+=44*this.response;sys-=36*this.response;dia-=18*this.response;rr+=8*this.response;
  }
  if(s.scenario==='rate')hr+=48*ramp;
  if(s.scenario==='oxygen')sat-=.11*ramp;
  if(!pulse&&s.emergency){
   const e=s.emergency;
   hr+=46*e.burden-loss;sys+=loss-38*e.burden;dia+=loss*.5-18*e.burden;
   rr+=8*e.burden;sat-=.13*e.oxygen;
   e.peakHR=Math.max(e.peakHR,hr);e.minSat=Math.min(e.minSat,sat*100);e.minSys=Math.min(e.minSys,sys);
  }
  const row=[t,hr,rr,sys,dia,sat*100];
  if(!row.every(Number.isFinite))return;
  if(this.tick%10===0||this.tick===1){
   s.trace.push([t,this.load,s.pool,this.lateral,hr,sat*100]);
   if(s.trace.length>1200)s.trace.shift();
  }
  if(coupled){
   const {c,level,loss:total}=coupled;
   const force=pulse?frame.force[1]:null;
   c.peakHR=Math.max(c.peakHR,hr);c.minSYS=Math.min(c.minSYS??sys,sys);
   const phase=level===1?'Pressure':level===2?'Active loss':
    !total?'Baseline':pulse?'Source closed':c.burden>.025?'Recovering':'Settled';
   const change=c.phase!==phase;
   if(change){
    if(level&&c.phase!=='Pressure'&&c.phase!=='Active loss')c.episodes++;
    this.event('Circulation · '+phase);c.phase=phase;
   }
   // Apply the observed pressure to the next local flow window only.
   c.factor+=.15*(clamp((sys+2*dia)/262,.55,1.35)-c.factor);
   this.pressureFactor=c.factor;
   if(change||this.tick%10===0||!c.trace.length){
    c.trace.push([t,level,force,total,hr,sys,dia,rr,sat*100]);
    if(c.trace.length>1200)c.trace.shift();
   }
  }
  if(this.recheck){
   // Feed the previous observation back into the local visual flow model only.
   const factor=clamp((sys+2*dia)/262,.55,1.35);
   this.pressureFactor+=.15*(factor-this.pressureFactor);
   if(this.tick===1||this.tick%10===0){
    s.flowTrace.push([t,sys,dia,this.flowRate,this.pressureFactor,s.divided,s.separated]);
    if(s.flowTrace.length>1200)s.flowTrace.shift();
   }
  }
  s.monitorSource=pulse?'Pulse':'demo';
  s.lastVitals=row;
  this.checkAlarm(t,'Low systolic',sys<90);
  this.checkAlarm(t,'High HR',hr>=110);
  this.checkAlarm(t,'Low SpO₂',sat<.92);
  if(!s.vitals.length||this.tick%10===0){
   s.vitals.push(row);if(s.vitals.length>600)s.vitals.shift();
  }
 }
 move(i,x,y){
  if(this.done||!Number.isFinite(x)||!Number.isFinite(y))return false;
  const next=[clamp(x,-36,36),clamp(y,-25,26)];
  if(distance(next,this.tips[i])===0)return true;
  // Distal tip discs in the shared instrument plane. Pointer clicks relocate the tip.
  if(distance(next,this.tips[1-i])<2.6){
   if(!this.collision){this.stats.collisions++;this.event('Tip contact')}
   this.collision=true;return false;
  }
  if(this.stats.constrained||this.scope[2]>=8){
   const start=this.tips[i],n=Math.ceil(distance(start,next)/.5),trial=this.tips.slice();
   for(let k=1;k<=n;k++){
    trial[i]=start.map((v,j)=>v+(next[j]-v)*k/n);
    if(this.hitsScope(trial,this.wrist,this.left))return this.scopeStop();
    if(this.stats.constrained&&this.clearance(trial,this.wrist)<2.24)return this.stop();
   }
  }
  this.collision=false;this.tips[i]=next;
  if(!i&&this.held){
   this.stats.peakPull=Math.max(this.stats.peakPull,this.pull);
   if(this.pull>18){
    this.stats.slips++;this.held=false;this.event('slip');
   }
  }
  return true;
 }
 grasp(){
  if(this.emergencyMode)return;
  if(this.done||this.repair?.active||(this.plan&&this.stats.landmarks?.found!==3))return;
  if(this.held){
   this.held=false;this.event('release');
   if(!this.wound&&!this.clearing&&!this.target){
    if(this.repair){this.repair.start();return}
    this.done=this.stats.completed=true;this.event('complete');
   }
  }else if(distance(this.tips[0],this.anchor)<=3){
   this.held=true;this.stats.grips++;this.event('grasp');
  }else this.stats.blocked++;
 }
 vesselAt(p,width=this.widthMM){
  const intersects=(path,radius)=>path.slice(1).some(([x,y],i)=>{
   const [a,b]=path[i],dx=x-a,dy=y-b;
   const f=clamp(((p[0]-a)*dx+(p[1]-b)*dy)/(dx*dx+dy*dy),0,1);
   return distance(p,[a+dx*f,b+dy*f])<radius;
  });
  if(intersects(this.vessel,this.branch?1.15+width/2:2.3))return 'trunk';
  return this.branch&&intersects(this.branch,.7+width/2)?'branch':'';
 }
 nearVessel(p){return !!this.vesselAt(p)}
 contactVessel(p,width){
  const kind=this.vesselAt(p,width);
  if(!kind)return false;
  this.stats[kind+'Hits']++;
  this.stats.bleeds++;this.stats.activeBleed=true;
  this.wound=p.slice();this.press=this.heat=0;
  this.flowScale=kind==='branch'?.55:1;
  this.event(kind+' vessel contact');
  return true;
 }
 stroke(from,to){
  if(this.recovery||this.clearing||!this.free||!this.ready||this.done||this.wound||this.statsPath.length>=1500||!this.requireTool('shears'))return;
  const length=distance(from,to),n=Math.max(1,Math.ceil(length/.45));
  for(let k=1;k<=n;k++){
   const p=from.map((v,i)=>v+(to[i]-v)*k/n);
   if(!this.move(1,...p))break;
   const side=Math.sign(p[1]-this.line(p[0]));
   if(Math.abs(p[0])>28||Math.abs(p[1]-this.line(p[0]))>this.width(p[0],side))continue;
   if(this.contactVessel(p))break;
   this.tearStopped=false;this.tearTicks=0;
   this.stats.widths.push(this.widthMM);
   this.statsPath.push([this.tick/50,...p.map(v=>Math.round(100*v)/100)]);
   this.stats.freeMM+=length/n;
   if(this.statsPath.length>=1500)break;
  }
 }
 cut(){
  if(this.emergencyMode)return;
  if(this.done||this.slicing||this.repair?.active)return;
  if(!this.requireTool('shears'))return;
  const p=this.tips[1],s=this.stats;
  if(this.clearing||this.wound||!this.ready||!this.target||Math.abs(p[0])>28||Math.abs(p[1]-this.line(p[0]))>this.width(p[0],Math.sign(p[1]-this.line(p[0])))){
   s.blocked++;this.event('blocked');return;
  }
  s.attempts++;
  if(this.contactVessel(p)){s.accuracy=Math.round(100*s.cuts/s.attempts);return;}
  if(distance(p,this.target)<=2.2){
   if(this.needsLayer){
    s.earlyCuts++;s.blocked++;s.accuracy=Math.round(100*s.cuts/s.attempts);this.event('Layer still attached');return;
   }
   if(this.pendingClips.length||this.checking){
    s.unsecuredCuts++;s.blocked++;this.event(this.checking?'Flow check pending':'Clip pair required');
    s.accuracy=Math.round(100*s.cuts/s.attempts);return;
   }
   if(this.recovery){this.sliceTicks=this.cutFloor;this.slicing=true}
   else this.releaseLink();
  }else{
   s.offTarget++;this.event('off target');
   if(this.marks.length<100)this.marks.push(p.slice());
  }
  s.accuracy=Math.round(100*s.cuts/s.attempts);
 }
 releaseLink(){
   const s=this.stats;
   this.repair?.recordCut();this.confirm=0;this.count++;s.cuts=this.count;
   if(this.exposure&&this.count%3===0)this.aperture=0;
   this.event('cut '+this.count);
   if(this.plan){
    s.procedure.divisions.push({link:this.count,tick:this.tick,checks:s.flowChecks,clips:s.clips.length});
    if(this.count===s.leakAt)s.procedure.leakAt=this.tick/50;
    if(this.count%3===0)this.event(this.plan.zones[this.count/3-1]+' complete');
   }
   if((s.scenario==='loss'&&!s.leakAt&&!s.clearance&&this.count===3)||this.count===s.leakAt||(!this.plan&&!this.recovery&&s.clearance&&[3,7].includes(this.count))){
    this.wound=this.vessel[s.clearance?(this.count===3?1:3):2].slice();s.induced++;s.bleeds++;s.activeBleed=true;
    if(this.recheck&&this.count===s.leakAt)this.pendingReturn=true;
    this.event('Scenario leak');
   }
 }
 mechanics(){
  const s=this.stats;
  this.margin=this.clearance(this.tips,this.wrist)-2.24;
  const hit=this.margin<0;
  const [px,py]=this.tips[1],dy=py-this.line(px);
  const contact=this.probing&&s.tool==='probe'&&Math.abs(px)<=28&&Math.abs(dy)<=this.width(px,Math.sign(dy))&&Math.abs(dy)>this.gap(px);
  if(contact){
   this.dentSite=[px,py];s.probeTicks++;
  }
  const target=contact?this.depth*(this.renal?.76:1):0;
  this.dent+=(target-this.dent)*(contact?.22:.13);
  if(Math.abs(target-this.dent)<.001)this.dent=target;
  s.peakDent=Math.max(this.dent,s.peakDent);
  if(hit&&!this.shaftHit){s.shaftContacts++;this.event('Shaft contact')}
  if(hit)s.shaftTicks++;
  this.shaftHit=hit;
  // The overload dose weakens the elastic response for the rest of this trial.
  const excess=Math.max(0,this.pull-15);
  if(excess){
   s.overloadTicks++;
   if(!s.damage)this.event('Overload began');
   s.damage=Math.min(1,s.damage+excess*(this.renal?.0016:.0012));
  }
  const stiffness=(this.renal?1.12:1)*(1-.45*s.damage);
  this.load=stiffness*(this.pull/15+.18*(this.pull/15)**3)+this.dent*.15;
  s.peakLoadIndex=Math.max(s.peakLoadIndex,this.load);
  // Damped organ response with reduced traction transfer as links separate.
  const goal=this.pull*(this.renal?.16:.22)*(1-this.count*.065)*(1+.4*s.damage);
  this.organSpeed=.76*this.organSpeed+.095*(1-.45*s.damage)*(goal-this.organShift);
  this.organShift+=this.organSpeed;
  if(Math.abs(this.organSpeed)+Math.abs(goal-this.organShift)<.001){
   this.organSpeed=0;this.organShift=goal;
  }
  const lateralGoal=this.held?(this.tips[0][0]-this.anchor[0])*.28*(1-.06*this.count):0;
  this.lateral+=.15*(lateralGoal-this.lateral);
  if(Math.abs(this.lateral-lateralGoal)<.001)this.lateral=lateralGoal;
  s.peakLateral=Math.max(Math.abs(this.lateral),s.peakLateral);
  s.peakShift=Math.max(s.peakShift,this.organShift);
  const last=this.statsPath.at(-1);
  if(!last||this.tearStopped||!this.free||this.tips[0][1]<16||this.wound||this.clearing||this.pull<13||this.statsPath.length>=1500){
   this.tearTicks=0;return;
  }
  // Propagate the last cut across the direction of traction while load persists.
  // Existing damage lowers fracture resistance. Unloading stops propagation.
  const interval=Math.max(4,10-Math.floor(s.damage*6));
  if(++this.tearTicks<interval)return;
  this.tearTicks=0;
  const x=last[1]+.45,y=last[2]-.45*(this.tips[0][0]+12)/(this.tips[0][1]-9||1);
  if(Math.abs(x)>28||Math.abs(y-this.line(x))>this.width(x,Math.sign(y-this.line(x))))return;
  if(this.contactVessel([x,y],1)){
   this.tearStopped=true;this.event('Tear reached vessel');return;
  }
  if(!s.tearMM)this.event('Tear started');
  const width=1.2+.8*s.damage;
  s.tearPeak=Math.max(s.tearPeak,width);
  s.widths.push(width);
  this.statsPath.push([this.tick/50,x,y]);
  s.tearMM+=Math.hypot(.45,y-last[2]);
 }
 step(){
  if(this.done)return;
  if(this.exposure){
   const wasOpen=this.aperture>=.8;
   const goal=this.alignedGrip?clamp(1-distance(this.tips[0],this.guide)*.07,0,1):0;
   this.aperture+=.12*(goal-this.aperture);
   if(Math.abs(goal-this.aperture)<.001)this.aperture=goal;
   if(wasOpen&&this.aperture<.8&&this.target)this.stats.lostView++;
   if(this.ready&&this.target&&!this.wound&&!this.clearing)this.stats.exposedTicks++;
  }
  this.tick++;this.mechanics();this.separate();this.advanceGrip();this.advanceSlice();
  if(this.seam)this.seam.step(this);
  if(!this.live&&(this.recheck||this.stats.scenario==='loss'||this.challenge?.kind==='combined'||this.response>0)){
   this.response=clamp(this.response+(this.wound?(this.recheck&&this.stabilized?-.002:.01):-.005),0,1);
   this.stats.peakResponse=Math.max(this.stats.peakResponse,this.response);
  }
  if(this.held)this.heldTicks++;
  if(this.ready)this.stable++;
  if(this.pull>15)this.over++;
  const s=this.stats;
  // Dimensionless visual resistance, smoothed at the fixed 50 Hz step.
  const right=this.dent*.22+(this.slicing?.85:this.press?.7:this.heat?.45:this.hold?.6:0);
  this.rightLoad+=.24*(right*(this.renal?1.12:1)-this.rightLoad);
  this.leftLoad+=.24*(Math.max(0,this.load-this.dent*.15)-this.leftLoad);
  s.peakLeft=Math.max(s.peakLeft,this.leftLoad);
  s.peakRight=Math.max(s.peakRight,this.rightLoad);
  this.smoke=Math.max(0,this.smoke-.0015);
  this.flowRate=0;
  if(this.wound){
   const contact=distance(this.tips[1],this.wound)<=3;
   this.pressureRequested=this.pressing&&contact&&!this.energy&&(!s.manual||s.tool==='pad');
   // In live continuous runs, advance the hold timer only after the host
   // confirms compression and the latest right-hand force remains positive.
   const on=this.pressureRequested&&(!this.live||!this.repair||this.confirmedPressure);
   if(this.recovery&&this.energy&&!this.stabilized){
    this.energy=false;s.earlyEnergy++;this.event('Pressure stage required');
   }
   this.heat=this.energy&&contact&&(!s.manual||s.tool==='bipolar')?this.heat+1:0;
   if(this.heat){
    s.energySeconds+=.02;this.source=this.wound;
    this.smoke=Math.min(1,this.smoke+.026);
    s.peakSmoke=Math.max(s.peakSmoke,this.smoke);
   }
   if(on&&this.returnTick!==null&&s.responseTicks===null){
    s.responseTicks=this.tick-this.returnTick;this.event('Return pressure started');
   }
   this.press=on?this.press+1:0;
   if(this.recovery&&!this.stabilized&&this.press>=30){
    this.stabilized=true;this.pressing=false;this.event('Pressure stage complete');
   }
   s.bleedingSeconds+=.02;
   // Cyclic inflow uses a bounded synthetic waveform. It does not drive Pulse.
   this.phase=(this.phase+.02*(s.lastVitals?.[1]||72)/60)%1;
   const pulse=1+.34*Math.sin(this.phase*2*Math.PI);
   this.flowRate=this.pressureFactor*this.flowScale*pulse*(this.stabilized?.25:1)*(on?.18:1)*(1-.55*this.heat/40);
   s.peakFlow=Math.max(s.peakFlow,this.flowRate);
   const inflow=this.flowRate*.02;
   s.lossIndex+=inflow;
   if(this.poolSite&&distance(this.poolSite,this.wound)>0){
    this.withdraw(this.volume,true);this.peripheral=0;
   }
   this.poolSite=this.wound.slice();
   s.pool+=inflow;
   if(this.exposure&&this.flushing&&this.suction&&s.tool==='suction'&&contact){
    s.rinsePool+=.035;s.rinseAdded+=.035;s.flushTicks++;
   }
   if(this.volume>5)this.withdraw(this.volume-5,true);
   if(this.exposure)s.peakMix=Math.max(s.peakMix,s.rinsePool/this.volume);
   s.peakPool=Math.max(s.peakPool,s.pool);
   if((!this.recovery&&this.press>=75)||this.heat>=40){
    if(this.recovery){
     this.washSite=this.wound.slice();this.verify=25;this.stabilized=false;
     // A later instructor-triggered leak needs a fresh sweep.
     this.sectorTicks=0;s.sectors=0;
    }
    if(this.plan&&!this.repair.active)this.verify=25;
    if(this.heat){s.seals++;this.event('simulated cautery');this.heat=0}
    else this.event('pressure complete');
    this.flushing=this.energy=false;
    this.pressing=false;s.controls++;this.wound=null;this.flowScale=1;this.press=0;
   }
  }
  // Redistribute retained fluid without counting the outer pool twice.
  this.peripheral+=.045*(.42*this.volume-this.peripheral);
  s.peakPeripheral=Math.max(s.peakPeripheral,this.peripheral);
  if(this.suction&&s.tool==='suction'&&this.poolSite&&distance(this.tips[1],this.poolSite)<=3){
   const efficiency=1-.65*(distance(this.tips[1],this.poolSite)/3)**2;
   this.withdraw((this.flushing?.075:.05)*efficiency);
   if(this.smoke>0&&distance(this.tips[1],this.source)<=3){
    this.smoke=Math.max(0,this.smoke-.006*efficiency);s.ventTicks++;
   }
  }
  if(this.poolSite&&!this.volume&&!this.wound&&!this.obscured){
    s.clears++;this.event('Field cleared');this.suction=false;this.poolSite=null;
  }
  if(this.smoke>.2)s.hazeTicks++;
  if(this.lavage)this.advanceWash();
  const clean=!this.lavage||(s.sectors===3&&!s.rinsePool);
  if(clean&&this.verify&&!this.wound&&!this.volume&&!this.obscured&&--this.verify===0){
   if(this.pendingReturn){
    this.pendingReturn=false;this.returnTick=this.tick;
    this.wound=this.washSite.slice();this.flowScale=.65;
    this.press=this.heat=0;this.stabilized=false;
    s.recurrences++;s.bleeds++;s.induced++;this.event('Flow returned');
   }else{
    s.verified++;this.event('Clear field verified');
    if(this.plan&&s.procedure.leakAt!==null&&s.procedure.clearAt===null)s.procedure.clearAt=this.tick/50;
   }
  }
  this.peripheral=Math.min(this.peripheral,this.volume);
  if(this.emergencyMode)this.advanceEmergency();
  if(this.repair?.active)this.repair.step();
  s.activeBleed=!!this.wound;
  s.overSeconds=this.over/50;
  s.stablePercent=this.heldTicks?Math.round(100*this.stable/this.heldTicks):0;
  s.accuracy=s.attempts?Math.round(100*s.cuts/s.attempts):null;
 }
 // Two independent edges of the membrane open locally at released links.
 gap(x){
  let gap=0;
  for(let i=0;i<this.count;i++)gap=Math.max(gap,clamp((5-Math.abs(x-this.sites[i][0]))/2.5,0,1));
  if(this.stats.layered&&this.target){
   const partial=this.team?(this.plane+this.opening/20)/3:this.clipLinks.length?(this.superficial?0:.5)+this.opening/40:this.opening/20;
   const progress=this.needsLayer?partial:1;
   const local=clamp(1-Math.abs(this.target[0]-x)/4,0,1);
   gap=Math.max(gap,.6*local*progress);
  }
  if(this.exposure&&this.target){
   const span=(x-this.target[0])/4.5;
   gap=Math.max(gap,this.aperture*Math.exp(-span*span)*.85);
  }
  if(this.recheck&&this.target){
   const local=clamp(1-Math.abs(x-this.target[0])/3,0,1);
   gap=Math.max(gap,.85*local*this.fibres[this.count]/6);
  }
  if(this.recovery&&this.target)gap=Math.max(gap,this.recoil*clamp(1-Math.abs(x-this.target[0])/4,0,1));
  if(this.repair&&this.count)return gap*(this.repair.gap(x)+this.pull*.09);
  return gap*(1.6+this.pull*.13);
 }
}
// Each strip consists of three pairs of half-blocks bonded across the seam.
// Split bonds lose tensile coupling. Adjacent layers still resist relative motion.
class LayerSeam{
 constructor(){
  this.cut=0;this.offset=new Float64Array(162);this.velocity=new Float64Array(162);
  this.revision=0;
 }
 step(m){
  const u=this.offset,v=this.velocity;
  let changed=false;
  for(let i=0;i<this.cut;i++){
   const z=i%3,link=Math.floor(i/18),strip=Math.floor(i/3)%6;
   const x=m.sites[link][0]+(strip-2.5)*.48;
   const rest=.42+.065*m.pull+.35*m.gap(x);
   const coupling=(z?u[i-1]-u[i]:0)+(z<2?u[i+1]-u[i]:0);
   v[i]=.68*v[i]+.14*(rest-u[i])+.08*coupling;
  }
  for(let i=0;i<this.cut;i++){
   if(Math.abs(v[i])<1e-5)continue;
   u[i]=clamp(u[i]+v[i],0,2.5);changed=true;
   m.stats.peakGap=Math.max(m.stats.peakGap,2*u[i]);
  }
  if(changed)this.revision++;
 }
}
if(typeof module!=='undefined')module.exports=Object.assign(Phantom,{shaftDistance,shaftAxis});
