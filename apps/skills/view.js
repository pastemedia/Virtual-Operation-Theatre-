function start(mode,cells=null){
 const T=THREE,el=id=>document.getElementById(id),canvas=document.querySelector('canvas');
 const fine=mode==="volume"&&!!parent.drillOptions?.fine;
 const organ=mode==='volume'&&!cells&&['renal','hepatic'].includes(parent.drillOptions?.organLab)?parent.drillOptions.organLab:null;
 const volume=mode==='volume',solidStart=new Solid(cells||(organ?organCells(organ,parent.drillOptions?.detail?4:fine):pad(fine))),seam=new Closure(volume?0:parent.drillOptions?.needleLevel);
 let solid=solidStart,paused=false,drag=null,usingGrip=false,probing=false,tick=0,dirty=true,changed=true,selected=0;
 const stats={skill:mode,completed:false,events:[],strokes:[],imported:!!cells,removed:0,pieces:1,
  initial:solid.initial/solid.factor,moved:0,passes:0,loops:0,misses:0,reverse:0,error:0,strokesCount:0};
 Object.assign(stats,{material:'pad',challenge:false,complication:'none',recovered:false,peakLoad:0,peakIndent:0,overTicks:0,physics:[]});
 let grid=new ElasticGrid(solid),material=materials.pad,contact=null,meshState=null;
 let applied=60,stabilized=0,settle=0,previousLoad=0;
 let tension=new TensileGrid(solid),stretching=false;
 if(volume){
  stats.layerMM=1/solid.factor;
  el('depth').step=el('depth').min=stats.layerMM;
  Object.assign(stats,{fractured:0,spread:0,plane:0});
 }
 else stats.balance=50;
 let free=null,running=null,precision=null,spatial=null,mechanics=null;
 const threads=[],edge=new WoundSupport();
 Object.assign(stats,{leftPeakIndex:0,rightPeakIndex:0,handLoads:[]});
 const tree=organ?new BranchFlow(solid,organ):null;
 let mounted="blade";
 const live=!!(tree&&parent.engineUID);
 let preparing=false,rinsing=false,energyPointer=null,recovering=false,suction=false,drainPointer=null,failed=false;
 if(tree){
  el('leftHand').hidden=false;
  Object.assign(stats,{leftMoves:0,dualMoves:0,tearVolume:0,tearSteps:0});
  Object.assign(stats,{manual:!!parent.drillOptions?.manual,exchanges:0,wrongTool:0,collisions:0,contacts3D:[],peakFlowChange:0});
  el('withdraw').hidden=!stats.manual;
  Object.assign(stats,{clipSites:[],bladeStops:0,peakStrain:0,exposedSites:0,vascularClips:0,protectedBranches:0,prepMisses:0,peakLens:0,lensWipes:0});
  el('lens').hidden=el('prepare').hidden=el('wipe').hidden=false;
  for(const [left,top,size] of [[38,31,12],[52,54,8],[29,60,5],[64,25,7],[51,44,4],[42,65,3]]){
   const drop=document.createElement('i');
   drop.style.cssText='left:'+left+'%;top:'+top+'%;width:'+size+'%;aspect-ratio:1.2;opacity:0';
   el('lens').append(drop);
  }
  el('irrigate').hidden=el('drain').hidden=false;
  Object.assign(stats,{irrigant:0,irrigantOut:0,rinseMisses:0,peakSmoke:0,hazeTicks:0,maxTilt:0,lamp:65,gripWrist:0});
  Object.assign(stats,{peakHeat:0,thermalDamage:0,residual:0,drained:0});
  material=materials[organ];el('material').value=stats.material=organ;
  el('sealSite').textContent='Coagulate';
  Object.assign(stats,{organ,peakHR:live?0:72,minBP:live?null:118,interruptions:0,recoveries:0,occluded:0});
 }
 const padFlow=tree||(volume&&!cells&&parent.drillOptions?.perfused?new PerfusedPad(solid):null);
 let pulling=false,sealing=false,warpNeeded=true;
 if(padFlow){
  el('vascular').hidden=false;
  Object.assign(stats,{perfused:true,traction:0,vesselHits:0,vesselSeals:0,padLoss:0,padTrace:[],sealMisses:0,activeBleed:false,depthChanges:0});
 }
 const staged=!volume&&!!parent.drillOptions?.assessment;
 const demands=staged?[1.1,1.45,1.9]:[1.45];
 if(staged)Object.assign(stats,{assessment:true,stages:0,loadHistory:[]});
 const proof=!volume&&!!parent.drillOptions?.proof;
 if(!volume)Object.assign(stats,{proof,depths:seam.depths,manualDepth:false,depthMisses:0,threadHeight:0,checks:0,knotSlips:0,contacts:0});
 if(seam.level){
  Object.assign(stats,{needleLevel:seam.level,rotationMisses:0,rotations:seam.rotations,manualDepth:seam.level===3});
  el('manualDepth').checked=stats.manualDepth;
  el('rotationBox').hidden=false;
  el('rotation').oninput=()=>update();
 }
 if(!volume&&parent.drillOptions?.arc)Object.assign(stats,{arc:true,arcs:0,arcFailures:0,arcPeak:0,paths:[]});
 el('loads').hidden=volume&&!tree;
 el('support').hidden=volume||!!stats.arc||!!seam.level;
 el('mechanicalNeedle').hidden=el('spatialNeedle').hidden=el('precisionNeedle').hidden=el('runningSuture').hidden=el('dynamicClosure').hidden=el('freePlace').hidden=el('support').hidden||proof;
 const tips=[[-32,-15],[29,17]];
 const event=name=>{if(stats.events.length<500)stats.events.push({s:tick/50,name})};
 if(cells){
  event('Inspection mesh fitted');el('info').textContent='Fitted from inspection · '+solid.initial+' voxels. Synthetic mechanics.';
 }
 el('deflection').hidden=!volume;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-48,48,30,-30,1,220);
 camera.position.z=100;
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
 const quality=adaptiveRender(renderer,canvas);
 const scope=installScope(canvas,camera,96,()=>{dirty=true});
 const sun=new T.DirectionalLight(0xffedd8,2.25);
 sun.position.set(-26,38,60);
 scene.add(sun,new T.HemisphereLight(0xffeeee,0x647da2,1.5));
 const light=new T.PointLight(0xffebce,0,85);
 let gripAngle=0,plumeTexture=null,tissueTexture=null,pigment=null;
 if(tree){
  scene.add(light);sun.intensity=1.25;
  const bar=document.querySelector('.scopeTools');
  bar.querySelector('span').remove();
  bar.insertAdjacentHTML('beforeend','<label>Tilt <input id="tilt" type="range" min="-25" max="25" value="0"></label><label>Lamp <input id="lamp" type="range" min="0" max="100" value="65"></label><label>Left wrist <input id="leftJoint" type="range" min="-55" max="55" value="0"></label>');
  function optics(){
   scope.pitch=+el('tilt').value*Math.PI/180;
   stats.maxTilt=Math.max(stats.maxTilt,Math.abs(+el('tilt').value));
   stats.lamp=+el('lamp').value;
   gripAngle=+el('leftJoint').value*Math.PI/180;
   stats.gripWrist=Math.max(stats.gripWrist,Math.abs(+el('leftJoint').value));
   dirty=true;
  }
  for(const id of ['tilt','lamp','leftJoint'])el(id).oninput=optics;
  el('home').addEventListener('click',()=>{el('tilt').value=0;optics()});
  const cloud=document.createElement('canvas');cloud.width=cloud.height=96;
  const ctx=cloud.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48);
  g.addColorStop(0,'#fff');g.addColorStop(.46,'#e1e8ef88');g.addColorStop(1,'#dfe9f400');
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);plumeTexture=new T.CanvasTexture(cloud);
  // A single seeded microrelief texture is reused across cut surface rebuilds.
  const relief=new Uint8Array(128*128);let seed=organ==='renal'?71:113;
  for(let i=0;i<relief.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   relief[i]=96+(seed>>>26)+Math.floor(20*Math.sin(i%128*.24+Math.cos((i>>7)*.3)));
  }
  // Couple branching surface mottling to UVs so features travel with the tissue.
  const pixels=new Uint8Array(256*256*4);
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){
   const k=4*(i+j*256),x=i+.8*Math.sin(j*.28),y=j+4*Math.sin(x*.13);
   const lobe=Math.sin(x*.24+y*.17)*Math.cos(y*.34-x*.06);
   const grain=relief[(i>>1)+(j>>1)*128]/255-.5;
   const vein=Math.exp(-55*Math.sin(.079*y+1.4*Math.sin(.054*x)+.23*lobe)**2);
   const value=bound(218+20*lobe+55*grain+12*Math.sin(.13*y+.05*x),150,242);
   pixels.set([value+10,value-24*vein,value-18*vein,255],k);
  }
  pigment=new T.DataTexture(pixels,256,256);
  pigment.magFilter=pigment.minFilter=T.LinearFilter;pigment.needsUpdate=true;
  tissueTexture=new T.DataTexture(relief,128,128,T.RedFormat);
  tissueTexture.magFilter=tissueTexture.minFilter=T.LinearFilter;tissueTexture.needsUpdate=true;
 }
 const mint=0x63f4da,amber=0xffbd56;
 const field=new T.Group(),tools=new T.Group();
 scene.add(field,tools);
 if(tree){
  // Static chamber folds share a single draw call.
  const wall=new T.PlaneGeometry(190,160,140,120),pos=wall.attributes.position,colors=[];
  for(let j=0;j<pos.count;j++){
   const x=pos.getX(j),y=pos.getY(j),r=Math.hypot(x*.72,y);
   const fold=Math.sin(.49*r+.09*x+1.3*Math.cos(.12*x+.04*y));
   const ridge=Math.cos(.61*x+.31*y+fold);
   pos.setZ(j,-23+Math.min(6,r*.16)+1.45*fold+.32*ridge);
   const tone=(.22+.78*bound((r-13)/11,0,1))*(1+.22*fold+.12*ridge);
   colors.push(.21*tone,.047*tone,.048*tone);
  }
  wall.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  wall.computeVertexNormals();
  const lining=mesh(scene,wall,0xffffff);
  lining.material.vertexColors=true;lining.material.roughness=.73;
 }
 function clear(group){
  for(const o of group.children){o.geometry.dispose();o.material.dispose()}
  group.clear();
 }
 function mesh(group,g,color,flat=false){
  const mat=flat?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.42,side:T.DoubleSide});
  const o=new T.Mesh(g,mat);group.add(o);return o;
 }
 function line(group,pts,r,c,flat=false){
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
  return mesh(group,new T.TubeGeometry(path,Math.max(6,pts.length*2),r,8,false),c,flat);
 }
 function ring(x,y,r,c){
  const mark=mesh(field,new T.RingGeometry(r-.32,r,64),c,true);mark.position.set(x,y,4);
 }
 function ringDepth(x,y,depth){
  const color=Math.abs(depth-seam.depthTarget)<=.5?mint:0xff704e;
  const dial=mesh(tools,new T.RingGeometry(2.8,3.15,48,1,Math.PI/2,2*Math.PI*depth/8),color,true);
  dial.position.set(x,y,6);
 }
 function tool(i,active){
  const [x,y]=tips[i];
  const plane=tree&&(sealing||suction||rinsing||preparing)&&i?2.2:0;
  const frame=instrumentFrame(tips[i],i,i?scope.wrist:gripAngle,scope.pitch,camera.rotation.z,plane);
  const port=frame.port;
  const at=mechanics?(d,o,z)=>{
   const [u,v,w]=mechanics.orient(i,[d,o,z-8]);
   return frame.at(u,v,mechanics.height[i]+w);
  }:spatial?(d,o,z)=>frame.at(d,o,z+spatial.height[i]-8):frame.at;
  line(tools,[at(5,0,8),port],1.18,0x7894a9);
  line(tools,[at(5,0,8),at(6.7,0,8)],1.26,i?amber:mint,true);
  if(tree){
   const pivot=mesh(tools,new T.SphereGeometry(1.32,12,8),0x52677c);
   pivot.position.set(...at(5,0,8));
  }
  if(i&&volume&&probing){
   line(tools,[at(5,0,8),at(0,0,7)],.62,0xdbe5ef);
   const tip=mesh(tools,new T.SphereGeometry(1.6,24,16),mint);
   tip.position.set(x,y,7-grid.current);tip.scale.z=.8;
  }else if(i&&(suction||rinsing)){
   line(tools,[at(5,0,8),at(0,0,6)],.9,0x86bdce);
   const inlet=mesh(tools,new T.RingGeometry(.62,1.04,24),mint,true);
   inlet.position.set(...at(0,0,7));inlet.material.color.setHex(rinsing?0x76ceff:mint);
  }else if(i&&preparing){
   for(const side of [-1,1])line(tools,[at(5,0,8),at(2,side,7),at(0,side,5)],.33,0xd5ecff);
  }else if(i&&sealing){
   const opening=tree?1.25-.97*tree.hold/30:.65;
   for(const sign of [-1,1])line(tools,[at(5,0,8),at(2,sign*opening,8),at(0,sign*opening,7)],.4,mint);
  }else if(i&&volume){
   line(tools,[at(5,0,8),at(2,0,8),at(0,0,7)],.46,0xf2f6ff);
   line(tools,[at(4,.55,8),at(1,.32,8),at(0,0,7)],.24,0xc9dbe6);
  }else{
   for(const s of [-1,1])line(tools,[at(5,0,8),at(2,s*(active?.5:1.05),8),at(0,s*(active?.18:.9),8)],.32,0xdce8f1);
   if(precision&&(precision.owner===i||precision.dropped?.hand===i)){
    const jaw=precision.dropped?.jaw||tips[i];
    const depth=seam.path?seam.path.depth*Math.sin(seam.path.angle):0;
    const curve=spatial?spatial.curve(jaw,depth):Array.from({length:41},(_,j)=>{
     const f=j*2.5;
     const z=precision.dropped?3:8-(6+depth)*Math.max(0,1-f/precision.grip);
     return [...precision.point(jaw,f),z];
    });
    line(tools,curve,.26,spatial?.touching?0xff5049:precision.dropped?amber:0xf6f9ff,true);
    const tip=mesh(tools,new T.SphereGeometry(.42,10,8),mint,true);
    tip.position.set(...curve[0]);
    if(!precision.dropped&&['catch','carry'].includes(precision.phase)){
     const mark=mesh(tools,new T.RingGeometry(.72,1,32),mint,true);
     mark.position.set(...precision.point(jaw,precision.receiverGrip),9);
    }
   }else if(running&&running.owner===i){
    const angle=seam.path?.angle??(running.phase==='catch'?Math.PI:0);
    const depth=seam.path?.depth??0;
    const needle=Array.from({length:19},(_,j)=>{
     const a=angle-j*Math.PI/24;
     return [x+6*(Math.sin(a)-Math.sin(angle)),y+6*(Math.cos(a)-Math.cos(angle)),
      7-(5*(1-j/18)+depth*Math.sin(angle))*(1-j/18)];
    });
    line(tools,needle,.24,0xe9f6ff,true);
    const point=mesh(tools,new T.SphereGeometry(.38,10,8),mint,true);
    point.position.set(...needle[0]);
   }else if(!running&&i&&!seam.done&&seam.target){
    const depth=free?(free.stroke?.z||0):+el('needle').value;
    const roll=seam.path?seam.path.angle-Math.PI/2:+el('rotation').value*Math.PI/180;
    const curve=Array.from({length:13},(_,j)=>{
     const t=j*Math.PI/12,r=2*(1-Math.cos(t));
     return [x+r*Math.sin(roll),y+r*Math.cos(roll),8-(6+depth)*j/12+1.5*Math.sin(t)];
    });
    line(tools,curve,.25,0xffffff,true);
    const [tx,ty]=bitePoint();
    if(!free)ringDepth(tx,ty,depth);
    else if(free.stroke){
     const progress=mesh(tools,new T.RingGeometry(1.5,1.85,36,1,0,2*Math.PI*depth/free.stroke.depth),free.stroke.ready?mint:amber,true);
     progress.position.set(x,y,5);
    }
   }
  }
 }
 // Build only boundary faces. The orthographic top plane is also the pointer plane.
 const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 let shift=[0,0],plan=null;
 if(volume)Object.assign(stats,{balanced:!!parent.drillOptions?.balanced,retries:0,builds:0,warps:0,buildMS:0});
 function renderSolid(){
  const started=performance.now(),weights=[];
  const height=stats.imported?solid.layers:(tree?12:10)*solid.factor;
  const pos=[],rgb=[],shading=[],nodes=[];
  // Smooth the OBJ surface normals while preserving the cut faces and voxel occupancy.
  const cache=solid.skinNormals??=new Map();
  function normalAt(x,y,z){
   const key=(z*H+y)*W+x;
   if(cache.has(key))return cache.get(key);
   const vector=new T.Vector3();
   for(let k=-2*solid.factor;k<2*solid.factor;k++)for(let j=-2;j<=1;j++)for(let i=-2;i<=1;i++){
    if(solid.original[index(x+i,y+j,z+k)]){
     vector.x-=i+.5;vector.y-=j+.5;vector.z-=(k+.5)/solid.factor;
    }
   }
   vector.normalize();cache.set(key,vector);return vector;
  }
  const colors=[0x9f464c,material.color,0xfac181,0xbc5b56,0xe3937d].map(c=>new T.Color(c));
  for(let i=0;i<solid.cells.length;i++){
   if(!solid.cells[i])continue;
   const x=i%W,y=Math.floor(i/W)%H,z=Math.floor(i/N),moving=selected&&solid.labels[i]===selected;
   for(let d=0;d<6;d++){
    const [a,b,c]=normals[d],q=index(x+a,y+b,z+c);
    if(solid.cells[q])continue;
    const axis=d>>1,u=(axis+1)%3,v=(axis+2)%3;
    const skin=(stats.imported||tree)&&!solid.original[q];
    const color=colors[moving?4:solid.original[q]?3:skin?1:z<3*solid.factor?0:z<4*solid.factor?2:1];
    const contour=tree&&skin?1.08-.22*((x-W/2)/28)**2-.23*((y-H/2)/17)**2:1;
    const grain=tree&&skin?1+.037*Math.sin(x*73+y*91+z*37)+.024*Math.cos(x*5-y*12):1;
    const shade=grain*contour*(.95+.045*Math.cos(x*.36+y*.86))*(skin||d===4?1:.76);
    for(const k of (d%2?[0,2,1,1,2,3]:[0,1,2,1,3,2])){
     const p=[x-W/2,y-H/2,z-height];
     p[axis]+=d%2?0:1;p[u]+=k%2;p[v]+=k>>1;
     if(skin){
      const n=normalAt(p[0]+W/2,p[1]+H/2,p[2]+height);
      shading.push(n.x,n.y,n.z);
     }else shading.push(a,b,c);
     nodes.push(index(Math.round(p[0]+W/2),Math.round(p[1]+H/2),Math.round(p[2]+height)));
     if(tree){
      // Offset only exterior corners. Keep shared nodes coincident across faces.
      const x0=p[0]+W/2,y0=p[1]+H/2;
      const a=solid.top[x0-1+(y0-1)*W]>=0,b=solid.top[x0+(y0-1)*W]>=0;
      const f=solid.top[x0-1+y0*W]>=0,g=solid.top[x0+y0*W]>=0;
      const adjacent=Number(a)+Number(b)+Number(f)+Number(g);
      if(adjacent===1||adjacent===3){
       const sign=adjacent===1?.26:-.26;
       p[0]+=sign*(b+g-a-f);p[1]+=sign*(f+g-a-b);
      }
     }
     p[2]/=solid.factor;
     if(tree&&p[2]===0)p[2]=.7*Math.max(0,1-(p[0]/28)**2-(p[1]/16)**2);
     pos.push(p[0],p[1]+Math.min(0,p[2])*.36,p[2]);
     weights.push(moving?(plan?.forward??1):plan&&solid.labels[i]===plan.other?plan.back:0);
     // Exposed cut faces reveal lighter capsule and alternating deeper bands.
     const depth=tree&&!skin?(solid.top[x+y*W]-z)/solid.factor:0;
     const band=depth>0?(depth<1?1.42:.9+.18*Math.cos(depth*2.2)):1;
     rgb.push(color.r*shade*band,color.g*shade*band,color.b*shade*band);
    }
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(shading,3));
  meshState={geo,nodes,weights:new Float32Array(weights),base:new Float32Array(pos),cache:new Float32Array(grid.u.length+N),lateral:new Float32Array(grid.u.length+N)};
  const block=mesh(field,geo,0xffffff);block.material.vertexColors=true;
  if(tree){
   const uv=new Float32Array(nodes.length*2);
   for(let k=0;k<nodes.length;k++){uv[2*k]=.5+pos[3*k]/72;uv[2*k+1]=.5+pos[3*k+1]/44}
   geo.setAttribute('uv',new T.BufferAttribute(uv,2));
   block.material.map=pigment;block.material.bumpMap=tissueTexture;block.material.bumpScale=.08;
   block.material.roughness=organ==='renal'?.3:.42;
  }
  if(!probing&&!usingGrip&&!stats.completed){
   const extent=Math.min(33/Math.abs(tension.ny),21/Math.abs(tension.nx));
   const point=d=>[-d*tension.ny,d*tension.nx,2];
   for(let d=-extent;d<extent;d+=3)line(field,[point(d),point(d+1.5)],.14,amber,true);
  }
  canvas.dataset.builds=++stats.builds;
  stats.buildMS+=performance.now()-started;
 }
 function warp(){
  if(!meshState)return;
  const {geo,nodes,base,weights}=meshState;
  canvas.dataset.warps=++stats.warps;
  const pos=geo.attributes.position.array;
  const u=grid.u,cells=solid.cells;
  const {cache,lateral}=meshState;
  cache.fill(NaN);
  for(let k=0;k<nodes.length;k++){
   const n=nodes[k];
   if(Number.isNaN(cache[n])){
    let sum=0,total=0,offset=0;
    for(let j=0;j<8;j++){
     const i=n-(j&1)-((j>>1)&1)*W-(j>>2)*N;
     if(cells[i]){sum+=u[i];offset+=tension.x[i];total++}
    }
    cache[n]=sum/(total||1);lateral[n]=offset/(total||1);
   }
   const w=padFlow?.anchor?padFlow.weight(base[k*3],base[k*3+1]-.36*base[k*3+2]):0;
   pos[k*3]=base[k*3]+(w?w*padFlow.pull[0]:0)+weights[k]*shift[0]+tension.nx*lateral[n];
   pos[k*3+1]=base[k*3+1]+(w?w*padFlow.pull[1]:0)+weights[k]*shift[1]+tension.ny*lateral[n]+.36*cache[n];
   pos[k*3+2]=base[k*3+2]+cache[n];
  }
  geo.attributes.position.needsUpdate=true;
  if(!stats.imported&&!tree)geo.computeVertexNormals();
 }
 function bitePoint(){
  const [x,y]=seam.target;
  return [x,y>0?y-edge.shift:y];
 }
 function closure(){
  const sutures=Math.floor(seam.pass/2);
  for(const sign of [-1,1]){
   const g=new T.PlaneGeometry(60,15,90,20),p=g.attributes.position;
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),t=(p.getY(i)+7.5)/15;
    const gap=edge.gap(x,sign,threads)+(stats.dynamic?free.notch(x,sign):0);
    p.setXYZ(i,x,sign*(gap*(1-t)+18*t),1.25*Math.sin(t*Math.PI)+.22*Math.cos(x*.4));
   }
   g.computeVertexNormals();mesh(field,g,sign>0?material.color:0xc66c64);
   line(field,[[-30,18*sign,-.5],[0,18*sign,-.5],[30,18*sign,-.5]],1,0x94434a);
  }
  for(let i=0;i<4;i++){
   const x=free?0:-18+i*12;
   if(i<sutures){
    const thread=threads[i];
    if(thread.torn)continue;
    if(proof){
     const guide=mesh(field,new T.CylinderGeometry(.96,.96,1.6,20),0x738997);
     guide.rotation.x=Math.PI/2;guide.position.set(x,0,2.6);
    }
    line(field,thread.p.map(([dx,y,z])=>[x+dx,y,2+z]),.29,thread.load>2.3?0xffcf52:0x123d57);
    for(const end of [0,10]){
     const [dx,y,z]=thread.p[end];
     const stitch=mesh(field,new T.SphereGeometry(.54,10,8),0x172c3b);
     stitch.position.set(x+dx,y,2+z);
     if(thread.damage>0){
      const bruise=mesh(field,new T.CircleGeometry(.6+1.8*thread.damage,24),0x891930);
      bruise.position.set(x+dx,y,1.8);bruise.scale.y=.7;
     }
    }
   }else if(!free&&!precision)for(const sign of [1,-1])ring(x,sign*6-(sign>0&&i===sutures?edge.shift:0),1.2,0xffe3c9);
  }
  if(running){
   for(let i=1;i<threads.length;i++){
    const [ax,ay,az]=threads[i-1].p[10],[bx,by,bz]=threads[i].p[0];
    const x=-18+i*12,link=running.links[i-1];
    const lift=link?Math.sqrt(Math.max(0,link.rest**2-link.span**2))/2:0;
    line(field,[[x-12+ax,ay,2+az],[x-6+(ax+bx)/2,(ay+by)/2,2+lift+(az+bz)/2],
     [x+bx,by,2+bz]],.27,link?.load>.75?amber:0x0f5266);
   }
   if(precision?.dropped){ring(...precision.dropped.jaw,1.3,amber);return}
   if(running.phase==='park'||running.phase==='tie'){
    const tray=mesh(field,new T.BoxGeometry(9,9,.45),0x284c5b);
    tray.position.set(24,-12,2.5);
    if(running.phase==='tie'){
     const parked=Array.from({length:19},(_,j)=>[24+3*Math.sin(j*Math.PI/18),-12+3*Math.cos(j*Math.PI/18),3]);
     line(field,parked,.22,0xe9f6ff,true);
    }
   }
   if(running.phase==='tie'&&seam.loops){
    const [x,y,z]=threads.at(-1).p[10];
    line(field,[[18+x,y,2+z],[11,-3,4],[0,0,5]],.26,mint);
   }
   if(running.phase!=='drive'&&running.phase!=='tie'){
    ring(...(precision?precision.jawGoal():running.goal),1.6,running.phase==='carry'?amber:mint);
    return;
   }
  }
  if(stats.dynamic)for(const tear of free.tears){
   for(const [x,y] of tear.sites){
    const sign=Math.sign(y),lip=edge.gap(x,sign,threads);
    line(field,[[-2+x,sign*lip,1],[x,sign*(lip+free.notch(x,sign)),1],[x+2,sign*lip,1]],.3,0x8c2336);
   }
  }
  if(free)for(const removed of free.repairs){
   for(const [x,y] of removed.bites)ring(x,y,2,0xb32c48);
  }

  if(free?.needsRepair)return;
  if(free&&seam.target){
   const sign=seam.pass%2?-1:1;
   const zone=mesh(field,new T.PlaneGeometry(52,4.5),mint,true);
   zone.position.set(0,6.75*sign,1.9);zone.material.transparent=true;zone.material.opacity=.18;
   for(let x=-24;x<=24;x+=6)line(field,[[x,9*sign,2],[x,(x%12?9.65:10.2)*sign,2]],.08,mint,true);
   if(seam.pass%2){
    const [x,y]=free.bites.at(-1);
    ring(x,y,.9,mint);
    const dest=free.snag?.end||tips[1];
    line(field,[[x,y,2.2],[(x+dest[0])/2,(y+dest[1])/2,4],[dest[0],dest[1],2.2]],.21,free.snag?amber:mint,true);
    if(free.snag)ring(...free.snag.point,1.7,amber);
   }
  }else if(seam.target){
   if(stats.arc){
    const x=seam.target[0],a=seam.path;
    const arc=Array.from({length:41},(_,i)=>[x+6*Math.sin(i*Math.PI/40),6*Math.cos(i*Math.PI/40),4]);
    line(field,arc,.15,0xace3ed,true);
    ring(x,6,1.5,amber);ring(x,-6,1.5,mint);
    if(precision){
     const [dx,dy]=precision.offset();
     line(field,arc.map(([u,v])=>[u+dx,v+dy,4]),.09,amber,true);
     ring(x+dx,6+dy,1.05,amber);
    }
    if(a?.points.length>1)line(field,a.points.map(([u,v,z])=>[u,v,6+z*.15]),.35,a.failed?0xff5544:mint,true);
   }else ring(...bitePoint(),seam.radius,amber);
   if(seam.level){
    const [x,y]=seam.target,a=seam.bearing*Math.PI/180;
    line(field,[[x,y,4],[x+4*Math.sin(a),y+4*Math.cos(a),4]],.15,mint,true);
   }
   if(seam.pass%2)line(field,[[seam.target[0],6-edge.shift,2],[tips[1][0]-3,10,5],[...tips[1],7]],.22,mint,true);
  }else{
   const knot=knotGeometry(stats.takeup,seam.turns,stats.balance);
   if(stats.dynamic&&!seam.done&&seam.angle>.03){
    // Feed the working tail through the measured turn before cinching.
    const path=knotGeometry(stats.takeup,[...seam.turns,seam.angle],stats.balance).paths.at(-1);
    const n=Math.min(49,2+Math.floor(seam.angle*48/(2*Math.PI)));
    const active=path.slice(0,n);
    active.push([tips[1][0],tips[1][1],6]);
    line(field,active,.28,seam.loops?amber:mint);
   }
   if(stats.dynamic&&seam.loops){
    const ends=threads.at(-1).p;
    for(const h of [0,10]){
     const [x,y,z]=ends[h],side=h?-1:1;
     line(field,[[x,y,z+2],[x*.5,side*3,4],knot.paths[0][0]],.24,side>0?mint:amber);
    }
   }
   knot.paths.forEach((pts,j)=>line(field,pts,.38,j?amber:mint));
   if((proof&&seam.done)||(stats.dynamic&&seam.loops)){
    for(const sign of [-1,1]){
     const end=sign*(7+(sign<0?stats.balance:100-stats.balance)*.09);
     line(field,[[-2*knot.bias,0,5],[end*.6,sign,5],[end,sign*2,5]],.25,sign<0?mint:amber);
    }
   }
   if(!seam.done){
    ring(0,0,10,0xeee1bb);ring(10,0,1.8,amber);
    if(seam.tension)ring(19,0,3,mint);
    const arc=seam.direction*seam.angle;
    if(Math.abs(arc)>.03){
     const pts=Array.from({length:45},(_,k)=>[10*Math.cos(arc*k/44),10*Math.sin(arc*k/44),5]);
     line(field,pts,.46,mint,true);
    }
    const s=seam.direction;
    if(!seam.tension)line(field,[[2*s,8,6],[0,10,6],[2*s,12,6]],.35,amber,true);
   }
  }
 }
 // Persistent markers allow the leak display to animate without rebuilding the solid.
 const markers=padFlow?padFlow.channels.map(c=>{
  const path=tree?[c.a,c.b].map(([x,y])=>[x,y,1]):[[-24,c.y,1],[0,c.y,1],[24,c.y,1]];
  const trail=line(scene,path,tree?.10+.17*c.rate:.18,tree?0x9b1931:0x9b213a,!tree);
  if(tree)trail.material.roughness=.27;
  const pool=mesh(scene,new T.CircleGeometry(1,36),0xb00e31,true);
  pool.material.transparent=true;pool.material.opacity=.82;
  const rim=mesh(scene,new T.RingGeometry(2.2,2.5,40),amber,true);
  const scar=tree?mesh(scene,new T.CircleGeometry(1,24),0xa55032,true):null;
  // Reuse droplets and a ripple per source. Only BranchFlow owns fluid volume.
  const pulse=tree?mesh(scene,new T.RingGeometry(.84,1,32),0xff8e82,true):null;
  if(pulse){pulse.material.transparent=true;pulse.material.depthWrite=false}
  const drops=tree?Array.from({length:4},()=>mesh(scene,new T.SphereGeometry(1,10,6),0xce1934)):[];
  const wisps=tree?Array.from({length:4},(_,j)=>{
   const sprite=new T.Sprite(new T.SpriteMaterial({map:plumeTexture,transparent:true,depthWrite:false}));
   scene.add(sprite);sprite.visible=false;return sprite;
  }):[];
  let lastPull=null;
  return ()=>{
   trail.visible=!usingGrip&&!c.sealed;
   if(trail.visible&&lastPull!==padFlow.pull){
    lastPull=padFlow.pull;
    const p=trail.geometry.attributes.position;
    trail.userData.base??=p.array.slice();
    const base=trail.userData.base;
    for(let k=0;k<p.count;k++){
     const x=base[3*k],w=padFlow.weight(x,base[3*k+1]);
     p.setXY(k,x+w*padFlow.pull[0],base[3*k+1]+w*padFlow.pull[1]);
    }
    p.needsUpdate=true;
    if(tree)trail.geometry.computeVertexNormals();
   }
   for(let j=0;j<wisps.length;j++){
    const sprite=wisps[j];
    sprite.visible=!!c.site&&c.smoke>.005&&!usingGrip;
    if(!sprite.visible)continue;
    const [x,y]=tree.world(c.site),phase=(tick/68+j*.25)%1;
    sprite.position.set(x+phase*4+Math.sin(phase*7+j),y+phase*5,3+phase*6);
    sprite.scale.setScalar(6+phase*10);sprite.material.opacity=c.smoke*(1-phase)*.8;
   }
   if(tree){
    const active=!!c.site&&!c.sealed&&!usingGrip&&c.currentFlow>0;
    pulse.visible=active;
    for(const drop of drops)drop.visible=active;
    if(active){
     const [x,y]=tree.world(c.site),strength=Math.min(1.5,c.currentFlow);
     const phase=(c.age%24)/24;
     pulse.position.set(x,y,2.09);
     pulse.scale.setScalar(.3+phase*(1.6+strength));
     pulse.material.opacity=.85*(1-phase);
     const theta=Math.atan2(c.b[1]-c.a[1],c.b[0]-c.a[0]);
     drops.forEach((drop,i)=>{
      const u=((c.age+i*6)%24)/24;
      const d=u*(1.25+strength),angle=theta+.22*Math.sin(i*4);
      drop.position.set(x+d*Math.cos(angle),y+d*Math.sin(angle),2.15+5*strength*u*(1-u));
      drop.scale.setScalar((.1+.2*strength)*(1-.55*u));
     });
    }
   }
   if(tree)rim.material.color.setHex(tree.contact===c?mint:amber);
   if(scar){
    scar.visible=!!c.site&&!usingGrip&&(c.heat>.05||c.damage>0);
    if(scar.visible){
     scar.position.set(...padFlow.world(c.site),1.5);
     scar.scale.setScalar(1.4+Math.min(2,c.damage+c.heat));
     scar.material.color.setHex(c.heat>.75?0xff923b:c.damage>.35?0x432220:0xebbc92);
    }
   }
   pool.visible=!!c.site&&(tree?c.pool>0:!c.sealed);
   rim.visible=!!c.site&&(!c.sealed||pool.visible);
   if(rim.visible){
    if(tree&&c.sealed)rim.material.color.setHex(0x83dfff);
    pool.position.set(...padFlow.world(c.site),2);
    rim.position.copy(pool.position);rim.position.z=2.2;
    if(tree)pool.material.color.setHex(0xb00e31).lerp(new T.Color(0x65cafa),c.rinse/(c.pool+c.rinse||1));
    pool.scale.setScalar(Math.min(5,(tree?.35:1)+Math.sqrt(tree?c.pool+c.rinse:c.loss)*2));
   }
  };
 }):[];
 const clipMarkers=tree?tree.targets.map(t=>{
  const ring=mesh(scene,new T.RingGeometry(1.28,1.58,32),amber,true);
  const clip=mesh(scene,new T.BoxGeometry(.86,3.1,.66),0xc5e6ff);
  return ()=>{
   clip.rotation.z=tree.clipAngle(t);
   ring.visible=preparing&&!t.clipped;clip.visible=t.clipped&&!usingGrip&&!stats.completed;
   ring.material.color.setHex(t.exposed?mint:amber);
   ring.position.set(...tree.world(t.point),2.2);clip.position.copy(ring.position);
  };
 }):[];
 function redraw(){
  for(const show of clipMarkers)show();
  if(changed){warpNeeded=true;clear(field);if(volume)renderSolid();else closure();changed=false}
  if(volume){
   if(!padFlow||warpNeeded){warp();warpNeeded=false}
   el('profile').textContent=stats.builds+' builds · '+stats.warps+' warps · '+(stats.buildMS/stats.builds).toFixed(1)+' ms/build';
  }
  for(const show of markers)show();
  const toolKey=padFlow?[...tips[0],...tips[1],scope.wrist,gripAngle,scope.pitch,camera.rotation.z,tree?.hold,mounted,preparing,rinsing,!!drag,usingGrip,probing,pulling,sealing,suction,!!padFlow.anchor,grid.current].join('/'):null;
  if(!padFlow||toolKey!==tools.userData.key){
   clear(tools);tool(0,running?.owner===0||edge.held||!!padFlow?.anchor||usingGrip&&!!drag);if(mounted)tool(1,running?.owner===1||!pulling&&!!drag);
   if(running?.phase==='drive'&&running.count&&!precision?.dropped){
    const [x,y,z]=threads.at(-1).p[10],start=[-18+12*(running.count-1)+x,y,2+z];
    const [u,v]=seam.path?running.goal:tips[1];
    line(tools,[start,[(start[0]+u)/2,(y+v)/2,4],[u,v,seam.path?2:7]],.24,mint);
   }
   if(running?.owner===0){
    const [x,y,z]=threads.at(-1).p[10],start=[-18+12*(running.count-1)+x,y,2+z];
    const [u,v]=tips[0];
    line(tools,[start,[(start[0]+u)/2,(y+v)/2,4],[u,v,7]],.22,mint);
   }
   tools.userData.key=toolKey;
  }
  quality.beforeDraw();
  if(tree||stats.dynamic){
   // Orbit about the working plane without changing pan or the saved zoom.
   const roll=camera.rotation.z,center=camera.position.clone();
   light.position.set(center.x,center.y,32/camera.zoom);
   light.intensity=stats.lamp*15/(camera.zoom*camera.zoom);
   camera.position.z=0;camera.rotation.set(scope.pitch,0,roll,'ZXY');camera.translateZ(100);
   renderer.render(scene,camera);
   camera.position.copy(center);camera.rotation.set(0,0,roll,'ZXY');
  }else renderer.render(scene,camera);
  dirty=false;
 }
 const locked=()=>stats.complication==='snag'&&!stats.recovered;
 el('profile').hidden=!volume;
 el('thread').hidden=volume;
 el('reading').textContent=volume?'Deflection · peak':'Tension index';
 el('material').onchange=()=>{
  material=materials[el('material').value];stats.material=el('material').value;
  changed=true;update();
 };
 el('manualDepth').onchange=()=>{
  stats.manualDepth=el('manualDepth').checked;update();
 };
 el('needle').oninput=()=>update();
 el('drill').onchange=()=>{stats.challenge=el('drill').checked;update()};
 el('takeup').oninput=()=>{
  el('shorten').textContent=el('takeup').value+'%';
  stats.takeup=+el('takeup').value;settle=65;
  if(free)update();
 };
 el('takeup').onchange=()=>event('Take-up '+el('takeup').value+'%');
 el('takeup').oninput();
 function handFeedback(sample=false){
  if(volume&&!tree)return;
  let left=tree?Math.hypot(...tree.pull)/6:edge.load;
  if(running?.owner===0){
   const [x,y,z]=threads.at(-1).p[10];
   const anchor=[x-18+12*(running.count-1),y,2+z];
   left=RunningSuture.span(anchor,[...tips[0],7],applied).load/2.3;
  }
  const right=tree?Math.max(grid.current/4,tree.hold/30):Math.max(mechanics?.press?.force||0,free?.stroke?.peak||0,previousLoad/2.3);
  const pct=n=>Math.round(n*100);
  stats.leftPeakIndex=Math.max(stats.leftPeakIndex,left);
  stats.rightPeakIndex=Math.max(stats.rightPeakIndex,right);
  if(stats.supported){
   stats.meanGapMM=edge.meanGap(threads);
   el('edgeGap').textContent='Mean gap '+stats.meanGapMM.toFixed(2)+' mm · Hold '+edge.shift.toFixed(1)+' mm';
  }
  for(const [side,value] of [['left',left],['right',right]]){
   el(side+'Load').value=Math.min(value,1);
   el(side+'Pct').textContent=pct(value)+'%';
   el(side+'Pct').style.color=value>=.85?'#ffb26b':'#80ebd2';
  }
  if(sample&&stats.handLoads.length<600)stats.handLoads.push([tick/50,pct(left),pct(right)]);
 }
 function feedback(){
  handFeedback();
  if(volume)el('nowMM').textContent=grid.current.toFixed(2)+' mm';
  const val=volume?stats.peakIndent:previousLoad;
  el('value').textContent=val.toFixed(2)+(volume?' mm':'');
  el('gauge').max=volume?4:Math.max(5,Math.ceil(stats.peakLoad));
  el('gauge').high=volume?3:2.3;
  el('gauge').value=val;
  el('alert').textContent=locked()?'Snag · Set take-up to 25–40% and wait for tension to fall.':
    stats.complication==='bridge'&&!stats.recovered?'Retained bridge · Make a second full-depth pass through the middle.':
    stats.recovered?'Recovery recorded':!volume&&val>2.3?'High model tension · Reduce take-up':'';
 }
 el('plane').onchange=()=>{
  stats.plane=+el('plane').value;tension=new TensileGrid(solid,stats.plane);
  changed=true;event('Guide '+stats.plane);update();
 };
 el('tensile').hidden=!volume||!!padFlow;
 el('stress').onpointerdown=e=>{
  if(el('stress').disabled||drag)return;
  e.target.setPointerCapture(e.pointerId);stretching=true;event('Stretch '+el('force').value+'%');
 };
 el('stress').onlostpointercapture=el('stress').onpointerup=el('stress').onpointercancel=()=>{stretching=false};
 el('force').oninput=()=>update();
 el('balance').oninput=()=>{
  stats.balance=+el('balance').value;changed=true;update();
 };
 el('balance').onchange=()=>event('Left tail '+stats.balance+'%');
 function physics(){
  if(mechanics?.fall){
   if(mechanics.advanceFall())event('Needle settled');
   changed=true;update();
  }
  if(mechanics?.press&&!mechanics.press.pierced&&!drag?.early){
   if(mechanics.advancePress())event('Pad punctured');
   stats.peakResistance=Math.max(stats.peakResistance,mechanics.press.peak);
   changed=true;update();
  }
  if(free?.stroke&&!free.stroke.ready){
   free.advance(material);stats.penetrationPeak=free.peak;
   update();
  }
  if(volume){
   if(tree&&!drag&&!recovering&&tree.tearStep(material)){
    if(!stats.tearSteps)event('Tissue tear');
    stats.tearSteps++;stats.tearVolume=tree.torn/solid.factor;
    stats.pieces=solid.pieces.length;changed=true;syncDamage();
    if(tree.bleeding||solid.major.length>1){
     releasePull();usingGrip=!tree.bleeding&&solid.major.length>1;
    }
    el('info').textContent='Tear · '+stats.tearVolume.toFixed(2)+' mm³ removed';
    samplePad();update();
   }
   if(tree&&(tree.bleeding||recovering)){
    const prior=tree.pool;
    const closed=tree.step(tick);
    if(tree.smoke>.2)stats.hazeTicks++;
    Object.assign(stats,{peakLens:tree.peakLens,peakSmoke:tree.peakSmoke,irrigantOut:tree.rinseDrained,residual:tree.pool,drained:tree.drained,peakHeat:tree.peakHeat,thermalDamage:tree.damageIndex});
    if(prior&&!tree.pool){event('Fluid cleared');samplePad();stopDrain()}
    stats.padLoss=tree.loss;stats.activeBleed=tree.bleeding;
    stats.peakHR=Math.max(stats.peakHR,tree.hr);stats.minBP=Math.min(stats.minBP??tree.bp,tree.bp);
    if(closed){
     energyPointer=null;stats.vesselSeals++;
     stats.occluded=stats.vesselHits-tree.open.length-stats.vesselSeals;
     event('Coagulation complete');recovering=!tree.bleeding;
     if(recovering)sealing=false;
    }
    if(recovering&&tree.ready&&!tree.pool){
     recovering=suction=rinsing=false;stats.recoveries++;event(live?'Field verified':'Monitor recovered');
     usingGrip=solid.major.length>=2;
     samplePad();update();
    }else if(closed||tick%5===0){samplePad();update()}
   }else if(padFlow?.bleeding){
    padFlow.step(tick);stats.padLoss=padFlow.loss;
    if(tick%5===0){samplePad();showFlow();dirty=true}
   }
   if(stretching||tension.active){
    const lost=tension.step(stretching?+el('force').value/100:0,material);
    stats.spread=tension.peak;
    if(lost){
     stats.fractured=tension.failed/solid.factor;stats.removed=solid.removed/solid.factor;stats.pieces=solid.pieces.length;
     changed=true;event('Fracture '+lost+' mm³');
     if(solid.major.length>=2){
      stretching=false;usingGrip=true;
      if(stats.complication==='bridge')stats.recovered=true;
      el('info').textContent='Section separated. Use forceps to move a piece.';
     }
    }
    update();
   }
   if(grid.step(material,contact)){
    stats.peakIndent=grid.peak;dirty=warpNeeded=true;
    feedback();
   }
  }else if(!stats.completed&&threads.length&&(settle>0||locked()||free&&threads.some(t=>t.load>2.6&&t.damage<1))){
   applied+=bound(+el('takeup').value-applied,-3,3);
   if(running){
    running.couple(threads,applied);
    stats.connectors=running.links;stats.peakLinkLoad=running.peak;stats.peakLinkSample=running.peakSample;
   }
   for(const s of threads)if(!s.torn)s.step(material,applied);
   if(stats.dynamic&&free.resolve(threads)&&!stats.contactTicks)event('Surface contact');
   if(free){
    const count=free.tears?.length;
    threads.forEach((t,i)=>{if(free.strain(t,i))event('Tension damage')});
    if(stats.dynamic&&count<free.tears.length){
     event('Tissue tore');
     if(!seam.target){
      seam.turns.length=0;seam.loops=0;seam.release();drag=null;syncClosure();
     }
     update();
    }
    freeStatus();
   }
   for(const thread of threads)for(const node of thread.p)stats.threadHeight=Math.max(stats.threadHeight,node[2]);
   stats.contacts=threads.reduce((n,s)=>n+s.contacts,0);
   previousLoad=Math.max(...threads.map(s=>s.load));
   stats.peakLoad=Math.max(stats.peakLoad,previousLoad);

   if(locked()){
    stabilized=applied>=25&&applied<=40&&previousLoad<1.5?stabilized+1:0;
    if(stabilized>=20){
     stats.recovered=true;event('Snag cleared');update();
    }
   }
   if(settle>0)settle--;
   dirty=changed=true;feedback();
  }
  if(previousLoad>2.3)stats.overTicks++;
  if(tick%10===0)handFeedback(true);
  if(tick%10===0&&stats.physics.length<600)
   stats.physics.push([tick/50,Math.round((volume?grid.peak:previousLoad)*1000)/1000]);
 }
 function samplePad(){
  const open=tree?tree.open.length:stats.vesselHits-stats.vesselSeals;
  const row=[tick/50,padFlow.flow,stats.padLoss,open];
  if(tree)row.push(tree.hr,tree.bp,tree.hold,tree.pool,tree.drained,Math.max(...tree.channels.map(c=>c.heat)),tree.damageIndex,tree.smoke,tree.rinseAdded,tree.rinsePool,tree.rinseDrained,scope.pitch*180/Math.PI,stats.lamp,tree.lens,stats.vascularClips,tree.wipes);
  const trace=stats.padTrace;
  if(trace.at(-1)?.[0]===row[0])trace.pop();
  trace.push(row);
  if(trace.length>1200)trace.shift();
 }
 function showFlow(){
  if(tree){
   el('flow').textContent='Open '+tree.open.length+' · Flow '+tree.flow.toFixed(2)+' · Loss '+tree.loss.toFixed(2);
   el('monitor').hidden=false;
   for(const drop of el('lens').children)drop.style.opacity=tree.lens;
   el('wipe').disabled=paused||!tree.lens||!!drag||energyPointer!==null||drainPointer!==null||stats.completed;
   el('strain').textContent='Peak stretch change '+(stats.peakStrain*100).toFixed(1)+'% · Stops '+stats.bladeStops;
   el('visibility').textContent='Lens '+Math.round(tree.lens*100)+'% · '+'Smoke '+Math.round(tree.smoke*100)+'% · Rinse '+tree.rinsePool.toFixed(2);
   el('thermal').dataset.pools=tree.channels.filter(c=>c.pool>0).length;
   el('thermal').textContent='Pool '+tree.pool.toFixed(2)+' · Heat '+Math.max(...tree.channels.map(c=>c.heat)).toFixed(2)+' · Damage '+tree.damageIndex.toFixed(2);
   el('monitor').textContent=live&&!tree.connected?'Connecting to Pulse…':(live?'PULSE   HR ':'DEMO   HR ')+Math.round(tree.hr)+' bpm   ·   SYS '+Math.round(tree.bp)+' mmHg';
   el('monitor').style.color=tree.stress>.5?'#ffbd56':'#63f4da';
   return;
  }
  el('flow').textContent='Flow '+padFlow.flow.toFixed(2)+' · Loss index '+stats.padLoss.toFixed(2)+' · Sealed '+stats.vesselSeals+'/2';
 }
 function releasePull(){
  padFlow.release();pulling=false;warpNeeded=true;tips[0]=[-32,-15];
 }
 const rightTools=['blade','probe','prepare','sealSite','irrigate','drain'];
 function busy(){return paused||failed||drag||energyPointer!==null||drainPointer!==null||stats.completed}
 function wrongTool(){
  stats.wrongTool++;
  el('info').textContent=mounted?'Withdraw the current tool before switching.':'Select a tool to insert it.';
 }
 if(tree){
  el('withdraw').onclick=()=>{
   if(!mounted||busy())return;
   mounted=null;probing=preparing=rinsing=sealing=suction=false;
   tips[1]=[29,17];event('Tool withdrawn');update();
  };
  for(const id of rightTools)el(id).addEventListener('click',e=>{
   if(busy()){e.stopImmediatePropagation();return}
   if(mounted===id)return;
   if(stats.manual&&mounted){wrongTool();e.stopImmediatePropagation();return}
   mounted=id;stats.exchanges++;
   if(stats.manual)event('Inserted '+el(id).textContent);
   el('info').textContent='';
  },true);
 }
 function blockedTool(a,b,kind){
  if(!tree?.anchor)return false;
  const left=instrumentFrame(tips[0],false,gripAngle,scope.pitch,camera.rotation.z,0);
  const fixed=instrumentParts(left,'forceps',0);
  const part=sweptContact(fixed,a,b,p=>{
   const frame=instrumentFrame(p,true,scope.wrist,scope.pitch,camera.rotation.z,kind==='blade'||kind==='probe'?0:2.2);
   return instrumentParts(frame,kind,+el('depth').value);
  });
  return logContact(part,kind);
 }
 function logContact(part,kind){
  if(!part)return false;
  stats.collisions++;
  if(stats.contacts3D.length<100)stats.contacts3D.push({s:tick/50,kind,part});
  el('info').textContent='Contact · '+part+' · release traction or move clear.';
  return true;
 }
 function notePull(p){
  stats.traction=Math.max(stats.traction,padFlow.move(p));
  if(tree){
   stats.peakStrain=tree.peakStrain;
   stats.peakFlowChange=Math.max(stats.peakFlowChange,...tree.channels.map(c=>Math.abs(c.conductance-1)));
  }
  tips[0]=padFlow.world(padFlow.anchor);warpNeeded=true;
 }
 // Move the left port independently even during a captured right-hand stroke.
 if(tree)window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||paused||failed||stats.completed||pulling||usingGrip||stretching||e.target.tagName==='SELECT')return;
  const delta={KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0]}[e.code];
  if(!delta&&e.code!=='KeyF')return;
  e.preventDefault();
  if(!delta){
   if(e.repeat)return;
   if(tree.anchor){tree.release();warpNeeded=true;event('Left released')}
   else if(!tree.bleeding&&!recovering&&tree.grip(tips[0]))event('Left grasp');
   else{el('info').textContent='Move over intact tissue before gripping.';return}
   update();return;
  }
  const a=tips[0];
  let b=a.map((v,i)=>bound(v+delta[i]*(e.shiftKey?3:1),i?-29:-47,i?29:47));
  if(tree.anchor){
   const k=6/Math.max(6,distance2D(b,tree.anchor));
   b=b.map((v,i)=>tree.anchor[i]+(v-tree.anchor[i])*k);
  }
  if(distance2D(a,b)<1e-6)return;
  if(mounted){
   const plane=mounted==='blade'||mounted==='probe'?0:2.2;
   const right=instrumentFrame(tips[1],true,scope.wrist,scope.pitch,camera.rotation.z,plane);
   const fixed=instrumentParts(right,mounted,+el('depth').value);
   const part=sweptContact(fixed,a,b,p=>instrumentParts(instrumentFrame(p,false,gripAngle,scope.pitch,camera.rotation.z,0),'forceps',0),[-52,-34]);
   if(logContact(part,'forceps')){update();return}
  }
  stats.leftMoves++;
  if(drag||energyPointer!==null||drainPointer!==null)stats.dualMoves++;
  if(tree.anchor)notePull(b);else tips[0]=b;
  update();
 });
 el('wipe').onclick=()=>{
  if(tree.wipe()){stats.lensWipes=tree.wipes;event('Lens cleaned');samplePad();update()}
 };
 el('prepare').onclick=()=>{
  preparing=tree&&stats.manual?true:!preparing;if(!preparing)mounted="blade";pulling=probing=usingGrip=false;update();
 };
 el('pull').onclick=()=>{
  if(paused||drag)return;
  if(padFlow.anchor||pulling){releasePull();if(tree&&!tree.bleeding&&!recovering){preparing=mounted==='prepare';probing=mounted==='probe'}}
  else{preparing=false;pulling=true;probing=sealing=usingGrip=false}
  update();
 };
 el('irrigate').onclick=()=>{
  if(paused||drag||drainPointer!==null)return;
  rinsing=true;suction=sealing=false;update();
 };
 el('drain').onclick=()=>{
  if(paused||drag||energyPointer!==null)return;
  suction=true;rinsing=sealing=false;update();
 };
 function stopDrain(){
  if(drainPointer===null)return;
  drainPointer=null;tree.nozzle=null;dirty=true;
 }
 el('sealSite').onclick=()=>{
  if(paused||drag)return;
  sealing=true;suction=probing=pulling=usingGrip=false;update();
 };
 canvas.addEventListener('wheel',e=>{
  if(!padFlow||!drag||pulling||usingGrip||probing||paused||!e.deltaY)return;
  e.preventDefault();e.stopImmediatePropagation();
  const depth=el('depth'),before=depth.value;
  depth.value=+before+Math.sign(e.deltaY)*stats.layerMM;
  if(before!==depth.value){stats.depthChanges++;event('Blade depth '+depth.value+' mm');update()}
 },{capture:true,passive:false});
 function freeStatus(){
  if(stats.dynamic){
   stats.contactTicks=free.contactTicks;stats.peakOverlap=free.peakOverlap;
   stats.tornPairs=free.tears.length;
   const torn=free.damage.includes(1),last=free.attempts.at(-1);
   el('dynamicRead').textContent='Contact '+(free.contactTicks/50).toFixed(2)+' s · Tears '+stats.tornPairs+
    (torn?' · Replace torn pair':last?(last.held?' · Knot held ':' · Slip ')+last.capacity.toFixed(2)+' / 1.45':'');
   if(free.needsRepair){
    el('task').textContent='Replace torn pair';
    el('guide').textContent='Set take-up to 35% or less. Remove the damaged pair, then place a new one away from the red rings.';
   }else if(!seam.target&&!seam.done&&!seam.tension){
    el('guide').textContent+=' Balance the tails and aim for 55–60% take-up to seat the knot.';
   }
  }
  stats.tissueDamage=free.totalDamage;
  const repair=el('replacePair');
  repair.hidden=seam.loops>0||!!(seam.pass%2)||!free.damage.some(d=>d>0);
  repair.disabled=paused||!!drag||stats.takeup>35||applied>35;
  const read=el('strandGap'),last=free.clearances.at(-1);
  read.textContent=free.snag?'3D contact · '+free.snag.distance.toFixed(2)+' mm apart · pair '+(free.snag.other+1):
   !repair.hidden?'Reduce take-up to 35% or less and wait for slack to replace the most damaged pair.':
   free.repairs.length&&seam.target&&!last?'Replace away from red rings. Damage stays on record.':
   last?'Last clear crossing · '+last.distance.toFixed(2)+' mm apart':'';
  read.hidden=!read.textContent;
  stats.entanglements=free.crossings;stats.needleRetries=free.retries;
  stats.freeScore=free.score(seam.loops);
  const stroke=free.stroke;
  el('biteStatus').textContent=(stroke?(stroke.ready?'Release now':'Hold steady')+' · '+stroke.z.toFixed(1)+' mm':
   stats.freeScore?'Practice score '+stats.freeScore.total+' / 100':'Free placement · '+threads.length+' / 4')+
   ' · Damage '+stats.tissueDamage.toFixed(2);
 }
 el('freePlace').onclick=()=>startFree(false);
 el('dynamicClosure').onclick=()=>startFree(true);
 function startFree(dynamic){
  if(paused||stats.supported||seam.pass||volume||proof||seam.level||stats.arc)return;
  if(free)return;
  free=dynamic?new DynamicClosure():new FreeClosure();
  el('mechanicalNeedle').hidden=el('spatialNeedle').hidden=el('precisionNeedle').hidden=el('runningSuture').hidden=el('dynamicClosure').hidden=true;
  if(dynamic){
   Object.assign(stats,{dynamic:true,tears:free.tears,knotAttempts:free.attempts,maxTilt:0,lamp:55});
   el('dynamicRead').hidden=false;
   scene.add(light);sun.intensity=1.35;
   const bar=document.querySelector('.scopeTools');
   bar.querySelector('span').remove();
   bar.insertAdjacentHTML('beforeend','<label>Tilt <input id="tilt" type="range" min="-25" max="25" value="0"></label><label>Lamp <input id="lamp" type="range" min="0" max="100" value="55"></label>');
   const optics=()=>{
    scope.pitch=+el('tilt').value*Math.PI/180;
    stats.maxTilt=Math.max(stats.maxTilt,Math.abs(+el('tilt').value));
    stats.lamp=+el('lamp').value;dirty=true;
   };
   el('tilt').oninput=el('lamp').oninput=optics;
   el('home').addEventListener('click',()=>{el('tilt').value=0;optics()});
  }
  Object.assign(stats,{freePlacement:true,repairs:free.repairs,clearances:free.clearances,bites:free.bites,siteDamage:free.damage,manualDepth:true,penetrationPeak:0});
  el('manualDepth').checked=true;el('needle').min=1;el('needle').value=4;
  el('drill').checked=stats.challenge=false;
  el('support').hidden=el('freePlace').hidden=true;el('biteStatus').hidden=false;
  changed=true;update();
 };
 el('replacePair').onclick=()=>{
  if(!free||paused||drag||applied>35)return;
  const i=free.removeDamaged(stats.takeup,seam.loops);
  if(i<0)return;
  threads.splice(i,1);seam.depths.splice(2*i,2);seam.pass-=2;seam.release();
  previousLoad=Math.max(0,...threads.map(t=>t.load));
  settle=65;event('Damaged pair removed');syncClosure();update();record();
 };
 el('untangle').onclick=()=>{
  if(paused||!free?.untangle(+el('takeup').value))return;
  event('Strand freed');changed=true;update();
 };
 el('mechanicalNeedle').onclick=()=>startRunning(true,true,true);
 el('spatialNeedle').onclick=()=>startRunning(true,true);
 el('precisionNeedle').onclick=()=>startRunning(true);
 el('runningSuture').onclick=()=>startRunning(false);
 function startRunning(advanced,depthMode=false,physical=false){
  if(volume||paused||proof||free||seam.pass||stats.supported||stats.arc||seam.level)return;
  if(running)return;
  running=physical?new MechanicalNeedle():depthMode?new SpatialNeedle():advanced?new PrecisionNeedle():new RunningSuture();
  if(physical){
   mechanics=running;
   Object.assign(stats,{mechanical:true,wristPoses:mechanics.poses,contactStops:mechanics.stops,
    needleFalls:mechanics.falls,presses:mechanics.strokes,peakResistance:0});
   el('poseRead').hidden=false;
  }
  if(depthMode){
   spatial=running;
   Object.assign(stats,{spatial:true,heightMoves:spatial.moves,needleContacts:spatial.contacts,
    heightErrors:0,jawHeights:spatial.height});
   el('jawDepth').hidden=false;
  }
  if(advanced){
   precision=running;
   Object.assign(stats,{precision:true,needleActions:precision.actions,drivePoses:precision.drives,
    needleDrops:0,needleRecoveries:0,pickupMisses:0});
  }
  Object.assign(stats,{running:true,arc:true,arcs:0,arcFailures:0,arcPeak:0,paths:[],
   exchangesLog:running.history,exchangeErrors:0,needleCatches:0,needleReturns:0,parked:false,
   peakLinkLoad:0,connectors:[],challenge:false});
  tips[0]=[-24,-12];tips[1]=running.goal;
  el('drill').checked=false;
  for(const id of ['support','dynamicClosure','runningSuture','mechanicalNeedle','spatialNeedle','precisionNeedle','freePlace'])el(id).hidden=true;
  el('runRead').hidden=false;changed=true;update();
 };
 function moveJaw(i,p){
  if(!mechanics||running.phase==='tie'){tips[i]=p;return}
  const depth=seam.path?seam.path.depth*Math.sin(seam.path.angle):0;
  if(mechanics.move(tips,i,p,tick/50,depth))event('Contact stop');
 }
 if(!volume)window.addEventListener('keydown',e=>{
  if(!running||running.phase==='tie'||paused||drag||e.altKey||e.ctrlKey||e.metaKey)return;
  if(mechanics&&mechanics.rotate(e.code,tick/50)){
   e.preventDefault();changed=true;update();return;
  }
  if(mechanics?.fall&&e.code==='KeyF')return;
  if(spatial&&['KeyR','KeyV','KeyT','KeyB'].includes(e.code)){
   e.preventDefault();
   spatial.shift(['KeyR','KeyV'].includes(e.code)?0:1,['KeyR','KeyT'].includes(e.code)?1:-1,tick/50);
   changed=true;update();return;
  }
  if(precision&&['KeyQ','KeyE','KeyZ','KeyX','KeyG'].includes(e.code)){
   e.preventDefault();
   if(e.code==='KeyG'){
    if(!e.repeat&&precision.release(tips,tick/50)){
     stats.needleDrops++;event('Needle dropped');
    }else if(!precision.dropped)el('info').textContent=mechanics?'Move inside the field at 3 mm or higher to release.':'Move inside the practice field to release.';
   }else precision.adjust(e.code);
   changed=true;update();return;
  }
  const move={KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0]}[e.code];
  if(!move&&e.code!=='KeyF')return;
  e.preventDefault();
  if(move){
   moveJaw(0,move.map((v,i)=>bound(tips[0][i]+v*(e.shiftKey?3:1),i?-28:-44,i?28:44)));
  }else if(!e.repeat&&precision?.dropped){
   if(spatial&&!spatial.ready)stats.heightErrors++;
   if(precision.pickup(tips,tick/50)){stats.needleRecoveries++;event('Needle recovered')}
   else{stats.pickupMisses++;event('Pickup missed')}
  }else if(!e.repeat&&running.phase!=='drive'){
   const phase=running.phase;
   if(spatial&&!spatial.ready)stats.heightErrors++;
   if(running.transfer(...tips,tick/50)){
    if(phase==='catch'){stats.needleCatches++;event('Needle caught')}
    else if(phase==='carry'){stats.needleReturns++;event('Needle returned')}
    else{stats.parked=true;event('Needle parked')}
   }else{stats.exchangeErrors++;event('Transfer missed')}
  }
  changed=true;update();
 });
 el('support').onclick=()=>{
  if(paused||seam.pass||stats.supported||volume||stats.arc||seam.level)return;
  Object.assign(stats,{supported:true,supportErrors:0,supportedPairs:edge.pairs});
  el('support').hidden=false;el('edgeGap').hidden=false;
  el('support').textContent='Two-hand closure on';
  changed=true;update();
 };
 if(!volume)window.addEventListener('keydown',e=>{
  if(!stats.supported||!seam.target||paused||locked()||e.ctrlKey||e.metaKey||e.altKey||
     !['KeyF','KeyS','KeyW'].includes(e.code)||e.target.tagName==='SELECT')return;
  e.preventDefault();
  if(e.code==='KeyF'){
   if(e.repeat)return;
   edge.toggle();event(edge.held?'Edge held':'Edge released');
  }else edge.adjust(e.code==='KeyS'?1:-1);
  changed=true;update();
 });
 function update(){
  el('material').disabled=el('drill').disabled=!!(stats.strokesCount||seam.pass||stats.misses);
  if(tree||free?.stroke)el('material').disabled=true;
  if(free||running)el('drill').disabled=true;
  el('plane').disabled=paused||!!stats.strokesCount;
  el('stress').disabled=probing||paused||stats.completed||usingGrip||!solid.removed||solid.major.length!==1;
  el('force').disabled=paused||stats.completed||usingGrip;
  el('strength').textContent=el('force').value+'%';
  el('failure').textContent=solid.removed?'Fractured '+stats.fractured+' mm³ · spread '+Number(stats.spread).toFixed(1)+' mm':'Cut partway along the centre, then stretch the remaining section.';
  el('tails').hidden=stats.dynamic?!!seam.target:!proof||!seam.done;
  el('balance').disabled=paused||stats.completed;
  el('share').textContent=stats.balance+' / '+(100-stats.balance);
  el('bite').hidden=!seam.target;
  el('manualDepth').disabled=!!parent.drillOptions?.caseOrgan||seam.level===3||paused||!!(seam.pass||seam.misses);
  el('rotation').disabled=paused||locked();
  el('rollRead').textContent=el('rotation').value+'° / '+seam.bearing+'°';
  el('needle').disabled=!stats.manualDepth||paused;
  if(seam.target){
   if(!stats.manualDepth)el('needle').value=seam.depthTarget;
   el('depthRead').textContent=el('needle').value+' / '+seam.depthTarget+' mm';
  }
  el('takeup').disabled=stats.completed||paused;
  feedback();
  el('proof').hidden=!proof||!seam.done||stats.completed;
  el('proof').disabled=paused;
  const loops=!seam.target;
  el('phase').textContent=stats.completed?'COMPLETE':volume?(usingGrip?'02　/　SEPARATE':'01　/　DIVIDE'):loops?'02　/　KNOT GESTURE':'01　/　NEEDLE DRIVER';
  const prompt=stats.completed?['Review the run','Choose End & save to view measurements and replay the tool paths.']:
   volume?(usingGrip?['Move a piece outward','Drag one of the separated pieces at least 6 mm away from the centre.']:
   ['Divide the solid',stats.imported?'Drag across the fitted solid from one edge to the other. Select a depth that reaches through it.':'Drag along the dashed line from edge to edge. Try a shallow pass, then increase depth to at least 10 mm.']):
   !loops?['Place stitch '+(Math.floor(seam.pass/2)+1),'Click the amber '+(seam.pass%2?'lower':'upper')+' ring. Each paired pass draws the two edges together.']:
   seam.tension?['Tighten the loop','Keep holding and pull the tip to the mint ring on the right.']:
   ['Loop '+(seam.loops+1)+' of 2','Start at the right amber dot. Drag one full turn '+(seam.direction>0?'counterclockwise':'clockwise')+' around the circle. Keep holding at the end.'];
  el('task').textContent=locked()?'Resolve the snag':prompt[0];el('guide').textContent=locked()?'Move the take-up slider into the indicated range and keep the tension index below 1.50 for 0.4 simulated seconds.':prompt[1];
  if(stats.arc&&seam.target&&!locked()){
   el('arcBox').hidden=false;
   const depth=seam.path?.depth??+el('needle').value;
   const angle=seam.path?.angle||0;
   el('trajectory').setAttribute('d','M12 10 A88 '+Math.max(.1,depth*6)+' 0 0 0 188 10');
   el('arcTip').setAttribute('cx',100-88*Math.cos(angle));
   el('arcTip').setAttribute('cy',10+depth*6*Math.sin(angle));
   el('arcRead').textContent=(depth*Math.sin(angle)).toFixed(2)+' mm';
   el('task').textContent='Needle arc '+(stats.arcs+1)+' / 4';
   el('guide').textContent=seam.path?.failed?'Outside the guide. Release and retry.':'Hold the upper amber ring. Follow the curve on the right and release inside the mint ring.';
  }
  if(seam.level&&seam.target&&!locked()){
   el('task').textContent='Level '+seam.level+' · bite '+(seam.pass+1)+' / 8';
   el('guide').textContent='Roll to '+seam.bearing+'° (±'+seam.tolerance+'°). '+(stats.manualDepth?'Match the depth. ':'')+'Click the amber ring.';
  }
  el('mechanicalNeedle').disabled=el('spatialNeedle').disabled=el('precisionNeedle').disabled=el('runningSuture').disabled=el('dynamicClosure').disabled=el('freePlace').disabled=paused||!!seam.pass||!!stats.supported;
  if(free){
   freeStatus();
   el('manualDepth').disabled=true;
   el('needle').disabled=paused||!!free.needsRepair||!!free.stroke||!!free.snag;
   el('depthRead').textContent=el('needle').value+' mm';
   el('untangle').hidden=!free.snag;
   el('untangle').disabled=paused||+el('takeup').value>35;
   if(seam.target&&!free.needsRepair){
    el('task').textContent=free.snag?'Crossed threads':(seam.pass%2?'Lower':'Upper')+' bite · '+(1+Math.floor(seam.pass/2));
    el('guide').textContent=free.snag?'Reduce take-up to 35% or less, withdraw the strand and change depth or choose another lower site.':
     'Hold in the mint band until the ring fills. Release to commit. Space four pairs evenly and avoid crossing threads.';
   }
  }
  el('support').disabled=paused||!!seam.pass||!!stats.supported;
  if(stats.supported&&seam.target){
   tips[0]=[seam.target[0]-3,edge.held?6-edge.shift:10];
   if(!locked()){
    el('guide').textContent=!edge.held?'Press F to grip the upper edge.':
     edge.shift<1.5?'Press S to draw the edge inward to 1.5–2.5 mm.':
     !edge.ready?'Ease the grip with W to 1.5–2.5 mm.':
     'Hold steady. Click the '+(seam.pass%2?'lower':'upper')+' amber ring.';
   }
  }
  if(proof&&!stats.completed&&seam.done){
   el('phase').textContent='03　/　LOAD CHECK';
   el('proof').textContent='Test loops · load '+demands[stats.stages||0].toFixed(2);
   el('task').textContent=staged?'Stage '+(stats.stages+1)+' / 3 · target '+demands[stats.stages].toFixed(2):'Test both loops';
   el('guide').textContent='Balance both tails, set take-up and test the hold. A slip releases the second loop.';
  }
  el('tag').textContent=paused?'PAUSED':volume?(stats.imported?'OBJ　/　FITTED SOLID':'PAD　/　10 mm'):'PAD　/　CLOSURE';
  if(volume&&!paused)el('tag').textContent+=' · '+stats.layerMM+' mm layers';
  el('bottom').textContent=volume?(usingGrip?'FORCEPS':'BLADE　·　'+el('depth').value+' mm'):loops?'LOOP　·　'+Math.min(100,Math.round(seam.angle*100/6))+'%':'NEEDLE DRIVER';
  if(stats.arc&&seam.target)el('bottom').textContent='ARC · '+Math.round((seam.path?.angle||0)*180/Math.PI)+'° / 180°';
  if(probing){
   el('phase').textContent='CONTACT TEST';el('task').textContent='Test deformation';el('bottom').textContent='PROBE';
   el('guide').textContent='Hold and move over the solid. Release to watch recoil. Select Blade to cut.';
  }
  el('amount').textContent=el('depth').value+' mm';
  el('depth').disabled=probing||usingGrip||stats.completed;
  el('grip').disabled=solid.major.length<2||stats.completed;
  el('blade').disabled=stats.completed;
  el('probe').disabled=stats.completed||solid.major.length!==1;
  el('probe').classList.toggle('on',probing);
  el('blade').classList.toggle('on',!usingGrip&&!probing);el('grip').classList.toggle('on',usingGrip);
  el('load').disabled=stats.strokesCount>0||!!drag;
  const rows=volume?[['Removed',stats.removed+' mm³'],['Components',stats.pieces],['Major pieces',solid.major.length],['Displacement',stats.moved.toFixed(1)+' mm']]:
   [['Paired passes',Math.floor(stats.passes/2)+' / 4'],['Mean offset',stats.passes?(stats.error/stats.passes).toFixed(2)+' mm':'—'],['Misses',stats.misses],['Loops secured',stats.loops+' / 2']];
  if(stats.balanced){
   if(usingGrip){
    const band=stats.moved<8?'Pull':stats.moved>10?'Ease back':stats.completed?'Complete':'Release';
    el('bottom').textContent=band+' · '+stats.moved.toFixed(2)+' mm / 8–10 mm';
    el('bottom').style.color=stats.moved>10?'#ffb081':'';
   }else el('bottom').style.color='';
   const split=solid.splitPlan(selected||solid.major[0]?.id);
   stats.smallerPct=split?.smallerPct;
   stats.volumes=split?[split.selectedMM3,split.otherMM3].sort((a,b)=>a-b):[];
   rows[3][0]='Relative travel';
   if(!stats.completed&&!probing&&!locked()){
    el('task').textContent=usingGrip?'Separate by 8–10 mm':'Divide evenly';
    el('guide').textContent=usingGrip?(split?'Smaller piece '+split.smallerPct.toFixed(1)+'% · aim for 45–50%. Pull outward.':'Restart for exactly two major pieces.'):'Target two major pieces, each 45–55% of their combined volume.';
   }
  }
  if(padFlow){
   const bleed=padFlow.bleeding;
   showFlow();
   el('pull').disabled=paused||stats.completed||usingGrip||bleed;
   el('pull').textContent=padFlow.anchor?'Release':'Traction';
   el('pull').classList.toggle('on',pulling||!!padFlow.anchor);
   el('sealSite').disabled=paused||!bleed;
   el('sealSite').classList.toggle('on',sealing);
   el('load').disabled=true;
   el('grip').disabled||=bleed;
   el('blade').disabled||=bleed;
   el('probe').disabled||=bleed||!!padFlow.anchor;
   if(pulling||sealing||recovering||suction)el('blade').classList.remove('on');
   if(!stats.completed&&!usingGrip&&!probing){
    el('task').textContent=bleed?'Control flow':pulling?(tree?'Hold the organ':'Hold the pad'):'Cut under traction';
    el('guide').textContent=bleed?'Select Seal and click each amber ring.':pulling?'Drag intact tissue up to 6 mm. Release the pointer to keep traction.':'Drag Blade across the red tracks at 4 and 8 mm depth. Scroll during a stroke to change depth.';
    el('bottom').textContent=bleed?'SEAL · '+(stats.vesselHits-stats.vesselSeals)+' OPEN':pulling?'TRACTION':el('bottom').textContent;
   }
  }
  if(tree){
   el('leftHand').textContent='WASD · F '+(tree.anchor?'release':'grip')+(stats.tearVolume?' · Tear '+stats.tearVolume.toFixed(2)+' mm³':' · Left '+stats.leftMoves);
   el('withdraw').disabled=!mounted||!!busy();
   el('clearance').textContent=(stats.manual?(mounted?el(mounted).textContent:'Empty port')+' · ':'')+'Exchanges '+stats.exchanges+' · Contacts '+stats.collisions+' · ΔG '+Math.round(100*stats.peakFlowChange)+'%';
   el('prepare').disabled=paused||!!drag||tree.bleeding||recovering||stats.completed||stats.strokesCount>0||solid.major.length!==1;
   el('prepare').classList.toggle('on',preparing);
   if(preparing)el('blade').classList.remove('on');
   el('irrigate').disabled=paused||!recovering||!tree.pool||drainPointer!==null;
   el('irrigate').classList.toggle('on',rinsing);
   el('drain').disabled=paused||!recovering||!tree.pool;
   el('drain').classList.toggle('on',suction);
   el('tag').textContent=(paused?'PAUSED · ':'')+(organ==='renal'?'KIDNEY':'LIVER')+' · 7 VESSEL SEGMENTS';
   if(tree.bleeding||recovering||energyPointer!==null){
    for(const id of ['blade','probe','pull','grip'])el(id).disabled=true;
    el('task').textContent=recovering?(tree.pool?'Clear the pools':'Verify the field'):sealing?'Hold on the ring':'Control flow';
    el('guide').textContent=recovering?(tree.pool?'Click a blue ring to irrigate, then hold Suction over each pool.':'Wait for the clear-field check.'):'Choose Coagulate and hold each amber ring until it closes. Moving away breaks contact.';
    el('bottom').textContent=recovering?(tree.pool?(rinsing?'IRRIGATE':'CLEAR FIELD')+' · '+(tree.pool+tree.rinsePool).toFixed(2):'VERIFYING'):'COAGULATION · '+Math.floor(100*tree.hold/30)+'%';
   }else if(!stats.completed&&!usingGrip&&!probing&&!pulling){
    if(preparing){
     el('task').textContent='Prepare branches';
     el('guide').textContent=stats.vascularClips===4?'Select Blade and cut vertically between the clips at 12 mm.':'Click either middle branch to expose, then mint to clip. Amber rings suggest sites on either side.';
     el('bottom').textContent='CLIPS · '+stats.vascularClips+' / 4';
    }else{
    el('task').textContent='Divide the organ';
    el('guide').textContent='Cut vertically through the center at 12 mm. Branches lie 3, 5 and 7 mm below the surface.';
    }
   }
  }
  if(tree){
   if(tree.anchor&&!busy())el('pull').disabled=false;
   if(!mounted){
    for(const id of rightTools)el(id).classList.remove('on');
    if(!usingGrip&&!pulling)el('guide').textContent='Right port empty. Select the next instrument.';
   }
  }
  if(running){
   if(!paused)precision?.trackRelease(tips,tick/50);
   const phase=running.phase;
   const [x,y]=running.goal||[0,0];
   const delta=(p)=>Math.hypot(p[0]-x,p[1]-y).toFixed(1);
   el('runRead').textContent=phase==='tie'?'Needle parked · 3 connected spans':
    'Needle · '+(running.owner?'Right':'Left')+'   |   Target distance in mm · L '+delta(tips[0])+' / R '+delta(tips[1]);
   if(phase!=='drive'&&phase!=='tie'){
    el('phase').textContent='02　/　TRANSFER';
    el('task').textContent={catch:'Catch with left driver',carry:'Return to right driver',park:'Park the needle'}[phase];
    el('guide').textContent={catch:'Keep the mouse at the exit. Use WASD to bring the left jaw to the mint ring. Shift moves 3 mm. Press F to catch.',
     carry:'Carry the needle to the amber ring with WASD. Move the mouse there too. Press F to return the needle.',
     park:'Move the left jaw to the mint ring with WASD. Press F to park the needle before tying.'}[phase];
    if(phase!=='park'&&distance2D(tips[0],tips[1])<=1.5&&tips.every(p=>distance2D(p,running.goal)<=1.5)){
     el('guide').textContent='Both jaws aligned. Press F to transfer the needle.';
    }
    el('bottom').textContent='WASD · LEFT     MOUSE · RIGHT     F · TRANSFER';
    el('bite').hidden=true;
   }
   if(precision&&phase!=='tie'){
    const d=precision.dropped;
    const jaw=tips[d?.hand??precision.owner],goal=precision.jawGoal();
    el('runRead').textContent=(d?'Dropped':precision.owner?'Right':'Left')+' · '+precision.angle+'° · grasp '+precision.grip+'% · offset '+distance2D(jaw,goal).toFixed(1)+' mm';
    el('bottom').textContent='Q/E · ANGLE    Z/X · GRASP    G · DROP    F · GRIP';
    if(d){
     el('task').textContent='Recover the needle';
     el('guide').textContent=!d.clear?'Withdraw the '+(d.hand?'right jaw with the mouse':'left jaw with WASD')+' at least 2 mm before picking up the needle.':'Move the '+(d.hand?'right jaw with the mouse':'left jaw with WASD')+' to the amber ring. Press F within 1 mm.';
     el('bite').hidden=true;
    }else if(phase==='drive'&&!seam.path?.failed){
     el('guide').textContent='Rotate with Q/E and slide the grasp with Z/X. Drag the right jaw along the gold arc so the needle tip follows the mint path.';
    }else if(phase==='park'){
     el('guide').textContent='Use WASD to bring the left jaw to the mint ring so the tip seats in the tray. Press F to park.';
    }else if(phase==='catch'||phase==='carry'){
     const gap=distance2D(tips[1-precision.owner],precision.point(jaw,precision.receiverGrip));
     el('guide').textContent=(phase==='catch'?'Keep the right jaw in the large ring. Move left with WASD':'Move left with WASD to the large ring. Move right with the mouse')+' to the small mint ring. Press F.';
     el('runRead').textContent+=' · receiver '+gap.toFixed(1)+' mm';
     if(distance2D(jaw,goal)<=1.5&&gap<=1)el('guide').textContent=distance2D(...tips)>=1.4?'Jaws aligned. Press F to transfer.':'Jaws too close. Aim at the centre of the small mint ring.';
    }
   }
   if(spatial){
    const depth=seam.path?seam.path.depth*Math.sin(seam.path.angle):0;
    if(!paused&&spatial.inspect(tips,depth,tick/50))event('Needle contact');
    const [l,r]=spatial.height;
    const read=el('jawDepth');
    read.hidden=phase==='tie';
    read.style.color=spatial.touching?'#ff968a':'#a5e6fa';
    el('heightGoal').textContent='Target '+spatial.targetZ+' mm · Contacts '+spatial.contacts.length;
    read.style.setProperty('--goal',100*spatial.targetZ/16+'%');
    read.querySelectorAll('label').forEach((label,i)=>{
     const height=spatial.height[i],bar=label.querySelector('i');
     bar.style.width=100*height/16+'%';
     bar.style.background=height===spatial.targetZ?'#68e4cb':'#ffc772';
     label.querySelector('b').textContent=height;
    });
    if(phase!=='tie'&&!spatial.ready){
     const which=spatial.dropped?.hand??(phase==='park'?0:phase==='drive'?1:l!==8?0:1);
     const raise=spatial.height[which]<spatial.targetZ;
     const button=(which?['B','T']:['V','R'])[+raise];
     el('guide').textContent='Press '+button+' to '+(raise?'raise':'lower')+' the '+(which?'right':'left')+
      ' jaw to '+spatial.targetZ+' mm. '+(spatial.dropped?'Withdraw 2 mm from release, then align with the amber mark and press F.':'Match height before proceeding.');
    }
    if(spatial.touching)el('alert').textContent='Needle contact · Separate jaws or change height';
   }
   if(mechanics){
    const hand=mechanics.selected,r=mechanics.rotation[hand],fall=mechanics.fall,press=mechanics.press;
    el('poseRead').textContent=(hand?'R':'L')+' · Yaw '+r[0]+'° · Pitch '+r[1]+'° · Roll '+r[2]+'° · Stops '+mechanics.stops.length;
    el('poseRead').hidden=phase==='tie';
    if(phase!=='tie')el('bottom').textContent='1/2 · HAND   J/L · YAW   K/I · PITCH   U/O · ROLL   0 · RESET';
    if(phase!=='tie'&&mechanics.stops.length&&tick/50-mechanics.stops.at(-1).s<.7)
     el('alert').textContent='Jaw stopped · Move away or change height';
    if(drag?.early){
     el('task').textContent='Entry interrupted';
     el('guide').textContent='Release and retry. Keep the jaw still until the pad yields.';
    }else if(fall){
     el('task').textContent='Needle falling';
     el('guide').textContent='Wait for the needle to settle. Height '+fall.z.toFixed(2)+' mm.';
    }else if(press){
     el('task').textContent=press.pierced?'Drive the arc':'Hold steady';
     el('guide').textContent=press.pierced?'Follow the gold path to the lower endpoint.':'Resistance '+press.force.toFixed(2)+' / '+press.threshold.toFixed(2)+' · Hold at entry until puncture.';
    }else if(phase==='drive'&&!mechanics.dropped&&mechanics.ready){
     el('guide').textContent='Set angle Q/E and grasp Z/X. Hold at the gold ring until puncture, then trace the gold arc. G drops the needle.';
    }
   }
   rows[1]=['Catches / returns',stats.needleCatches+' / '+stats.needleReturns];
   rows[2]=['Transfer misses',stats.exchangeErrors];
  }
  if(free)rows[1]=['Crossings',free.crossings];
  el('stats').replaceChildren(...rows.map(([title,value])=>{
   const row=document.createElement('div'),b=document.createElement('b');
   row.className='row';b.textContent=value;row.append(title,b);return row;
  }));
  dirty=true;
 }
 function point(e){
  const p=scope.point(e);
  if(stats.dynamic||tree&&(sealing||suction||rinsing||preparing)){
   const offset=(stats.dynamic?(seam.target?1.9:4):2.2)*Math.tan(scope.pitch);
   p[0]+=Math.sin(camera.rotation.z)*offset;p[1]-=Math.cos(camera.rotation.z)*offset;
  }
  return p;
 }
 function record(){
  parent.measure(tips.map(([x,y],i)=>[x,spatial?spatial.height[i]:0,-y]),[],false,0,0,stats);
 }
 function syncDamage(){
  if(tree){
   stats.peakLens=tree.peakLens;
   const protectedCount=tree.channels.filter(c=>c.protectedCut).length;
   if(protectedCount!==stats.protectedBranches){
    if(protectedCount>stats.protectedBranches)event('Protected division');
    stats.protectedBranches=protectedCount;samplePad();
   }
  }
  if(padFlow?.bleeding){
   const hits=padFlow.channels.filter(c=>c.site).length;
   if(hits>stats.vesselHits){
    for(const c of padFlow.channels)if(c.site&&!c.reported){
     event(tree?'Vessel injury · '+c.depth+' mm':'Channel opened · '+c.depth+' mm');c.reported=true;
    }
    stats.vesselHits=hits;stats.activeBleed=true;samplePad();
   }
  }
  stats.removed=solid.removed/solid.factor;
 }
 function cut(a,b){
  contact=b;
  let removed=0;
  const steps=padFlow?.anchor?Math.max(1,Math.ceil(distance2D(a,b))):1;
  let from=padFlow?padFlow.local(a):a;
  for(let j=1;j<=steps;j++){
   const to=padFlow?padFlow.local(a.map((x,k)=>x+(b[k]-x)*j/steps)):b;
   removed+=solid.cut(from,to,+el('depth').value,stats.challenge&&stats.strokesCount===1);
   from=to;
  }
  syncDamage();
  if(removed&&stats.strokes.length<1400){
   const n=Math.min(1400-stats.strokes.length,Math.max(1,Math.ceil(distance2D(a,b))));
   for(let j=1;j<=n;j++)stats.strokes.push([tick/50,...a.map((v,i)=>Math.round((v+(b[i]-v)*j/n)*100)/100)]);
  }
  changed=changed||!!removed;
 }
 function placeThread(){
    const thread=new Suture(proof);
    if(free)free.attach(thread);
    if(stats.supported){
     thread.support=edge.shift;
     edge.commit();event('Supported stitch');
     if(!seam.target)tips[0]=[-32,-15];
    }
    threads.push(thread);settle=65;
    if(stats.challenge&&seam.pass===4){
     stats.complication='snag';event('Thread snag');
     el('takeup').value=100;el('takeup').oninput();
    }
 }
 function syncClosure(){
  Object.assign(stats,{passes:seam.pass,loops:seam.loops,error:seam.error,reverse:seam.reverse,misses:seam.misses,completed:seam.done&&(!proof||stats.held===true)});
  changed=true;
 }
 el('proof').onclick=()=>{
  if(!proof||paused||!seam.done||stats.completed)return;
  stats.wrap=knotGeometry(stats.takeup,seam.turns,stats.balance).wrap;
  const required=demands[stats.stages||0];
  const result=loadCheck(stats.takeup,seam.loops,.18,stats.wrap,required);
  stats.checks++;stats.held=result.held;stats.capacity=result.capacity;
  event((result.held?'Held':'Slip')+' · index '+result.capacity.toFixed(2));
  if(staged){
   if(stats.loadHistory.length<500)stats.loadHistory.push({required,capacity:result.capacity,held:result.held,takeup:stats.takeup,balance:stats.balance});
   stats.stages=result.held?stats.stages+1:0;
   stats.held=stats.stages===demands.length;
   el('info').textContent='Held at '+required.toFixed(2)+' · capacity '+result.capacity.toFixed(2);
  }
  if(!result.held){
   stats.knotSlips++;seam.turns.pop();seam.loops=1;seam.release();
   el('info').textContent='Slip · Repeat the clockwise turn, balance the tails and check take-up.';
  }
  syncClosure();update();record();
 };
 function step(p){
  if(!drag)return;
  p=[bound(p[0],-47,47),bound(p[1],-29,29)];
  const i=usingGrip||pulling?0:1;
  if(tree&&!pulling&&!usingGrip&&!probing&&(drag.blocked||blockedTool(drag.prev,p,'blade'))){
   if(!drag.blocked){
    drag.blocked=true;stats.bladeStops++;event('Blade stopped');
    el('info').textContent='Blade stopped near forceps. Lift and restart clear of the tool.';
    update();
   }
   return;
  }
  if(mechanics&&drag.arc){
   if(!mechanics.press.pierced&&!drag.early&&distance2D(p,drag.start)>1.2){
    drag.early=true;event('Entry moved');update();
   }
   if(!mechanics.press.pierced||drag.early)return;
   moveJaw(i,p);p=tips[i];
  }else tips[i]=p;
  if(volume){
   if(pulling){
    notePull(p);
   }else if(usingGrip){
    warpNeeded=true;
    const d=Math.max(0,Math.min(11,(p[0]-drag.start[0])*drag.axis[0]+(p[1]-drag.start[1])*drag.axis[1]));
    contact=drag.start;shift=drag.axis.map(v=>v*d);stats.moved=d;
   }else if(probing)contact=p;else cut(drag.prev,p);
  }else if(drag.free){
   if(distance2D(free.stroke.p,p)>1.2)drag.slipped=true;
   changed=true;
  }else if(drag.arc){
   seam.advanceArc(precision?precision.point(p):p);changed=true;
  }else{
   const old=seam.loops;
   seam.trace(p);
   if(seam.loops>old){
    drag=null;
    if(stats.dynamic&&seam.done){
     const result=free.seat(seam,Math.min(applied,stats.takeup),stats.balance);
     stats.capacity=result.capacity;stats.wrap=result.wrap;
     if(!result.held){stats.knotSlips++;event('Knot slipped')}
     else event('Loop secured');
    }else event('Loop secured');
   }
   syncClosure();
  }
  if(drag)drag.prev=p;
  update();
 }
 canvas.onpointerdown=e=>{
  if(tree&&e.button===0){
   if(busy())return;
   if(!pulling&&!usingGrip){
    const kind=preparing?'prepare':probing?'probe':sealing?'sealSite':suction?'drain':rinsing?'irrigate':'blade';
    if(stats.manual&&mounted!==kind){wrongTool();return}
    if(kind!=='blade'&&blockedTool(point(e),point(e),kind)){update();return}
   }
  }
  if(preparing&&!paused&&!failed&&!stats.completed&&e.button===0){
   tips[1]=point(e);
   const result=tree.prepare(tips[1]);
   if(result==='exposed'){
    stats.exposedSites++;stats.removed=solid.removed/solid.factor;
    stats.pieces=solid.pieces.length;changed=true;event('Site exposed');
   }else if(result==='clipped'){stats.vascularClips++;
    stats.clipSites=tree.targets.filter(t=>t.clipped).map(t=>[t.branch,...t.point]);
    event('Clip placed')}
   else stats.prepMisses++;
   el('info').textContent=result==='exposed'?'Exposed · click again':result==='clipped'?'Clip placed':'Choose a middle branch away from forks and other clips';
   samplePad();update();return;
  }
  if(recovering&&rinsing&&!paused&&e.button===0&&tree.pool){
   tips[1]=point(e);
   if(tree.irrigate(tips[1])){
    stats.irrigant=tree.rinseAdded;event('Irrigation pulse');el('info').textContent='Rinsed · select Suction to drain.';
   }else{stats.rinseMisses++;event('Irrigation missed');el('info').textContent='Aim at a blue ring · maximum three pulses per site.'}
   samplePad();update();return;
  }
  if(recovering&&suction&&!paused&&drainPointer===null&&e.button===0&&tree.pool){
   drainPointer=e.pointerId;tree.nozzle=tips[1]=point(e);canvas.setPointerCapture(e.pointerId);event('Suction started');dirty=true;return;
  }
  if(recovering||energyPointer!==null||stretching||paused||locked()||seam.done||stats.completed||drag||e.button!==0)return;
  el('info').textContent='';
  const p=point(e);
  if(padFlow?.bleeding){
   if(!sealing){el('info').textContent=tree?'Select Coagulate first.':'Select Seal first.';return}
   if(tree){
    tips[1]=p;
    if(tree.begin(p)){energyPointer=e.pointerId;canvas.setPointerCapture(e.pointerId)}
    else{stats.sealMisses++;event('Seal missed')}
    update();record();return;
   }
   tips[1]=p;
   const channel=padFlow.seal(p);
   if(channel){
    stats.vesselSeals++;event('Channel sealed · '+channel.depth+' mm');stats.activeBleed=padFlow.bleeding;
    padFlow.flow=padFlow.channels.reduce((sum,c)=>sum+(c.site&&!c.sealed?c.rate*(1+.25*Math.sin(tick*.15)):0),0);
    samplePad();
    if(!stats.activeBleed){
     padFlow.flow=0;sealing=false;usingGrip=solid.major.length>=2;
    }
   }else{stats.sealMisses++;event('Seal missed')}
   update();record();return;
  }
  if(pulling&&!padFlow.grip(p)){el('info').textContent='Choose intact tissue.';return}
  if(mechanics&&running.phase!=='tie')moveJaw(1,p);
  else if(!tree?.anchor||usingGrip||pulling)tips[usingGrip||pulling?0:1]=p;
  if(precision?.dropped||running&&running.phase!=='drive'&&running.phase!=='tie'){update();return}
  if(free?.needsRepair)return;
  if(free&&seam.target){
   if(free.snag)return;
   if(free.begin(p,+el('needle').value)){
    drag={id:e.pointerId,free:true};canvas.setPointerCapture(e.pointerId);
   }else{seam.misses++;event('Invalid site');el('info').textContent='Choose the active band at least 2 mm from other bites.'}
   syncClosure();update();return;
  }
  if(spatial&&seam.target&&!spatial.ready){
   stats.heightErrors++;event('Drive height missed');update();return;
  }
  if(stats.arc&&seam.target){
   const depthMiss=seam.depthMisses;
   if(seam.beginArc(precision?precision.point(tips[1]):p,+el('needle').value)){
    if(mechanics)mechanics.beginPress(material,tick/50);
    drag={id:e.pointerId,arc:true,start:tips[1].slice()};canvas.setPointerCapture(e.pointerId);
   }else{
    if(seam.path)seam.finishArc(true);
    stats.arcFailures++;stats.depthMisses=seam.depthMisses;
    el('info').textContent=depthMiss!==seam.depthMisses?'Match the needle depth.':'Start in the amber ring.';
   }
   syncClosure();update();return;
  }
  if(!volume&&seam.target){
   const old=seam.depthMisses;
   const prior=seam.rotationMisses;
   if(stats.supported&&!edge.ready){
    stats.supportErrors++;event('Support missed');update();return;
   }
   const needlePoint=stats.supported&&seam.pass%2===0?[p[0],p[1]+edge.shift]:p;
   const ok=seam.pierce(needlePoint,+el('needle').value,+el('rotation').value);
   if(seam.level)stats.rotationMisses=seam.rotationMisses;
   stats.depthMisses=seam.depthMisses;
   if(ok&&seam.pass%2===0){
    placeThread();
   }
   event(ok?'Needle pass '+seam.depths.at(-1)+' mm':prior!==seam.rotationMisses?'Rotation miss':old!==seam.depthMisses?'Depth miss':'Miss');
   if(!ok)el('info').textContent=prior!==seam.rotationMisses?'Rotate the needle to match the mint guide.':old!==seam.depthMisses?'Depth miss · Match the target within 0.5 mm.':'Aim at the amber ring.';
   syncClosure();update();return;
  }
  drag={start:p,prev:p,id:e.pointerId};
  if(volume&&usingGrip){
   const x=Math.floor(p[0]+W/2),y=Math.floor(p[1]+H/2);
   selected=0;
   if(x>=0&&y>=0&&x<W&&y<H)for(let z=solid.layers-1;z>=0&&!selected;z--)selected=solid.labels[index(x,y,z)];
   const piece=solid.major.find(o=>o.id===selected);
   if(!piece){drag=null;selected=0;el('info').textContent='Select a major piece.';return}
   const other=solid.major.find(o=>o!==piece);
   const dx=piece.x-other.x,dy=piece.y-other.y,n=Math.hypot(dx,dy);
   if(stats.balanced){
    plan=solid.splitPlan(selected);
    if(!plan){drag=null;selected=0;el('info').textContent='More than two major pieces. Restart this exercise.';return}
   }
   changed=true;
   drag.axis=n?[dx/n,dy/n]:[1,0];
  }else if(volume){
   if(pulling)event('Traction');else if(probing)event('Probe');else{stats.strokesCount++;event('Blade · '+el('depth').value+' mm')}
  }
  canvas.setPointerCapture(e.pointerId);step(p);
 };
 function stopEnergy(){
  if(energyPointer===null)return;
  energyPointer=null;tree.cancel();stats.interruptions=tree.interruptions;
  event('Coagulation interrupted');samplePad();update();
 }
 canvas.onlostpointercapture=e=>{if(e.pointerId===drainPointer)stopDrain();if(e.pointerId===energyPointer)stopEnergy()};
 canvas.onpointermove=e=>{
  if(running&&!paused&&!drag&&running.phase!=='tie'&&e.buttons===0){
   moveJaw(1,point(e));update();return;
  }
  if((e.pointerId===drainPointer||e.pointerId===energyPointer)&&blockedTool(tips[1],point(e),mounted)){
   stopDrain();stopEnergy();update();return;
  }
  if(e.pointerId===drainPointer){tree.nozzle=tips[1]=point(e);dirty=true;return}
  if(e.pointerId===energyPointer){
   tips[1]=point(e);
   if(distance2D(tips[1],tree.world(tree.contact.site))>2.5)stopEnergy();
   dirty=true;return;
  }
  if(drag&&drag.id===e.pointerId)step(point(e));
 };
 function end(cancel=false){
  if(!drag)return;
  contact=null;
  if(drag.free){
   const before=free.clearances.length;
   const result=free.finish(tips[1],cancel||drag.slipped);
   drag=null;
   if(result==='entry'||result==='pair'){
    seam.pass++;seam.depths.push(free.bites.at(-1)[2]);
    if(result==='pair')placeThread();
    if(free.clearances.length>before)event('Depth clearance');
    event(result==='entry'?'Free entry':'Free stitch');
   }else if(result==='crossing')event('Strand crossed');
   else{seam.misses++;event('Incomplete bite');el('info').textContent='Hold still until the ring fills.'}
   syncClosure();update();return;
  }
  if(drag.arc){
   const a=seam.path;
   const accepted=seam.finishArc(cancel||!!drag.early||!!mechanics&&!mechanics.press.pierced);
   if(mechanics)mechanics.finishPress(accepted);
   if(accepted){
    stats.paths.push(a.points);stats.arcs++;stats.arcPeak=Math.max(stats.arcPeak,a.peak);
    if(running)running.commit();
    placeThread();event('Arc placed '+stats.arcs);
   }else{stats.arcFailures++;event('Arc interrupted');el('info').textContent='Retry the full arc from the amber ring.'}
   drag=null;syncClosure();update();return;
  }
  if(pulling){
   if(cancel)releasePull();
   if(tree){preparing=mounted==='prepare';probing=mounted==='probe'&&!tree.anchor}
   pulling=false;drag=null;update();return;
  }
  if(probing){drag=null;update();return}
  if(volume&&!usingGrip){
   solid.scan();
   if(stats.challenge&&stats.strokesCount===1&&solid.removed>0&&solid.major.length<2){
    stats.complication='bridge';event('Bridge detected');
   }
   if(stats.complication==='bridge'&&!stats.recovered&&solid.major.length>=2){
    stats.recovered=true;event('Bridge released');
   }
   stats.pieces=solid.pieces.length;
   event('Components · '+stats.pieces);
   if(solid.major.length>=2){usingGrip=true;el('info').textContent='Two substantial pieces detected. Forceps selected.'}
   else el('info').textContent='Still joined. Check depth and both ends of the cut.';
   if(padFlow){
    if(usingGrip||padFlow.anchor&&!solid.cells[padFlow.gripped])releasePull();
    if(padFlow.bleeding){usingGrip=false;el('info').textContent='Flow detected.'}
   }
  }else if(volume){
   if(!cancel&&(stats.balanced?stats.moved>=8&&stats.moved<=10:stats.moved>=6)){stats.completed=true;event('Piece moved')}
   else{if(!cancel)stats.retries++;
    selected=0;plan=null;shift=[0,0];stats.moved=0;
    el('info').textContent=stats.balanced?'Retry within the 8–10 mm band.':'Drag farther outward before releasing.';}
  }else seam.release();
  if(drag.blocked)el('info').textContent='Blade stopped near forceps. Restart clear of the tool.';
  drag=null;changed=true;update();
 }
 canvas.onpointerup=e=>{if(e.pointerId===drainPointer)stopDrain();if(e.pointerId===energyPointer)stopEnergy();if(drag?.id===e.pointerId){step(point(e));end()}};
 canvas.onpointercancel=()=>{stopDrain();stopEnergy();end(true)};
 el('probe').onclick=()=>{preparing=false;if(!drag&&!stretching){pulling=usingGrip=false;probing=changed=true;update()}};
 el('blade').onclick=()=>{preparing=false;if(!drag){pulling=usingGrip=probing=false;changed=true;update()}};
 el('grip').onclick=()=>{preparing=false;if(!drag){pulling=false;usingGrip=true;probing=false;update()}};
 el('depth').oninput=update;
 el('load').onclick=()=>el('file').click();
 el('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';
  if(!f||stats.strokesCount)return;
  try{
   if(f.size>2000000)throw Error('Choose an OBJ under 2 MB.');
   const next=new Solid(voxelize(await f.text(),fine));
   if(stats.strokesCount)return;
   solid=next;grid=new ElasticGrid(solid);tension=new TensileGrid(solid,stats.plane);stats.imported=true;stats.initial=solid.initial/solid.factor;changed=true;
   event('OBJ fitted');el('info').textContent='Fitted to the grid · '+solid.initial+' voxels. Original scale discarded.';
  }catch(error){el('info').textContent=error.message}
  toggle(false);
 };
 function toggle(value){
  if(failed)return;
  stretching=false;stopDrain();stopEnergy();end(true);paused=value;
  if(value&&edge.held){edge.release();changed=true}
  el('pause').textContent=paused?'Resume':'Pause';update();
 }
 el('pause').onclick=()=>toggle(!paused);
 window.onblur=()=>toggle(true);
 el('load').hidden=el('controls').hidden=!volume;
 el('course').textContent=volume?'02　/　VOLUME LAB':'04　/　CLOSURE LAB';
 el('title').textContent=tree?(organ==='renal'?'Kidney · Branching flow':'Liver · Branching flow'):volume?'Cut & separate':'Suture & loop';
 const help=tree?[['LEFT HAND','Focus the exercise. WASD moves 1 mm, Shift moves 3 mm. F grips or releases. Sustained strong traction can deepen a nearby incision.'],['COAGULATE','Keep the tool centered in each amber ring. Interrupted holds reset progress while residual heat decays.'],['SUCTION','Irrigate a blue ring up to three times, then hold Suction over each pool. Forceps unlock after verification.'],['SIMULATION',live?'Pulse supplies HR and systolic pressure. Heat, damage and pool values are local synthetic indices.':'Offline signals and thermal indices are synthetic. This exercise has no clinical validation.']]:volume?[['BLADE','Depth starts at the original surface. Repeating a shallow pass keeps the same depth.'],['FORCEPS','Each major piece must retain at least 10% of the starting volume. Drag outward after separation.'],['IMPORT','Before cutting, choose one closed triangular OBJ under 2 MB. Use de-identified surfaces. Mechanics are synthetic.']]:
  [['NEEDLE DRIVER',stats.arc?'Trace each arc in one stroke. The side view shows modeled tip depth. Release inside the lower ring.':'Place four paired passes in the highlighted order. Watch the edges draw together.'],['LOOP CONTROL','Follow the indicated direction, then pull right without releasing. Reverse direction for the second loop.'],['SIMULATION LIMITS','Adjust take-up to see thread tension change. The index is synthetic. Loop gestures do not verify knot security.']];
 for(const [label,description] of help){
  const box=document.createElement('div'),title=document.createElement('small'),text=document.createElement('p');
  title.textContent=label;text.textContent=description;box.append(title,text);el('help').append(box);
 }
 new ResizeObserver(()=>{quality.resize();dirty=true}).observe(canvas);
 let last=performance.now(),carry=0,finished=false;
 async function frame(now){
  carry+=Math.min(120,now-last);last=now;
  while(carry>=20){
   carry-=20;
   if(!paused&&!finished){
    if(live){
     const tips3=tips.flatMap(([x,y],i)=>[bound(x,-47,47),i?(tree.contact||drag?-2:3):tree.anchor?-2:3,bound(y,-29,29)]);
     try{
      const observation=await parent.engineStep(tick+1,tips3,tree.bleeding?(tree.contact?1:2):0);
      if(!parent.engineUID)return;
      tree.observe(observation.pulse);
      stats.live={tick:tick+1,pulse:observation.pulse,lossML:observation.pulse[5],peakN:Math.max(stats.live?.peakN||0,...observation.force)};
      stats.peakHR=Math.max(stats.peakHR,tree.hr);stats.minBP=Math.min(stats.minBP??tree.bp,tree.bp);
      if(!tick||tick%10===0)showFlow();
     }catch{
      toggle(true);failed=true;stats.engineFailed=true;el('pause').disabled=true;
      el('monitor').textContent='Engine disconnected · end this trial';return;
     }
     carry=0;
    }
    tick++;physics();record();finished=stats.completed;
    if(finished)parent.document.getElementById('status').textContent='Exercise complete · End & save for your report';
   }
  }
  if(dirty)redraw();
  requestAnimationFrame(frame);
 }
 update();record();requestAnimationFrame(frame);
}
