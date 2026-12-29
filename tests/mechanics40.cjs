const assert=require('node:assert/strict');
const {segmentGap,instrumentParts,instrumentFrame,sweptContact,BranchFlow,ElasticGrid,materials,Solid,organCells}=require('../apps/skills/model.js');
const fixed=[[[-5,0,0],[5,0,0],1,'shaft']];
const cross=z=>[[[0,-4,z],[0,4,z],1,'shaft']];
const check=z=>sweptContact(fixed,[0,0],[0,0],()=>cross(z));
assert.equal(check(2),'shaft / shaft');
assert.equal(check(2.001),null);
assert.equal(segmentGap([0,0,0],[0,0,0],[0,1,0],[0,5,0]),1);
assert.equal(segmentGap([0,1,0],[0,5,0],[0,0,0],[0,0,0]),1);
assert.equal(segmentGap([0,0,0],[1,0,0],[2,0,0],[3,0,0]),1);
const fixedJaw=instrumentParts(instrumentFrame([16,2],false,.44,0,0,0),'forceps',0);
for(const kind of ['blade','prepare','sealSite','drain','irrigate','probe']){
 const parts=p=>instrumentParts(instrumentFrame(p,true,-.35,0,0,0),kind,12);
 assert(sweptContact(fixedJaw,[16,-21],[16,21],parts));
 assert(!sweptContact(fixedJaw,[30,-21],[30,21],parts));
}
console.log('PASS 3D shaft crossing, tangent, parallel, degenerate and six instrument sweeps');

for(const organ of ['renal','hepatic'])for(const fine of [false,true,4]){
 const solid=new Solid(organCells(organ,fine)),flow=new BranchFlow(solid,organ);
 const grid=new ElasticGrid(solid),mat=materials[organ];
 for(let i=0;i<40;i++)grid.step(mat,[0,0]);
 assert(grid.current>0&&grid.current<=4&&grid.memory.some(x=>x<0));
 for(let i=0;i<180&&grid.active;i++)grid.step(mat,null);
 assert(!grid.active&&grid.current===0&&grid.memory.every(x=>!x));
 assert(flow.grip([10,0]));
 flow.move([15,2]);
 solid.cut([0,-20],[0,20],12);
 assert.equal(flow.open.length,2);
 const expected=flow.open.reduce((sum,c)=>sum+c.rate*c.conductance,0);
 assert(Math.abs(expected-2.4)>.01);
 flow.step(0);
 assert(Math.abs(flow.flow-expected)<1e-8);
 assert(Math.abs(flow.loss-flow.pool)<1e-8);
 flow.release();
 assert(flow.channels.every(c=>c.conductance===1));
 const bp=flow.bp;
 flow.step(0);
 assert(Math.abs(flow.flow-2.4*bp/118)<1e-8);
 console.log('PASS',organ,solid.factor,'layers/mm, relaxation, stretched flow',expected.toFixed(4),'and release');
}

// Exchanging the two finite segments or reversing either axis must preserve clearance.
let seed=400;
const point=()=>Array.from({length:3},()=>{
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return seed/2**32*80-40;
});
for(let i=0;i<1000;i++){
 const a=point(),b=point(),c=point(),d=point();
 const gap=segmentGap(a,b,c,d);
 assert(gap>=0&&Math.abs(gap-segmentGap(c,d,a,b))<1e-8);
 assert(Math.abs(gap-segmentGap(b,a,d,c))<1e-8);
}
console.log('PASS 1000 deterministic segment symmetry and endpoint reversal checks');
