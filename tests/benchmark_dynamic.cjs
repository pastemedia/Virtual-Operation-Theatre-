// Simulation only. No draw calls, input handling or frame pacing.
const {Suture,DynamicClosure,materials}=require('../apps/skills/model.js');
const assert=require('node:assert/strict');
console.log('case,steps,contact_steps,median_ms,p95_ms');
for(const crossing of [false,true]){
 const f=new DynamicClosure(),threads=[],times=[];
 for(const [x,y] of [[-15,-15],[-12.5,crossing?-17.5:-12.5],[6,6],[18,18]]){
  f.bites.push([x,6,4],[y,-6,crossing&&x===-12.5?8:4]);
  const s=new Suture();f.attach(s);threads.push(s);
 }
 let contacts=0;
 for(let i=-100;i<500;i++){
  const start=performance.now();
  for(const t of threads)t.step(materials.pad,48+7*Math.sin(i*.05));
  const contact=f.resolve(threads);
  if(i>=0){
   times.push(performance.now()-start);
   if(contact)contacts++;
  }
 }
 assert.equal(contacts>0,crossing);
 times.sort((a,b)=>a-b);
 console.log([crossing?'crossing':'clear',500,contacts,times[249].toFixed(3),times[474].toFixed(3)].join(','));
}
