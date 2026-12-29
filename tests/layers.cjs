const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
for(const organ of ['renal','liver']){
 const m=new Phantom(organ,{course:'recheck',manual:true});
 m.grasp();m.move(0,...m.guide);m.equip('shears');m.move(1,...m.target);
 for(const depth of [1,2]){
  m.bite=depth;m.cut();
  for(let i=0;i<60;i++)m.step();
  assert.equal(m.seam.cut,depth);assert.equal(m.stats.depthStops,depth);
  assert.equal(m.stats.divided,0);assert.equal(m.count,0);assert(!m.slicing);
  assert(m.seam.offset[0]>0);assert(m.seam.offset.slice(depth).every(v=>v===0));
  if(depth===2)assert(m.seam.offset[0]>m.seam.offset[1]);
 }
 m.bite=3;m.cut();
 for(let i=0;i<m.cutDuration;i++)m.step();
 assert.equal(m.stats.separated,18);assert.equal(m.count,1);assert.equal(m.stats.divided,6);
 const gap=m.seam.offset[0];
 m.grasp();
 for(let i=0;i<100;i++)m.step();
 assert(m.seam.offset[0]>0&&m.seam.offset[0]<gap);
 assert(m.seam.offset.every(x=>Number.isFinite(x)&&x>=0&&x<=2.5));
 console.log('PASS',organ,'two depth stops, bonded lower layers, resume, traction release and bounded displacement');
}
