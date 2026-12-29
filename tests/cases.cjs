const assert=require('node:assert/strict');
const {trainingCase}=require('../apps/dashboard/progress.js');
for(const organ of ['liver','renal']){
 const common={slot:'A',caseOrgan:organ,caseId:123,ended:true,seconds:4,mm:[2,3]};
 const release={...common,mode:organ,anatomy:{completed:true,cuts:9,bleeds:0,offTarget:0,landmarks:{found:3,attempts:3,hints:0}}};
 const pad={...common,mode:'closure',anatomy:{completed:true,arc:true,arcs:4,loops:2,arcFailures:0,misses:0}};
 const read=(...rows)=>trainingCase(rows,'A',organ);
 for(const bad of [{ended:false},{slot:'B'},{caseId:null},{caseOrgan:'other'},{mode:'volume'},{anatomy:{completed:true,cuts:9}}]){
  assert.equal(read(pad,{...release,...bad}).next,organ);
 }
 assert.equal(read(release,pad).next,'closure');
 assert.equal(read({...pad,caseId:456},release).next,organ);
 assert.equal(read({...pad,ended:false},release).next,'closure');
 const c=read(pad,{...pad,ended:false},release);
 assert.equal(c.seconds,12);
 assert.equal(c.travel,15);
 assert.equal(c.next,null);
 assert.deepEqual(c.goals.map(g=>g[1]),[true,true,true]);
}
console.log('PASS case ordering, retry totals, gates, identity and goals');
