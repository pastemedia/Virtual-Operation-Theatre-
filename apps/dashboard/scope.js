// Orthographic scope: invert the same camera transform for pointer coordinates.
function installScope(canvas,camera,width,refresh){
 const bar=document.createElement('div');
 bar.className='scopeTools';
 bar.innerHTML='<button type="button" id="out" aria-label="Zoom out">−</button><output id="zoom">1.0×</output><button type="button" id="in" aria-label="Zoom in">+</button><button type="button" id="home">Centre</button><label>Roll <input id="roll" type="range" min="-40" max="40" value="0"></label><label>Wrist <input id="wrist" type="range" min="-55" max="55" value="0"></label><span>Right-drag to pan</span>';
 const style=document.createElement('style');
 style.textContent='.scopeTools{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin:0 0 14px;color:#bad1dd;font-size:13px}.scopeTools button{padding:6px 11px}.scopeTools label{display:flex;align-items:center;gap:4px}.scopeTools input[type=range]{width:94px;accent-color:#61e6cf}.scopeTools output{color:#68ead4;font-weight:bold}.scopeTools span{margin-left:auto}';
 document.head.append(style);
 document.querySelector('section').before(bar);
 const pick=id=>bar.querySelector('#'+id),state={wrist:0,pitch:0};
 function vector(e){
  const r=canvas.getBoundingClientRect();
  const x=((e.clientX-r.left)/r.width-.5)*width/camera.zoom;
  const y=(.5-(e.clientY-r.top)/r.height)*60/camera.zoom/Math.cos(state.pitch);
  const a=camera.rotation.z;
  return [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
 }
 state.point=e=>{
  const [x,y]=vector(e);
  return [x+camera.position.x,y+camera.position.y];
 };
 function apply(){
  camera.position.x=Math.max(-30,Math.min(30,camera.position.x));
  camera.position.y=Math.max(-18,Math.min(18,camera.position.y));
  camera.rotation.z=+pick('roll').value*Math.PI/180;
  state.wrist=+pick('wrist').value*Math.PI/180;
  camera.updateProjectionMatrix();
  pick('zoom').textContent=camera.zoom.toFixed(1)+'×';refresh();
 }
 function zoom(f,e){
  const before=e&&vector(e);
  camera.zoom=Math.max(1,Math.min(2.6,camera.zoom*f));
  if(e){
   const after=vector(e);
   camera.position.x+=before[0]-after[0];camera.position.y+=before[1]-after[1];
  }
  apply();
 }
 pick('in').onclick=()=>zoom(1.2);
 pick('out').onclick=()=>zoom(1/1.2);
 pick('home').onclick=()=>{
  camera.zoom=1;camera.position.set(0,0,100);pick('roll').value=0;apply();
 };
 pick('roll').oninput=pick('wrist').oninput=apply;
 bar.addEventListener('click',e=>e.target.blur());
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001),e)},{passive:false});
 canvas.oncontextmenu=e=>e.preventDefault();
 let pan=null;
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==2)return;
  e.stopImmediatePropagation();pan=state.point(e);canvas.setPointerCapture(e.pointerId);
 },true);
 canvas.addEventListener('pointermove',e=>{
  if(!pan)return;
  e.stopImmediatePropagation();const [x,y]=vector(e);
  camera.position.x=pan[0]-x;camera.position.y=pan[1]-y;apply();
 },true);
 for(const key of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(key,e=>{
  if(pan){e.stopImmediatePropagation();pan=null}
 },true);
 return state;
}

// Reduce raster cost after sustained slow frames. Keep CSS coordinates, the
// simulation time step, the surface solver and saved samples independent.
function adaptiveRender(renderer,canvas){
 let last=0,slow=0,fast=0,scale=1;
 function resize(){
  renderer.setSize(Math.max(1,Math.round(canvas.clientWidth*scale)),
   Math.max(1,Math.round(canvas.clientHeight*scale)),false);
  canvas.dataset.scale=scale;
 }
 function beforeDraw(){
  const now=performance.now(),dt=now-last;last=now;
  slow=dt>65&&dt<2500?slow+1:0;
  fast=dt<22?fast+1:0;
  const next=slow>=3?Math.max(.6,scale-.2):fast>=90?Math.min(1,scale+.2):scale;
  if(Math.abs(next-scale)>.01){scale=Math.round(next*10)/10;slow=fast=0;resize()}
 }
 return {beforeDraw,resize};
}
