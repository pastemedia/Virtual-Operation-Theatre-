const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const recentPair=require('../apps/dashboard/progress.js');
for(const mode of ['renal','liver'])for(const course of ['paired','extended']){
 const m=new Phantom(mode,{course,manual:true,assessment:true}),s=m.stats;
 const run=n=>{for(let k=0;k<n;k++)m.step()};
 m.grasp();
 for(let i=0;i<9;i++){
  m.move(0,...m.guide);m.move(1,...m.target);m.equip('probe');
  if(i===0){
   m.depth=4;m.probing=true;run(25);
   assert.equal(s.depthErrors,1);assert.equal(m.opening,0);
   m.depth=1;run(12);m.move(0,-12,17);run(1);
   assert.equal(s.interruptions,1);assert.equal(m.opening,0);
   m.move(0,...m.guide);
  }
  m.depth=1;m.probing=true;run(40);
  assert.equal(s.surfaceLayers,i+1);assert.equal(s.layers,i);
  m.depth=2.5;m.probing=true;run(20);
  assert.equal(s.layers,i+1);
  if(m.clipRequired){
   m.equip('shears');m.cut();assert.equal(m.count,i);
   m.equip('clip');
   for(const side of [1,-1]){
    m.move(1,...m.clipPoint(i,side));
    m.applyClip();m.applyClip();
   }
   assert.equal(m.pendingClips.length,0);
  }
  m.equip('shears');m.move(1,...m.target);m.cut();assert.equal(m.count,i+1);
 }
 m.grasp();
 assert(s.completed);
 assert.equal(s.unsecuredCuts,m.clipLinks.length);
 assert.equal(s.clips.length,course==='paired'?4:6);
 assert.equal(s.clipErrors,s.clips.length);
 console.log('PASS',mode,course,'depth, interrupted traction, duplicate clips, cut gates and completion');
}
const row=course=>({mode:'renal',ended:true,mm:[0,0],anatomy:{completed:true,course}});
assert.equal(recentPair([row('paired'),row('extended')]),null);
assert(recentPair([row('standard'),row(undefined)]));
const gated=new Phantom('renal',{course:'extended',manual:true,leakAt:3});
gated.grasp();
for(let i=0;i<3;i++){
 gated.move(0,...gated.guide);
 gated.move(1,...gated.target);
 gated.equip('probe');
 for(const depth of [1,2.5]){
  gated.depth=depth;gated.probing=true;
  if(i===0&&depth===1){
   for(let k=0;k<8;k++)gated.step();
   gated.endProbe();
   assert.equal(gated.stats.interruptions,1);
   gated.probing=true;
  }
  for(let k=0;k<20;k++)gated.step();
 }
 if(gated.clipRequired){
  gated.applyClip();assert.equal(gated.stats.wrongTool,1);
  gated.equip('clip');
  gated.move(0,-12,17);
  gated.move(1,...gated.clipPoint(i,1));gated.applyClip();
  assert.equal(gated.stats.clips.length,0);
  gated.move(0,...gated.guide);
  for(const side of [-1,1]){
   gated.move(1,...gated.clipPoint(i,side));gated.applyClip();
  }
 }
 gated.equip('shears');gated.move(1,...gated.target);gated.cut();
}
assert(gated.wound&&gated.stats.induced===1);
gated.equip('clip');gated.applyClip();assert.equal(gated.stats.clips.length,2);
gated.equip('pad');gated.move(1,...gated.wound);gated.pressing=true;
for(let i=0;i<75;i++)gated.step();
assert(!gated.wound&&gated.stats.controls===1);
assert.equal(gated.count,3);
console.log('PASS contact release, manual tool, lost alignment, scheduled leak and recovery');
