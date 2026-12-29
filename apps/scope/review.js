// Recorded observations remain separate from the interactive local model.
const panel=document.querySelector('aside'),footer=document.querySelector('footer');
const switcher=document.createElement('button');
document.querySelector('nav').prepend(switcher);
const extra=document.createElement('aside');
extra.innerHTML=`
 <div class="bar"><small>NORMAL FORCE　/　N</small>
 <div class="row"><b class="mint" id="fa"></b><b class="amber" id="fb"></b></div>
 <svg viewBox="0 0 250 76" aria-label="Both measured force traces over two seconds">
 <path d="M0 70H250M0 39H250M0 8H250" stroke="#294354"/>
 <polyline id="traceA" fill="none" stroke="#60ead6" stroke-width="2"/>
 <polyline id="traceB" fill="none" stroke="#ffbd69" stroke-width="2"/>
 <path id="marker" stroke="white"/></svg></div>
 <div class="bar"><small>PULSE　/　INDEPENDENT</small>
 <div class="row"><span>Heart rate</span><b id="hr"></b></div>
 <div class="row"><span>Breathing</span><b id="rr"></b></div>
 <div class="row"><span>BP · mmHg</span><b id="bp"></b></div>
 <div class="row"><span>SpO₂</span><b id="sat"></b></div></div>
 <div class="bar"><small>PAD MOTION</small>
 <div class="row"><span>Indentation</span><b id="depth"></b></div>
 <div class="row"><span>Interior shift</span><b id="inside"></b></div></div>`;
panel.after(extra);
const transport=document.createElement('div');
transport.innerHTML=`<div class="row bar"><button class="primary" id="play">Play</button>
<input id="seek" type="range" min="0" max="99" value="36" aria-label="Recorded frame" style="flex:1;min-width:40px;accent-color:#60ead6">
<b id="position"></b><select id="speed" aria-label="Replay speed" style="padding:8px;border-radius:6px"><option value="0.25">¼×</option><option value=".5">½×</option><option value="1">1×</option></select></div>
<p>Recorded compression and sliding test · 100 synchronized frames · Drag to orbit, scroll to zoom or scrub the timeline.</p>`;
footer.after(transport);
const caption=document.querySelector('main > p'),title=document.querySelector('h1');
for(let s=0;s<2;s++)$(s?'traceB':'traceA').setAttribute('points',record.map((row,i)=>[250*i/99,70-row[1][s]*280].join(',')).join(' '));
const base=lab.pad.p.map(a=>[a.x,a.y,a.z]);
const player={
 i:36,start:0,
 stop(){this.start=0;$('play').textContent='Play'},
 play(){
  if(this.start){this.stop();return}
  if(this.i===99)this.seek(0);
  this.start=performance.now();this.from=this.i;$('play').textContent='Pause'
 },
 refresh(now){
  if(!this.start)return;
  const frame=Math.min(99,this.from+Math.floor(Math.max(0,now-this.start)*Number($('speed').value)/20));
  if(frame!==this.i)this.seek(frame);
  if(frame===99)this.stop()
 },
 seek(i){
  this.i=i;$('seek').value=i;
  const [tips,f,v,depth,inside,b64]=record[i];
  const delta=new DataView(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)).buffer);
  lab.pad.p.forEach((a,n)=>{
   a.x=base[n][0]+delta.getInt16(n*6,true)/1000;
   a.y=base[n][1]+delta.getInt16(n*6+2,true)/1000;
   a.z=base[n][2]+delta.getInt16(n*6+4,true)/1000;
  });
  lab.tips.forEach((tip,j)=>{[tip.x,tip.y,tip.z]=tips.slice(3*j,3*j+3)});
  lab.pad.indent=depth;lab.pad.interior=inside;
  const values={fa:'A  '+f[0].toFixed(3),fb:'B  '+f[1].toFixed(3),hr:v[0].toFixed(1)+' bpm',
    rr:v[1].toFixed(1)+' /min',bp:v[2].toFixed(1)+' / '+v[3].toFixed(1),sat:(100*v[4]).toFixed(2)+'%',
    depth:depth.toFixed(2)+' mm',inside:inside.toFixed(2)+' mm',position:((i+1)*.02).toFixed(2)+' s'};
  for(const name in values)$(name).textContent=values[name];
  $('marker').setAttribute('d','M'+250*i/99+' 2v72')
 }
};
$('play').onclick=()=>player.play();
$('seek').oninput=()=>{player.stop();player.seek(+$('seek').value)};
$('speed').onchange=()=>{if(player.start){player.stop();player.play()}};
function mode(replay){
 player.stop();reset();home();review=replay?player:null;
 for(const e of [panel,footer,$('reset'),$('pause')])e.style.display=replay?'none':'';
 for(const e of [extra,transport])e.style.display=replay?'':'none';
 switcher.textContent=replay?'Local practice':'FEM replay';
 title.textContent=replay?'Force & deformation':'Depth & transfer lab';
 caption.textContent=replay?'Recorded SOFA mesh and independent Pulse observations. Forces are synthetic and uncalibrated.':'Local spring model · No live SOFA or Pulse connection';
 if(replay){orbit.tilt=.32;orbit.r=185;player.seek(36);if($('cross').hidden)toggleSection()}
}
switcher.onclick=()=>mode(!review);
mode(true);
