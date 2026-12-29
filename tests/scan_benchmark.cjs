// Pass a prior model path to compare the same split at both layer resolutions.
const assert=require('node:assert/strict');
const models=[['current',require('../apps/skills/model.js')]];
if(process.argv[2])models.push(['baseline',require(require('node:path').resolve(process.argv[2]))]);
for(const fine of [false,true]){
 const cases=models.map(([label,{Solid,pad}])=>{
  const solid=new Solid(pad(fine));
  solid.cut([8,-21],[8,21],12);
  return {label,solid,times:[]};
 });
 for(let trial=0;trial<11;trial++){
  for(const {solid,times} of cases.reverse()){
   const start=process.cpuUsage();
   for(let i=0;i<100;i++)solid.scan();
   const {user,system}=process.cpuUsage(start);
   if(trial>=2)times.push((user+system)/1000);
   assert.equal(solid.major.length,2);
  }
  assert.deepEqual(cases[0].solid.pieces,cases.at(-1).solid.pieces);
 }
 for(const {label,times} of cases){
  console.log(label,fine?.5:1,'mm, median CPU ms per 100 scans',times.sort((a,b)=>a-b)[4],times.join(' '));
 }
}
