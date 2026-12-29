const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {repairCheckpoint}=require('../apps/dashboard/progress.js');

for(const mode of ['renal','liver']){
 const m=new Phantom(mode,{continuous:true}),r=m.repair,d=r.data;
 m.stats.landmarks={found:3,attempts:3,hints:0};
 m.grasp();m.move(0,-12,20);
 for(const p of m.sites){m.move(1,...p);m.cut();m.step()}
 m.grasp();
 const pass=depth=>{
  assert(r.setDepth(depth));
  const x=r.needle.target[0];
  const point=t=>r.world([x+6*Math.sin(t),6*Math.cos(t)]).slice(0,2);
  r.begin(point(0));
  assert(!r.setDepth(4));
  for(let i=1;i<=12;i++){
   r.move(point(i*Math.PI/12));
   m.step();
   if(i===6)assert(r.compression.every(c=>c>0&&c<=1.5));
  }
  r.end();
 };
 for(const bad of [NaN,Infinity,0,9.5])assert(!r.setDepth(bad));
 const start=d.gaps.slice();
 pass(1);
 assert.equal(d.tissue.depthErrors,1);
 assert.deepEqual(d.gaps,start);
 assert.equal(d.paths.length,0);
 pass(3.5);
 assert(m.wound&&r.blocked);
 assert.equal(d.tissue.hits.length,1);
 r.begin([-18,6]);assert(!r.drawing);
 assert(m.requireTool('pad'));
 m.move(1,...m.wound);
 m.pressing=true;
 for(let i=0;i<74;i++)m.step();
 assert(m.wound);
 m.pressing=false;m.step();assert.equal(m.press,0);
 m.pressing=true;
 for(let i=0;i<75;i++)m.step();
 assert(!m.wound&&r.blocked&&m.volume>0);
 assert.equal(m.stats.controls,1);
 m.aspirate();
 for(let i=0;i<250;i++)m.step();
 assert(!r.blocked&&!m.volume);
 assert.equal(d.tissue.recovered,1);
 assert.equal(r.depth,2);
 assert.deepEqual(r.compression,[0,0,0]);
 assert(Math.abs(m.stats.lossIndex-m.stats.evacuated-m.stats.spill)<1e-8);
 pass(2.5);
 assert.equal(d.paths.length,1);
 Object.assign(d,{tips:m.tips,poolSite:m.poolSite,peripheral:m.peripheral});
 const run={mode,caseOrgan:mode,hz:50,steps:m.tick,ended:true,continuous:true,anatomy:m.stats};
 assert(repairCheckpoint(run));
 const copy=new Phantom(mode,{continuous:true});
 copy.repair.restore(JSON.parse(JSON.stringify(run)));
 assert.equal(copy.repair.data.paths[0].depth,2.5);
 assert.equal(copy.repair.data.tissue.recovered,1);
 assert.equal(copy.repair.depth,4);
 d.paths[0].depth=3;assert(!repairCheckpoint(run));
 console.log('PASS',mode,'layer response, depth rejection, injury, interrupted pressure, balance, recovery and checkpoint');
}
