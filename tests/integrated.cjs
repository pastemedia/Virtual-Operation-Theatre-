const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {Closure}=require('../apps/skills/model.js');
const pair=require('../apps/dashboard/progress.js');
for(const organ of ['renal','liver']){
 const m=new Phantom(organ,{course:'team',manual:true}),s=m.stats;
 const step=n=>{while(n--)m.step()};
 m.grasp();
 for(let i=0;i<9;i++){
  m.move(0,...m.guide);m.move(1,...m.target);m.equip('probe');
  if(i%3===0){
   assert(!m.ready);assert(m.brief());assert(!m.brief());
  }
  assert(m.ready);
  if(!i){
   m.probing=true;m.depth=.75;step(25);assert.equal(m.opening,0);
   m.braced=true;step(10);m.braced=false;step(1);
   assert.equal(s.braceBreaks,1);assert.equal(m.opening,0);
   m.braced=true;m.depth=4;step(20);assert.equal(s.depthErrors,1);
   m.equip('shears');m.cut();assert.equal(s.earlyCuts,1);
   m.equip('probe');
  }
  m.braced=true;
  for(const [j,d] of [.5,2,3.25].entries()){
   assert.equal(m.plane,j);
   m.depth=d;m.probing=true;step(19);assert(m.needsLayer);step(1);
   m.endProbe();
  }
  assert(!m.needsLayer);m.equip('shears');m.cut();assert.equal(m.count,i+1);
 }
 m.grasp();assert(m.done);assert.equal(s.briefings,3);
 assert.deepEqual([s.layers,s.middleLayers,s.surfaceLayers],[9,9,9]);
 assert.equal(pair.goalCount(s),1);
 console.log('PASS',organ,'three zones, depth, incomplete support, gates and grading');
}
const c=new Closure();
const point=(x,t)=>[x+6*Math.sin(t),6*Math.cos(t)];
assert(!c.beginArc([-18,6],5));assert.equal(c.depthMisses,1);
for(const t of [Math.PI,NaN,-.5]){
 assert(c.beginArc(c.target,2));assert(!c.advanceArc(point(-18,t)));
 assert(!c.finishArc());assert.equal(c.pass,0);
}
assert(c.beginArc(c.target,2));c.advanceArc(point(-18,.4));
assert(!c.advanceArc(point(-18,.1)));assert(!c.finishArc());
assert(c.beginArc(c.target,2));assert(!c.finishArc(true));
for(const x of [-18,-6,6,18]){
 const d=c.depthTarget;
 assert(c.beginArc(c.target,d));
 for(let j=1;j<=600;j++)assert(c.advanceArc(point(x,j*Math.PI/600)));
 assert(c.path.points.length<=61);
 assert(Math.min(...c.path.points.map(p=>p[2]))<-.99*d);
 assert(c.finishArc());
}
assert.equal(c.pass,8);assert.equal(c.misses,6);
const rows=[24,18,36,42].map((seconds,i)=>({start:4-i,mode:'closure',ended:true,seconds,mm:[5,2],anatomy:{completed:true,arc:true}}));
assert.equal(pair(rows).baseline,36);assert.equal(pair(rows.slice(0,3)).baseline,27);
rows[1].anatomy.arc=false;assert.equal(pair(rows).count,3);
console.log('PASS path interruptions, shortcut, reversal, depth, sample bound and previous medians');
