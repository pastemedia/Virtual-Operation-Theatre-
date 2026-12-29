const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {Suture,materials,knotGeometry,loadCheck}=require('../apps/skills/model.js');

for(const mode of ['liver','renal']){
 const m=new Phantom(mode,{manual:true,leakAt:37}),s=m.stats;
 const advance=n=>{
  for(let i=0;i<n;i++){
   m.step();
   assert(Math.abs(s.pool+s.spill+s.evacuated-s.lossIndex)<1e-8);
   assert(s.pool>=0&&s.pool<=5);
  }
 };
 const start=m.tips[1].slice();
 assert.equal(m.move(1,...m.anchor),false);
 assert.equal(m.move(1,...m.anchor),false);
 assert.deepEqual(m.tips[1],start);assert.equal(s.collisions,1);
 m.grasp();m.move(0,-12,20);
 for(const p of m.sites){
  m.move(1,...p);m.cut();
  if(![3,7].includes(m.count))continue;
  advance(280);assert(s.spill>0);
  m.equip('suction');m.aspirate();advance(20);
  assert(s.evacuated>0&&m.wound&&s.activeBleed);
  m.equip('pad');m.pressing=true;advance(75);
  assert(m.clearing&&!s.activeBleed);
  m.equip('shears');m.move(1,...m.target);m.cut();
  assert([3,7].includes(m.count));
  m.free=true;m.stroke([1,3],[1,8]);assert.equal(s.freeMM,0);m.free=false;
  m.equip('suction');m.aspirate();m.move(1,30,-20);
  const residual=s.pool;advance(30);assert.equal(s.pool,residual);
  m.aspirate();advance(110);assert(!m.clearing&&s.pool===0);
  m.equip('shears');
 }
 m.grasp();assert(s.completed&&s.induced===2&&s.clears===2);
 console.log(mode,'PASS tip rejection, flow balance, spill, suction targeting and two recoveries');
}
const t=new Suture();
t.p[2]=[0,0,1];t.p[6]=[0,0,2];t.contact(2,6,.58,.26);
assert.equal(t.contacts,0);
t.p[6][2]=1.2;t.contact(2,6,.58,.26);
assert(Math.abs(t.p[6][2]-t.p[2][2]-.58)<1e-8);
for(let i=0;i<120;i++){
 t.step(materials.pad,i<60?95:5);
 assert(t.p.every(p=>p.every(Number.isFinite)&&p[2]>=0));
 if(i===59)assert(t.p[5][2]<.6);
}
assert(t.p[5][2]>.6);
for(const percent of [35,60,100]){
 const {paths:[a,b],wrap}=knotGeometry(percent,[6.2,6.2]);
 assert(a[4][2]-b[44][2]>=.799&&b[28][2]-a[20][2]>=.799);
 assert.equal(loadCheck(percent,2,.18,wrap).held,percent>=60);
}
console.log('PASS Z separation, lift under tension and relaxation, alternating knot crossings and hold');
