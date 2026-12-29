const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
for(const mode of ['liver','renal']){
 const m=new Phantom(mode,{continuous:true}),s=m.stats;
 function advance(ticks){
  for(let i=0;i<ticks;i++){m.step();m.monitor()}
 }
 advance(20);
 const c=s.circulation;
 assert.equal(c.phase,'Baseline');
 assert(m.inject('leak'));advance(300);
 assert(c.minSYS<90&&c.peakHR>=110);
 assert(s.alarms.some(a=>a.kind==='Low systolic'));
 assert(m.pressureFactor<1);
 m.move(1,...m.wound);m.equip('pad');m.pressing=true;
 advance(60);assert.equal(c.phase,'Pressure');
 advance(15);assert.equal(c.phase,'Recovering');
 const total=s.lossIndex;
 advance(600);
 assert.equal(c.phase,'Settled');assert.equal(s.lossIndex,total);
 assert(s.alarms.every(a=>a.end!==null));
 assert(m.inject('leak'));advance(20);
 assert.equal(c.episodes,2);
 const l=new Phantom(mode,{continuous:true,live:true});
 l.wound=l.vessel[2].slice();l.move(1,...l.wound);l.pressing=true;
 const raw=[79.2,14.1,119.5,76.1,.975,2.3];
 for(let i=0;i<80;i++){
  l.step();l.monitor(raw,{force:[1,0],requested:1,applied:2});
 }
 assert(l.wound&&l.press===0);
 assert.equal(l.stats.circulation.unconfirmed,80);
 assert.deepEqual(l.stats.lastVitals.slice(1),[79.2,14.1,119.5,76.1,97.5]);
 assert.equal(l.stats.circulation.burden,0);
 for(let i=0;i<76;i++){
  l.step();l.monitor(raw,{force:[1,.02],requested:l.wound?1:0,applied:l.wound?1:0});
 }
 assert(!l.wound);assert.equal(l.stats.circulation.phase,'Source closed');
 assert.throws(()=>l.monitor([79,14,119,76,.975,1],{force:[0,0],requested:0,applied:0}));
 console.log('PASS',mode,'loss response, cumulative balance, recovery, alerts, SOFA gate and raw Pulse isolation');
}
