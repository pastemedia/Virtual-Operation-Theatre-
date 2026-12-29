const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const pair=require('../apps/dashboard/progress.js');
for(const organ of ['renal','liver']){
 const m=new Phantom(organ,{course:'exposure',manual:true}),s=m.stats;
 function run(n){
  while(n--){
   m.step();
   assert(m.volume<=5.00000001&&s.pool>=0&&s.rinsePool>=0);
   assert(Math.abs(s.lossIndex-s.spill-s.pool-s.evacuated)<1e-8);
   assert(Math.abs(s.rinseAdded-s.rinseSpill-s.rinsePool-s.rinseOut)<1e-8);
  }
 }
 m.grasp();
 for(let i=0;i<9;i++){
  if(i%3===0){
   assert(!m.ready);assert(m.move(0,...m.guide));run(20);assert(m.ready);
  }
  m.equip('shears');assert(m.move(1,...m.target));m.cut();run(m.cutDuration);
  assert.equal(m.count,i+1);
  if(!m.wound)continue;
  run(300);assert(s.spill>0);
  m.equip('suction');assert(m.flush());run(45);
  assert(s.rinseOut>0&&s.peakMix>0&&m.wound);
  m.equip('pad');assert(!m.flushing);m.pressing=true;run(30);
  m.equip('bipolar');m.energy=true;run(40);
  assert(!m.wound&&m.verify===25);
  m.equip('suction');m.aspirate();run(200);
  assert.equal(s.verified,1);assert.equal(m.volume,0);
 }
 m.grasp();assert(s.completed&&s.stops===0);
 console.log('PASS',organ,'exposure, combined inflow, saturation, drainage and verification');
}
const m=new Phantom('renal',{course:'exposure'});
m.grasp();m.move(0,...m.guide);
for(let i=0;i<25;i++)m.step();
assert(m.ready);const gap=m.gap(m.target[0]);
m.move(1,...m.target);m.cut();m.step();
m.move(0,-12,18);for(let i=0;i<25;i++)m.step();
assert(!m.ready&&m.gap(m.target[0])<gap&&m.stats.lostView===1&&m.stats.partialCuts===1);
assert(!m.move(1,NaN,2));
const before=m.tips[1].slice();
assert(!m.move(1,-32,25));assert.deepEqual(m.tips[1],before);
assert.equal(pair.practiceScore(m.stats),null);
const complete={...m.stats,completed:true,cuts:9,verified:1,flushTicks:25};
assert.equal(pair.practiceScore(complete),85);
assert.equal(pair.practiceScore({...complete,partialCuts:50}),55);
const history=Array.from({length:7},(_,i)=>({mode:'renal',start:i,ended:true,seconds:70-i,mm:[3,2],
 anatomy:{...complete,partialCuts:6-i}}));
assert.deepEqual(pair(history).scores,[70,75,80,85,90]);
console.log('PASS retraction decay, lost support, swept stop, capped deductions and five-run score series');
// Long shaft capsules remain separated, but the articulated end enters the other shaft.
const distal=new Phantom('renal',{course:'exposure'});
const tips=[distal.tips[0],[-30,-14]];
assert(new Phantom('renal').clearance(tips,0)>4);
assert(distal.clearance(tips,0)<2);
assert(!distal.move(1,...tips[1]));
assert.deepEqual(distal.tips[1],[26,6]);
console.log('PASS distal contact rejected with clear long shafts');
