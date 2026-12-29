// Model step cost for a loaded but unbroken section. Excludes drawing and input.
const {performance}=require('node:perf_hooks');
const {Solid,TensileGrid,materials}=require('../apps/skills/model.js');
for(const material of Object.values(materials)){
 const solid=new Solid(),grid=new TensileGrid(solid),times=[];
 solid.cut([0,-20],[0,20],6);solid.scan();
 for(let i=-50;i<300;i++){
  const start=performance.now();
  grid.step(.05,material);
  if(i>=0)times.push(performance.now()-start);
 }
 if(grid.failed)throw Error('Low-load benchmark fractured the sample');
 times.sort((a,b)=>a-b);
 console.log(material.name,'300 loaded steps p50/p95/p99 ms',
  ...[.5,.95,.99].map(q=>times[Math.ceil(q*times.length)-1].toFixed(3)));
}
