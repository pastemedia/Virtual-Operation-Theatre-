// Timings exclude rendering, workers, setup and trace export.
const assert=require('node:assert/strict');
const {Solid,BranchFlow,organCells}=require('../apps/skills/model.js');
console.log('organ,layer_mm,runs,median_ms,p95_ms');
for(const kind of ['renal','hepatic'])for(const fine of [false,true,4]){
 const times=[];
 for(let run=-5;run<40;run++){
  const solid=new Solid(organCells(kind,fine)),tree=new BranchFlow(solid,kind);
  const start=performance.now();
  for(const t of tree.targets){
   tree.prepare(t.point);
   tree.prepare(t.point);
  }
  solid.cut([0,-21],[0,21],12);
  solid.scan();
  if(run>=0)times.push(performance.now()-start);
  assert.equal(solid.major.length,2);
  assert(!tree.bleeding&&tree.channels.filter(c=>c.protectedCut).length===2);
 }
 times.sort((a,b)=>a-b);
 console.log([kind,fine===4?.25:fine?.5:1,times.length,((times[19]+times[20])/2).toFixed(2),times[37].toFixed(2)].join(','));
}
