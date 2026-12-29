const assert=require('node:assert/strict');
const {PrecisionNeedle}=require('../apps/skills/model.js');
const n=new PrecisionNeedle();
for(let turn=0;turn<72;turn++){
 for(let j=0;j<15;j++){
  const goal=n.goal,jaw=n.jawGoal();
  const tip=n.point(jaw);
  assert(Math.hypot(...tip.map((v,i)=>v-goal[i]))<1e-10);
  assert.deepEqual(n.point([0,0],n.grip),[0,0]);
  const expected=8*Math.sin(n.grip*Math.PI/400);
  assert(Math.abs(Math.hypot(...n.offset())-expected)<1e-10);
  n.adjust('KeyX');
 }
 assert.equal(n.grip,85);
 for(let i=0;i<15;i++)n.adjust('KeyZ');
 assert.equal(n.grip,15);
 n.adjust('KeyQ');
}
assert.equal(n.angle,0);
console.log('PASS full rotation, grip bounds, tip inverse and chord length');
for(let pair=0;pair<4;pair++){
 assert(n.commit());
 for(const stage of ['catch',pair===3?'park':'carry']){
  assert.equal(n.phase,stage);
  const jaws=[[0,0],[0,0]],hand=n.owner;
  jaws[hand]=n.jawGoal();
  assert(n.release(jaws,1));
  assert.equal(n.owner,-1);
  assert(!n.commit()&&!n.transfer(...jaws)&&!n.adjust('KeyQ')&&!n.release(jaws,1));
  assert(!n.pickup(jaws,1));
  jaws[hand][0]+=3;
  n.trackRelease(jaws,1.5);
  jaws[hand][0]-=3;
  jaws[hand][0]+=1.01;
  assert(!n.pickup(jaws,2));
  jaws[hand][0]-=1.01;
  assert(n.pickup(jaws,3));
  assert.equal(n.owner,hand);
  if(stage!=='park'){
   assert(!n.transfer(jaws[hand],jaws[hand]));
   jaws[1-hand]=n.point(jaws[hand],n.receiverGrip);
  }
  const tip=n.point(jaws[hand]);
  assert(n.transfer(...jaws,4));
  if(n.owner>=0){
   const next=n.point(jaws[n.owner]);
   assert(Math.hypot(tip[0]-next[0],tip[1]-next[1])<1e-10);
  }
 }
}
assert.equal(n.phase,'tie');
assert.equal(n.drops,8);
assert.equal(n.recoveries,8);
assert(!n.release([[0,0],[0,0]],5));
console.log('PASS both owners, frozen pose, missed pickup, jaw clearance, transfer continuity and parking');
