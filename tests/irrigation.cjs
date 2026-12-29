const assert=require('node:assert/strict');
const {Solid,BranchFlow,organCells}=require('../apps/skills/model.js');
for(const organ of ['renal','hepatic'])for(const fine of [true,false]){
 const s=new Solid(organCells(organ,fine)),m=new BranchFlow(s,organ);
 s.cut([0,-21],[0,21],12);
 const [upper,lower]=m.open;
 let tick=0;
 function advance(n){
  for(let i=0;i<n;i++){
   m.step(++tick);
   assert(Math.abs(m.pool+m.drained-m.loss)<1e-8);
   assert(Math.abs(m.rinsePool+m.rinseDrained-m.rinseAdded)<1e-8);
   assert(m.smoke>=0&&m.smoke<=1);
  }
 }
 assert(!m.irrigate(upper.site));
 for(const c of [upper,lower]){assert(m.begin(c.site));advance(30)}
 const heat=upper.heat,haze=upper.smoke,other=lower.smoke,loss=m.loss;
 assert(haze>0&&m.peakSmoke>.2&&!m.irrigate([30,0]));
 for(let n=0;n<3;n++)assert(m.irrigate(upper.site));
 assert(!m.irrigate(upper.site)&&m.rinseAdded===2.25);
 assert(upper.heat<heat&&upper.smoke<haze&&lower.smoke===other&&m.loss===loss);
 m.nozzle=upper.site;
 const fraction=upper.rinse/(upper.pool+upper.rinse);
 advance(1);
 assert(Math.abs(m.rinseDrained/.24-fraction)<1e-8);
 assert(!m.irrigate(lower.site));
 advance(40);
 assert(!m.rinsePool&&!upper.pool&&lower.pool>0);
 m.nozzle=lower.site;advance(40);
 assert(!m.pool&&m.smoke<.2);
 m.nozzle=null;advance(200);assert(m.smoke<.01);
 console.log('PASS',organ,fine?'fine':'standard','local cooling, smoke, dose cap, mixed drainage, independent balance');
}
