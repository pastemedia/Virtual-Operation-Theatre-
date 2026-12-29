const assert=require('node:assert/strict');
const {Solid,PerfusedPad,pad}=require('../apps/skills/model.js');
for(const fine of [false,true]){
 const s=new Solid(pad(fine)),m=new PerfusedPad(s);
 assert(!m.grip([44,0]));assert(m.grip([2,4]));assert.equal(m.move([20,8]),6);
 for(let x=-25;x<=25;x++)for(let y=-12;y<=12;y++)
  assert(Math.hypot(...m.local(m.world([x,y])).map((v,i)=>v-[x,y][i]))<.001);
 m.release();
 const cut=d=>s.cut([0,-20],[0,20],d);
 cut(4-1/s.factor);assert(!m.bleeding);assert.equal(cut(4-1/s.factor),0);
 cut(4);assert(m.bleeding&&!m.channels[1].site);m.step(1);
 assert(!m.seal([20,0]));assert(m.seal([0,6]));assert(!m.bleeding);
 cut(8-1/s.factor);assert(!m.bleeding);cut(8);assert(m.bleeding);
 for(let i=2;i<250;i++)m.step(i);
 assert(m.loss>5);assert(m.seal([0,-6]));assert(!m.seal([0,-6]));
 const before=m.loss;cut(10);m.step(250);assert.equal(m.loss,before);
 s.scan();assert.equal(s.major.length,2);assert(!m.grip([0,0]));
 console.log('PASS',s.factor,'layers/mm, inverse traction, exact depth, loss and occlusion');
}
