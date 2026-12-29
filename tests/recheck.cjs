const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const {goalCount,coachingEvents}=require('../apps/dashboard/progress.js');
for(const organ of ['renal','liver'])for(const live of [true,false]){
 const m=new Phantom(organ,{course:'recheck',manual:true,live}),s=m.stats;
 const obs=[96,16,88,58,.96,0];
 function run(n){
  for(let i=0;i<n;i++){
   m.step();m.monitor(live?obs:null);
   assert.equal(s.divided,m.fibres.reduce((a,b)=>a+b,0));
   assert(s.divided<=54&&m.fibres.every(k=>k>=0&&k<=6));
   if(live)assert.deepEqual(s.lastVitals.slice(1),[96,16,88,58,96]);
  }
 }
 m.grasp();m.move(0,...m.guide);
 for(let i=1;i<=9;i++){
  m.equip('shears');m.move(1,...m.target);m.cut();
  if(i===1){
   run(m.cutDuration/2+1);
   m.equip('probe');m.probing=true;run(1);assert.equal(m.dent,0);
   m.move(1,m.target[0],m.target[1]+2.75);run(20);
   assert.equal(s.divided,3);assert.equal(m.count,0);assert(s.peakDent>0);
   m.equip('shears');m.move(1,...m.target);m.cut();assert.equal(m.sliceTicks,organ==="renal"?10:12);
  }
  run(m.cutDuration-m.sliceTicks);assert.equal(m.count,i);
  if(!m.wound)continue;
  m.move(1,...m.wound);
  for(let cycle=0;cycle<2;cycle++){
   run(30);assert(m.flowRate>0&&m.pressureFactor<1);
   m.equip('pad');m.pressing=true;run(30);assert(m.stabilized);
   m.equip('bipolar');m.energy=true;run(40);assert(!m.wound);
   m.equip('suction');m.aspirate();
   for(let n=0;n<120&&s.pool;n++)run(1);
   assert.equal(m.verify,24);run(23);assert(!m.wound&&m.clearing);
   run(1);
   assert.equal(!!m.wound,cycle===0);
   assert.equal(s.verified,cycle);
   assert.equal(s.recurrences,1);
  }
  assert.equal(s.responseTicks,31);
  assert(Math.abs(s.lossIndex-s.spill-s.evacuated)<1e-8);
 }
 m.grasp();assert(m.done);assert.equal(goalCount(s),2);
 assert.equal(s.separated,162);assert.equal(s.divided,54);assert.equal(s.seals,2);
 assert.equal(s.monitorSource,live?'Pulse':'demo');
 assert(s.flowTrace.some(v=>v[3]>0));
 const cues=coachingEvents(s.events,m.tick/50);
 assert.deepEqual(cues.map(c=>c.name),['Cut interrupted','Scenario leak','Flow returned','Return pressure started','Clear field verified']);
 console.log('PASS',organ,live?'Pulse fixture':'demo','54 strips, interrupted cut, two seals, one recurrence, pressure feedback and coaching');
}
assert.deepEqual(coachingEvents([null,{s:-1,name:'Flow returned'},{s:2,name:'constructor'},{s:10,name:'Flow returned'}],4),[]);

// Optionally replay observations from the loopback bridge against an open site.
if(process.argv[2]){
 const rows=require('node:fs').readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
 const m=new Phantom('renal',{course:'recheck',manual:true,live:true});
 m.grasp();m.move(0,...m.guide);m.equip('shears');
 for(let i=0;i<4;i++){
  m.move(1,...m.target);m.cut();
  for(let j=0;j<m.cutDuration;j++)m.step();
 }
 assert(m.wound);assert(rows.length>1);
 let gain=1,phase=m.phase,rate=72;
 for(const {pulse} of rows){
  m.step();
  phase=(phase+.02*rate/60)%1;
  assert(Math.abs(m.flowRate-gain*(1+.34*Math.sin(2*Math.PI*phase)))<1e-10);
  m.monitor(pulse);
  const [hr,rr,sys,dia,sat]=pulse;
  assert.deepEqual(m.stats.lastVitals.slice(1),[hr,rr,sys,dia,sat*100]);
  rate=hr;
  gain=.85*gain+.15*Math.max(.55,Math.min(1.35,(sys+2*dia)/262));
  assert(Math.abs(m.pressureFactor-gain)<1e-10);
 }
 assert(Math.abs(gain-1)>1e-6);
 console.log('PASS recorded Pulse feedback on an open site across',rows.length,'observations');
}
