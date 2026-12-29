const assert=require('node:assert/strict');
const recentPair=require('../apps/dashboard/progress.js');
const Phantom=require('../apps/anatomy/model.js');
const {Solid,voxelize,ElasticGrid,materials}=require('../apps/skills/model.js');
const readSurface=require('../apps/dashboard/surface.js');
const fs=require('node:fs');
const run=(start,seconds,options={})=>({mode:'renal',start,seconds,ended:true,mm:[seconds,20],
 anatomy:{completed:true,...options}});
const first=run(10,80),last=run(20,70);
const ignore=[run(21,54,{completed:false}),run(22,51,{manual:true}),run(23,60,{imported:true}),
 run(24,61,{actions:[{}]}),run(25,30,{freeMM:1}),{...run(27,65),slot:'B'},{...run(28,50),ended:false}];
assert.equal(recentPair([first,...ignore]),null);
assert.deepEqual(recentPair([last,first,...ignore]),{count:2,last:20,prior:10,seconds:-10,travel:-10});
console.log('PASS settings, slot, partial, imported, free cut and instructor exclusions');
const text=fs.readFileSync(process.argv[2]||'out/results51/kidney.obj','utf8');
const solid=new Solid(voxelize(readSurface(text)));
assert.deepEqual(solid.cells,voxelize(text));
const grid=new ElasticGrid(solid);
for(let k=0;k<10;k++){
 for(let j=0;j<35;j++)grid.step(materials.renal,[-12,0]);
 assert(grid.current>.5);
 for(let j=0;j<180;j++)grid.step(materials.renal,null);
 assert.equal(grid.current,0);
}
assert.equal(solid.removed,0);
solid.cut([0,-22],[0,22],16);solid.scan();
assert.equal(solid.major.length,2);
assert.equal(solid.pieces.reduce((n,p)=>n+p.n,solid.removed),solid.initial);
console.log('PASS fitted mesh, ten probe/recoil cycles, full-depth cut and voxel accounting');
for(const mode of ['liver','renal']){
 const m=new Phantom(mode),s=m.stats;
 for(let i=0;i<90000;i++){
  const t=i%3000;
  if(t===0)assert(m.inject('leak'));
  if(t===60){m.equip('bipolar');m.move(1,...m.wound);m.energy=true}
  if(t===120){m.equip('suction');m.aspirate()}
  m.step();m.monitor();
  assert(m.peripheral>=0&&m.peripheral<=s.pool);
  assert(Math.abs(s.lossIndex-s.evacuated-s.spill-s.pool)<1e-7);
 }
 assert.equal(s.controls,30);assert.equal(s.pool,0);assert.equal(s.trace.length,1200);
 assert(s.peakPeripheral>0&&s.peakFlow>1);
 console.log(mode,'PASS 90000 ticks, 30 flow cycles, bounded history and mass balance');
}
