const assert=require('node:assert/strict');
const fs=require('node:fs');
const Phantom=require('../apps/anatomy/model.js');
const recentPair=require('../apps/dashboard/progress.js');
const {Solid,pad,voxelize,loadCheck}=require('../apps/skills/model.js');
const block=fs.readFileSync('tests/fixtures/block.obj','utf8');
for(const make of [pad,fine=>voxelize(block,fine)]){
 const coarse=new Solid(make(false)),fine=new Solid(make(true));
 const cut=(s,d)=>s.cut([0,-22],[0,22],d)/s.factor;
 assert.equal(fine.initial,2*coarse.initial);
 assert.throws(()=>cut(coarse,.5));
 assert.throws(()=>cut(fine,.25));
 const half=cut(fine,.5);
 assert(half>0);
 assert.equal(cut(fine,.5),0);
 assert.equal(cut(fine,1),half);
 assert.equal(cut(coarse,1),2*half);
 assert.equal(cut(coarse,16),cut(fine,16));
 fine.scan();assert.equal(fine.major.length,2);
}
assert.throws(()=>new Solid(new Uint8Array(50)));
console.log('PASS pad and OBJ depth, repeated strokes, physical volume and connectivity');
for(const mode of ['liver','renal']){
 const m=new Phantom(mode,{assessment:true}),plain=new Phantom(mode);
 const tip=m.branch.at(-1);
 assert.equal(plain.nearVessel(tip),false);
 assert.equal(m.vesselAt(tip),'branch');
 for(const p of m.sites)assert.equal(m.vesselAt(p,3),'');
 m.grasp();m.move(0,-12,20);m.move(1,...tip);m.cut();m.step();
 assert.equal(m.stats.branchHits,1);
 assert.equal(m.stats.accuracy,0);
 assert.equal(m.flowScale,.55);
 assert(m.flowRate>0);
 m.pressing=true;
 for(let i=0;i<75;i++)m.step();
 assert.equal(m.flowScale,1);
 m.move(1,...m.vessel[2]);m.cut();
 assert.equal(m.stats.trunkHits,1);
 assert.equal(m.stats.bleeds,2);
 console.log(mode,'PASS clear targets, branch flow, control, trunk contact');
}
const model=new Phantom('liver',{assessment:true});
assert.equal(model.vesselAt([8,-2],1),'');
assert.equal(model.vesselAt([8,-2],3),'branch');
assert.equal(loadCheck(60,2,.18,6,1.45).held,true);
assert.equal(loadCheck(60,2,.18,6,1.9).held,false);
assert.equal(loadCheck(85,2,.18,6,1.9).held,true);
const run=opts=>({mode:'volume',ended:true,anatomy:{completed:true,...opts},mm:[0,0]});
for(const opt of [{assessment:true},{layerMM:.5},{organAttempts:3}])
 assert.equal(recentPair([run({}),run(opt)]),null);
console.log('PASS blade width, proof thresholds and incompatible progress comparisons');
for(const mode of ['liver','renal']){
 const m=new Phantom(mode,{assessment:true});
 m.free=true;m.grasp();m.move(0,-12,20);
 const tip=m.branch.at(-1);
 m.stroke([tip[0],0],tip);
 assert.equal(m.stats.branchHits,1);
 const stopped=m.stats.freeMM;
 assert(stopped>0&&stopped<Math.abs(tip[1]));
 m.stroke(tip,m.vessel[2]);
 assert.equal(m.stats.freeMM,stopped);
 assert.equal(m.stats.bleeds,1);
 console.log(mode,'PASS free stroke stops at branch, no duplicate contact during leak');
}
