const assert=require('node:assert/strict');
const Phantom=require('../apps/anatomy/model.js');
const step=(m,n)=>{for(let i=0;i<n&&!m.done;i++){m.step();m.monitor()}};
function control(m){
 m.requireTool('pad');m.move(1,...m.wound);m.pressing=true;
 step(m,75);assert(!m.wound);
}
for(const mode of ['renal','liver']){
 for(const options of [{},{live:true,emergency:true},{assessed:true,emergency:true}]){
  const m=new Phantom(mode,options);
  assert(!m.beginEmergency());
 }
 for(const scenario of ['fast','instructor','delay','lateTeam']){
  const m=new Phantom(mode,{emergency:true}),s=m.stats;
  step(m,17);
  assert(m.beginEmergency());assert(!m.beginEmergency()&&!m.inject('leak'));
  const e=s.emergency;
  m.grasp();m.cut();assert(!m.held&&s.cuts===0);
  if(scenario==='instructor'){
   assert(m.emergencyDecision('escalate'));assert(!m.emergencyDecision('escalate'));
   assert(m.emergencyDecision('continue'));
  }
  if(scenario==='delay'){
   step(m,399);assert.equal(e.escalation,null);
   step(m,1);assert.equal(e.escalation,'delay');
   assert(s.lastVitals[5]<90&&s.lastVitals[1]>110&&s.lastVitals[3]<90);
  }
  if(scenario!=='lateTeam')assert(m.emergencyDecision('team'));
  control(m);
  if(scenario==='lateTeam'){
   m.aspirate();step(m,325);assert(!m.done&&e.escalation==='delay');
   assert(m.emergencyDecision('team'));
  }
  assert(!m.emergencyDecision('team')&&!m.emergencyDecision('continue'));
  if(scenario!=='fast'){
   step(m,99);assert(!m.wound&&!m.done);
   step(m,1);assert(m.wound&&e.returned===e.returnAt);
   control(m);
  }
  assert.equal(e.score,null);m.aspirate();
  for(let i=0;i<500&&e.stable<99;i++)step(m,1);
  assert.equal(e.stable,99);assert(!m.done&&e.score===null);
  assert(!m.emergencyDecision('escalate'));
  step(m,1);assert(m.done&&!s.completed);
  assert.equal(e.score,{fast:100,instructor:90,delay:75,lateTeam:90}[scenario]);
  assert(!s.pool&&!s.activeBleed&&s.lastVitals[5]>97&&s.lastVitals[3]>110);
  assert.equal(s.actions[0].end,e.end/50);
  const score=require('../apps/dashboard/procedure.js').emergencyScore;
  for(const edit of [d=>d.team=null,d=>d.stable=99,d=>d.controlled.pop(),d=>d.decisions.reverse()]){
   const copy=structuredClone(e);edit(copy);assert.equal(score(copy),null);
  }
  console.log('PASS',mode,scenario,e.score);
 }
}
