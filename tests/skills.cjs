const {Solid,Closure,voxelize}=require('../apps/skills/model.js');
const assert=require('node:assert/strict'),fs=require('node:fs');
const file=fs.readFileSync('tests/fixtures/block.obj','utf8');
assert.throws(()=>voxelize(file.replace('f 1 3 2','')));
assert.throws(()=>voxelize(file.replace('v 2 1 0','v NaN 1 0')));
assert.throws(()=>voxelize('f 1 2 3'));
assert.equal(new Solid(voxelize(file)).initial,64*32*16);
for(const block of [new Solid(),new Solid(voxelize(file))]){
 const a=[0,-21],b=[0,21];
 block.cut(a,b,5);block.scan();
 assert.equal(block.pieces.length,1);
 assert.equal(block.cut(a,b,5),0);
 block.cut(a,b,16);block.scan();
 assert.equal(block.major.length,2);
 assert.equal(block.pieces.reduce((s,o)=>s+o.n,0)+block.removed,block.initial);
}
const s=new Closure();
assert.equal(s.pierce([0,0]),false);
while(s.target)assert(s.pierce(s.target));
function turn(sign){
 for(let i=0;i<=36;i++)s.trace([10*Math.cos(sign*i*Math.PI/18),10*Math.sin(sign*i*Math.PI/18)]);
}
turn(-1);assert(!s.tension);s.release();
turn(1);assert(s.tension);s.release();assert(!s.tension);
turn(1);s.trace([19,0]);assert.equal(s.loops,1);
turn(-1);s.trace([19,0]);assert(s.done);
console.log('PASS invalid OBJ, normalized volume, repeated depth, connectivity, material conservation, misses, interrupted and reversed loops');
