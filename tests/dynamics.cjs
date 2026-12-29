const assert=require('node:assert/strict');
const {TensileGrid,Solid,materials,knotGeometry,loadCheck}=require('../apps/skills/model.js');
const Phantom=require('../apps/anatomy/model.js');
for(const mat of Object.values(materials)){
 const solid=new Solid(),grid=new TensileGrid(solid);
 for(let i=0;i<60;i++)grid.step(1,mat);
 assert.equal(grid.failed,0);assert(grid.peak>0);
 for(let i=0;i<400;i++)grid.step(0,mat);
 assert(!grid.active&&grid.x.every(v=>v===0));
 solid.cut([0,-20],[0,20],6);solid.scan();
 for(let i=0;i<50;i++)grid.step(.05,mat);
 assert.equal(grid.failed,0);assert.equal(solid.major.length,1);
 for(let i=0;i<120;i++)grid.step(1,mat);
 assert.equal(grid.failed,136);assert.equal(solid.major.length,2);
 assert.equal(solid.major.reduce((a,p)=>a+p.n,solid.removed),solid.initial);
 console.log(mat.name,'PASS intact stretch, recoil, weak and strong load, fracture and material balance');
}
for(const split of [10,50,90]){
 const knot=knotGeometry(60,[6.2,6.2],split);
 assert.equal(loadCheck(60,2,.18,knot.wrap).held,split===50);
 assert.equal(Math.sign(knot.bias),Math.sign(split-50));
}
const m=new Phantom('renal',{constrained:true});
m.grasp();m.move(0,-12,23);
assert(!m.move(1,-34,20));assert.equal(m.stats.stops,1);
assert(m.clearance(m.tips,m.wrist)>=2.24);
assert(m.move(1,...m.target));
for(let i=0;i<6100;i++){m.step();m.monitor()}
assert.equal(m.stats.vitals.length,600);assert.equal(m.stats.monitorSource,'demo');
const live=new Phantom('liver');
live.step();live.monitor([75,13,111,72,.98,0]);
assert.deepEqual(live.stats.lastVitals,[.02,75,13,111,72,98]);
assert.equal(live.stats.monitorSource,'Pulse');
console.log('PASS tail balance, shaft motion stop, bounded trend and Pulse field mapping');
const guarded=new Phantom('liver',{constrained:true});
assert(guarded.move(1,-30,-10));assert(!guarded.setWrist(-.95));
assert.equal(guarded.wrist,0);assert.equal(guarded.stats.stops,1);
assert(guarded.move(1,26,6));assert(guarded.setWrist(-.95));
console.log('PASS wrist rollback and recovery');
