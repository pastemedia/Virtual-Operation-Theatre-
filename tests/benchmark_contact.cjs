// Time the same wrist geometry as the manual exercise, excluding rendering and I/O.
const assert=require('node:assert/strict');
const {instrumentFrame,instrumentParts,sweptContact}=require('../apps/skills/model.js');
const left=instrumentParts(instrumentFrame([16,2],false,25*Math.PI/180,0,0,0),'forceps',0);
const right=p=>instrumentParts(instrumentFrame(p,true,-20*Math.PI/180,0,0,0),'blade',12);
console.log('case,stroke_mm,trials,median_ms,p95_ms');
for(const [name,x,expected] of [['intersect',16,'edge / jaw'],['clear',30,null]]){
 const times=[];
 for(let i=-20;i<200;i++){
  const start=performance.now();
  const contact=sweptContact(left,[x,-21],[x,21],right);
  const ms=performance.now()-start;
  assert.equal(contact,expected);
  if(i>=0)times.push(ms);
 }
 times.sort((a,b)=>a-b);
 console.log([name,42,times.length,((times[99]+times[100])/2).toFixed(3),times[189].toFixed(3)].join(','));
}
