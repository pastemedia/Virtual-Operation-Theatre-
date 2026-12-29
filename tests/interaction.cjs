const assert=require('node:assert/strict');
const {Solid,TensileGrid,materials}=require('../apps/skills/model.js');
const Phantom=require('../apps/anatomy/model.js');
assert.throws(()=>new TensileGrid(new Solid(),15),/axis/);
for(const angle of [0,45,90,-45])for(const mat of Object.values(materials)){
 const solid=new Solid(),grid=new TensileGrid(solid,angle);
 solid.cut([-grid.ny*35,grid.nx*35],[grid.ny*35,-grid.nx*35],6);
 solid.scan();
 assert.equal(solid.major.length,1);
 for(let i=0;i<80;i++)grid.step(1,mat);
 assert.equal(solid.major.length,2);
 assert.equal(grid.failed,angle===90?240:136);
 assert.equal(solid.pieces.reduce((a,p)=>a+p.n,solid.removed),solid.initial);
}
console.log('PASS four loading directions across three materials with voxel balance');
function advance(m,n,pulse){
 for(let i=0;i<n;i++){m.step();m.monitor(pulse)}
}
for(const scenario of ['rate','oxygen']){
 const m=new Phantom('liver',{scenario});
 advance(m,250);
 const [alarm]=m.stats.alarms;
 assert.equal(alarm.kind,scenario==='rate'?'High HR':'Low SpO₂');
 assert.equal(alarm.end,null);
 if(scenario==='rate')m.acknowledge();
 advance(m,500);
 assert.equal(m.stats.alarms.length,1);
 assert(alarm.end>12&&alarm.end<=14);
 assert.equal(alarm.ack,scenario==='rate'?5:null);
 m.acknowledge();
 assert.equal(alarm.ack,scenario==='rate'?5:15);
}
const live=new Phantom('renal',{scenario:'oxygen'});
advance(live,250,[72,12,114,74,.98,0]);
assert.deepEqual(live.stats.lastVitals,[5,72,12,114,74,98]);
assert.equal(live.stats.alarms.length,0);
advance(live,5,[111,12,114,74,.90,0]);
assert.equal(live.stats.alarms.length,2);
live.acknowledge();
assert.equal(live.stats.alarms[1].ack,null);
console.log('PASS demo alarm timing, recovery, acknowledgement and live signal isolation');
for(const mode of ['renal','liver']){
 const m=new Phantom(mode);
 assert(m.setWrist(-.4,true));assert(m.setWrist(.6));
 assert(!m.setWrist(1,true));assert.equal(m.left,-.4);assert.equal(m.wrist,.6);
 m.equip('probe');m.move(1,0,7);m.depth=4;m.probing=true;
 advance(m,50);
 assert.equal(m.dent,mode==='renal'?3.04:4);
 m.probing=false;advance(m,70);
 assert.equal(m.dent,0);assert.equal(m.stats.probeTicks,50);
}
console.log('PASS independent wrist limits, material response and recoil');
// Exercise the same browser helper with deterministic frame intervals.
const source=require('node:fs').readFileSync(require.resolve('../apps/dashboard/scope.js'),'utf8');
let now=0;
const adaptiveRender=require('node:vm').runInNewContext(source+'\nadaptiveRender',{performance:{now:()=>now}});
const canvas={clientWidth:900,clientHeight:500,dataset:{}},sizes=[];
const adaptive=adaptiveRender({setSize(...args){sizes.push(args)}},canvas);
adaptive.resize();
function draw(count,ms){while(count--){now+=ms;adaptive.beforeDraw()}}
draw(5,3000);
assert.equal(canvas.dataset.scale,1);
draw(9,100);
assert.equal(canvas.dataset.scale,.6);
draw(180,16);
assert.deepEqual(sizes, [1,.8,.6,.8,1].map(s=>[900*s,500*s,false]));
console.log('PASS adaptive raster floor, recovery and CSS size preservation');
const guarded=new Phantom('liver',{constrained:true});
assert(guarded.move(0,33,-4));
assert(!guarded.setWrist(.95,true));
assert.equal(guarded.left,0);
assert.equal(guarded.stats.leftDegrees,0);
assert.equal(guarded.stats.stops,1);
assert(guarded.move(0,-12,9));
assert(guarded.setWrist(.95,true));
console.log('PASS left wrist sweep rollback and recovery');
