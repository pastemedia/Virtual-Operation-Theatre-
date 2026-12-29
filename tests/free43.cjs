const assert=require('node:assert/strict');
const {FreeClosure,Suture,materials,WoundSupport}=require('../apps/skills/model.js');
function insert(f,p,d=4,mat=materials.pad){
 assert(f.begin(p,d));
 for(let i=0;i<40&&!f.stroke.ready;i++)f.advance(mat);
 assert(f.stroke.ready&&f.stroke.z<=d);
 return f.finish(p);
}
for(const mat of Object.values(materials)){
 for(const d of [1,4,8]){
  const f=new FreeClosure();
  assert.equal(insert(f,[11,5],d,mat),'entry');
  assert.equal(insert(f,[10,-6],d,mat),'pair');
  assert.equal(f.bites[0][2],d);
  assert(f.peak>0);
  const t=new Suture();f.attach(t);
  for(let i=0;i<50;i++)t.step(mat,50);
  assert(t.p.every(p=>p.every(Number.isFinite)));
 }
}
const f=new FreeClosure();
for(const point of [[27,6],[0,4],[0,-6],[NaN,5],[2,9.1]])assert(!f.begin(point,4));
for(const d of [-1,0,9,Infinity])assert(!f.begin([0,6],d));
assert(f.begin([-10,6],4));assert.equal(f.finish([-10,6]),'retry');
assert(f.begin([-10,6],4));for(let i=0;i<30;i++)f.advance(materials.pad);
assert.equal(f.finish([-8,6]),'retry');
assert.equal(f.bites.length,0);
insert(f,[-10,6]);insert(f,[-10,-6]);
assert(!f.begin([-9,6],4));
insert(f,[4,7]);
assert.equal(insert(f,[-15,-6]),'crossing');
assert.equal(f.bites.length,3);
assert(!f.begin([4,-6],4)&&!f.untangle(36));
assert(f.untangle(35)&&!f.untangle(0));
assert.equal(insert(f,[4,-6]),'pair');
assert.equal(f.score(2),null);
console.log('PASS insertion, bounds, drift, shallow release, crossing, slack and rerouting');
const ideal=new FreeClosure();
for(const x of [18,-6,-18,6]){
 insert(ideal,[x,6]);insert(ideal,[x,-6]);
}
assert.equal(ideal.score(1),null);
assert.equal(ideal.score(2).total,100);
const thread=new Suture();ideal.attach(thread);
const edge=new WoundSupport();
for(let n=0;n<9;n++)ideal.strain(Object.assign(thread,{load:4}),3);
assert.equal(thread.damage,0);
thread.load=1;ideal.strain(thread,3);
for(let i=0;i<150;i++){
 thread.step(materials.pad,100);
 ideal.strain(thread,3);
}
const damage=thread.damage;
assert(damage>0&&damage<=1);
const after=edge.gap(6,1,[thread]);
thread.damage=0;
assert(after>edge.gap(6,1,[thread]));
thread.damage=damage;
for(let i=0;i<100;i++){
 thread.step(materials.pad,20);
 ideal.strain(thread,3);
}
assert(thread.damage>=damage&&ideal.score(2).tissue<20);
console.log('PASS perfect run, completion gate, overload duration, permanent damage and loss of approximation');
// Reversing the order of pair placement must not change geometry points.
const xs=[-18,-6,6,18];
function permutations(items){
 if(items.length===0)return [[]];
 return items.flatMap(x=>permutations(items.filter(v=>v!==x)).map(tail=>[x,...tail]));
}
for(const order of permutations(xs)){
 const run=new FreeClosure();
 for(const x of order){
  insert(run,[x,6]);
  assert.equal(insert(run,[x,-6]),'pair');
 }
 assert.equal(run.score(2).total,100);
 assert.equal(run.begin([0,6],4),false);
}
const segment=FreeClosure.intersection;
assert.equal(segment([-10,6],[-10,-6],[3,6],[3,-6]),null);
assert.deepEqual(segment([-10,6],[10,-6],[10,6],[-10,-6]),[0,0]);
assert.deepEqual(segment([0,5],[0,-5],[0,8],[0,-8]),[0,0]);
console.log('PASS all 24 placement orders and parallel, crossing and overlapping strands');
