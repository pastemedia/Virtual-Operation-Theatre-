'use strict';
const $=id=>document.getElementById(id),T=THREE,view=$('view'),scene=new T.Scene();
const V=(...a)=>new T.Vector3(...a);
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})}
catch(e){$('message').textContent='Enable WebGL in a desktop browser to run this exercise.';throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
view.prepend(renderer.domElement);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
const camera=new T.PerspectiveCamera(43,1,1,900);
scene.background=new T.Color(0x061620);
scene.fog=new T.Fog(0x08222e,255,525);
const mint=0x41eed3,amber=0xffaf44,colors=[mint,amber];
function mat(color,metalness=0,roughness=.55){return new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})}
const metal=mat(0xacbfce,.58,.29),dark=mat(0x203643,.42),rim=mat(0x638799,.5),tray=mat(0x193843),cloth=mat(0x0b5460);
function mesh(g,m,pos,parent=scene){
 const o=new T.Mesh(g,m);o.position.copy(pos);o.castShadow=o.receiveShadow=true;parent.add(o);return o
}
function box(x,y,z,w,h,d,m){return mesh(new T.BoxGeometry(w,h,d),m,V(x,y,z))}
function rod(a,b,r,m,parent=scene){
 const d=b.clone().sub(a);
 const o=mesh(new T.CylinderGeometry(r,r,d.length(),18),m,a.clone().lerp(b,.5),parent);
 o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return o;
}
function ring(x,y,z,r,t,m){const o=mesh(new T.TorusGeometry(r,t,10,48),m,V(x,y,z));o.rotation.x=Math.PI/2;return o}
scene.add(new T.HemisphereLight(0xe3f7ff,0x95b1bb,1.65));
const sun=new T.DirectionalLight(0xfff1df,2.15);sun.position.set(45,145,42);sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-115,right:115,top:115,bottom:-115,near:5,far:360});
sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00035;sun.shadow.normalBias=.22;scene.add(sun);
const lamp=new T.PointLight(0xe5faff,19000,350,2);scene.add(lamp);
// Draped operating table and recessed tray with instrument ports.
box(0,-34,0,570,8,440,cloth);
for(let s of [-1,1]){
 for(let j=0;j<5;j++){
  const fold=rod(V(s*(111+j*20),-32,-195),V(s*(116+j*24),-32,190),6+j%3,cloth);
  fold.scale.z=1.3
 }
 box(0,-25,s*56,180,9,4,rim);
 box(s*88,-25,0,4,9,112,rim);
 for(const z of [-48,48]){
  ring(78*s,-20,z,4,.7,metal);
  rod(V(78*s,-23,z),V(78*s,-20,z),3,dark)
 }
 for(let j=0;j<7;j++)box(s*69,-17,-30+j*10, j===3?6:3,.3,.7,metal);
}
box(0,-26,0,176,7,112,tray);
box(0,-22,0,146,9,92,dark);
box(0,-18,0,136,3,86,rim);
const padG=new T.BufferGeometry(),positions=new T.BufferAttribute(new Float32Array(748*3),3),idx=[];
function surface(start,du,dv,n,m){
 for(let y=0;y<m;y++)for(let x=0;x<n;x++){
  const a=start+y*dv+x*du;idx.push(a,a+dv,a+du,a+du,a+dv,a+du+dv)
 }
}
surface(561,1,17,16,10);surface(0,17,1,10,16);
surface(0,1,187,16,3);surface(170,187,1,3,16);
surface(0,187,17,3,10);surface(16,17,187,10,3);
padG.setIndex(idx);padG.setAttribute('position',positions);
const pad=mesh(padG,mat(0xc87972,0,.61),V());pad.frustumCulled=false;
// Subtle surface reference lines follow the moving nodes.
const lines=[];
for(let j=1;j<10;j++)for(let i=1;i<16;i++){
 const n=561+17*j+i;
 if(j<9)lines.push(n,n+17);if(i<15)lines.push(n,n+1)
}
const grid=new T.BufferGeometry();grid.setIndex(lines);grid.setAttribute('position',positions);
const net=new T.LineSegments(grid,new T.LineBasicMaterial({color:0xffd3bb,transparent:true,opacity:.16}));
net.position.y=.18;net.frustumCulled=false;scene.add(net);
box(0,4.5,0,125,9,6,dark);box(0,9,0,125,1,6,metal);
for(let i=-7;i<=7;i++)box(i*8,9.56,0,3,.15,4,tray);
const tools=[],balls=[],targets=[],guides=[];
for(let i=0;i<2;i++){
 const s=i?1:-1,x=s*36,c=mat(colors[i],.12,.32);c.emissive.setHex(colors[i]);c.emissiveIntensity=.18;
 targets.push(ring(x,.45,21,8,.9,c));
 ring(x,.4,21,6,.32,c);ring(x,.4,-21,7,.36,mat(0x985450));
 const b=new T.Group();scene.add(b);
 mesh(new T.TorusGeometry(3.45,1.55,14,36),c,V(),b).rotation.x=Math.PI/2;
 mesh(new T.CylinderGeometry(2,2,2,20),dark,V(),b);balls.push(b);
 const g=new T.Group();scene.add(g);
 rod(V(0,0,6),V(0,0,160),2.5,metal,g);
 rod(V(0,0,5),V(0,0,10),2.85,dark,g);
 rod(V(0,0,11),V(0,0,16),2.64,c,g);
 rod(V(0,0,17),V(0,0,18),2.64,dark,g);
 const jaws=[-1,1].map(side=>{
  const j=new T.Group();g.add(j);j.position.set(side*1.05,0,6);
  rod(V(),V(0,0,-6),.85,metal,j);
  rod(V(0,0,-6),V(-side*.6,0,-6.6),.82,dark,j);return j
 });
 tools.push({g,jaws});
 guides.push(ring(0,.5,0,3.5,.35,c));
}
let review=null,orbit,lab,paused=false,keys=new Set(),drag;
function home(){orbit={yaw:0,tilt:.58,r:172,x:0,z:0}}
function reset(){lab=new Lab();keys.clear();lab.step([[0,0,0,0],[0,0,0,0]]);pause(false)}
function pause(flag){paused=flag;keys.clear();$('pause').textContent=flag?'Resume':'Pause';$('message').textContent=flag?'Paused':''}
home();reset();
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
$('home').onclick=home;$('reset').onclick=reset;$('pause').onclick=()=>pause(!paused);
view.ondblclick=home;
view.onpointerdown=e=>{drag=[e.clientX,e.clientY];view.setPointerCapture(e.pointerId)};
view.onlostpointercapture=()=>drag=null;
view.onpointermove=e=>{
 if(!drag)return;
 const dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=[e.clientX,e.clientY];
 if(e.shiftKey){
  orbit.x=clamp(orbit.x-dx*.18,-55,55);orbit.z=clamp(orbit.z-dy*.18,-32,32)
 }else{orbit.yaw=clamp(orbit.yaw-dx*.006,-1.35,1.35);orbit.tilt=clamp(orbit.tilt+dy*.005,.04,1.24)}
};
view.addEventListener('wheel',e=>{e.preventDefault();orbit.r=clamp(orbit.r*Math.exp(e.deltaY*.001),75,265)},{passive:false});
onkeydown=e=>{
 if(e.code==="KeyC"&&!e.repeat){toggleSection();return}
 if(review){if(e.code==='Space'){e.preventDefault();if(!e.repeat)review.play()}return}
 if(!/^(Key[WASDEQZUJ]|Arrow(Up|Down|Right|Left)|Enter|Space)$/.test(e.code))return;
 e.preventDefault();if(e.code==='Space'){if(!e.repeat)pause(!paused);return}
 if(!paused)keys.add(e.code)
};
onkeyup=e=>keys.delete(e.code);onblur=()=>review?review.stop():pause(true);
function input(){
 const k=c=>+keys.has(c);
 return [[k('KeyD')-k('KeyA'),k('KeyQ')-k('KeyZ'),k('KeyS')-k('KeyW'),k('KeyE')],
 [k('ArrowRight')-k('ArrowLeft'),k('KeyU')-k('KeyJ'),k('ArrowDown')-k('ArrowUp'),k('Enter')]]
}
function toggleSection(){
 const hide=!$('cross').hidden;
 $('cross').hidden=hide;
 $('slice').setAttribute('aria-pressed',String(!hide));
 $('slice').classList.toggle('on',!hide)
}
$('slice').onclick=toggleSection;
function section(){
 const tip=lab.tips[0],row=Math.round(5+tip.z/8);
 for(let k=0;k<4;k++){
  let path='';
  for(let i=0;i<17;i++){
   const n=lab.pad.p[187*k+17*row+i];
   path+=(i?'L':'M')+(140+2*n.x)+' '+(14-2*n.y)
  }
  $('slice'+k).setAttribute('d',path);
 }
 $('pointer').setAttribute('d','M'+(140+2*tip.x)+' 0v'+Math.max(3,14-2*tip.y))
}
function draw(){
 if(!$('cross').hidden)section();
 const {yaw,tilt,r,x,z}=orbit;
 camera.position.set(x+r*Math.sin(yaw)*Math.sin(tilt),r*Math.cos(tilt),z+r*Math.cos(yaw)*Math.sin(tilt));
 camera.lookAt(x,0,z);lamp.position.copy(camera.position);
 lab.pad.p.forEach((a,i)=>positions.setXYZ(i,a.x,a.y,a.z));positions.needsUpdate=true;padG.computeVertexNormals();
 let count=0;
 for(let i=0;i<2;i++){
  const t=lab.tips[i],b=lab.beads[i],{g,jaws}=tools[i];
  g.position.set(t.x,t.y,t.z);g.lookAt((i?1:-1)*100,60,review?0:58);
  jaws.forEach((jaw,j)=>jaw.rotation.y=(j?-1:1)*(t.grip?.04:.38));
  balls[i].position.set(b.x,b.y,b.z);
  guides[i].position.set(t.x,lab.pad.at(t.x,t.z)+.6,t.z);
  targets[i].position.y=lab.pad.at(i?36:-36,21)+.7;
  if(b.placed)count++;
  $(i?'b':'a').textContent=t.y.toFixed(1);
  $(i?'gb':'ga').textContent=b.held?'Held':b.placed?'Placed':Math.hypot(t.x-b.x,t.y-b.y,t.z-b.z)<=5?'Ready':t.grip?'Closed':'Open';
 }
 $('goal').textContent=count===2?'Transfer complete':count+' of 2 placed';
 $('ind').textContent=lab.pad.indent.toFixed(2)+' mm';$('inner').textContent=lab.pad.interior.toFixed(2)+' mm';
 $('note').textContent=lab.blocked?'Blocked · lift or separate tips':lab.pad.indent>.3?'Pad contact':'Drag to steer the scope';
 $('cam').textContent=Math.round(yaw*57.296)+'°  /  '+Math.round(tilt*57.296)+'°  /  '+(172/r).toFixed(1)+'×';
 if(review)$('note').textContent='Recorded FEM  ·  '+((review.i+1)*.02).toFixed(2)+' s';
 renderer.render(scene,camera)
}
new ResizeObserver(()=>{camera.aspect=view.clientWidth/view.clientHeight;camera.updateProjectionMatrix();renderer.setSize(view.clientWidth,view.clientHeight,false)}).observe(view);
let last=performance.now(),carry=0;
function loop(now){
 carry+=Math.max(0,Math.min(.08,(now-last)/1000));last=now;
 const cmd=input();
 while(carry>=1/240){if(!review&&!paused)lab.step(cmd);carry-=1/240}
 if(review)review.refresh(now);
 draw();requestAnimationFrame(loop)
}
requestAnimationFrame(loop);
