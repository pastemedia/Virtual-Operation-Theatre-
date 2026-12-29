const assert=require('node:assert/strict');
const {FreeClosure:F,materials}=require('../apps/skills/model.js');
const a=[0,6,4],b=[0,-6,4];
for(const [c,d,gap] of [
 [[6,6,4],[-6,-6,4],0],[[6,6,6],[-6,-6,6],2],
 [[1,6,4],[1,-6,4],1],[[0,6,4],[0,-6,4],0],
 [[1,6,4],[5,-6,4],1],[[6,6,1],[-6,-6,7],0],
 [[.3,6,4.4],[.3,-6,4.4],.5]]){
 for(const [p,q,r,s] of [[a,b,c,d],[d,c,b,a],[a,b,d,c]]){
  assert(Math.abs(F.closest(p,q,r,s).distance-gap)<1e-8);
 }
}
function bite(f,x,y,z=4){
 assert(f.begin([x,y],z));
 for(let i=0;i<40;i++)f.advance(materials.pad);
 return f.finish([x,y]);
}
const f=new F();
bite(f,0,6);bite(f,0,-6);
bite(f,6,6);
assert.equal(bite(f,-6,-6),'crossing');
assert(f.untangle(35));
assert.equal(bite(f,-6,-6,8),'pair');
assert(f.clearances[0].distance>.58);
f.damage[0]=.25;f.damage[1]=.1;
assert.equal(f.removeDamaged(36,0),-1);
assert.equal(f.removeDamaged(35,1),-1);
assert.equal(f.removeDamaged(35,0),0);
assert(!f.begin([0,6],4));
assert.equal(f.totalDamage,.35);
for(const x of [-18,-10,18]){
 bite(f,x,6);bite(f,x,-6);
}
assert.equal(f.score(2).tissue,13);
console.log('PASS 3D distance, segment reversal, slack, loop lock, scar exclusion and cumulative damage');
