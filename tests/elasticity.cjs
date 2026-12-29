const {Suture,materials,ElasticGrid,Solid}=require('../apps/skills/model.js');
const assert=require('node:assert/strict');
const peak=[],load=[];
for(const material of [materials.hepatic,materials.pad,materials.renal]){
 const block=new Solid(),grid=new ElasticGrid(block),thread=new Suture();
 for(let t=0;t<50;t++){
  grid.step(material,[0,0]);thread.step(material,60);
 }
 const strain=thread.pull;
 peak.push(grid.peak);load.push(thread.load);
 assert(grid.u[36+22*72+72*44*7]<0);
 assert.equal(grid.u[36+22*72],0);
 for(let t=0;t<100;t++){
  grid.step(material,null);thread.step(material,0);
 }
 assert.equal(grid.active,false);assert(thread.pull<strain/2);
 console.log(material.name,'peak model mm',grid.peak.toFixed(3),'steady tension index',load.at(-1).toFixed(3));
}
assert(peak[0]>peak[1]&&peak[1]>peak[2]);
assert(load[0]<load[1]&&load[1]<load[2]);
const block=new Solid();
block.cut([0,-20],[0,20],16,true);block.scan();assert.equal(block.major.length,1);
block.cut([0,-4],[0,4],16);block.scan();assert.equal(block.major.length,2);
const grid=new ElasticGrid(block);
for(let t=0;t<50;t++)grid.step(materials.pad,[-5,0]);
assert(grid.u.every((u,i)=>i%72>=36?u===0:Number.isFinite(u)));
console.log('PASS anchor, load, recoil, material ordering, retained bridge and disconnected components');
