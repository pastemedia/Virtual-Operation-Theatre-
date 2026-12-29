const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {Closure}=require('../apps/skills/model.js');
const pair=require('../apps/dashboard/progress.js'),{needleLevel,goalCount}=pair;
for(const organ of ['renal','liver']){
 const m=new Phantom(organ,{course:'lavage',manual:true}),s=m.stats;
 const run=n=>{for(let i=0;i<n;i++)m.step()};
 assert(!m.startRinse());
 m.grasp();m.move(0,...m.guide);
 for(let i=1;i<=9;i++){
  m.equip('shears');m.move(1,...m.target);m.cut();run(m.cutDuration);
  assert.equal(m.count,i);
  if(!m.wound)continue;
  m.move(1,...m.wound);m.equip('pad');m.pressing=true;run(30);
  m.equip('bipolar');m.energy=true;run(40);
  assert(!m.startRinse());
  m.equip('suction');m.aspirate();run(160);
  assert(m.washing&&m.verify===25&&!m.obscured);
  for(const aim of [-30,0,30]){
   m.nozzle=aim+5;assert(m.startRinse());run(5);
   m.equip('pad');run(30);assert.equal(m.sectorTicks,5);
   m.equip('suction');assert(m.startRinse());run(12);
   assert.equal(m.sectorTicks,0);assert(!m.rinsing);
  }
  assert(!m.startRinse());assert.equal(m.verify,25);
  assert(Math.abs(s.rinseAdded-1.8)<1e-8);
  m.aspirate();run(10);m.suction=false;run(50);
  assert(s.rinsePool>0&&m.verify===25);
  m.aspirate();run(55);
  assert.equal(s.verified,1);
  assert(Math.abs(s.rinseOut-s.rinseAdded)<1e-8);
  assert(Math.abs(s.evacuated+s.spill-s.lossIndex)<1e-8);
 }
 m.grasp();assert(s.completed);assert.equal(goalCount(s),3);
 function tear(over){
  const t=new Phantom(organ);t.grasp();t.move(0,-12,26);
  for(let i=0;i<over;i++)t.step();
  t.move(0,-12,23);t.free=true;t.stroke([-8,3],[-8,3]);
  for(let i=0;i<90;i++)t.step();
  return t.stats;
 }
 const fresh=tear(0),worn=tear(150);
 assert(worn.tearMM>fresh.tearMM&&worn.tearPeak>fresh.tearPeak);
 console.log('PASS',organ,'interruptible rinse, independent mass accounting, verification, tear mm',fresh.tearMM,worn.tearMM);
}
for(const level of [1,2,3]){
 const c=new Closure(level);
 assert(!c.pierce(c.target,c.depthTarget,c.bearing+c.tolerance+1));
 assert(!c.pierce(c.target,c.depthTarget,NaN));
 assert.equal(c.rotationMisses,2);
 for(let n=0;n<8;n++)assert(c.pierce(c.target,c.depthTarget,c.bearing-c.tolerance));
 assert.equal(c.rotations.length,8);
}
const run=(start,level,misses)=>({start,ended:true,seconds:50,mode:'closure',mm:[3,7],
 anatomy:{needleLevel:level,completed:true,misses,rotationMisses:0,loops:2,passes:8,error:0}});
assert.equal(needleLevel([]),1);
assert.equal(needleLevel([run(1,1,0),run(2,2,3)]),1);
assert.equal(needleLevel([run(1,2,1)]),2);
assert.equal(needleLevel([run(1,2,0)]),3);
assert.equal(needleLevel([run(1,3,0)]),3);
assert.equal(pair([run(1,1,0),run(2,2,0)]),null);
const change=pair([run(1,1,2),run(2,1,0)]);
assert.equal(change.goals,1);assert.equal(change.errors,-2);
console.log('PASS rotation boundaries, level promotion, retention, fallback and comparable deltas');
// A second instructor event must never inherit the first clean field.
const again=new Phantom('renal',{course:'lavage'});
again.stats.sectors=3;again.stats.verified=1;again.stats.seals=1;
assert(again.inject('leak'));
again.move(1,...again.wound);again.pressing=true;
for(let i=0;i<30;i++)again.step();
again.energy=true;
for(let i=0;i<40;i++)again.step();
assert.equal(again.stats.sectors,0);
again.aspirate();
for(let i=0;i<200;i++)again.step();
assert(again.washing&&again.stats.verified===1&&again.verify===25);
again.nozzle=NaN;
assert(!again.startRinse());
console.log('PASS second event reset and nonfinite aim rejection');
