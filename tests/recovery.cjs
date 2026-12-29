const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
for(const organ of ['renal','liver']){
 const m=new Phantom(organ,{course:'recovery',manual:true}),s=m.stats;
 const run=n=>{for(let i=0;i<n;i++)m.step()};
 assert(!m.positionScope(0,0,11));assert.equal(m.scope[2],0);
 assert(m.positionScope(0,0,9));const old=m.tips[1];
 assert(!m.move(1,0,0));assert.deepEqual(m.tips[1],old);
 assert(!m.positionScope(...old,9));assert.deepEqual(m.scope,[0,0,9]);
 assert(m.positionScope(0,0,0));assert(m.move(1,0,0));
 assert(!m.positionScope(0,0,8));
 m.grasp();m.move(0,...m.guide);
 for(let i=1;i<=9;i++){
  m.equip('shears');m.move(1,...m.target);m.cut();
  if(i===1){
   run(10);assert(m.recoil>0);m.cancelSlice();run(60);
   assert.equal(m.recoil,0);assert.equal(m.count,0);m.cut();
  }
  run(m.cutDuration-1);assert.equal(m.count,i-1);run(1);assert.equal(m.count,i);
  if(i!==s.leakAt){assert(!m.wound);continue}
  assert(m.wound);m.move(1,...m.wound);m.equip('bipolar');m.energy=true;run(50);
  assert.equal(s.earlyEnergy,1);assert(m.wound);
  m.equip('pad');m.pressing=true;run(29);assert(!m.stabilized);
  run(1);assert(m.stabilized);run(80);assert(m.wound);
  m.equip('bipolar');m.energy=true;run(40);assert(!m.wound&&m.clearing);
  m.equip('suction');m.aspirate();while(s.pool)m.step();
  assert.equal(m.verify,24);m.equip('shears');m.cut();assert(!m.slicing);
  run(24);assert.equal(s.verified,1);assert(!m.clearing);
  assert(Math.abs(s.evacuated+s.spill-s.lossIndex)<1e-8);
 }
 m.grasp();assert(s.completed&&s.partialCuts===1&&s.induced===1);
 console.log('PASS',organ,'scope stops, recoil, progressive division, staged recovery, verification and fluid balance');
}
const wrist=new Phantom('liver');
assert(wrist.positionScope(28,9,0));
assert(wrist.positionScope(28,9,9));
assert(!wrist.setWrist(.95));
assert.equal(wrist.wrist,0);
assert(wrist.positionScope(28,9,0));
assert(wrist.setWrist(.95));
const crossing=new Phantom('renal');
assert(crossing.positionScope(0,0,8));
assert(!crossing.move(1,-26,-6)); // Both endpoints are clear, but the path crosses the lens.
assert.deepEqual(crossing.tips[1],[26,6]);
assert(!crossing.positionScope(Infinity,0,0));
assert(!crossing.positionScope(31,0,0));
assert(crossing.positionScope(0,0,7));
assert(crossing.move(1,-26,-6));
console.log('PASS wrist rollback, clear endpoints with obstructed sweep and retraction');
// Contact must be continuous. Neither a tool change nor leaving the target
// may transfer previous progress to a new cut or hemostasis stage.
const r=new Phantom('liver',{course:'recovery',manual:true,leakAt:37});
const step=n=>{for(let i=0;i<n;i++)r.step()};
r.grasp();r.move(0,...r.guide);r.move(1,...r.target);
r.cut();step(7);r.equip('probe');step(40);assert.equal(r.count,0);
r.equip('shears');r.cut();step(7);r.move(1,0,5);step(30);
assert.equal(r.stats.partialCuts,2);assert.equal(r.count,0);
for(let n=0;n<6;n++){r.move(1,...r.target);r.cut();step(24)}
assert.equal(r.stats.bleeds,1);assert(r.wound);
r.equip('pad');r.move(1,...r.wound);r.pressing=true;step(29);
r.move(1,0,0);step(1);assert.equal(r.press,0);
r.move(1,...r.wound);step(29);assert(!r.stabilized);step(1);assert(r.stabilized);
r.equip('bipolar');r.energy=true;step(39);r.move(1,0,0);step(1);
assert.equal(r.heat,0);assert(r.wound);r.move(1,...r.wound);step(39);assert(r.wound);
step(1);assert(!r.wound&&r.clearing);
console.log('PASS tool exchange, interrupted cut and continuous pressure and energy intervals');
