const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const slice=require('../apps/anatomy/section.js');
const xyz=[0,0,0, 2,0,0, 0,2,0, 0,0,2];
const faces=[0,1,2,0,1,3,1,2,3,2,0,3];
const [triangle]=slice(xyz,faces,1);
assert.equal(triangle.length,4);
assert.deepEqual(triangle[0],triangle.at(-1));
assert.deepEqual(new Set(triangle.map(p=>p.join())),new Set(['0,0','1,0','0,1']));
assert.deepEqual(slice(xyz,faces,2),[]);
assert.deepEqual(slice(xyz,faces,-1),[]);
const unindexed=faces.flatMap(i=>xyz.slice(3*i,3*i+3));
assert.deepEqual(slice(unindexed,null,1),[triangle]);
console.log('PASS indexed and unindexed section, known vertices, exterior and tangent planes');

function advance(m,n){
 for(let i=0;i<n;i++){m.step();m.monitor()}
}
for(const mode of ['renal','liver']){
 const m=new Phantom(mode),s=m.stats;
 m.grasp();m.move(0,-12,20);advance(m,120);
 const initial=m.load,shift=m.organShift;
 assert.equal(s.damage,0);
 m.move(0,-12,26);advance(m,60);
 assert(s.damage>0&&s.damage<1&&s.overloadTicks===60);
 const partial=s.damage;
 m.move(0,-12,20);advance(m,120);
 assert(m.load<initial&&m.organShift>shift&&s.damage===partial);
 m.move(0,-12,26);advance(m,600);
 assert.equal(s.damage,1);assert(Number.isFinite(m.organShift));
 m.grasp();advance(m,120);assert.equal(m.load,0);assert.equal(m.organShift,0);
 assert.equal(s.damage,1);
 assert(!m.inject('invalid'));assert(m.inject('combined'));assert(!m.inject('leak'));
 advance(m,120);assert.equal(s.alarms.length,3);
 m.move(1,...m.wound);m.equip('bipolar');m.energy=true;advance(m,40);
 assert(!m.wound&&m.challenge);
 advance(m,350);assert(!m.challenge&&s.alarms.every(a=>a.end!==null));
 assert(m.inject('desaturation'));assert(!m.wound);advance(m,501);
 assert(m.inject('leak'));assert(m.wound);
 console.log(mode,'PASS damage dose, reduced stiffness, recoil, combined, oxygen-only and leak-only events');
}
const live=new Phantom('renal',{live:true});
assert(!live.inject('combined'));assert(!live.wound);
const connected=new Phantom('liver');
connected.monitor([72,12,114,74,.98,0]);assert(!connected.inject('leak'));
console.log('PASS live isolation before and after first observation');
