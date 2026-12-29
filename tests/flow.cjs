const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
for(const mode of ['renal','liver']){
 const m=new Phantom(mode,{course:'flow',manual:true});
 const run=n=>{for(let i=0;i<n;i++)m.step()};
 m.grasp();
 for(let link=1;link<=9;link++){
  m.move(0,...m.guide);m.move(1,...m.target);
  m.equip('probe');
  for(const d of [1,2.5]){m.depth=d;m.probing=true;run(20)}
  if(m.clipRequired){
   m.equip('clip');assert.equal(m.perfusion,1);
   for(const side of [-1,1]){
    m.move(1,...m.clipPoint(m.count,side));m.angle=0;m.applyClip();
    assert.equal(m.squeezing,0);
    m.angle=m.targetAngle+5;m.applyClip();const full=m.perfusion;
    run(12);assert(m.perfusion<full);
    m.cancelGrip();assert.equal(m.perfusion,full);
    m.applyClip();run(25);assert.equal(m.perfusion,full-.5);
   }
   m.equip('shears');m.move(1,...m.target);m.cut();assert.equal(m.count,link-1);
   run(14);assert(m.checking);m.move(0,-12,17);run(1);assert.equal(m.confirm,0);
   m.move(0,...m.guide);run(15);assert(!m.checking);
  }
  m.equip('shears');m.cut();assert.equal(m.count,link);
 }
 m.grasp();const s=m.stats;
 assert(s.completed);assert.equal(s.flowChecks,mode==='renal'?2:3);
 assert.equal(s.angleErrors,s.clipGoal);assert.equal(s.releases,s.clipGoal);
 assert.equal(s.unsecuredCuts,s.flowChecks);
 console.log(mode,'PASS compression, angle, rebound, flow interruption, alignment loss and completion');
}
