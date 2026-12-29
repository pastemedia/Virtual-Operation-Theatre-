const assert=require('node:assert/strict');
const readSurface=require('../apps/dashboard/surface.js');
const Phantom=require('../apps/anatomy/model.js');
const tetra='v 0 0 0\nv 1 0 0\nv 0 2 0\nv 0 0 3\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4';
const mesh=readSurface('# private label\nmtllib unused.mtl\n'+tetra);
assert.deepEqual(mesh.size,[1,2,3]);
assert.equal(mesh.faces.length,4);
assert(!JSON.stringify(mesh).includes('private'));
for(const invalid of [tetra.replace('0 2 0','2 0 0'),tetra.replace('1 3 2','1 1 2'),
 tetra.replace('1 0 0','NaN 0 0'),tetra.split('\nf 2 3 4')[0],'x'.repeat(2000001)]){
 assert.throws(()=>readSurface(invalid));
}
console.log('PASS closed surface, ignored metadata, open, degenerate, nonfinite and oversized inputs');
for(const mode of ['renal','liver']){
 const m=new Phantom(mode),s=m.stats;
 m.equip('probe');m.probing=true;m.equip(m.previousTool);
 assert.equal(s.tool,'shears');assert(!m.probing);assert.equal(s.exchanges,2);
 m.grasp();m.move(0,-6,20);m.free=true;
 for(const width of [1.2,1.8,3]){
  m.widthMM=width;m.stroke([-6,4],[1,4]);
  assert.equal(s.widths.at(-1),width);
 }
 assert.equal(s.widths.length,s.strokes.length);
 for(let i=0;i<100;i++)m.step();
 assert(m.lateral>1.5);
 m.grasp();for(let i=0;i<80;i++)m.step();
 assert.equal(m.lateral,0);
 assert(m.inject('leak'));
 for(let i=0;i<300;i++)m.step();
 m.equip('bipolar');m.move(1,...m.wound);m.energy=true;
 for(let i=0;i<41;i++)m.step();
 m.equip('suction');m.aspirate();
 for(let i=0;i<12500;i++){m.step();m.monitor()}
 assert.equal(s.pool,0);
 assert(Math.abs(s.lossIndex-s.spill-s.evacuated)<1e-8);
 assert.equal(s.trace.length,1200);
 assert(s.trace.every((row,i)=>row.length===6&&row.every(Number.isFinite)&&(!i||row[0]>s.trace[i-1][0])));
 console.log(mode,'PASS exchange, widths, recoil, spill and evacuation balance, bounded trace');
}
