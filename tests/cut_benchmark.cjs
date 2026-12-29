// Optional first argument is the skills model from the baseline release.
const {Solid}=require('../apps/skills/model.js');
const {performance}=require('node:perf_hooks');
const assert=require('node:assert/strict');
const cases=[['current',Solid]];
if(process.argv[2])cases.unshift(['reference',require(require('node:path').resolve(process.argv[2])).Solid]);
const results=new Map(cases.map(([name])=>[name,[]]));
const a=[0,-21],b=[0,21];
for(let trial=0;trial<11;trial++){
 for(const [name,Model] of cases.reverse()){
  const s=new Model();
  const start=performance.now();
  for(let i=0;i<3000;i++)s.cut(a,b,5);
  const ms=performance.now()-start;
  assert.equal(s.removed,340);
  if(trial>=2)results.get(name).push(ms);
 }
}
console.log(process.version,'3000 repeated 5 mm pad strokes per sample, 2 warmups, 9 trials');
for(const [name,times] of results){
 console.log(name,'median ms',times.sort((x,y)=>x-y)[4].toFixed(2),'samples ms',times.map(t=>t.toFixed(1)).join(' '));
}
