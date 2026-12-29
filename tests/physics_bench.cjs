// Fixed-step model cost only. Rendering, browser events, and live workers excluded.
const {ElasticGrid,Solid,Suture,materials}=require('../apps/skills/model.js');
const {performance}=require('node:perf_hooks');
const {platform,arch}=require('node:os');
console.log(platform(),arch(),process.version);
for(const material of Object.values(materials)){
 const g=new ElasticGrid(new Solid()),threads=Array.from({length:4},()=>new Suture());
 const times=[];
 for(let t=-50;t<300;t++){
  const before=performance.now();
  g.step(material,[Math.cos(t/35)*15,Math.sin(t/20)*10]);
  for(const s of threads)s.step(material,55+20*Math.sin(t/30));
  if(t>=0)times.push(performance.now()-before);
 }
 times.sort((x,y)=>x-y);
 const report=[.5,.95,.99].map(p=>times[Math.ceil(p*times.length)-1].toFixed(3));
 console.log(material.name,'300 combined model steps, milliseconds p50/p95/p99',...report);
}
