const assert=require('node:assert/strict');
const {RunningSuture,Closure,Suture,materials}=require('../apps/skills/model.js');
const r=new RunningSuture(),seam=new Closure();
assert.equal(r.transfer(r.goal,r.goal),false);
for(const x of [-18,-6,6,18]){
 assert.equal(r.owner,1);
 assert.deepEqual(r.goal,seam.target);
 assert(seam.beginArc(r.goal,seam.depthTarget));
 assert.equal(seam.finishArc(true),false);
 assert.deepEqual(r.goal,seam.target);
 assert(seam.beginArc(r.goal,seam.depthTarget));
 for(let i=1;i<=12;i++){
  const theta=Math.PI*i/12;
  assert(seam.advanceArc([x+6*Math.sin(theta),6*Math.cos(theta)]));
 }
 assert(seam.finishArc()&&r.commit());
 assert(!r.commit());
 assert.equal(r.phase,'catch');
 assert(!r.transfer([x+1,-6],[x-1,-6]));
 assert(!r.transfer([x,-6],[x,-4]));
 assert(r.transfer([x,-6],[x+1.5,-6]));
 assert.equal(r.owner,0);
 if(x<18){
  assert.deepEqual(r.goal,seam.target);
  assert(!r.transfer(r.goal,[x,-6]));
  assert(r.transfer(r.goal,r.goal));
 }
}
assert.equal(r.phase,'park');
assert(!r.transfer([0,0],r.goal));
assert(r.transfer(r.goal,[0,0]));
assert.equal(r.owner,-1);
assert(!r.commit()&&!r.transfer([0,0],[0,0]));
assert.equal(r.history.filter(e=>e.ok).length,8);
console.log('PASS interrupted arcs, jaw separation, ownership, seven handoffs and final parking');
for(const material of Object.values(materials)){
 const threads=Array.from({length:4},()=>new Suture());
 const run=new RunningSuture();
 let previous=-1;
 for(const takeup of [0,25,60,100]){
  for(let i=0;i<65;i++){
   run.couple(threads,takeup);
   for(let j=0;j<3;j++)for(let k=0;k<3;k++){
    assert.equal(threads[j].ends[1][k],-threads[j+1].ends[0][k]);
   }
   for(const t of threads)t.step(material,takeup);
  }
  assert.equal(run.links.length,3);
  const load=run.links[0].load;
  assert(load>previous&&Number.isFinite(load));
  previous=load;
 }
 assert(threads[0].p[10][0]>0&&threads[3].p[0][0]<0);
}
console.log('PASS three elastic spans, equal opposite forces, take-up and endpoint response');
