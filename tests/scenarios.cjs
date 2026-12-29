const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {Suture,materials,loadCheck}=require('../apps/skills/model.js');
for(const mode of ['renal','liver'])for(const leakAt of [3,6,9]){
 const m=new Phantom(mode,{manual:true,leakAt});
 m.grasp();m.move(0,-12,20);
 for(const point of m.sites){
  m.move(1,...point);m.cut();
  if(m.count!==leakAt)continue;
  assert(m.wound);
  m.move(1,...m.wound);
  assert(!m.requireTool('pad'));
  m.equip('pad');m.pressing=true;
  for(let n=0;n<74;n++)m.step();
  m.equip('bipolar');assert.equal(m.press,0);m.energy=true;
  for(let n=0;n<40;n++)m.step();
  assert(!m.wound);
  m.cut();assert.equal(m.count,leakAt);
  m.free=true;m.stroke([0,1],[2,1]);assert.equal(m.stats.freeMM,0);
  m.equip('shears');m.free=false;
 }
 m.grasp();assert(m.done);assert.equal(m.stats.wrongTool,3);
 assert.equal(m.stats.induced,1);assert.equal(m.stats.exchanges,3);
}
const t=new Suture(true);
t.p[1]=[.1,0];t.v[1]=[-1,1];
t.contact(1,null,1,.25);
assert.equal(t.p[1][0],1);assert.equal(t.v[1][0],0);
assert(t.v[1][1]>0&&t.v[1][1]<1);
t.p[3]=t.p[1].slice();t.contact(1,3,.58,.26);
assert(Math.abs(t.p[1][0]-t.p[3][0]-.58)<1e-8);
for(const material of Object.values(materials)){
 const s=new Suture(true);
 for(let i=0;i<300;i++){
  s.step(material,50+50*Math.sin(i/27));
  for(const p of s.p.slice(1,-1))assert(Math.hypot(...p)>=1.25-1e-8);
 }
 assert(s.contacts>0);
}
assert(!loadCheck(35,2).held&&loadCheck(60,2).held);
assert(!loadCheck(60,1).held&&!loadCheck(60,2,0).held);
console.log('PASS 6 scheduled leak scenarios, tool guards, contact, friction and loop holding index');
