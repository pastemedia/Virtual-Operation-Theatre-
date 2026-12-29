const assert=require('node:assert/strict');
const {SpatialNeedle}=require('../apps/skills/model.js');
const n=new SpatialNeedle();
for(const i of [0,1]){
 for(let k=0;k<6;k++)assert(n.shift(i,1,k));
 assert(!n.shift(i,1,7));
 for(let k=0;k<12;k++)assert(n.shift(i,-1,k+8));
 assert(!n.shift(i,-1,21));
 for(let k=0;k<6;k++)assert(n.shift(i,1,k+22));
}
assert.deepEqual(n.height,[8,8]);
assert(!n.shift(2,1,0)&&!n.shift(1,10,0));
const jaw=[0,0];
const sweep=(x,s)=>n.inspect([[x,0],jaw],0,s);
assert(!sweep(-10,0));
assert(sweep(10,1)); // Both endpoints clear, shaft crossed in between.
assert.equal(n.contacts.length,1);
sweep(11,2);
n.shift(0,1,3);
assert(!sweep(11,3));
assert(!sweep(-10,4));
assert.equal(n.contacts.length,1);
console.log('PASS independent limits, swept contact and same projected path at different heights');
const m=new SpatialNeedle();
const jaws=[[0,0],[5,6]];
assert(m.release(jaws,0));
assert(!m.pickup(jaws,0));
for(let i=0;i<5;i++){m.shift(1,-1,i+1);m.trackRelease(jaws,i+1)}
assert(m.pickup(jaws,6));
assert(!m.commit());
for(let i=0;i<5;i++)m.shift(1,1,i+7);
assert(m.commit());
jaws[1]=m.jawGoal();
jaws[0]=m.point(jaws[1],m.receiverGrip);
m.shift(0,1,13);
assert(!m.transfer(...jaws,14)&&m.owner===1);
m.shift(0,-1,15);
assert(!m.inspect(jaws,0,15));
assert(m.transfer(...jaws,16));
assert(!m.inspect(jaws,0,16));
jaws[1]=[14,10];
assert(!m.inspect(jaws,0,17));
jaws[1]=jaws[0].slice();
assert(m.inspect(jaws,0,18));
assert.equal(m.contacts.length,1);
assert(!m.inspect(jaws,0,19));
console.log('PASS vertical withdrawal, depth gating, intended grip, departure and new contact');
