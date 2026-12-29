const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
function advance(m,n,pulse){
 for(let i=0;i<n;i++){m.step();m.monitor(pulse)}
}
for(const mode of ['renal','liver']){
 const m=new Phantom(mode,{layered:true,scenario:'loss',manual:true});
 const s=m.stats;
 m.grasp();
 for(let i=0;i<9;i++){
  if(i%3===0)assert(!m.ready);
  assert(m.move(0,...m.guide)&&m.ready);
  assert(m.move(1,...m.target));
  if(!i){
   m.cut();assert.equal(s.earlyCuts,1);assert.equal(m.count,0);
   m.equip('probe');m.probing=true;m.depth=0;advance(m,30);
   assert.equal(m.opening,0);m.depth=2;advance(m,19);
   assert(m.gap(-20)>0);
   m.move(0,-12,20);advance(m,1);assert.equal(m.opening,0);
   m.move(0,...m.guide);
  }
  m.equip('probe');m.probing=true;advance(m,20);
  assert.equal(s.layers,i+1);
  m.equip('shears');m.cut();assert.equal(m.count,i+1);
  if(i===2){
   assert(m.wound);advance(m,110);
   assert.deepEqual(s.alarms.map(a=>a.kind),['Low systolic','High HR']);
   m.acknowledge();m.acknowledge();
   m.move(1,...m.wound);m.equip('bipolar');m.energy=true;advance(m,40);
   assert(!m.wound);advance(m,210);
   assert.equal(m.response,0);assert(s.alarms.every(a=>a.end>a.ack));
  }
 }
 m.grasp();assert(m.done&&s.completed);
 assert.equal(s.pairedTicks,199);
 console.log(mode,'PASS traction changes, interrupted peel, nine cuts, two alarms, control and recovery');
}
const live=new Phantom('renal',{scenario:'loss'});
advance(live,5,[72,12,114,74,.98,0]);
assert.equal(live.stats.scenario,'none');
assert.equal(live.stats.alarms.length,0);
