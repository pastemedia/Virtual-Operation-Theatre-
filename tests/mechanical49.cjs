const assert=require('node:assert/strict');
const {MechanicalNeedle:M,materials}=require('../apps/skills/model.js');
const n=new M(),j=[[-24,-12],[-18,6]];
for(const key of ['Digit1','KeyJ','KeyK','KeyU','Digit2','KeyL','KeyI','KeyO'])n.rotate(key,0);
assert.deepEqual(n.rotation,[[-5,-5,-5],[5,5,5]]);
for(let hand=0;hand<2;hand++){
 const axes=[[1,0,0],[0,1,0],[0,0,1]].map(a=>n.orient(hand,a));
 for(const a of axes)assert(Math.abs(Math.hypot(...a)-1)<1e-10);
 const [a,b,c]=axes;
 assert(Math.abs(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0])-1)<1e-10);
}
assert(n.move(j,1,[-24,-12],1));
assert(n.stops[0].fraction<1&&n.stops[0].fraction>.9);
assert(!n.move(j,1,[-18,6],2));
assert(n.release(j,2));
assert(!n.pickup(j,2));
for(let i=0;i<20&&n.fall;i++)n.advanceFall();
const flight=n.falls[0];
assert(!n.fall&&flight.impacts>=2&&flight.z===3&&flight.frames.at(-1)[1]>6);
assert(flight.frames.every(p=>p[2]>=3));
console.log('PASS independent rigid orientations, contact stop, retreat, lateral momentum, impacts and settling');
for(const hand of [0,1]){
 const a=new M(),jaw=[[-8,6],[-18,6]];
 if(!hand){a.commit();a.phase='carry'}
 for(let i=0;i<6;i++)a.shift(hand,1,i);
 assert(a.release(jaw,6));
 while(a.fall)a.advanceFall();
 assert.equal(a.falls[0].z,3);
 assert.deepEqual(a.dropped.jaw,jaw[hand]);
}
function hold(material,pitch){
 const m=new M();m.rotation[1][1]=pitch;m.beginPress(material,0);
 while(!m.press.pierced&&m.press.ticks<50)m.advancePress();
 assert(m.press.peak>=m.press.threshold&&m.press.force<m.press.peak);
 return m.press.ticks;
}
assert(hold(materials.hepatic,0)<hold(materials.pad,0));
assert(hold(materials.pad,0)<hold(materials.renal,0));
assert(hold(materials.pad,45)>hold(materials.pad,0));
console.log('PASS both drops, zero velocity, material stiffness, oblique entry and force release');
const blocked=new M(),pair=[[-24,-12],[-18,6]];
assert(blocked.move(pair,1,[-24,-12],.1));
assert(blocked.release(pair,.1));
assert.deepEqual(blocked.fall.initial,[0,0]);
const interrupted=new M();
interrupted.beginPress(materials.pad,0);
interrupted.advancePress();
assert(!interrupted.release(pair,.02));
interrupted.finishPress(false);
assert(!interrupted.strokes[0].pierced&&!interrupted.strokes[0].ok);
console.log('PASS blocked motion leaves no throw velocity and partial press does not puncture');
