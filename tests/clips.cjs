const assert=require('node:assert/strict');
const {Solid,BranchFlow,organCells}=require('../apps/skills/model.js');
for(const kind of ['renal','hepatic'])for(const fine of [false,true,4]){
 for(const [count,x,hits] of [[1,0,2],[2,0,1],[4,0,0],[4,-6,2],[4,6,6]]){
  const solid=new Solid(organCells(kind,fine)),flow=new BranchFlow(solid,kind);
  assert.equal(solid.factor,fine===4?4:fine?2:1);
  assert.equal(flow.prepare([0,0]),'miss');
  for(const t of flow.targets.slice(0,count)){
   const before=solid.removed;
   assert.equal(flow.prepare(t.point),'exposed');
   assert(solid.removed>before&&!flow.bleeding);
   assert.equal(flow.prepare(t.point),'clipped');
   assert.equal(flow.prepare(t.point),'miss');
  }
  solid.cut([x,-21],[x,21],12);solid.scan();
  assert.equal(flow.open.length,hits);
  assert.equal(flow.channels.filter(c=>c.protectedCut).length,Math.max(0,2-hits));
  assert.equal(solid.major.length,2);
  flow.step(1);
  const {loss,pool}=flow;
  assert.equal(loss>0,hits>0);
  assert.equal(flow.wipe(),hits>0);
  assert(!flow.lens&&!flow.wipe());
  assert.equal(flow.loss,loss);assert.equal(flow.pool,pool);
  assert.equal(flow.prepare(flow.targets[3].point),'blocked');
 }
 console.log('PASS',kind,Number(fine)===1?2:fine||1,'exposure, pair boundaries, lens cleaning and conservation');
}

// Protection follows placed clips, including a pair entirely on one side of x=0.
for(const kind of ['renal','hepatic'])for(const fine of [false,true,4]){
 const setup=()=>{
  const solid=new Solid(organCells(kind,fine));
  return new BranchFlow(solid,kind);
 };
 const point=x=>[x,6*(x+10)/17];
 const place=(flow,x)=>{
  const p=flow.world(point(x));
  assert.equal(flow.prepare(p),'exposed');
  assert.equal(flow.prepare(p),'clipped');
 };
 const flow=setup();
 assert.equal(flow.prepare([-10,0]),'miss');
 assert(flow.grip([12,0]));
 flow.move([16,2]);
 assert(flow.peakStrain>.01);
 assert(flow.bladeBlocked([16,-21],[16,21]));
 assert(flow.bladeBlocked([16,2],[16,2]));
 assert(flow.bladeBlocked([18.5,-1],[18.5,6]));
 assert(!flow.bladeBlocked([18.51,-1],[18.51,6]));
 place(flow,-5.75);
 assert.equal(flow.prepare(flow.world(point(-3.9))),'miss');
 place(flow,2.6);
 const target=flow.targets.find(t=>t.clipped&&t.point[0]>0);
 const angle=flow.clipAngle(target);
 flow.release();
 assert(Math.abs(flow.clipAngle(target)-angle)>.001);
 assert(flow.channels.every(c=>c.stretch===1));
 assert(!flow.bladeBlocked([16,-21],[16,21]));
 flow.solid.cut([0,1],[0,7],12);
 assert(flow.channels[1].protectedCut&&!flow.bleeding);
 flow.solid.cut([3,2],[3,7],12);
 assert(flow.bleeding&&!flow.channels[1].protectedCut);
 const shifted=setup();
 place(shifted,-6.5);place(shifted,-2);
 shifted.solid.cut([0,1],[0,7],12);
 assert(shifted.bleeding);
 console.log('PASS',kind,flow.solid.factor,'free sites, stretch, recovery, swept collision and offset pair');
}

// Sweep placements in both orders and both branches. Verify the span after recoil.
for(const kind of ['renal','hepatic'])for(const branch of [1,2]){
 for(let j=0;j<12;j++){
  const flow=new BranchFlow(new Solid(organCells(kind,true)),kind);
  const pair=[-6.25+j*.31,1.9+j*.3];
  assert(flow.grip([11,0]));
  flow.move([11+3*Math.cos(j),4*Math.sin(j)]);
  for(const x of j%2?[...pair].reverse():pair){
   const p=flow.world([x,(branch===1?6:-6)*(x+10)/17]);
   assert.equal(flow.prepare(p),'exposed');
   assert.equal(flow.prepare(p),'clipped');
  }
  flow.release();
  const channel=flow.channels[branch];
  assert(channel.span.every((x,i)=>Math.abs(x-pair[i])<.0001));
  flow.solid.cut([0,branch===1?1:-1],[0,branch===1?8:-8],12);
  assert(channel.protectedCut&&!flow.bleeding);
 }
}
console.log('PASS 48 placements of offset pairs under traction in both orders');
