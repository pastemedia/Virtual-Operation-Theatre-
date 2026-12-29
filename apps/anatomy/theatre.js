// Room coordinates in metres. Reuse the current exercise image on the scope tower.
function buildTheatre(T,renderer){
 const room=new T.Scene(),camera=new T.PerspectiveCamera(44,1.57,.05,28);
 const white=0xd3e4e6,steel=0x739099,teal=0x167889,dark=0x18333f;
 room.background=new T.Color(0xabc7ce);
 const light=new T.DirectionalLight(0xfff4db,2);
 light.position.set(3,6,4);
 room.add(light,new T.HemisphereLight(0xe3fcff,0x6d93ab,1.9));
 function shape(g,x,y,z,color){
  const material=color.isMaterial?color:new T.MeshStandardMaterial({color,roughness:.55});
  const o=new T.Mesh(g,material);o.position.set(x,y,z);room.add(o);return o;
 }
 const box=(x,y,z,w,h,d,c)=>shape(new T.BoxGeometry(w,h,d),x,y,z,c);
 const disk=(x,y,z,r,h,c)=>shape(new T.CylinderGeometry(r,r,h,36),x,y,z,c);
 const glow=new T.MeshBasicMaterial({color:0xe5ffff});
 function rod(a,b,r,c){
  const start=new T.Vector3(...a),end=new T.Vector3(...b);
  const obj=disk(...start.clone().lerp(end,.5).toArray(),r,start.distanceTo(end),c);
  obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
 }
 // Keep the scope image on the GPU and reuse it for monitor-only updates.
 const feed=new T.WebGLRenderTarget(384,240);
 const texture=feed.texture;
 function panel(x,y,z,w,h,map){
  box(x,y,z,w+.055,h+.06,.085,dark);
  shape(new T.PlaneGeometry(w,h),x,y,z+.045,new T.MeshBasicMaterial({map}));
 }
 const board=document.createElement('canvas'),pen=board.getContext('2d');
 board.width=768;board.height=480;
 const boardMap=new T.CanvasTexture(board);boardMap.colorSpace=T.SRGBColorSpace;
 function status(m,paused){
  pen.fillStyle='#051b2c';pen.fillRect(0,0,768,480);
  pen.fillStyle='#64ead5';pen.font='bold 47px sans-serif';pen.fillText('OMEGA    /    OR 01',40,78);
  pen.fillStyle='white';pen.font='bold 66px sans-serif';pen.fillText(m.team?'Zone '+Math.min(3,1+Math.floor(m.count/3))+' / 3':m.renal?'Kidney':'Liver',40,187);
  pen.font='40px sans-serif';pen.fillText(m.count+' / 9   links released',40,272);
  for(let i=0;i<9;i++){
   pen.fillStyle=i<m.count?'#5de8c7':'#265469';pen.fillRect(40+i*75,312,65,24);
  }
  pen.fillStyle='#ffcb68';pen.font='34px sans-serif';
  const v=m.stats.lastVitals;
  pen.fillText((paused?'PAUSED':m.done?'DONE':'RUN')+'   '+(m.tick/50).toFixed(1)+' s'+
   (v?'     '+m.stats.monitorSource.toUpperCase()+'    '+Math.round(v[1])+' bpm':''),40,420);
  boardMap.needsUpdate=true;
 }
 // Soft contact shadows keep small rolling bases legible against the floor.
 const shade=document.createElement('canvas');shade.width=shade.height=128;
 const brush=shade.getContext('2d'),falloff=brush.createRadialGradient(64,64,0,64,64,64);
 falloff.addColorStop(0,'#061924a6');falloff.addColorStop(.52,'#06192466');falloff.addColorStop(1,'#06192400');
 brush.fillStyle=falloff;brush.fillRect(0,0,128,128);
 const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false});
 // Wall cladding, storage, doors and inset lighting.
 box(0,-.05,0,10,.1,12,0x7299a5);
 for(let i=-5;i<=5;i++){
  box(i,.001,0,.007,.002,12,0x60828d);
  box(0,.001,i,10,.002,.007,0x60828d);
  box(i,1.65,-3.65,.993,3.3,.12,0xaccacc);
 }
 for(const sign of [-1,1]){
  box(4.6*sign,1.65,0,.1,3.3,9,0x87adb6);
  box(2.4*sign,1.18,-3.53,1.65,2.36,.14,steel);
  for(const k of [-1,1]){
   const x=2.4*sign+k*.39;
   box(x,1.15,-3.44,.76,2.27,.06,0xb0cbce);
   box(x,1.63,-3.4,.52,.58,.03,0x214356);
   box(x-k*.28,1.1,-3.35,.033,.38,.066,white);
  }
  box(sign*1.65,3.18,-.45,1,.04,3.4,glow);
 }
 box(0,3.25,0,10,.1,10,white);
 box(0,2.83,-3.54,9,.05,.03,glow);
 panel(0,1.88,-3.47,1.45,.91,boardMap);
 for(let i=-2;i<=2;i++){
  box(i*.45,.46,-3.15,.44,.91,.6,white);
  box(i*.45,.82,-2.84,.24,.03,.03,steel);
 }
 box(0,.94,-3.15,2.3,.06,.65,teal);
 function base(x,z,w,d){
  shape(new T.PlaneGeometry(w*2,d*2.5),x,.005,z,shadow).rotation.x=-Math.PI/2;
  box(x,.16,z,w,.08,d,steel);
  for(const i of [-1,1])for(const j of [-1,1]){
   disk(x+i*w*.4,.08,z+j*d*.4,.076,.05,dark).rotation.z=Math.PI/2;
  }
 }
 // Draped training table with a recessed pad and articulated instruments.
 base(0,0,1.4,.64);
 box(0,.52,0,.54,.73,.44,steel);
 box(0,.86,0,2.38,.12,.91,white);
 box(0,.97,0,2.4,.14,.94,teal);
 for(const s of [-1,1]){
  box(0,.86,s*.47,2.4,.38,.035,teal);
  box(0,.69,s*.49,2.38,.024,.02,0x47b7bd);
  rod([s*.18,1.14,0],[s*.82,1.62,.16],.023,steel);
  rod([s*.78,1.59,.15],[s*.96,1.73,.2],.064,dark);
  rod([s*.84,1.64,.18],[s*.86,1.48,.18],.04,dark);
 }
 box(0,1.055,0,.92,.06,.65,dark);
 box(0,1.095,0,.82,.04,.55,0xc27c6e);
 for(let i=-4;i<=4;i++)disk(.08*i,1.12,0,.02,.012,white);
 // Scope cart, console drawers and touch display.
 base(-1.68,-.83,.78,.66);
 box(-1.68,.77,-.83,.54,1.15,.42,white);
 for(let i=0;i<3;i++){
  box(-1.68,.5+i*.26,-.6,.62,.21,.2,steel);
  box(-1.68,.5+i*.26,-.49,.5,.12,.03,dark);
  box(-1.83,.5+i*.26,-.47,.12,.05,.02,glow);
 }
 disk(-1.68,1.49,-.83,.05,.52,steel);
 panel(-1.68,1.83,-.82,1.14,.72,texture);
 base(1.72,-.93,.83,.54);
 for(const s of [-1,1])disk(1.72+s*.35,.6,-.93,.026,.9,steel);
 for(const y of [.46,1.05])box(1.72,y,-.93,.89,.045,.57,white);
 for(let i=0;i<4;i++){
  disk(1.47+.16*i,1.17,-.95,.052,.19,0x8fcdd0);
  disk(1.47+.16*i,1.28,-.95,.045,.04,teal);
 }
 // Twin standard lamp heads on ceiling booms.
 disk(0,3,0,.12,.45,steel);
 for(const s of [-1,1]){
  const x=s*.78,z=s*.16;
  rod([0,2.9,0],[x,2.9,z],.047,white);
  rod([x,2.9,z],[x,2.54,z],.04,steel);
  const head=new T.Group();room.add(head);head.position.set(x,2.46,z);
  function lens(dx,y,dz,r,h,c){const part=disk(dx,y,dz,r,h,c);head.add(part)}
  lens(0,0,0,.47,.12,white);lens(0,-.065,0,.435,.025,dark);
  for(let j=0;j<10;j++){
   const a=j*Math.PI/5;
   lens(.32*Math.cos(a),-.085,.32*Math.sin(a),.085,.026,glow);
  }
  lens(0,-.09,0,.17,.04,glow);lens(0,-.17,0,.039,.16,teal);
  head.rotation.z=s*-.52;head.rotation.x=-.42;
 }
 return (angle,m,paused,scene,scope,refresh,radius=4.4)=>{
  if(refresh){
   renderer.setRenderTarget(feed);
   try{renderer.render(scene,scope)}
   finally{renderer.setRenderTarget(null)}
  }
  status(m,paused);
  camera.position.set(radius*Math.sin(angle),2.02,radius*Math.cos(angle));
  camera.lookAt(0,1.4,-.35);renderer.render(room,camera);
 };
}
