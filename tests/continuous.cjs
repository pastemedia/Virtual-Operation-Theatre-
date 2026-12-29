const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {repairCheckpoint}=require('../apps/dashboard/progress.js');
for(const mode of ['liver','renal']){
 const m=new Phantom(mode,{continuous:true}),r=m.repair;
 m.stats.landmarks={found:3,attempts:3,hints:0};
 m.grasp();m.move(0,-12,19);
 m.move(1,...m.vessel[2]);m.cut();
 assert(m.wound);
 m.grasp();assert(!r.active);
 m.move(0,...m.anchor);m.grasp();m.move(0,-12,19);
 m.pressing=true;
 for(let i=0;i<75;i++)m.step();
 assert(!m.wound);
 for(const p of m.sites){
  m.move(1,...p);m.cut();m.step();
 }
 m.grasp();assert(r.active&&!m.done);
 const gaps=m.sites.map(([x])=>m.gap(x));
 for(let i=0;i<200;i++)m.step();
 assert.deepEqual(m.sites.map(([x])=>m.gap(x)),gaps);
 const stroke=(x,cancel=false)=>{
  r.begin(r.world([x,6]).slice(0,2));
  for(let i=1;i<=12;i++)r.move(r.world([x+6*Math.sin(i*Math.PI/12),6*Math.cos(i*Math.PI/12)]).slice(0,2));
  r.end(cancel);
 };
 stroke(-18,true);assert.equal(r.data.paths.length,0);
 r.begin([0,0]);r.end();assert.equal(r.data.retries,2);
 stroke(-18);
 assert(m.gap(-20)<m.gap(20));
 Object.assign(r.data,{tips:m.tips,poolSite:m.poolSite,peripheral:m.peripheral});
 const run={mode,caseOrgan:mode,hz:50,steps:m.tick,ended:true,continuous:true,anatomy:m.stats};
 assert(repairCheckpoint(run));
 assert(!repairCheckpoint({...run,caseOrgan:'other'}));
 assert(!repairCheckpoint({...run,anatomy:{...m.stats,live:{}}}));
 assert(!repairCheckpoint({...run,anatomy:{...m.stats,repair:{...r.data,widths:[0]}}}));
 const copy=new Phantom(mode,{continuous:true});
 copy.repair.restore(JSON.parse(JSON.stringify(run)));
 assert.equal(copy.gap(-18),m.gap(-18));
 assert.equal(copy.repair.needle.pass,2);
 for(const x of [-6,6,18])stroke(x);
 assert(!m.done);
 for(const [dir,cancel] of [[-1,false],[1,true],[1,false],[-1,false]]){
  r.begin([10,0]);
  for(let i=1;i<=14;i++)r.move([10*Math.cos(i*Math.PI/7),dir*10*Math.sin(i*Math.PI/7)]);
  r.move([18,0]);r.end(cancel);
 }
 assert(m.done&&m.stats.completed);
 assert(!repairCheckpoint(run));
 assert.equal(r.data.retries,4);
 assert.equal(r.data.history.length,7);
 r.data.history.forEach(({mean},i,h)=>assert(mean>0&&(!i||mean<h[i-1].mean)));
 console.log('PASS',mode,'bleed control, retained opening, interrupted arc, checkpoint, invalid loops and tightening');
}
