const assert=require('node:assert/strict');
const {Solid,BranchFlow,organCells}=require('../apps/skills/model.js');
for(const kind of ['renal','hepatic'])for(const fine of [false,true]){
 const solid=new Solid(organCells(kind,fine)),flow=new BranchFlow(solid,kind);
 const cut=d=>solid.cut([0,-21],[0,21],d);
 cut(5-1/solid.factor);assert(!flow.bleeding);
 cut(5);assert.equal(flow.open.length,2);
 for(let i=0;i<120;i++)flow.step(i);
 assert(flow.bp<90&&flow.hr>110);
 const first=flow.open[0],second=flow.open[1];
 assert(flow.begin(first.site));
 for(let i=0;i<29;i++)assert(!flow.step(i));
 flow.cancel();assert.equal(flow.interruptions,1);
 assert(flow.begin(first.site));
 for(let i=0;i<30;i++)flow.step(i);
 assert(first.sealed&&!second.sealed&&flow.bleeding);
 assert(!flow.begin(first.site));assert(flow.begin(second.site));
 for(let i=0;i<30;i++)flow.step(i);
 assert(!flow.bleeding&&!flow.ready);
 const loss=flow.loss;
 for(let i=0;i<130;i++)flow.step(i);
 assert(flow.ready&&flow.hr===72&&flow.bp===118&&flow.loss===loss);
 assert(Math.abs(loss-first.loss-second.loss)<1e-9);
 cut(12);solid.scan();assert.equal(solid.major.length,2);
 // A proximal event must affect all downstream injuries, including a second cut.
 const s=new Solid(organCells(kind,fine)),net=new BranchFlow(s,kind);
 for(const x of [13,0,-15])s.cut([x,-18],[x,18],12);
 assert.equal(net.open.length,7);
 net.step(0);assert(Math.abs(net.flow-3.15)<1e-8);
 assert(net.begin(net.channels[0].site));
 for(let i=0;i<30;i++)net.step(i);
 assert(net.channels.every(c=>c.sealed)&&!net.bleeding&&net.flow===0);
 console.log('PASS',kind,solid.factor,'layers/mm, 7 segments, upstream occlusion, interruption, recovery and loss balance');
}
