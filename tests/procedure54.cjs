const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {repairCheckpoint}=require('../apps/dashboard/progress.js');
const {procedureReview,verifiedDivisions}=require('../apps/dashboard/procedure.js');

for(const mode of ['renal','liver']){
 const m=new Phantom(mode,{assessed:true}),a=m.stats,r=m.repair;
 const advance=n=>{for(let i=0;i<n;i++)m.step()};
 a.landmarks={found:3,attempts:3,hints:0};
 assert(!m.inject('combined'));
 m.grasp();
 for(let link=1;link<=9;link++){
  m.move(0,...m.guide);
  m.move(1,...m.target);
  m.equip('probe');
  for(const depth of [1,2.5]){
   m.depth=depth;m.probing=true;advance(20);
  }
  if(m.clipRequired){
   if(mode==='renal'&&link===3){
    m.equip('shears');m.cut();assert.equal(m.count,2);
   }
   m.equip('clip');m.angle=m.targetAngle;
   for(const side of [1,-1]){
    m.move(1,...m.clipPoint(m.count,side));m.applyClip();advance(25);
   }
   advance(15);
  }
  m.equip('shears');m.move(1,...m.target);m.cut();assert.equal(m.count,link);
  if(link===(mode==='renal'?3:6)){
   assert(m.wound);m.requireTool('pad');m.move(1,...m.wound);m.pressing=true;
   advance(75);assert(!m.wound);m.aspirate();advance(150);
   assert.equal(a.verified,1);
  }
 }
 m.grasp();assert(r.active);
 assert(verifiedDivisions(a));
 assert.equal(procedureReview(a).score,null);
 Object.assign(r.data,{tips:m.tips,poolSite:m.poolSite,peripheral:m.peripheral});
 const run={mode,caseOrgan:mode,hz:50,steps:m.tick,ended:true,continuous:true,assessed:true,anatomy:a};
 assert(repairCheckpoint(run));
 assert(!repairCheckpoint({...run,assessed:false}));
 const corrupt=[
  s=>s.procedure.divisions.reverse(),
  s=>s.procedure.divisions[0].checks++,
  s=>s.clips[1].side=s.clips[0].side,
  s=>s.clips[0].angle=0,
  s=>s.clips[1].tick=s.procedure.divisions[s.clips[1].link-1].tick,
  s=>s.procedure.clearAt=s.procedure.leakAt,
  s=>s.procedure.clearAt=m.tick/50,
 ];
 for(const edit of corrupt){
  const copy=structuredClone(run);
  edit(copy.anatomy);assert(!repairCheckpoint(copy));
 }
 for(const x of [-18,-6,6,18]){
  r.begin(r.world([x,6]).slice(0,2));
  for(let i=1;i<=12;i++)r.move(r.world([x+6*Math.sin(i*Math.PI/12),6*Math.cos(i*Math.PI/12)]).slice(0,2));
  r.end(false);
 }
 for(const dir of [1,-1]){
  r.begin([10,0]);
  for(let i=1;i<=14;i++)r.move([10*Math.cos(i*Math.PI/7),dir*10*Math.sin(i*Math.PI/7)]);
  r.move([18,0]);r.end(false);
 }
 assert(m.done);
 assert.equal(procedureReview(a).score,mode==='renal'?95:100);
 for(const edit of corrupt){
  const copy=structuredClone(a);edit(copy);assert.equal(procedureReview(copy).score,null);
 }
 console.log('PASS',mode,'assessed route, recovery, checkpoint, closure and seven inconsistent histories');
}
