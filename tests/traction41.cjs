const assert=require('node:assert/strict');
const {Solid,BranchFlow,organCells,materials,sweptContact}=require('../apps/skills/model.js');
// Contact at x=.2 lies between both endpoints of an old .4 mm step.
const fixed=[[[.2,0,0],[.2,0,0],.5,'jaw']];
const sweep=(y,reverse)=>sweptContact(fixed,reverse?[.4,y]:[0,y],reverse?[0,y]:[.4,y],
 p=>[[[...p,0],[...p,0],.5,'edge']]);
for(const reverse of [false,true]){
 assert.equal(sweep(.999,reverse),'edge / jaw');
 assert.equal(sweep(1,reverse),'edge / jaw');
 assert.equal(sweep(1.001,reverse),null);
}
console.log('PASS grazing contact, exact tangent and near miss in both directions');
for(const kind of ['renal','hepatic'])for(const fine of [false,true,4]){
 const solid=new Solid(organCells(kind,fine)),tree=new BranchFlow(solid,kind);
 function advance(n){
  for(let i=0;i<n;i++)tree.tearStep(materials[kind]);
 }
 assert(tree.grip([-6,3]));tree.move([-12,3]);advance(40);
 assert.equal(tree.torn,0);
 tree.release();
 assert.equal(tree.prepare(tree.targets[0].point),'exposed');
 assert(tree.grip([-6,3]));tree.move([-12,3]);advance(40);
 assert.equal(tree.torn,0);
 tree.release();
 solid.cut([0,2],[0,6],4);
 const before=solid.removed;
 assert(!tree.bleeding);
 assert(tree.grip([-6,3]));
 tree.move([-3,3]);advance(60);
 tree.move([0,3]);advance(40);
 assert.equal(tree.torn,0);
 tree.move([-12,3]);advance(60);
 assert.equal(tree.open.length,1);
 assert(tree.torn>0&&solid.removed===before+tree.torn);
 assert.equal(solid.cells.reduce((a,b)=>a+b,0)+solid.removed,solid.initial);
 tree.release();advance(60);
 assert.equal(solid.removed,before+tree.torn);
 console.log('PASS',kind,solid.factor,'intact, exposure, low load, inward pull, tear, injury and conservation');
}
