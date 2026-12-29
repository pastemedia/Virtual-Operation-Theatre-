const assert=require('node:assert/strict');
const {WoundSupport,Suture,materials,Solid,organCells,BranchFlow}=require('../apps/skills/model.js');
const edge=new WoundSupport();
assert(Math.abs(edge.meanGap([])-7.2)<1e-9);
assert(!edge.commit());
edge.adjust(1);assert.equal(edge.shift,0);
edge.toggle();
for(let i=0;i<3;i++)edge.adjust(1);
assert(edge.ready&&edge.shift===1.5);
edge.adjust(1);edge.adjust(1);
assert(edge.ready&&edge.shift===2.5);
edge.adjust(1);assert(!edge.ready&&!edge.commit());
assert(edge.load>.95);
edge.release();assert(Math.abs(edge.meanGap([])-7.2)<1e-9);
const threads=[];
for(let i=0;i<4;i++){
 edge.toggle();
 for(let k=0;k<4;k++)edge.adjust(1);
 const x=-18+12*i;
 assert(edge.gap(x,1,threads)<edge.gap(x,-1,threads));
 assert(edge.commit()&&!edge.held);
 const t=new Suture();
 t.support=edge.pairs.at(-1);
 const unassisted=new Suture();
 for(let j=0;j<65;j++){
  t.step(materials.pad,60);
  unassisted.step(materials.pad,60);
 }
 assert(t.pull>unassisted.pull);
 const prior=edge.meanGap(threads);
 threads.push(t);
 assert(edge.meanGap(threads)<prior);
}
assert.deepEqual(edge.pairs,[2,2,2,2]);
edge.toggle();for(let k=0;k<4;k++)edge.adjust(1);
assert(!edge.commit());
console.log('PASS support bounds, release, thread shortening and gap',edge.meanGap(threads));
for(const kind of ['renal','hepatic']){
 const solid=new Solid(organCells(kind)),flow=new BranchFlow(solid,kind);
 solid.cut([0,-20],[0,20],12);
 let total=0;
 for(let i=0;i<125;i++){
  if(i===15||i===65)assert(flow.begin(flow.open[0].site));
  flow.step(i);
  const rate=flow.channels.reduce((sum,c)=>sum+c.currentFlow,0);
  assert(Math.abs(rate-flow.flow)<1e-9);
  total+=rate/50;
  assert(Math.abs(total-flow.loss)<1e-8);
  assert(flow.channels.filter(c=>c.sealed).every(c=>c.currentFlow===0));
 }
 assert(!flow.bleeding&&flow.pool>0&&flow.flow===0);
 console.log('PASS',kind,'local flow, loss balance and immediate emission stop on sealing');
}
