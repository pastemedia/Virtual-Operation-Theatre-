const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {shaftDistance,shaftAxis}=Phantom;
const {Closure}=require('../apps/skills/model.js');
const axis=[[0,0],[10,0]];
assert.equal(shaftDistance(axis,[[2,1],[2,-1]]),0);
assert.equal(shaftDistance(axis,[[2,2],[12,2]]),2);
assert.equal(shaftDistance(axis,[[12,0],[20,0]]),2);
assert.equal(shaftDistance(axis,[[10,0],[11,2]]),0);
assert.notDeepEqual(shaftAxis([0,0],1,1)[0],shaftAxis([0,0],1,0)[0]);
for(const mode of ['renal','liver']){
 const m=new Phantom(mode),s=m.stats;
 function steps(n){for(let i=0;i<n;i++)m.step()}
 m.grasp();m.move(0,-12,23);m.move(1,-34,20);steps(10);
 assert.equal(s.shaftContacts,1);assert.equal(s.shaftTicks,10);
 m.move(1,20,0);steps(1);assert(!m.shaftHit);
 m.move(1,-34,20);steps(1);assert.equal(s.shaftContacts,2);
 m.free=true;m.stroke([-8,3],[-8,3]);steps(9);assert.equal(s.tearMM,0);
 steps(11);assert(Math.abs(s.tearMM-.9)<1e-8);
 const before=s.tearMM;
 m.move(0,-12,20);steps(30);assert.equal(s.tearMM,before);
 m.move(0,-12,23);m.free=false;steps(50);assert.equal(s.tearMM,before);
 assert(m.organShift>1&&m.organShift<4);
 m.grasp();steps(100);assert.equal(m.organShift,0);assert(s.peakShift>1);
 console.log(mode,'PASS shaft episode counting, tear onset, unloading, exit and recoil');
}
const c=new Closure();
assert(!c.pierce(c.target,NaN));assert(!c.pierce(c.target,4));
assert.equal(c.pass,0);assert.equal(c.depthMisses,2);
for(const depth of [2,2,4,4,6,6,3,3]){
 assert.equal(c.depthTarget,depth);assert(c.pierce(c.target,depth+.5));
}
assert.equal(c.depths.length,8);assert.equal(c.depthTarget,null);
console.log('PASS depth validation, paired targets and tolerance boundary');
// A tear which reached the vessel must not reopen automatically after recovery.
const m=new Phantom('liver');
m.grasp();m.move(0,-12,23);m.free=true;
m.stroke([-28,-10],[-28,-10]);
for(let i=0;i<30;i++)m.step();
assert(m.wound&&m.tearStopped);
m.equip('pad');m.move(1,...m.wound);m.pressing=true;
for(let i=0;i<150;i++)m.step();
assert.equal(m.stats.bleeds,1);assert(!m.wound);
m.stroke([0,4],[0,4]);assert(!m.tearStopped);
console.log('PASS tear encounter stops until a new incision');
