const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
for(const mode of ['liver','renal']){
 const m=new Phantom(mode);
 m.cut();assert.equal(m.stats.blocked,1);
 m.grasp();m.move(0,-12,25);m.step();
 assert.equal(m.ready,false);assert.equal(m.stats.overSeconds,.02);
 m.move(0,12,22);assert.equal(m.stats.slips,1);
 m.move(0,...m.anchor);m.grasp();m.move(0,-12,20);
 assert(m.ready);
 m.move(1,...m.sites[3]);m.cut();
 assert.equal(m.stats.offTarget,1);
 assert.equal(m.gap(0),0);
 m.move(1,...m.vessel[2]);m.cut();
 assert(m.wound);m.cut();assert.equal(m.stats.bleeds,1);
 m.pressing=true;
 for(let i=0;i<74;i++)m.step();
 assert(m.wound);m.move(1,0,0);m.step();assert.equal(m.press,0);
 m.move(1,...m.wound);
 for(let i=0;i<75;i++)m.step();
 assert(!m.wound);assert.equal(m.stats.controls,1);
 const loss=m.stats.lossIndex;
 for(const p of m.sites){
  m.move(1,...p);m.cut();m.step();assert(m.gap(p[0])>0);
 }
 assert.equal(m.stats.lossIndex,loss);assert.equal(m.stats.cuts,9);
 assert.equal(m.stats.accuracy,82);assert.equal(m.done,false);
 m.grasp();assert(m.done);const end=JSON.stringify(m);
 m.cut();m.step();m.grasp();assert.equal(JSON.stringify(m),end);
 console.log(mode,'PASS traction, slip, ordered cuts, pressure reset, completion and metrics');
}
for(const mode of ['liver','renal']){
 const m=new Phantom(mode);
 m.free=true;m.grasp();m.move(0,-12,20);
 m.stroke([-7,5],[5,5]);
 assert(m.stats.freeMM>11.99 && m.statsPath.length>20);
 m.stroke([0,0],m.vessel[2]);
 assert(m.wound);
 m.energy=true;
 for(let i=0;i<39;i++)m.step();
 assert.equal(m.stats.seals,0);
 m.move(1,0,0);m.step();assert.equal(m.heat,0);
 m.move(1,...m.wound);
 for(let i=0;i<40;i++)m.step();
 assert.equal(m.stats.seals,1);
 assert(!m.wound&&!m.energy);
 console.log(mode,'PASS free trace, vessel intersection, interrupted and completed simulated cautery');
}
