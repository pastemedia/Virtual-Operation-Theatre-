const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {Solid,pad}=require('../apps/skills/model.js');
const recentPair=require('../apps/dashboard/progress.js'),{goalCount}=recentPair;
for(const fine of [false,true])for(const x of [0,8]){
 const s=new Solid(pad(fine)),labels=s.labels;
 assert.equal(s.splitPlan(1),null);
 s.cut([x,-21],[x,21],12);s.scan();
 assert.equal(labels,s.labels);
 for(const piece of s.major){
  const p=s.splitPlan(piece.id);
  assert.equal(p.selectedMM3+p.otherMM3,(s.initial-s.removed)/s.factor);
  assert(Math.abs(p.forward*p.selectedMM3+p.back*p.otherMM3)<1e-8);
  assert.equal(p.forward-p.back,1);
  assert.equal(p.smallerPct>=45,x===0);
  const a={balanced:true,volumes:[p.selectedMM3,p.otherMM3],smallerPct:p.smallerPct,moved:9,retries:0,completed:true};
  assert.equal(goalCount(a),x?2:3);
  const run={mode:'volume',ended:true,start:1,anatomy:a};
  assert.equal(recentPair([run,{...run,start:2,anatomy:{completed:true}}]),null);
 }
 s.cut([-10,-21],[-10,21],12);s.scan();
 assert.equal(s.splitPlan(1),null);
}
console.log('PASS two layer resolutions, equal and offset sections, centroid, three pieces, goals and pairing');
for(const organ of ['renal','liver'])for(const active of [true,false]){
 const m=new Phantom(organ,{course:'visibility',manual:true}),s=m.stats;
 const run=n=>{for(let i=0;i<n;i++)m.step()};
 m.grasp();m.move(0,...m.guide);
 for(let i=1;i<=9;i++){
  m.equip('shears');m.move(1,...m.target);m.cut();run(m.cutDuration);
  assert.equal(i,m.count);
  if(!m.wound)continue;
  m.move(1,...m.wound);m.equip('pad');m.pressing=true;run(30);
  assert.equal(m.smoke,0);
  m.equip('bipolar');m.energy=true;run(40);
  assert(!m.wound&&m.obscured&&m.smoke<=1&&m.smoke>.9);
  m.equip('suction');m.aspirate();run(Math.ceil(s.pool/.05)+1);
  assert.equal(s.pool,0);assert.equal(m.verify,25);assert(m.obscured);
  if(!active)m.suction=false;
  run(active?145:600);
  assert.equal(s.verified,1);assert.equal(s.clears,1);
  assert.equal(s.hazeTicks<200,active);
  assert(Math.abs(s.evacuated+s.spill-s.lossIndex)<1e-8);
 }
 m.grasp();assert(s.completed);assert.equal(goalCount(s),3);
 assert(s.peakLeft>0&&s.peakRight>0&&s.ventTicks>0);
 console.log('PASS',organ,active?'continuous':'fluid only','haze seconds',s.hazeTicks/50);
}
