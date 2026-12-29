const assert=require('node:assert/strict');
const {DynamicClosure:D,Closure,Suture,materials}=require('../apps/skills/model.js');
const a=new Suture(),b=new Suture();
a.p[4]=[-1,0,1];a.p[5]=[1,0,1];
b.p[4]=[0,1,1];b.p[5]=[0,-1,1];
assert.equal(D.project(a,4,b,4),.58);
assert(Math.abs(D.closest(a.p[4],a.p[5],b.p[4],b.p[5]).distance-.58)<1e-9);
assert.equal(D.project(a,4,b,4),0);
assert.equal(D.closest([1,2,3],[1,2,3],[1,2,5],[1,2,5]).distance,2);
console.log('PASS crossing capsules separate, separated capsules stay put and degenerate spans remain finite');
const f=new D(),threads=[];
for(const [x,y,d] of [[-15,6,4],[-15,-6,4],[-12.5,6,4],[-17.5,-6,8]]){
 assert(f.begin([x,y],d));
 for(let i=0;i<40;i++)f.advance(materials.pad);
 if(f.finish([x,y])==='pair'){
  const t=new Suture();f.attach(t);threads.push(t);
 }
}
assert.equal(threads.length,2);
for(let i=0;i<200;i++){
 for(const t of threads)t.step(materials.pad,55);
 f.resolve(threads);
 assert(threads.every(t=>t.p.every(p=>p.every(Number.isFinite)&&p[2]>=0)));
}
assert(f.contactTicks>0&&f.peakOverlap<=.58);
const t=threads[0];
for(let i=0;i<150;i++){t.load=4;f.strain(t,0)}
assert.equal(f.tears.length,1);
assert.equal(f.resolve(threads),0);
assert.equal(t.pull,0);
assert(f.notch(-15,1)>0&&f.notch(0,1)===0);
const seam=new Closure();
function tie(){
 seam.turns=[Math.PI*2,Math.PI*2];seam.loops=2;
}
tie();
assert.equal(f.seat(seam,60,50),null);
assert(f.needsRepair&&!f.begin([12,6],4));
assert.equal(f.removeDamaged(25,0),0);
assert(f.notch(-15,1)>0&&f.totalDamage===1);
assert(!f.begin([-15,6],4));
console.log('PASS moving contact, tear, release, persistent notch and excluded bite');
assert.equal(f.seat(seam,60,50),null);
for(const x of [-22,6,18])for(const y of [6,-6]){
 assert(f.begin([x,y],4));
 for(let i=0;i<40;i++)f.advance(materials.pad);
 assert.equal(f.finish([x,y]),y>0?'entry':'pair');
}
for(const [takeup,balance] of [[25,50],[60,90]]){
 tie();assert(!f.seat(seam,takeup,balance).held);
 assert.equal(seam.loops,1);assert.equal(seam.turns.length,1);
}
tie();assert(f.seat(seam,58,50).held);
assert.equal(f.score(2).handling,14);
console.log('PASS slack and biased tails slip, balanced tails hold, incomplete placement cannot seat');
