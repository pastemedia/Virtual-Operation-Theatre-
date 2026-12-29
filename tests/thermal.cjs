const assert=require('node:assert/strict');
const {Solid,BranchFlow,organCells}=require('../apps/skills/model.js');
for(const organ of ['renal','hepatic']){
 function trial(repeat){
  const solid=new Solid(organCells(organ,true)),flow=new BranchFlow(solid,organ);
  solid.cut([0,-20],[0,20],12);
  let tick=0;
  const advance=n=>{
   for(let i=0;i<n;i++){
    const previous=flow.damageIndex;
    flow.step(++tick);
    assert(flow.damageIndex>=previous);
    assert(Math.abs(flow.pool+flow.drained-flow.loss)<1e-8);
   }
  };
  const [a,b]=flow.open;
  assert(flow.begin(a.site));
  if(repeat){
   advance(27);flow.cancel();assert(!a.sealed&&a.heat>0);
   assert(flow.begin(a.site));
  }
  advance(30);assert(a.sealed&&!b.sealed);
  assert(flow.begin(b.site));advance(30);
  assert(!flow.bleeding&&flow.pool>0&&flow.peakHeat>=1);
  const peak=flow.peakHeat,total=flow.loss;
  flow.nozzle=[30,0];advance(40);assert.equal(flow.drained,0);
  flow.nozzle=a.site;advance(40);assert(a.pool===0&&b.pool>0);
  flow.nozzle=b.site;advance(100);assert.equal(flow.pool,0);
  assert(flow.loss===total&&a.heat<.2*peak);
  assert.throws(()=>flow.observe([72,12,NaN,74,.98,0]));
  flow.observe([84,14,102,68,.97,3]);advance(1);
  assert.equal(flow.hr,84);assert.equal(flow.bp,102);
  return flow.damageIndex;
 }
 const single=trial(false),retry=trial(true);
 assert(retry>single);
 console.log('PASS',organ,'cooling, local suction, mass balance, Pulse and damage index',single,retry);
}
