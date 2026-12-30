function start(mode){
 const m=new Phantom(mode,{...parent.drillOptions,live:!!parent.engineUID}),T=THREE,el=id=>document.getElementById(id);
 const checkpoint=parent.drillOptions?.checkpoint;
 if(checkpoint)m.repair.restore(checkpoint);
 window.lab=m;
 el('name').textContent=m.renal?'Kidney · Curved release':'Liver & gallbladder · Linear release';
 el('note').textContent=m.renal?'The curved seam sits below the red branch. Watch the middle bend.':'The green sac represents the gallbladder. Follow the straight seam above the red branch.';
 const route=m.plan?['Identify',...m.plan.zones,'Repair','Review'].map((name,i)=>{
  const part=document.createElement('span');
  part.textContent=(i+1)+'  '+name;el('caseRoute').append(part);return part;
 }):[];
 if(m.plan){el('caseRoute').hidden=false;el('name').textContent=m.plan.name+' · Assessed case'}
 const live=!!parent.engineUID;
 let solution=null,sent=0,failed=false;
 const canvas=document.querySelector('canvas'),scene=new T.Scene();
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
 const quality=adaptiveRender(renderer,canvas);
 const cam=new T.OrthographicCamera(-47,47,30,-30,1,200);
 cam.position.z=100;
 const light=new T.DirectionalLight(0xffe6d1,2.4);
 light.position.set(-20,42,55);
 const lamp=new T.PointLight(0xffefdc,0,100,2);
 lamp.position.set(0,0,38);scene.add(lamp);
 scene.add(light,new T.HemisphereLight(0xffeeee,0x76344b,1.35));
 function mesh(geo,color,flat=false){
  const obj=new T.Mesh(geo,flat?new T.MeshBasicMaterial({color}):
   new T.MeshStandardMaterial({color,roughness:.44,side:T.DoubleSide}));
  scene.add(obj);return obj;
 }
 function oval(x,y,z,a,b,c,col){
  const obj=mesh(new T.SphereGeometry(1,64,40),col);
  obj.scale.set(a,b,c);obj.position.set(x,y,z);return obj;
 }
 function tube(points,r,col){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  return mesh(new T.TubeGeometry(path,36,r,10,false),col);
 }
 function buildOrgan(renal){
  if(renal){
   const kidney=oval(-5,0,-15,33,26,13,0xa84946);
   const pos=kidney.geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    const z=pos.getZ(i),hilum=Math.max(x,0)*Math.exp(-y*y*11);
    pos.setXYZ(i,x-.57*hilum+.14*y,y*(1+.06*x),z*(1-.4*hilum+.035*Math.cos(12*y)));
   }
   // Shallow polar scallops and tapering branches around the renal sinus.
   if(m.exposure){
    for(let i=0;i<pos.count;i++){
     const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
     const ridge=.035*Math.cos(7*Math.atan2(y,x))*(x*x+y*y);
     pos.setXYZ(i,x*(1+ridge),y*(1+ridge),z*(1+.055*Math.sin(y*14)));
    }
    for(const sign of [-1,1])for(let i=0;i<3;i++){
     const y=sign*(5+6*i);
     tube([[16,-2,-6],[10,y*.5,-4],[3,y,-4],[-6,y+sign*2,-5]],.65-i*.1,0xdca87c);
    }
   }
   kidney.geometry.computeVertexNormals();
   oval(16,-2,-10,7,9,4,0xd6976b);
   for(const sign of [-1,1]){
    tube([[18,-2,-7],[15,sign*3,-7],[12,sign*7,-6],[6,sign*15,-10]],1.1,0xca966b);
    tube([[27,7,-9],[21,5,-6],[15,sign*8,-6],[7,sign*16,-11]],.72,0x983641);
   }
   tube([[18,-2,-7],[23,-6,-6],[26,-11,-7],[31,-19,-8],[32,-31,-9]],1.4,0xdbac7a);
   for(const [idx,col] of [0x993c49,0x4e6391].entries()){
    const y=7-idx*6;
    tube([[46,y-5,-10],[30,y,-9],[17,y,-9],[10,y*1.4,-9]],1.9,col);
   }
  }else{
   const liver=oval(-5,2,-17,38,24,15,0x913843);
   const pos=liver.geometry.attributes.position;
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    const z=pos.getZ(i),groove=Math.exp(-((x-.28+.09*y)**2)/.005);
    pos.setXYZ(i,x,y*(1-.34*x)+.22*x+.17*x*x+.14*groove*Math.max(0,-y),
     z*(1-.18*groove+.035*Math.cos(9*x+3*y)));
   }
   if(m.exposure){
    for(let i=0;i<pos.count;i++){
     const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
     const fissure=Math.exp(-((x+.28+.18*y)**2)/.004)*Math.max(0,-y);
     pos.setXYZ(i,x,y+.13*fissure,z*(1-.2*fissure+.028*Math.cos(15*y+3*x)));
    }
    for(const sign of [-1,1])for(let i=0;i<3;i++){
     const x=sign*(10+i*6);
     tube([[2,-3,-3],[x*.55,2,-3],[x,7+i*3,-4],[x+sign*4,12+i*3,-6]],.85-i*.16,0x854152);
    }
   }
   liver.geometry.computeVertexNormals();
   oval(18,7,-14,22,14,10,0x853541).rotation.z=.16;
   const sac=oval(26,-13,-6,5,11,5,0x709653);
   sac.rotation.z=.52;
   const sacPos=sac.geometry.attributes.position;
   for(let i=0;i<sacPos.count;i++){
    const y=sacPos.getY(i),taper=1-.44*y;
    sacPos.setXYZ(i,sacPos.getX(i)*taper+.26*y*y,y,sacPos.getZ(i)*taper);
   }
   sac.geometry.computeVertexNormals();
   tube([[4,28,-8],[5,20,-3],[6,10,-2],[7,2,-2]],.75,0xd19479);
   tube([[23,-5,-4],[19,-1,-3],[22,6,-3],[28,10,-6]],.78,0x9faa67);
   tube([[28,-8,-6],[24,-2,-4],[14,0,-5],[11,9,-7]],1.2,0x9faa67);
  }
 }
 buildOrgan(m.renal);
 // Outer edges remain fixed. Each side has its own vertices along the cut.
 const fibers=document.createElement('canvas');
 fibers.width=fibers.height=512;
 const pen=fibers.getContext('2d');
 pen.fillStyle='#fffbf9';pen.fillRect(0,0,512,512);
 for(let i=0;i<490;i++){
  const x=512*Math.sin(197*i)**2,y=512*Math.sin(33*i)**2;
  pen.beginPath();pen.moveTo(x,y);
  pen.bezierCurveTo(x+24,y-27,x+50,y+4,x+95,y-19);
  pen.strokeStyle=i%5?'#973b3815':'#73232923';
  pen.lineWidth=.6+i%4*.35;pen.stroke();
 }
 // Directional fine fibres vary by organ while keeping the exercise repeatable.
 for(let i=0;i<1400;i++){
  const x=(i*137.43)%512,y=(i*239.17)%512;
  const dy=m.renal?10*Math.sin(x*.012):4*Math.cos(y*.08);
  pen.beginPath();pen.moveTo(x,y);pen.quadraticCurveTo(x+10,y+dy,x+23,y+dy*.6);
  pen.strokeStyle=i%2?'#fff2e944':'#882a261a';pen.lineWidth=.7;pen.stroke();
 }
 const texture=new T.CanvasTexture(fibers);
 // Subtle lobular mottling on the organ surfaces.
 const tissue=fibers.cloneNode(),ctx=tissue.getContext('2d');
 ctx.fillStyle='#fff4f2';ctx.fillRect(0,0,512,512);
 for(let i=0;i<18000;i++){
  ctx.fillStyle=i%4?'#951a2810':'#791a2620';
  ctx.fillRect(512*Math.sin(i*12.71)**2,512*Math.cos(i*6.43)**2,2+i%4,1+i%3);
 }
 // Branching superficial markings share the organ UVs. Only the raised vessel is interactive.
 function branch(x,y,a,length,depth){
  const u=x+Math.cos(a)*length,v=y+Math.sin(a)*length;
  ctx.beginPath();ctx.moveTo(x,y);
  ctx.quadraticCurveTo((x+u)/2+5*Math.sin(a*6),(y+v)/2+4*Math.cos(a*5),u,v);
  ctx.strokeStyle='#730f2244';ctx.lineWidth=depth*.46;ctx.stroke();
  if(depth>1)for(const s of [-1,1])branch(u,v,a+s*.49,length*.73,depth-1);
 }
 for(let j=0;j<12;j++)branch(j*43,j%2?110:402,j%2?1.45:-1.74,54,5);
 const mottling=new T.CanvasTexture(tissue);
 function textureOrgan(o){
  if(o.geometry?.type!=='SphereGeometry')return;
  o.material.map=mottling;o.material.roughnessMap=mottling;
  o.material.roughness=m.renal?.52:.42;
  o.material.bumpMap=mottling;o.material.bumpScale=.18;
 }
 scene.children.forEach(textureOrgan);
 const rim=new T.DirectionalLight(0xafdeff,.52);
 rim.position.set(28,-15,9);scene.add(rim);
 const organParts=new Set(scene.children);
 // A deeper branching bed is visible through the separated edges and on inspection.
 const bed=m.renal?0xc88554:0x69885b;
 const trunk=m.sites.map(([x,y])=>[x,y-.35,-1.65]);
 tube(trunk,.68,bed);
 for(const i of [1,3,5,7]){
  const [x,y]=trunk[i],d=i%4===1?1:-1;
  const tip=[x+3,y+6*d,-2.1];
  tube([[x,y,-1.65],[x+1,y+3*d,-1.8],tip],.46,bed);
  for(const sign of [-1,1]){
   tube([tip,[x+3+sign*2,y+8*d,-2.5],[x+3+sign*3,y+11*d,-4]],.28,bed);
  }
 }
 // A separate camera layer keeps inspection independent of the exercise geometry.
 const anatomy=new T.Group();
 anatomy.position.z=-12;
 scene.add(anatomy);
 for(const part of [...scene.children]){
  if(!part.isMesh)continue;
  anatomy.attach(part);part.layers.set(1);
 }
 scene.children.filter(o=>o.isLight).forEach(o=>o.layers.enable(1));
 cam.layers.enable(1);
 let inRoom=false,renderRoom;
 el('briefBox').hidden=!m.team;
 el('brief').onclick=()=>{
  if(inRoom&&!paused&&m.brief()){dirty=true;display()}
 };
 el('dolly').oninput=el('orbit').oninput=()=>{dirty=true};
 el('room').onclick=()=>{
  if(!inRoom)m.stats.roomVisits++;
  inRoom=!inRoom;
  canvas.style.pointerEvents=inRoom?'none':'';
  el('room').textContent=inRoom?'Return to table':'Theatre';
  el('overview').hidden=!inRoom;
  el('exercise').hidden=inRoom;el('free').hidden=el('inspect').hidden=guided||inRoom;
  document.querySelector('.scopeTools').style.display=inRoom?'none':'';
  toggle(paused);el('room').blur();
 };
 // Inspect local geometry separately from the exercise model. Never serialize the file.
 let fitted=null,requestId=0,cells=null;
 el('transferMesh').onclick=()=>{
  if(!cells||!inspecting||live)return;
  parent.startVolume(cells);
 };
 function clearSurface(){
  requestId++;cells=null;el('transferMesh').hidden=true;
  if(fitted){
   anatomy.remove(fitted);fitted.geometry.dispose();fitted.material.dispose();fitted=null;
  }
  anatomy.children.forEach(part=>part.visible=true);
  el('pair').disabled=false;el('description').hidden=false;el('resetMesh').hidden=true;
  el('surfaceStatus').textContent='Inspection only · fitted to view · 2 MB max';
  dirty=true;
 }
 el('resetMesh').onclick=clearSurface;
 el('surfaceFile').onchange=async e=>{
  const file=e.target.files[0],id=++requestId;e.target.value='';
  if(!file||!inspecting)return;
  try{
   if(file.size>2000000)throw Error('Choose an OBJ under 2 MB.');
   const data=await file.text();
   if(id!==requestId||!inspecting)return;
   const parsed=readSurface(data),{vertices,faces,size,min}=parsed;
   const factor=Math.min(66/size[0],46/size[1],36/size[2]);
   const points=vertices.flatMap(p=>p.map((v,i)=>(v-min[i]-size[i]/2)*factor));
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(points,3));
   g.setIndex(faces.flat());g.computeVertexNormals();g.computeBoundingSphere();
   clearSurface();
   anatomy.children.forEach(part=>part.visible=false);
   fitted=new T.Mesh(g,new T.MeshStandardMaterial({color:0x4ac2b5,roughness:.53,side:T.DoubleSide}));
   el('pair').disabled=true;fitted.layers.set(1);anatomy.add(fitted);
   el('resetMesh').hidden=false;el('description').hidden=true;
   el('surfaceStatus').textContent=faces.length+' triangles · normalized · removed on return';
   if(!live){
    try{
     cells=prepareVolume(parsed,parent.drillOptions?.fine);
     el('transferMesh').hidden=false;
     el('surfaceStatus').textContent+=' · voxel copy ready';
    }catch(error){el('surfaceStatus').textContent+=' · Inspection only. '+error.message}
   }
   el('sectionDepth').value=0;dirty=true;
  }catch(err){
   if(id===requestId)el('surfaceStatus').textContent=err.message;
  }
 };
 function section(){
  const enabled=inspecting&&el('sectionMode').checked,svg=el('slice');
  svg.toggleAttribute('hidden',!enabled);
  el('scopeHelp').hidden=enabled;
  document.querySelector('.scopeTools').style.display=enabled||inRoom?'none':'';
  el('depthLabel').hidden=el('sectionKey').hidden=!enabled;
  el('landmarks').hidden=enabled||!!fitted;
  if(!enabled)return;
  el('sectionKey').hidden=!!fitted;
  const depth=+el('sectionDepth').value;
  el('planeValue').textContent=depth.toFixed(2)+' mm';
  anatomy.updateMatrixWorld(true);
  const paths=[];
  for(const part of anatomy.children){
   if(!part.visible)continue;
   const g=part.geometry,pos=g.attributes.position.clone().applyMatrix4(part.matrixWorld);
   const loops=sliceContours(pos.array,g.index?.array,depth-12);
   if(!loops.length)continue;
   const d=loops.map(loop=>'M'+loop.map(([x,y])=>x.toFixed(3)+','+(-y).toFixed(3)).join('L')+'Z').join('');
   const color=part.material.color.getHexString();
   const fill=part===fitted?'#349e99':['4e6391','983641','993c49'].includes(color)?'#'+color:
    part===anatomy.children[0]||color==='853541'?'#a74851':'#edb964';
   paths.push('<path d="'+d+'" fill="'+fill+'" stroke="#ffd4ba" stroke-width=".14" fill-rule="evenodd"/>');
  }
  svg.innerHTML='<defs><pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5V0H5" fill="none" stroke="#1a3849" stroke-width=".12"/></pattern></defs><rect x="-47" y="-30" width="94" height="60" fill="url(#grid)"/>'+paths.join('')+
   '<path d="M-41 25v1h10v-1" fill="none" stroke="#6fe7ce" stroke-width=".25"/><text x="-36" y="24" text-anchor="middle" font-size="1.5" fill="#6fe7ce">10 mm</text>';
  el('hint').textContent=paths.length?'Cross section · '+depth.toFixed(2)+' mm':'No intersection';
 }
 el('sectionMode').onchange=()=>{
  if(el('sectionMode').checked)m.stats.sections++;
  dirty=true;
 };
 el('sectionDepth').oninput=()=>{dirty=true};
 let inspecting=false,previousPause=false;
 el('description').textContent=m.renal?'View the kidney contour, central recess, vessels and branching collecting system. The tan tube descends from the recess.':
  'View the liver lobes, the pale fold between them and the tapered green sac with branching ducts.';
 let paired=false,other=null;
 const organs=['kidney','liver'];
 Object.assign(m.stats,{organsIdentified:0,organAttempts:0});
 function promptPair(prefix=''){
  const next=organs[m.stats.organsIdentified];
  el('pairPrompt').textContent=prefix+(next?'Select the '+next+'.':'Both organs identified.')+
   ' · '+m.stats.organsIdentified+' / 2 · Models shown separately for comparison.';
 }
 function setPair(enabled){
  if(enabled&&!other){
   other=new T.Group();other.position.z=-12;scene.add(other);
   const existing=new Set(scene.children);
   buildOrgan(!m.renal);
   for(const part of [...scene.children])if(part.isMesh&&!existing.has(part)){
    textureOrgan(part);other.attach(part);part.layers.set(1);
   }
  }
  if(enabled){
   requestId++; // Ignore a pending surface read after switching views.
   el('sectionMode').checked=false;
   promptPair();
  }
  // Omit the practice seam and its bed while comparing whole organs.
  if(!fitted)for(const part of anatomy.children)part.visible=!enabled||organParts.has(part);
  paired=enabled;
  anatomy.scale.setScalar(enabled?.47:1);
  anatomy.position.x=enabled?(m.renal?22:-22):0;
  if(other){
   other.visible=enabled;other.scale.setScalar(.47);
   other.position.x=-anatomy.position.x;other.rotation.y=anatomy.rotation.y;
  }
  el('pair').setAttribute('aria-pressed',enabled);
  el('pair').textContent=enabled?'Single organ':'Compare liver and kidney';
  el('single').hidden=enabled;el('pairPrompt').hidden=!enabled;
  dirty=true;
 }
 el('pair').onclick=()=>setPair(!paired);
 el('yaw').oninput=e=>{
  anatomy.rotation.y=+e.target.value*Math.PI/180;
  if(other)other.rotation.y=anatomy.rotation.y;
  dirty=true;
 };
 el('inspect').onclick=()=>{
  if(paired)setPair(false);
  if(!inspecting)previousPause=paused;else clearSurface();
  if(inspecting&&guided)el('inspect').hidden=true;
  inspecting=!inspecting;el('room').hidden=inspecting;
  el('inspect').textContent=inspecting?'Return to exercise':'Inspect anatomy';
  el('inspect').setAttribute('aria-pressed',inspecting);
  el('inspection').hidden=!inspecting;el('exercise').hidden=inspecting;
  el('pause').hidden=inspecting;el('free').hidden=guided||inspecting;
  if(inspecting)cam.layers.disable(0);else cam.layers.enable(0);
  anatomy.rotation.y=inspecting?+el('yaw').value*Math.PI/180:0;
  toggle(inspecting||previousPause||failed);el('inspect').blur();
 };
 const targets=m.renal?[
  ['ureter',0xdbac7a],['renal vein',0x4e6391],['renal artery',0x993c49]]:
  [['gallbladder',0x709653],['smaller liver lobe',0x853541],['larger liver lobe',0x913843]];
 const ray=new T.Raycaster();ray.layers.set(1);
 const guided=!!parent.drillOptions?.caseOrgan;
 const mark=m.stats.landmarks??={found:0,attempts:0,hints:0};
 const highlighted=[];
 el('landmarkHint').onclick=()=>{
  if(!inspecting||mark.found>=3||highlighted.length)return;
  for(const {material} of anatomy.children){
   if(material.color.getHex()!==targets[mark.found][1]||!material.emissive)continue;
   highlighted.push([material,material.emissive.clone()]);
   material.emissive.setHex(0x00c9bf);
  }
  if(highlighted.length){
   mark.hints++;dirty=true;el('landmarkHint').disabled=true;
   el('pickResult').textContent='Select the glowing structure. Rotate if needed.';
  }
 };
 function promptLandmark(){
  el('targetLabel').textContent=mark.found===targets.length?'All three identified':
   'Select the '+targets[mark.found][0]+' on the model.';
 }
 promptLandmark();
 canvas.addEventListener('click',e=>{
  if(!inspecting||el('sectionMode').checked)return;
  if(paired?m.stats.organsIdentified===2:fitted||mark.found===targets.length)return;
  const rect=canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),cam);
  if(paired){
   const hit=ray.intersectObjects([...anatomy.children.filter(p=>p.visible),...other.children],false)[0];
   if(!hit)return;
   const kidney=hit.object.parent===anatomy?m.renal:!m.renal;
   const name=kidney?'kidney':'liver',correct=name===organs[m.stats.organsIdentified];
   m.stats.organAttempts++;
   if(correct)m.stats.organsIdentified++;
   m.event('Organ identification · '+name+(correct?' correct':' retry'));
   promptPair(correct?'Correct. ':'Try again. ');
   return;
  }
  const hit=ray.intersectObjects(anatomy.children,false)[0];
  if(!hit)return;
  mark.attempts++;
  const [name,color]=targets[mark.found];
  const correct=hit.object.material.color.getHex()===color;
  if(correct){
   mark.found++;
   for(const [material,color] of highlighted)material.emissive.copy(color);
   highlighted.length=0;dirty=true;el('landmarkHint').disabled=false;
   if(guided&&mark.found===3){
    el('landmarkHint').hidden=true;el('inspect').disabled=false;el('inspect').textContent='Begin release';
    el('scopeHelp').textContent='Select Begin release above to start the clock.';
   }
  }
  m.event((correct?'Identified ':'Retry ')+name);
  el('pickResult').textContent=(correct?'Correct · ':'Try another visible structure · ')+mark.found+' / 3';
  promptLandmark();
 });
 const organ=anatomy.children[0],skin=organ.geometry.attributes.position,rest=skin.array.slice();
 const weights=Array.from({length:skin.count},(_,i)=>{
  const x=rest[i*3]*organ.scale.x+organ.position.x,y=rest[i*3+1]*organ.scale.y+organ.position.y;
  return Math.exp(-((x+12)**2+(y-9)**2)/350)*Math.max(0,rest[i*3+2]);
 });
 let previousShift=0,previousDent='';
 const centres=weights.map((_,i)=>[rest[i*3]*organ.scale.x+organ.position.x,rest[i*3+1]*organ.scale.y+organ.position.y]);
 function depression(x,y){
  if(!m.dent)return 0;
  const a=(x-m.dentSite[0])**2+(y-m.dentSite[1])**2;
  return a>225?0:m.dent*Math.exp(-a/28);
 }
 function flex(){
  const key=[m.lateral,m.dent,...m.dentSite].join('/');
  if(previousShift===m.organShift&&previousDent===key)return;
  previousDent=key;
  previousShift=m.organShift;
  for(let i=0;i<skin.count;i++){
   const d=m.organShift*weights[i];
   skin.setXYZ(i,rest[i*3]+m.lateral*weights[i]/organ.scale.x,rest[i*3+1]+d/organ.scale.y,rest[i*3+2]+(.55*d-.45*depression(...centres[i])*Math.max(0,rest[i*3+2]))/organ.scale.z);
  }
  skin.needsUpdate=true;organ.geometry.computeVertexNormals();
 }
 const cols=168,rows=42;
 const sheets=[1,-1].map(side=>{
  const g=new T.PlaneGeometry(56,16,cols,rows);
  const sheet=mesh(g,side>0?0xe29278:0xcc7666);
  sheet.material.map=texture;
  sheet.material.bumpMap=texture;sheet.material.bumpScale=.08;
  sheet.frustumCulled=false;
  // The exposed edge follows the current surface along each column.
  const bands=m.repair?(m.renal?[0xf5ac84,0xa44746,0x652739]:[0xffba99,0xad5455,0x6d263a]).map(color=>{
   const strip=mesh(new T.PlaneGeometry(56,1,cols,1),color);
   strip.frustumCulled=false;strip.visible=false;return strip;
  }):[];
  return {side,g,bands,indices:g.index.array.slice(),cut:new Set()};
 });
 // Remove faces in material space, testing the current deformed surface.
 let processed=0;
 function incise(){
  const points=m.statsPath.slice(processed).map((p,i)=>[p[1],p[2],(m.stats.widths[processed+i]/2)**2]);
  if(!points.length)return;
  processed+=points.length;
  for(const {g,indices,cut} of sheets){
   const a=g.attributes.position;
   const kept=[];
   for(let k=0;k<indices.length;k+=3){
    if(cut.has(k))continue;
    const i=indices[k],j=indices[k+1],l=indices[k+2];
    const x=(a.getX(i)+a.getX(j)+a.getX(l))/3,y=(a.getY(i)+a.getY(j)+a.getY(l))/3;
    if(points.some(p=>(p[0]-x)**2+(p[1]-y)**2<p[2])){
     cut.add(k);m.stats.removedFaces++;
    }else kept.push(i,j,l);
   }
   g.setIndex(kept);
  }
 }
 function surface(x,y){
  if(!solution)return 0;
  const u=clamp(x/8+8,0,15.999),v=clamp(y/8+5,0,9.999);
  const i=Math.floor(u),j=Math.floor(v),n=j*17+i,a=u-i,b=v-j;
  const d=solution.um;
  return ((1-b)*((1-a)*d[n]+a*d[n+1])+b*((1-a)*d[n+17]+a*d[n+18]))/1000;
 }
 function deform(){
  const press=repair?.active?repair.compression.reduce((sum,v,i)=>sum+v/(1+i),0):0;
  const squeeze=m.squeezing?m.clipPoint(m.count,m.squeezing):null;
  for(const {side,g,bands} of sheets){
   const a=g.attributes.position;
   for(let col=0;col<=cols;col++){
    const x=56*col/cols-28,gap=m.gap(x),width=m.width(x,side);
    for(let row=0;row<=rows;row++){
     const v=row/rows,base=m.line(x)+side*width*v;
     const influence=m.held&&side>0?Math.exp(-((x+12)**2)/105)*clamp((base-m.line(x))/(9-m.line(x)),0,1):0;
     const y=base+side*gap*(1-v)**2+influence*(m.tips[0][1]-9);
     const pinch=squeeze?1.25*(m.hold/25)*Math.exp(-((x-squeeze[0])**2+(y-squeeze[1])**2)/5):0;
     const sink=press>.001?press*Math.exp(-((x-m.tips[1][0])**2+(y-m.tips[1][1])**2)/9):0;
     const dz=surface(x,y)-sink-pinch-depression(x+influence*(m.tips[0][0]+12),y);
     a.setXYZ(row*(cols+1)+col,x+influence*(m.tips[0][0]+12),y+dz*.35,dz+
       .6*Math.cos(x*.1)+.15*Math.sin(x*.72+v*6)*v+influence*m.pull*.45+gap*(1-v)*.42);
    }
   }
   a.needsUpdate=true;g.computeVertexNormals();
   bands.forEach((strip,k)=>{
    strip.visible=m.count>0;
    if(!strip.visible)return;
    const p=strip.geometry.attributes.position;
    for(let i=0;i<=cols;i++){
     const x=a.getX(i),space=m.gap(x);
     for(let j=0;j<2;j++){
      const depth=repair.layers[k+j-1]??0;
      const spread=space*Math.sqrt(depth/9);
      p.setXYZ(i+j*(cols+1),x,a.getY(i)-side*spread,a.getZ(i)-depth);
     }
    }
    p.needsUpdate=true;strip.geometry.computeVertexNormals();
   });
  }
 }
 if(m.branch){
  tube(m.branch.map(([x,y])=>[x,y,2]),.7,0xcf243b);
  el('note').textContent='Assessment · Keep the full blade clear of both raised red vessels.';
 }
 tube(m.vessel.map(([x,y])=>[x,y,2]),1.15,0xb0122b);
 const mint=0x62ffe1,amber=0xffbc4c;
 function ring(r,c){
  return mesh(new T.RingGeometry(r-.32,r,48),c,true);
 }
 const sites=m.sites.map(([x,y])=>{
  const mark=ring(1.15,0xffeedc);mark.position.set(x,y,7);return mark;
 });
 const target=ring(2.2,amber),handle=ring(2.6,mint),guide=ring(3,mint);
 const ties=m.stats.layered?m.sites.map(([x,y])=>{
  const tie=mesh(new T.CylinderGeometry(.4,.4,1,10),0xffcf96);
  tie.position.set(x,y,1.7);return tie;
 }):[];
 // One instanced draw for 324 half-blocks. Intact pairs meet at the midline.
 let blocks,lastRevision=-1;
 if(m.recheck){
  el('biteSettings').hidden=false;
  el('bite').onchange=e=>{m.bite=+e.target.value;e.target.blur();dirty=true;display()};
  blocks=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.64}),324);
  blocks.frustumCulled=false;scene.add(blocks);
 }
 const transform=new T.Object3D(),shade=new T.Color();
 function updateBlocks(){
  for(let i=0;i<162;i++){
   const link=Math.floor(i/18),layer=i%3;
   const x=m.sites[link][0]+(Math.floor(i/3)%6-2.5)*.48,y=m.line(x);
   const inner=m.seam.offset[i],outer=Math.max(inner+.2,2.2+m.gap(x));
   shade.setHex([link===m.count?0xffd58c:0xe7a68c,0xd48071,0xa14946][layer]);
   for(let side=0;side<2;side++){
    const mid=y+(side?1:-1)*(inner+outer)/2;
    const dent=m.dent*Math.max(0,1-distance(m.dentSite,[x,mid])/4);
    transform.position.set(x,mid,2.6-layer-dent*.4);
    transform.scale.set(.46,outer-inner,1);
    transform.updateMatrix();blocks.setMatrixAt(2*i+side,transform.matrix);
    blocks.setColorAt(2*i+side,shade);
   }
  }
  blocks.instanceMatrix.needsUpdate=blocks.instanceColor.needsUpdate=true;
  lastRevision=m.seam.revision;
  canvas.dataset.divided=m.stats.divided;
  canvas.dataset.separated=m.seam.cut;
 }
 const course=m.clipLinks.length>0;
 const fixtures=[];
 if(m.team)el('courseStatus').hidden=false;
 const membranes=m.team?m.sites.map(([x,y])=>[0xffdcc0,0xc491cd,0x78c9ef].map((color,j)=>
  oval(x,y,3.8-j*.48,2.8-j*.35,2.2-j*.22,.36,color))):[];
 el('jaw').oninput=e=>{m.angle=+e.target.value;dirty=true;display()};
 el('jaw').onchange=e=>e.target.blur();
 if(m.flowCourse)el('note').textContent=m.renal?'Renal flow control · curved path · secure links 3 and 6.':'Hepatic flow control · linear path · secure links 2, 5 and 8.';
 if(course){
  el('tool').add(new Option('Clip applier','clip'));
  el('courseStatus').hidden=false;
  for(const link of m.clipLinks){
   const i=link-1,[x,y]=m.sites[i];
   for(const side of [-1,1]){
    const [cx,cy]=m.clipPoint(i,side);
    const vessel=tube([[0,0,0],[cx-x,cy-y,0],[side*.8,side*4,-1]],.55,0xad1b36);
    vessel.position.set(x,y,3);
    const stump=tube([[x,y+side*1.55,3],[cx,cy,3],[x+side*.8,y+side*4,2]],.55,0x942437);
    const marker=ring(1.35,mint);marker.position.set(cx,cy,8);
    const clip=mesh(new T.BoxGeometry(2.6,.72,.7),0xe4f4ff);
    clip.position.set(cx,cy,4);clip.rotation.z=side*.14;
    fixtures.push({link,side,vessel,stump,marker,clip});
   }
  }
 }
 el('free').disabled=m.stats.layered||m.recovery;
 if(m.recovery){
  el('free').style.display='none';
  el('note').textContent=(m.renal?'Renal':'Hepatic')+' recovery · staged leak at link '+m.stats.leakAt+' · pressure, seal, clear and verify.';
 }
 if(m.stats.layered)el('free').style.display='none';
 const drops=new T.InstancedMesh(new T.SphereGeometry(1,8,6),new T.MeshStandardMaterial({color:0xc31b35,roughness:.21}),16);
 drops.frustumCulled=false;scene.add(drops);
 const bead=new T.Object3D(),destination=new T.Vector3();
 // Reuse one radial texture and a fixed sprite pool across every seal.
 const fog=document.createElement('canvas');fog.width=fog.height=64;
 const brush=fog.getContext('2d'),fade=brush.createRadialGradient(32,32,0,32,32,32);
 fade.addColorStop(0,'#e4edf6');fade.addColorStop(1,'#e4edf600');
 brush.fillStyle=fade;brush.fillRect(0,0,64,64);
 const mist=new T.CanvasTexture(fog);
 const plume=Array.from({length:12},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({map:mist,transparent:true,depthWrite:false}));
  puff.visible=false;scene.add(puff);return puff;
 });
 function showSmoke(){
  for(let i=0;i<plume.length;i++){
   const puff=plume[i];
   puff.visible=m.smoke>0;
   if(!puff.visible)continue;
   const age=(m.tick/120+i/12)%1,drift=age*(m.suction?3:12);
   puff.position.set(m.source[0]+drift*(.35+.32*Math.sin(i*7+m.tick*.04)),
    m.source[1]+drift,8+age*4);
   puff.scale.setScalar(6+age*13);
   puff.material.opacity=.28*m.smoke*Math.sin(Math.PI*age);
  }
 }
 function flow(){
  drops.visible=!!m.wound||!!(m.suction&&m.volume);
  if(!drops.visible)return;
  const [x,y]=m.wound||m.poolSite;
  const draining=m.suction&&distance(m.tips[1],[x,y])<=3;
  const extent=Math.sqrt(m.volume)*2.4;
  drops.count=draining?16:Math.max(2,Math.round(12*m.flowRate));
  for(let i=0;i<drops.count;i++){
   const a=i*2.39996,t=(m.tick/31+i/16)%1;
   const f=draining?1-t:t,r=f*extent;
   const size=.12+.28*Math.sin(t*Math.PI);
   bead.position.set(x+Math.cos(a)*r,y+.76*Math.sin(a)*r,5.7+1.2*Math.sin(t*Math.PI));
   if(draining)bead.position.lerp(destination.set(...m.tips[1],9),t);
   bead.scale.set(size,size,size*1.4);bead.updateMatrix();drops.setMatrixAt(i,bead.matrix);
  }
  drops.instanceMatrix.needsUpdate=true;
 }
 const outerPool=oval(0,0,4.5,1,1,.25,0x72152b);
 outerPool.material.roughness=.28;
 const blood=oval(0,0,6,1,1,.7,0x9b001c);
 const edge=blood.geometry.attributes.position;
 for(let i=0;i<edge.count;i++){
  const a=Math.atan2(edge.getY(i),edge.getX(i));
  const f=1+.08*Math.cos(5*a)+.055*Math.sin(8*a);
  edge.setXYZ(i,edge.getX(i)*f,edge.getY(i)*f,edge.getZ(i));
 }
 blood.geometry.computeVertexNormals();blood.material.roughness=.24;
 // Paired folds slide apart at the active attachment.
 const folds=m.exposure?[-1,1].map(side=>{
  const flap=oval(0,0,3,4.8,1.3,.86,side>0?0xca7564:0xb85f59);
  flap.material.map=texture;
  return {flap,side};
 }):[];
 const focus=ring(3.1,0xff4755);
 const scars=[],seals=[];
 let lastWound=null;
 const tools=[mint,amber].map((col,i)=>{
  const shaft=mesh(new T.CylinderGeometry(1.12,1.12,1,24),0x7490a3);
  const joint=oval(0,0,12,1.4,1.4,1.1,col);
  const jaws=[-1,1].map(()=>mesh(new T.BoxGeometry(.55,4,.68),0xe2e9f3));
  return {shaft,joint,jaws};
 });
 const probe=oval(0,0,11,1.7,1.7,1.25,0x85e5ce);
 const stem=mesh(new T.CylinderGeometry(.62,.62,4,16),0x9fbfc5);
 const cannula=mesh(new T.CylinderGeometry(.76,.76,4,20),0x8bded8);
 const washPool=oval(0,0,5,1,1,.4,0x69d9ed);
 washPool.material.transparent=true;washPool.material.opacity=.52;
 const nozzle=mesh(new T.CylinderGeometry(.32,.48,2,12),0x68f5ef);
 const jet=Array.from({length:7},()=>oval(0,0,10,.22,.22,.22,0xacefff));
 const aimRing=ring(1.6,mint);
 const aimLine=mesh(new T.BoxGeometry(.18,4,.1),mint,true);
 function drawWash(){
  const s=m.stats;
  washPool.visible=m.lavage&&s.rinsePool>0;
  nozzle.visible=m.washing&&s.tool==='suction';
  aimLine.visible=aimRing.visible=m.washing&&s.sectors<3;
  if(m.flushing&&m.wound){
   jet.forEach((d,i)=>{
    const t=((m.tick+i)%7)/7;
    d.visible=true;d.position.set(m.wound[0]+3*t,m.wound[1]+2*Math.sin(t*Math.PI),12-6*t);
   });
   return;
  }
  if(!m.washing){for(const drop of jet)drop.visible=false;return}
  const [x,y]=m.washSite,[u,v]=m.tips[1],rad=Math.PI/180;
  const a=m.nozzle*rad,r=Math.sqrt(s.rinsePool)*4;
  washPool.position.set(x,y,6);washPool.scale.set(r,r*.74,.4);
  nozzle.position.set(u+Math.sin(a),v-Math.cos(a),14);nozzle.rotation.z=a;
  if(aimRing.visible){
   const targetAngle=m.aim*rad;
   aimLine.rotation.z=targetAngle;
   aimLine.position.set(x+4*Math.sin(targetAngle),y-4*Math.cos(targetAngle),10);
   aimRing.position.set(x+7*Math.sin(targetAngle),y-7*Math.cos(targetAngle),10);
   aimRing.material.color.setHex(m.onAim?mint:amber);
  }
  jet.forEach((d,i)=>{
   d.visible=m.rinsing;
   const t=((m.tick+i)%7)/7;
   d.position.set(u+(2+t*5)*Math.sin(a),v-(2+t*5)*Math.cos(a),14-7*t*t);
  });
 }
 const inlet=oval(0,0,13,.75,.75,.35,0x123341);
 const pad=oval(0,0,12,1.8,2.5,.78,0xc8dbe1);
 let feedKey='',feedDraws=0,nextRoomFrame=0;
 let lastMesh,shapeKey='',deformations=0,viewKey='',renders=0;
 const repair=m.repair;
 el('circulation').hidden=!repair;
 el('bloodState').textContent='Awaiting first observation';
 let repairKey='',repairPointer=null;
 const sutures=[];
 el('biteDepth').oninput=e=>{
  if(!paused&&repair?.setDepth(+e.target.value)){dirty=true;display()}
 };
 function tissueView(){
  const r=repair,n=r.needle,d=r.data.tissue;
  el('tissuePanel').hidden=!n.target||r.blocked;
  el('seal').hidden=true;
  el('swap').hidden=true;
  el('aspirate').hidden=!!m.wound||!r.blocked||!m.volume;
  if(r.blocked){
   el('phase').textContent='VESSEL CONTACT  /  PASS STOPPED';
   el('task').textContent=m.wound?'Control simulated bleeding':'Clear the field';
   el('cue').textContent=m.wound?'Release the needle and hold pressure until flow stops.':'Hold suction to empty the simulated pool. The guide depth will reset.';
   el('hint').textContent='Flow '+m.flowRate.toFixed(2)+' /s · Pool '+m.volume.toFixed(2);
   return;
  }
  if(!n.target)return;
  if(r.message)el('cue').textContent=r.message;
  const slider=el('biteDepth');
  slider.disabled=paused||r.drawing;slider.value=r.depth;
  el('depthChoice').textContent=r.depth.toFixed(1);
  el('depthGoal').textContent='Guide '+n.depthTarget.toFixed(1)+' ± 0.5';
  const [a,b]=r.layers;
  const bed=(id,h,c)=>el(id).setAttribute('d','M0 8H250V'+h+'H220Q165 '+(h+c*15)+' 100 '+h+'H0Z');
  bed('middleBed',8+b*11,r.compression[1]);
  bed('outerBed',8+a*11,r.compression[0]);
  el('midLayer').textContent=m.renal?'Cortex':'Outer tissue';
  el('deepLayer').textContent=m.renal?'Medulla':'Deep tissue';
  el('buried').setAttribute('cy',8+11*r.vessel.depth);
  el('buried').setAttribute('r',11*r.vessel.radius);
  el('depthPath').setAttribute('d','M126 8L192 '+(8+11*r.depth));
  const tip=r.tip??[n.target[0],6,0];
  el('needlePoint').setAttribute('cx',126+11*(tip[0]-n.target[0]));
  el('needlePoint').setAttribute('cy',8-11*tip[2]);
  el('layerLoad').textContent='Depth '+(-tip[2]).toFixed(1)+' · Load index '+r.load.toFixed(2)+' · Hits '+d.hits.length;
 }
 function drawRepair(){
  if(!repair?.active)return;
  handle.visible=false;
  const n=repair.needle,d=repair.data;
  const id=[n.pass,n.loops,n.tension,m.done,repair.blocked].join('/');
  if(id===repairKey)return;
  repairKey=id;
  for(const part of sutures){scene.remove(part);part.geometry.dispose();part.material.dispose()}
  sutures.length=0;
  for(const {x,rows} of d.paths){
   // Bites stay at the same material row on both deforming sheets.
   const y=m.line(x),g=m.gap(x);
   const endpoints=[-1,1].map(side=>{
    const width=m.width(x,side);
    const hi=rows[side===-1?0:1];
    return [x,y+side*(width*hi+g*(1-hi)**2),1.3];
   });
   sutures.push(tube([endpoints[0],[x+.45,y,2.8-.35*d.loops],endpoints[1]],.23,0x144047));
   for(const p of endpoints)sutures.push(oval(...p,.45,.45,.4,0x18333f));
  }
  if(m.done){
   sutures.push(tube([[-2,1,2],[0,0,2.5],[1,1,2],[0,2,2],[0,0,2.5],[2,-1,2]],.26,0x134856));
   return;
  }
  const path=Array.from({length:49},(_,i)=>{
   const t=i*Math.PI/48;
   return n.target?repair.world([n.target[0]+6*Math.sin(t),6*Math.cos(t),6]):
    [10*Math.cos(t*2),10*Math.sin(t*2)*n.direction,6];
  });
  if(repair.blocked)return;
  const start=ring(1.4,amber),end=ring(1.25,mint);
  start.position.set(...path[0]);end.position.set(...(n.target?path[48]:[18,0,6]));
  sutures.push(start,end,tube(path,.105,n.tension?mint:amber));
 }
 function draw(){
  // The section is drawn from the current mesh without a hidden WebGL pass.
  if(inspecting&&el('sectionMode').checked)return;
  // The membrane depends on traction and cut count, independently of scope and tool motion.
  const key=[repair?.compression.map(c=>Math.round(100*c)),repair?.tip,repair?.data.paths.length,repair?.data.loops,m.aperture,m.stats.middleLayers,m.stats.divided,m.probing,m.recoil,m.hold,m.opening,m.stats.surfaceLayers,m.stats.layers,m.count,m.held,...m.tips[0],m.dent,...m.dentSite].join('/');
  if(m.recheck&&(shapeKey!==key||lastRevision!==m.seam.revision))updateBlocks();
  if(solution?.um!==lastMesh||shapeKey!==key){deform();lastMesh=solution?.um;shapeKey=key;canvas.dataset.deformations=++deformations}
  flex();incise();

  sites.forEach((p,i)=>p.visible=!m.clearing&&i>m.count);
  for(const {flap,side} of folds){
   flap.visible=!!m.target&&!m.wound&&!m.clearing;
   if(!flap.visible)continue;
   const [x,y]=m.target;
   const angle=Math.atan2(m.line(x+1)-m.line(x-1),2),spread=side*(1+2.7*m.aperture);
   flap.position.set(x-spread*Math.sin(angle),y+spread*Math.cos(angle),3+m.aperture*.7);
   flap.rotation.z=angle;flap.scale.y=1.3-.45*m.aperture;
  }
  target.visible=!!m.target&&!m.clearing&&!m.wound&&!m.free;
  if(m.target)target.position.set(...m.target,8);
  handle.position.set(...(m.held?m.tips[0]:m.anchor),10);
  guide.position.set(...m.guide,9);
  guide.material.color.setHex(m.stats.layered?0xffffff:mint);
  guide.visible=!m.ready&&!m.done&&!!m.target;
  target.scale.setScalar(1-.45*m.recoil);
  target.material.color.setHex(m.slicing?mint:m.superficial?0xfde8bc:m.needsLayer?0x7edaff:amber);
  if(course){
   if(m.pendingClips.length||m.checking)target.visible=false;
   for(const {link,side,vessel,stump,marker,clip} of fixtures){
    const active=link===m.count+1;
    clip.visible=m.stats.clips.some(c=>c.link===link&&c.side===side);
    marker.visible=active&&m.ready&&!m.needsLayer&&!m.wound&&!m.clearing&&!clip.visible;
    vessel.visible=active&&!m.needsLayer;
    if(m.flowCourse&&active){
     const compression=m.compression(side);
     vessel.scale.x=vessel.scale.z=1-.84*compression;
     vessel.material.color.setHex(compression===1?0x663945:0xc22238);
     marker.material.color.setHex(m.aligned?mint:amber);
     if(clip.visible)clip.rotation.z=m.stats.clips.find(c=>c.link===link&&c.side===side).angle*Math.PI/180;
    }
    stump.visible=link<=m.count;
   }
  }
  membranes.forEach((stack,i)=>stack.forEach((part,j)=>{
   part.visible=i>m.count||(i===m.count&&m.needsLayer&&j>=m.plane);
   if(i===m.count&&j===m.plane){
    part.scale.x=(2.8-j*.35)*(1-m.opening/22);
    part.position.y=m.sites[i][1]+m.opening*.11;
   }
  }));
  ties.forEach((tie,i)=>{
   tie.visible=i>=m.count;
   if(course){
    const surface=i>=m.stats.surfaceLayers;
    tie.material.color.setHex(surface?0xf7d0a9:0x9ec8de);
    tie.scale.z=surface?2:1;
   }
   tie.scale.y=2.4+2*m.gap(m.sites[i][0]);
   tie.scale.x=i===m.count?1-.55*(m.needsLayer?m.opening/20:1):1;
  });
  focus.material.color.setHex(m.heat?0xffdf66:0xff4755);
  focus.scale.setScalar(1-m.heat/55);
  focus.visible=!!m.wound||m.clearing;
  if(m.washing)focus.material.color.setHex(mint);
  flow();showSmoke();drawWash();
  outerPool.visible=m.peripheral>.005;
  blood.visible=!!m.wound||m.volume>0;
  if(blood.visible){
   const at=m.wound||m.poolSite;
   if(m.exposure){
    const dilution=m.volume?m.stats.rinsePool/m.volume:0;
    blood.material.color.setHex(0x9b001c).lerp(washPool.material.color,dilution);
    outerPool.material.color.copy(blood.material.color);
   }
   const radius=Math.sqrt(m.peripheral)*4;
   outerPool.position.set(at[0]+radius*.28,at[1]-radius*.34,4.6);
   outerPool.scale.set(radius*.95,radius*.8,.3);
   const r=.65+Math.sqrt(m.volume-m.peripheral)*2.55+.17*m.flowRate;
   blood.position.set(...at,5);const ripple=(m.suction?.09:.035*m.flowRate)*Math.sin(m.tick*.35);
   blood.scale.set(r*(1+ripple),r*.78/(1+ripple),.68);
   blood.rotation.z=.13*Math.sin(m.tick*.12);
   focus.position.set(...at,9);
   if(!m.wound)focus.material.color.setHex(mint);
  }
  if(m.stats.seals>seals.length&&lastWound){
   const cap=oval(...lastWound,4,1.65,1.4,.65,0x692a20);
   seals.push(cap);
  }
  if(m.wound){
   lastWound=m.wound;

  }
  while(scars.length<m.marks.length){
   const [x,y]=m.marks[scars.length];
   scars.push(tube([[x-1,y-.8,7],[x+1,y+.8,7]],.3,0x65111d));
  }
  tools.forEach(({shaft,joint,jaws},i)=>{
   const [x,y]=m.tips[i];
   const [base,port,wrist]=shaftAxis(m.tips[i],i,m.wrist,m.left);
   joint.position.set(...base,12);
   shaft.material.color.setHex(m.shaftHit||m.tick<m.stopUntil?0xff744e:0x7490a3);
   const sx=port[0]-base[0],sy=port[1]-base[1];
   shaft.rotation.z=Math.atan2(-sx,sy);shaft.scale.y=Math.hypot(sx,sy);
   shaft.position.set(joint.position.x+sx/2,joint.position.y+sy/2,12);
   const bipolar=i&&m.stats.tool==='bipolar';
   if(i){
    probe.visible=stem.visible=m.stats.tool==='probe';
    probe.position.set(x,y,11-m.dent);
    probe.scale.z=1.25-.13*m.dent;
    stem.rotation.z=wrist;stem.position.set(x-2*Math.sin(wrist),y+2*Math.cos(wrist),11);
    cannula.visible=inlet.visible=m.stats.tool==='suction';
    cannula.rotation.z=wrist;cannula.position.set(x-2*Math.sin(wrist),y+2*Math.cos(wrist),12);
    inlet.position.set(x,y,13);
    pad.visible=m.stats.tool==='pad';pad.rotation.z=wrist;
    pad.position.set(x+1.6*Math.sin(-wrist),y+1.6*Math.cos(wrist),12);
   }
   jaws.forEach((j,k)=>{
    j.visible=!i||(!pad.visible&&!cannula.visible&&!probe.visible);
    const clipping=i&&m.stats.tool==='clip';
    j.material.color.setHex(clipping?mint:bipolar?(m.energy?0xffad48:0x63cdf7):0xe2e9f3);
    j.scale.x=clipping?1.9:bipolar?1.45:1;
    const a=wrist+(k?1:-1)*(i&&m.slicing?.29-.25*m.sliceTicks/m.cutDuration:clipping&&m.flowCourse?.3-.26*m.hold/25:bipolar?.11:((i?m.tick-lastCut<9:m.held)?.075:.29));
    // Rotate around the tool's long axis while keeping the hinge and tip centred.
    j.rotation.set(0,clipping&&m.flowCourse?m.angle*Math.PI/180:0,wrist,'ZYX');
    j.rotateZ(a-wrist);
    j.position.set(0,-2,0).applyQuaternion(j.quaternion).add(joint.position);
   });
  });
  drawRepair();
  quality.beforeDraw();canvas.dataset.renders=++renders;
  if(inRoom){
   renderRoom??=buildTheatre(T,renderer);
   const next=[key,m.stats.briefings,m.stats.rinsePool,m.smoke,m.lateral,m.organShift,m.volume,m.heat,m.stats.tool,m.tick-lastCut<9].join('/');
   const refresh=live||!!m.wound||feedKey!==next;
   renderRoom(+el('orbit').value*Math.PI/180,m,paused,scene,cam,refresh,+el('dolly').value/10);
   if(refresh)canvas.dataset.feeds=++feedDraws;
   feedKey=next;
  }else{feedKey='';renderer.render(scene,cam)}
 }
 let stroke=null;
 function swap(){
  if(paused||m.done||inRoom)return;
  stroke=null;m.equip(m.previousTool);dirty=true;display();
 }
 el('swap').onclick=()=>{swap();el('swap').blur()};
 el('blade').onchange=e=>{
  m.widthMM=+e.target.value;m.event('Blade '+m.widthMM+' mm');e.target.blur();
 };
 el('tool').onchange=e=>{
  stroke=null;m.equip(e.target.value);e.target.blur();dirty=true;display();
 };
 el('free').onclick=()=>{
  m.free=!m.free;dirty=true;display();m.event(m.free?'free cut':'guided cut');
  el('free').setAttribute('aria-pressed',m.free);
  el('free').textContent=m.free?'Back to guide':'Free cut';
  el('free').blur();
 };
 el('nozzle').oninput=e=>{m.nozzle=+e.target.value;dirty=true;display()};
 el('rinse').onpointerdown=e=>{
  if(!paused&&m.startRinse())e.target.setPointerCapture(e.pointerId);
  dirty=true;
 };
 el('rinse').onlostpointercapture=()=>{m.rinsing=false;dirty=true};
 el('flush').onpointerdown=e=>{
  if(!paused&&m.flush())e.target.setPointerCapture(e.pointerId);
 };
 el('flush').onlostpointercapture=()=>{m.flushing=m.suction=false;dirty=true};
 el('aspirate').onpointerdown=e=>{
  if(!paused){m.aspirate();e.target.setPointerCapture(e.pointerId)}
 };
 el('aspirate').onlostpointercapture=()=>{m.suction=false;el('aspirate').blur()};
 el('seal').onpointerdown=e=>{
  if(!paused&&m.wound&&m.requireTool('bipolar')){
   if(!m.move(1,...m.wound))return;
   m.energy=true;e.target.setPointerCapture(e.pointerId);
  }
 };
 el('seal').onlostpointercapture=()=>{m.energy=false;el('seal').blur()};
 el('events').hidden=live||!!m.plan||m.emergencyMode;
 if(m.emergencyMode){
  el('name').textContent=(m.renal?'Kidney':'Liver')+' · Emergency response';
  el('note').textContent='Offline exercise · Simulated time and demo signals only.';
  el('crisis').hidden=false;
  for(const id of ['room','inspect','free','swap','tool'])el(id).hidden=true;
  el('tool').parentElement.style.display='none';
  for(const [id,choice] of Object.entries({trigger:'start',callTeam:'team',defer:'continue',escalate:'escalate'})){
   el(id).onclick=()=>{
    if(paused||m.done)return;
    if(choice==='start')m.beginEmergency();else m.emergencyDecision(choice);
    dirty=true;
   };
  }
 }
 function emergencyPanel(){
  const e=m.stats.emergency;
  el('trigger').hidden=!!e;
  el('trigger').disabled=paused;
  el('escalate').hidden=!e||!!e.escalation||e.clear!==null;
  el('instructorLabel').hidden=!!e&&el('escalate').hidden;
  el('callTeam').hidden=!e||e.team!==null;
  el('defer').hidden=!e||e.team!==null||e.errors>=10;
  for(const id of ['callTeam','defer','escalate'])el(id).disabled=paused;
  el('phase').textContent='DEMO  /  '+(e?((m.tick-e.start)/50).toFixed(1)+' s':'READY');
  el('task').textContent=!e?'Awaiting instructor':m.done?'Response complete':m.wound?
   (e.returned!==null?'Secondary leak':'Active leak'):m.volume?'Clear the pool':e.team===null?'Team decision pending':'Observe recovery';
  el('cue').textContent=!e?'Start the drill when ready. The response clock starts with the leak.':
   m.done?'End & save to review the timeline and score.':m.wound?(e.team===null?'Choose a team response and hold pressure to control the simulated leak.':'Support requested. Hold pressure to control the simulated leak.'):
   m.volume?'Hold suction until the pool is empty.':e.escalation&&e.returned===null?'Watch for a second leak.':
   e.team===null?'Request support to restore the oxygen signal.':'Wait for two stable simulated seconds.';
  el('decisionState').textContent=!e?'A delayed response can trigger a second leak.':
   (e.team===null?'Support pending':'Support requested')+' · Deferrals '+e.errors+
   (e.escalation?' · Escalated by '+e.escalation:'')+(e.stable?' · Stable '+(e.stable/50).toFixed(1)+' / 2 s':'');
  el('hint').textContent=paused?'Paused':el('task').textContent;
 }
 const actions={leakEvent:'leak',oxygenEvent:'desaturation',combinedEvent:'combined'};
 for(const [id,kind] of Object.entries(actions))el(id).onclick=()=>{
  if(!live&&!paused&&!inRoom&&m.inject(kind))dirty=true;
 };
 function feedback(){
  const s=m.stats;
  const state=m.collision?'Tip contact':m.shaftHit?'Shaft contact':m.tick<m.stopUntil?'Blocked':
   'Clearance '+m.margin.toFixed(1)+' mm';
  el('metrics').hidden=inspecting||inRoom;
  el('metrics').dataset.warn=!!(m.collision||m.shaftHit||m.tick<m.stopUntil||m.pull>15);
  el('leftLoad').value=m.leftLoad;el('rightLoad').value=m.rightLoad;
  el('haze').textContent='Resistance · Haze '+Math.ceil(m.smoke*100)+'%';
  el('readout').textContent=state+'   ·   Load index '+m.load.toFixed(2)+'   ·   Damage '+(s.damage*100).toFixed(1)+'%';
  if(m.emergencyMode){emergencyPanel();return}
  if(!live){
   for(const [id,kind] of Object.entries(actions))el(id).disabled=paused||m.done||repair?.active||!!m.challenge||
    s.actions.length>=50||(kind!=='desaturation'&&!!(m.wound||m.clearing));
   el('eventStatus').textContent=m.challenge?'Active · '+m.challenge.kind:
    s.actions.length+' triggered · '+(paused?'paused':m.done?'finished':'ready');
  }
 }
 let finished=false,dirty=true,paused=false,lastCut=-50,drag=null,last=performance.now(),carry=0;
 const keys=new Set();
 function toggle(flag){
  if((failed||inspecting)&&!flag)return;
  if(flag){repair?.end(true);repairPointer=null}
  dirty=true;m.braced=false;m.cancelSlice();m.cancelGrip();paused=flag;keys.clear();drag=stroke=null;m.opening=0;m.probing=m.flushing=m.rinsing=m.suction=m.pressing=m.energy=false;
  alertDisplay();
  el('pause').textContent=paused?'Resume':'Pause';
  display();
 }
 el('pause').onclick=()=>{toggle(!paused);el('pause').blur()};
 window.onblur=()=>toggle(true);
 const scope=installScope(canvas,cam,94,()=>adjustScope());
 const keepOut=ring(3.4,0xffde91);
 keepOut.visible=false;
 const optics=document.createElement('div');
 optics.className='scopeTools';
 optics.innerHTML='<label>Insertion <input id="insert" type="range" min="0" max="12" value="0"></label><output id="insertValue"></output><label>Scope light <input id="lamp" type="range" min="0" max="100" value="45"></label><span id="clearance" role="status"></span>';
 el('exercise').prepend(optics);
 function adjustScope(){
  const z=+el('insert').value;
  const allowed=m.positionScope(cam.position.x,cam.position.y,z);
  if(!allowed){
   cam.position.x=m.scope[0];cam.position.y=m.scope[1];el('insert').value=m.scope[2];
  }
  const depth=m.scope[2];
  keepOut.visible=depth>=8;
  keepOut.position.set(cam.position.x,cam.position.y,17);
  cam.position.z=100-depth;
  lamp.position.set(cam.position.x,cam.position.y,38-depth);
  lamp.intensity=+el('lamp').value*9;
  el('insertValue').textContent=depth+' mm';
  el('clearance').textContent=allowed?(depth>=8?'Keep tools outside the yellow ring':'Retracted'):'Blocked · retract scope';
  dirty=true;
 }
 el('insert').oninput=el('lamp').oninput=adjustScope;
 el('home').addEventListener('click',()=>{el('insert').value=0;cam.position.x=cam.position.y=0;adjustScope()});
 adjustScope();
 const leftControl=el('wrist').parentElement.cloneNode(true);
 leftControl.firstChild.textContent='Left wrist ';
 leftControl.querySelector('input').id='leftWrist';
 el('wrist').parentElement.before(leftControl);
 el('wrist').parentElement.firstChild.textContent='Right wrist ';
 el('leftWrist').oninput=e=>{
  if(!m.setWrist(+e.target.value*Math.PI/180,true))e.target.value=Math.round(m.left*180/Math.PI);
  dirty=true;
 };
 el('travel').oninput=e=>{
  m.depth=+e.target.value;el('travelValue').textContent=m.depth+' mm';
 };
 el('wrist').addEventListener('input',()=>{
  if(!m.setWrist(scope.wrist)){
   scope.wrist=m.wrist;el('wrist').value=Math.round(m.wrist*180/Math.PI);
  }
 });
 function point(e){
  const [x,y]=scope.point(e);
  return [clamp(x,-36,36),clamp(y,-25,26)];
 }
 function snip(){if(m.stats.tool==='clip'){m.applyClip();dirty=true;return}if(m.free)m.stroke(m.tips[1],m.tips[1]);else m.cut();lastCut=m.tick}
 canvas.onpointerdown=e=>{
  if(inRoom||paused||m.done||drag||e.button!==0)return;
  const p=point(e);
  if(repair?.active){
   if(repairPointer!==null||repair.blocked)return;
   repairPointer=e.pointerId;canvas.setPointerCapture(e.pointerId);
   repair.begin(p);dirty=true;return;
  }
  if(distance(p,m.held?m.tips[0]:m.anchor)<3){
   drag={id:e.pointerId,release:m.held,origin:p};
   canvas.setPointerCapture(e.pointerId);
   if(!m.held&&m.move(0,...m.anchor))m.grasp()
  }else{
   if(!m.move(1,...p))return;
   if(m.stats.tool==='probe'){
    m.probing=true;canvas.setPointerCapture(e.pointerId);
   }else if(m.stats.tool==='suction'&&(m.volume||m.obscured)){
    m.suction=true;canvas.setPointerCapture(e.pointerId);
   }else if(m.wound){
    if(m.stats.tool==='bipolar')m.energy=true;
    else if(m.requireTool('pad'))m.pressing=true;canvas.setPointerCapture(e.pointerId)}
   else if(m.free&&m.ready){
    if(!m.requireTool('shears'))return;
    stroke=p;m.event('incision');m.stroke(p,p);canvas.setPointerCapture(e.pointerId);
   }else{snip();if(m.squeezing||m.slicing)canvas.setPointerCapture(e.pointerId)}
  }
 };
 canvas.onpointermove=e=>{
  if(paused||inRoom)return;
  const p=point(e);
  if(repair?.active){
   if(e.pointerId===repairPointer){repair.move(p);dirty=true}
   return;
  }
  if(stroke){
   m.stroke(stroke,p);stroke=p;
  }else if(drag&&drag.id===e.pointerId){
   if(distance(p,drag.origin)>1)drag.release=false;
   m.move(0,...p);
  }else if(m.slicing||m.squeezing||m.probing||m.suction||m.energy||m.pressing)m.move(1,...p);
 };
 canvas.onpointerup=e=>{
  if(e.pointerId===repairPointer){
   repair.move(point(e));repair.end();repairPointer=null;dirty=true;
   return;
  }
  if(drag?.id===e.pointerId&&drag.release&&m.held)m.grasp();
  drag=stroke=null;m.cancelSlice();m.cancelGrip();m.endProbe();m.suction=m.energy=m.pressing=false;
 };
 canvas.onpointercancel=e=>{if(e.pointerId===repairPointer){repair.end(true);repairPointer=null;dirty=true}drag=stroke=null;m.cancelSlice();m.cancelGrip();m.endProbe();m.suction=m.energy=m.pressing=false};
 el('pressure').onpointerdown=e=>{
  if(!paused&&!repair?.drawing&&m.wound&&m.requireTool('pad')){
   if(!m.move(1,...m.wound))return;
   m.pressing=true;e.target.setPointerCapture(e.pointerId);
  }
 };
 el('pressure').onlostpointercapture=()=>{m.pressing=false;el('pressure').blur()};
 window.onkeydown=e=>{
  if(m.team&&e.code==='ShiftLeft'&&!paused&&!inRoom){m.braced=true;dirty=true;return}
  if(!/^(Key[WASDEPCQX]|Arrow(Left|Right|Up|Down)|Enter|Space)$/.test(e.code)||['BUTTON','SELECT','INPUT'].includes(e.target.tagName))return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='Space'){toggle(!paused);return}
  if(paused||inRoom)return;
  if(repair?.active)return;
  if(e.code==='KeyX'){swap();return}
  keys.add(e.code);
  if(e.code==='KeyE')m.grasp();
  if(e.code==='Enter'){if(m.stats.tool==='probe')m.probing=true;else snip()}
  if(e.code==='KeyQ'&&(m.volume||m.obscured)&&m.requireTool('suction'))m.suction=true;
  if(e.code==='KeyP'&&m.wound&&m.requireTool('pad'))m.pressing=true;
  if(e.code==='KeyC'&&m.wound&&m.requireTool('bipolar'))m.energy=true;
 };
 window.onkeyup=e=>{if(e.code==='ShiftLeft'){m.braced=false;dirty=true}keys.delete(e.code);if(e.code==='Enter'){m.cancelGrip();m.endProbe()}if(e.code==='KeyQ')m.suction=false;if(e.code==='KeyP')m.pressing=false;if(e.code==='KeyC')m.energy=false};
 const track=Array.from({length:9},()=>el('track').appendChild(document.createElement('i')));
 function display(){
  const guide=m.done?['COMPLETE','Review your run','End & save opens both paths and the event summary.']:
   m.wound?['RECOVERY','Control the leak','Hold either control until its simulation timer finishes.']:
   !m.held?['STEP 1 OF 4','Grasp the tab','Drag the lower mint ring to the upper guide. Keyboard users can press E at the tab.']:
   !m.target?['STEP 4 OF 4','Release the tab','Tap the mint ring or press E to release the grasper.']:
   !m.ready?['STEP 2 OF 4','Adjust traction','Move the tab into the mint guide. Pull upward at least 7 mm. Above 18 mm it slips.']:
   ['STEP 3 OF 4','Cut the amber link','Click the highlighted ring. Follow the advancing target and avoid the red vessel.'];
  ['phase','task','cue'].forEach((id,i)=>el(id).textContent=guide[i]);
  if(m.free&&!m.wound&&m.ready&&!m.done){
   el('phase').textContent='FREE CUT · '+m.stats.freeMM.toFixed(1)+' mm';
   el('task').textContent=m.statsPath.length>=1500?'Stroke limit reached':'Trace an incision';
   el('cue').textContent='Drag to incise. Pull the tab 13 mm or more to extend a tear. Ease tension or leave Free cut to stop.';
  }
  el('swap').disabled=el('blade').disabled=el('tool').disabled=paused||m.done;
  el('bladeRow').hidden=!m.free;
  const previous=Array.from(el('tool').options).find(o=>o.value===m.previousTool);
  el('swap').textContent='Swap to '+previous.textContent+' · X';
  el('tool').value=m.stats.tool;
  if(m.stats.manual&&!m.done){
   if(m.target&&m.stats.tool!=='shears')el('cue').textContent='Switch the right tool back to Shears to cut.';
  }
  if(m.clearing){
   el('phase').textContent='CLEAR FIELD　/　'+m.stats.clears+' cleared';
   el('task').textContent='Clear the pool';
   el('cue').textContent='Select Suction and hold the suction button, or hold Q at the mint ring. Then return to Shears.';
  }
  el('probeSettings').hidden=m.stats.tool!=='probe';
  if(m.stats.tool==='probe'&&!m.done){
   el('task').textContent='Explore the membrane';
   el('cue').textContent='Hold and drag the probe over tissue. Release to see recoil. Change tools to resume the exercise.';
   el('dent').textContent=m.dent.toFixed(2)+' mm';
  }
  if(m.stats.layered&&!m.done&&!m.wound&&!m.clearing){
   el('phase').textContent='TWO-HAND DISSECTION · '+m.stats.layers+' / 9 OPEN';
   const instruction=!m.target?['Release the tab','Tap the mint ring to finish.']:
    !m.ready?['Align the grasper','Drag the mint ring into the white guide. Its position changes after every three cuts.']:
    m.needsLayer?['Separate the layer · '+m.opening*5+'%','Select Soft probe. Set travel to at least 1 mm and hold the blue ring for 0.4 simulated seconds. Keep the left grip steady.']:
    ['Cut the exposed link','Select Shears and click the amber ring. The branch underneath is a visual landmark.'];
   el('task').textContent=instruction[0];el('cue').textContent=instruction[1];
  }
  if(course){
   const s=m.stats;
   el('courseStatus').textContent='Surface '+s.surfaceLayers+'/9 · Deep '+s.layers+'/9 · Clips '+s.clips.length+'/'+(2*m.clipLinks.length);
   if(m.target&&m.ready&&!m.wound&&!m.clearing){
    el('phase').textContent='LINK '+(m.count+1)+' / 9 · TWO-HAND DISSECTION';
    if(m.needsLayer){
     el('task').textContent=(m.superficial?'Lift surface':'Expose deep layer')+' · '+m.opening*5+'%';
     el('cue').textContent=(m.depthBlocked?'Change probe travel · ':'Soft probe · ')+(m.superficial?'0.5–1.5 mm at the ivory ring':'2–3 mm at the blue ring')+
      '. Hold for 0.4 simulated seconds. Release between layers.';
    }else if(m.pendingClips.length){
     el('task').textContent='Secure the highlighted vessel';
     el('cue').textContent='Select Clip applier. Click each mint ring once while holding the left guide. '+m.pendingClips.length+' remaining.';
    }else{
     el('task').textContent=m.clipRequired?'Divide between clips':'Divide the exposed link';
     el('cue').textContent='Select Shears and click the amber ring. Keep the left grip steady.';
    }
   }
  }
  const showFlow=m.flowCourse&&m.clipRequired&&!m.needsLayer&&!m.wound&&!m.clearing;
  el('flowPanel').hidden=!showFlow;
  if(showFlow){
   const pct=m.perfusion*100;
   el('jaw').disabled=paused||!m.pendingClips.length||!!m.squeezing;
   el('jawValue').textContent=m.angle+'° / target '+m.targetAngle+'°';
   el('flowValue').textContent=(pct>0&&pct<1?'<1':Math.round(pct))+'%';el('flowBar').value=pct;
   if(m.ready){
    if(m.pendingClips.length){
     el('task').textContent=m.squeezing?'Compress · '+(m.hold*4)+'%':m.aligned?'Hold each mint ring':'Align the clip jaws';
     el('cue').textContent='Clip applier · match within 5°. Hold each ring for 0.5 simulated seconds. Release between holds.';
    }else if(m.checking){
     el('task').textContent='Checking zero flow';
     el('cue').textContent='Hold the left guide steady for 0.3 simulated seconds.';
    }
   }
  }
  el('wash').hidden=!m.washing||m.stats.sectors===3;
  el('bearing').textContent=m.nozzle+'° → '+m.aim+'°';
  el('rinse').textContent=m.onAim?'Aligned · Hold to rinse · '+m.sectorTicks+'/15':'Adjust swivel to '+m.aim+'°';
  el('nozzle').disabled=paused||m.rinsing;
  el('aspirate').hidden=(!m.volume&&!m.obscured&&!m.stats.rinsePool)||m.done;
  el('aspirate').textContent=m.lavage&&m.stats.rinsePool?'Drain rinse · '+m.stats.rinsePool.toFixed(2):m.volume?'Hold for suction · pool '+m.volume.toFixed(2):'Hold to clear smoke';
  if(m.wound)el('cue').textContent=m.stats.manual?'Select Pressure pad or Bipolar and hold its control. Suction only removes pooled fluid.':'Hold pressure or simulated cautery to stop flow. Suction only removes pooled fluid.';
  el('seal').hidden=!m.wound;
  el('seal').textContent='Hold for simulated cautery · '+Math.floor(m.heat/40*100)+'%';
  el('pressure').hidden=!m.wound;
  el('pressure').textContent='Hold for pressure · '+Math.floor(m.press/75*100)+'%';
  keepOut.material.color.setHex(m.tick<m.scopeStopUntil?0xff674c:0xffde91);
  if(m.recovery&&!m.done){
   if(m.wound){
    el('phase').textContent='BLEED RECOVERY';
    el('seal').textContent=m.stabilized?'Hold simulated cautery · '+Math.floor(m.heat/40*100)+'%':'Cautery · pressure required';
    el('task').textContent=m.stabilized?'Seal the source':'Stabilize the flow';
    el('cue').textContent=m.stabilized?'Select Bipolar and hold simulated cautery until sealed.':'Select Pressure pad and hold pressure until the flow slows.';
    el('pressure').hidden=m.stabilized;
    el('pressure').textContent='Hold pressure · '+Math.floor(m.press/30*100)+'%';
   }else if(m.washing&&m.stats.sectors<3){
    el('task').textContent='Rinse sector '+(m.stats.sectors+1)+' / 3';
    el('cue').textContent='Select Suction. Set swivel to '+m.aim+'° (±5°) and hold Rinse until the next sector.';
   }else if(m.lavage&&m.stats.rinsePool){
    el('task').textContent='Drain the rinse';
    el('cue').textContent='Select Suction and hold Drain rinse until the blue pool clears.';
   }else if(m.verify&&m.obscured){
    el('task').textContent='Clear smoke and fluid';
    el('cue').textContent='Select Suction and hold until the pool is empty and haze is at or below 20%.';
   }else if(m.verify&&!m.volume){
    el('task').textContent='Checking for renewed flow';
    el('cue').textContent='Keep the field clear for 0.5 simulated seconds.';
   }else if(!m.clearing&&m.target&&m.ready&&!m.needsLayer){
    el('task').textContent='Divide link '+(m.count+1)+' · '+Math.floor(100*m.sliceTicks/m.cutDuration)+'%';
    el('cue').textContent='Select Shears and hold the ring for '+(m.cutDuration/50)+' simulated seconds. Early release lets the tissue recoil.';
   }
  }
  el('flush').hidden=!m.exposure||!m.wound||m.stabilized;
  if(m.exposure&&!m.done){
   const s=m.stats;
   el('courseStatus').hidden=false;
   el('courseStatus').textContent='Exposure '+Math.floor(m.aperture*100)+'% · Blood '+s.pool.toFixed(2)+' · Rinse '+s.rinsePool.toFixed(2);
   el('flush').textContent='Hold combined flush · '+Math.min(100,s.flushTicks*4)+'%';
   if(m.wound&&!m.stabilized&&s.flushTicks<25){
    el('task').textContent='Dilute the pool';
    el('cue').textContent='Select Suction and hold combined flush to 100% for the practice goal. Pressure and seal remain available.';
   }else if(m.target&&!m.wound&&!m.clearing&&!m.ready){
    el('task').textContent='Retract to expose link '+(m.count+1);
    el('cue').textContent='Drag the mint grip to the upper guide. Hold alignment until exposure reaches 80%.';
   }
  }
  if(m.recheck){
   el('courseStatus').hidden=false;
   el('courseStatus').textContent='Strips '+m.stats.divided+'/54 · Bonds '+m.seam.cut+'/162 · Flow '+m.flowRate.toFixed(2)+' · Seals '+m.stats.seals;
   if(m.wound&&m.stats.recurrences&&!m.stabilized){
    el('task').textContent='Flow returned';
    el('cue').textContent='Select Pressure pad and repeat the recovery cycle before continuing.';
   }else if(m.target&&m.ready&&!m.wound&&!m.clearing){
    el('task').textContent='Link '+(m.count+1)+' · '+m.fibres[m.count]+'/6 strips';
    el('cue').textContent=m.seam.cut%3>=m.bite?'Depth stop · increase Shear depth to resume.':'Hold Shears on the ring. Set depth to 3 mm for a full bite.';
   }
  }
  if(m.team){
   const z=Math.min(3,Math.floor(m.count/3)+1),s=m.stats;
   el('briefText').textContent='Zone '+z+' · links '+(3*z-2)+'–'+3*z+' · left guide x '+m.guide[0]+' mm. Stabilize with left Shift. Probe surface, fascia and deep layers.';
   el('brief').disabled=paused||!m.briefing||!!m.wound||m.clearing;
   el('brief').textContent=m.briefing?'Confirm zone '+z:'Zone confirmed';
   el('courseStatus').textContent='Surface '+s.surfaceLayers+' · Fascia '+s.middleLayers+' · Deep '+s.layers+' / 9';
   if(!m.done&&!m.wound&&!m.clearing){
    if(m.briefing){
     el('task').textContent='Review zone '+z;
     el('cue').textContent='Open Theatre, confirm the zone and return to the table.';
    }else if(m.ready&&m.needsLayer){
     el('task').textContent=['Surface','Fascia','Deep plane'][m.plane]+' · '+m.opening*5+'%';
     el('cue').textContent=(m.braced?'Braced. ':'Hold left Shift. ')+'Soft probe · '+m.band.join('–')+' mm. Hold the ring for 0.4 s. Release between layers.';
    }
   }
  }
  el('roomState').textContent='OPERATING THEATRE　/　'+(paused?'PAUSED':m.done?'COMPLETE':'RUNNING');
  el('hint').textContent=guided&&inspecting?'Landmark check':paused?'Paused':inRoom?(m.wound?'Leak active':'Scope feed'):m.tick<m.scopeStopUntil?'Retract scope':m.tick<m.stopUntil?'Shaft blocked · change approach':m.shaftHit?'Shaft contact · separate tools':m.collision?'Tips touching · move apart':m.clearing?'Clear field':m.wound?'Leak detected':m.done?'Release complete':m.pull>15?'High tension':m.ready?'Traction stable':m.held?'Tab locked':'Locate the mint ring';
  el('strain').textContent=m.organShift.toFixed(2)+' / '+m.stats.tearMM.toFixed(1)+' mm';
  el('pull').textContent=m.pull.toFixed(1)+' mm';
  el('errors').textContent=m.stats.offTarget;
  el('loss').textContent=m.stats.lossIndex.toFixed(2);
  el('rateNow').textContent=m.flowRate.toFixed(2)+' /s';
  el('poolOuter').textContent=m.peripheral.toFixed(2);
  el('cuts').textContent=m.count+' / 9';
  el('state').textContent=m.wound?'Bleeding':m.stats.bleeds?'Controlled':'Intact';
  if(repair?.active){
   const d=repair.data,n=repair.needle;
   el('tool').disabled=el('swap').disabled=true;
   el('phase').textContent=m.done?'REPAIR COMPLETE':'DIRECT CLOSURE  /  '+d.paths.length+' of 4 stitches';
   el('task').textContent=m.done?'Review the repaired seam':n.target?'Follow the amber arc':n.tension?'Pull right to tighten':'Tie loop '+(n.loops+1)+' of 2';
   el('cue').textContent=m.done?'End & save to review the whole procedure.':n.target?
    'Drag from amber to mint along the curve in one sweep. Adjust depth before each pass.':
    'Start at the right ring. Circle '+(n.direction===1?'counterclockwise':'clockwise')+' then drag right to mint without lifting.';
   el('hint').textContent=paused?'Paused':d.history.at(-1).mean.toFixed(2)+' mm mean gap · '+d.retries+(d.retries===1?' retry':' retries');
   tissueView();
  }
  if(m.plan){
   const stage=inspecting?0:m.done?5:repair.active?4:1+clamp(Math.floor((m.count-(m.wound||m.clearing?1:0))/3),0,2);
   route.forEach((part,i)=>{
    part.classList.toggle('passed',i<stage);
    if(i===stage)part.setAttribute('aria-current','step');else part.removeAttribute('aria-current');
   });
   if(!repair.active&&!inspecting){
    if(m.wound){
     el('phase').textContent='COMPLICATION  /  FLOW ACTIVE';
     el('task').textContent='Control the simulated leak';
     el('cue').textContent='Hold pressure or simulated cautery until flow stops. Then hold suction to clear the pool.';
    }else if(m.clearing){
     el('phase').textContent='COMPLICATION  /  CHECK FIELD';
     el('task').textContent=m.volume?'Clear the pool':'Verifying the field';
     el('cue').textContent=m.volume?'Hold suction until the pool is empty.':'Keep the field clear for 0.5 simulated seconds.';
    }else if(!m.target){
     el('cue').textContent='Tap the mint grasper to start closure on this surface.';
    }else if(!m.ready){
     el('cue').textContent='Drag the mint grasper to the white guide. The guide moves after every three releases.';
    }
   }
  }
  feedback();section();
  track.forEach((p,i)=>p.classList.toggle('on',i<m.count));
 }
 function alertDisplay(){
  const a=m.stats.alarms.find(x=>x.ack===null)||m.stats.alarms.find(x=>x.end===null);
  el('notice').hidden=!a;
  if(!a)return;
  el('warning').textContent=a.kind+' · '+(a.end===null?'active':'ended')+
   (a.ack!==null?' · acknowledged':'')+' · '+(live?'Pulse':'demo');
  const others=m.stats.alarms.filter(x=>x!==a&&x.end===null);
  for(const active of others){
   const line=document.createElement('div');
   line.textContent=active.kind+' · active'+(active.ack===null?'':' · acknowledged');
   el('warning').append(line);
  }
  el('ack').textContent='Acknowledge '+a.kind;
  el('ack').hidden=a.ack!==null||m.done;
  el('ack').disabled=paused;
 }
 el('ack').onclick=()=>{if(!paused)m.acknowledge();alertDisplay();el('ack').blur()};
 function monitor(){
  m.monitor(solution?.pulse,solution);
  const v=m.stats.lastVitals;
  if(!v||(!repair&&m.tick%10!==0&&m.tick!==1))return;
  alertDisplay();feedback();
  el('source').textContent=live?'PULSE':'DEMO SIGNALS';
  const c=m.stats.circulation;
  if(c){
   el('circulation').hidden=false;
   el('bloodState').textContent=c.phase;
   el('bloodState').style.color=c.phase==='Active loss'?'#ffad86':'#75ebd6';
   el('bloodTotal').textContent=(live?'Pulse loss ':'Loss index ')+c.prior.toFixed(2)+(live?' mL':'');
   el('bloodSource').textContent=live?'Right contact '+solution.force[1].toFixed(3)+' N':'Synthetic response';
   const rows=c.trace.filter(p=>p[0]>=v[0]-12);
   const points=(i,base)=>rows.map(p=>[(12+p[0]-v[0])*15,32-clamp((p[i]-base)/85,0,1)*29].join(',')).join(' ');
   el('pressureLine').setAttribute('points',points(5,55));
   el('heartLine').setAttribute('points',points(4,55));
  }
  el('hr').textContent=Math.round(v[1]);el('bp').textContent=Math.round(v[3])+'/'+Math.round(v[4]);
  el('rr').textContent=v[2].toFixed(1);el('sat').textContent=v[5].toFixed(1);
  const trend=m.stats.vitals.slice(-60);
  const rates=trend.map(row=>row[1]),low=Math.floor(Math.min(...rates)),high=Math.max(low+5,Math.ceil(Math.max(...rates)));
  el('trendLabel').textContent='HR · 12 s · '+low+'–'+high;
  el('rate').setAttribute('points',trend.map((row,i)=>[(60-trend.length+i)*2.32,26-24*(row[1]-low)/(high-low)].join(',')).join(' '));
 }
 function capture(){
  if(repair?.active){
   const d=repair.data;
   d.tips=m.tips.map(p=>p.slice());d.peripheral=m.peripheral;d.poolSite=m.poolSite;
  }
  parent.measure(m.tips.map(([x,y])=>[x,0,-y]),[],false,0,0,m.stats);
 }
 async function update(now){
  carry+=Math.min(.12,(now-last)/1000);last=now;
  while(carry>=.02){
   carry-=.02;
   if(paused||m.done)continue;
   [['KeyA','KeyD','KeyS','KeyW'],['ArrowLeft','ArrowRight','ArrowDown','ArrowUp']].forEach(([l,r,d,u],i)=>{
    const [x,y]=m.tips[i];
    m.move(i,x+.4*(keys.has(r)-keys.has(l)),y+.4*(keys.has(u)-keys.has(d)));
   });
   if(failed)break;
   m.step();
   if(live){
    const [a,b]=m.tips;
    const compression=m.wound&&(repair?m.pressureRequested:m.press);
    const level=!m.wound?0:compression?1:2;
    const tips=[a[0],m.held?-Math.min(4,m.pull*.25):3,a[1],b[0],(course||m.team||m.recheck)&&m.probing?-m.depth:compression?-3:m.recheck&&m.slicing?-m.bite:m.heat||m.slicing||m.tick-lastCut<6||stroke?-1:3,b[1]];
    try{
     solution=await parent.engineStep(++sent,tips,level);
     const [hr,,sys,dia,,loss]=solution.pulse;
     const peak=Math.max(...solution.force);
     m.stats.live={tick:sent,lossML:loss,peakN:Math.max(peak,m.stats.live?.peakN||0),pulse:solution.pulse};
     el('engine').textContent='SOFA '+peak.toFixed(3)+' N　·　Pulse '+hr.toFixed(0)+' bpm　'+sys.toFixed(0)+'/'+dia.toFixed(0)+' mmHg　·　Synthetic loss '+loss.toFixed(2)+' mL';
    }catch{
     failed=true;toggle(true);el('engine').textContent='Engine stopped. End this partial run and restart the host.';
     el('pause').disabled=true;break;
    }
    carry=0;
   }
   monitor();capture();
  }
  if(m.done&&!finished){alertDisplay();dirty=true;finished=true;parent.document.getElementById('status').textContent='Exercise complete · End & save for your report'}
  // Keep the simulation clock running even when a static view needs no GPU work.
  const key=[repair?.compression.map(c=>Math.round(100*c)),repair?.blocked,repair?.active,repair?.data.paths.length,repair?.data.loops,m.seam?.revision,m.aperture,m.stats.middleLayers,m.stats.briefings,m.braced,m.stats.rinsePool,m.stats.sectors,m.rinsing,m.smoke,Math.round(m.leftLoad*100),Math.round(m.rightLoad*100),m.recoil,m.hold,m.opening,m.stats.surfaceLayers,m.stats.layers,m.sliceTicks,m.verify,m.stabilized,m.tick<m.scopeStopUntil,m.stats.clips.length,m.squeezing,m.confirm,m.depthBlocked,...m.tips[0],...m.tips[1],m.held,m.count,m.stats.tool,m.tick-lastCut<9,
   m.free,m.statsPath.length,m.marks.length,m.stats.controls,m.stats.bleeds,m.volume,Math.round(m.peripheral*100),m.flowRate,m.collision,m.shaftHit,m.dent,m.lateral,m.organShift,m.tick<m.stopUntil,inRoom?Math.floor(m.tick/20):0].join('/');
  // A new physiology observation can update the HTML without rerasterizing
  // unchanged geometry. Resume drawing immediately on a new mesh or action.
  const meshChanged=live&&solution?.um!==lastMesh;
  // Cap passive room redraws under software rendering. Motion, pause and event
  // controls still invalidate immediately. Live data and leaks stay unthrottled.
  if(dirty||(!paused&&!m.done&&(meshChanged||m.wound||(viewKey!==key&&(!inRoom||now>=nextRoomFrame))))){
   if(inRoom)nextRoomFrame=now+650;
   draw();display();dirty=false;viewKey=key;
  }
  requestAnimationFrame(update);
 }
 new ResizeObserver(()=>{dirty=true;quality.resize()}).observe(canvas);
 if(checkpoint){
  el('inspect').hidden=el('free').hidden=true;
 }else if(guided){
  el('pair').hidden=el('exploreTools').hidden=true;
  el('surfaceFile').disabled=true;
  el('scopeHelp').textContent='Pick the requested structure. A highlight counts as help for that target.';
  el('landmarkHint').hidden=false;el('inspect').click();
  el('inspect').disabled=true;el('inspect').textContent='Find all three to continue';
 }
 capture();requestAnimationFrame(update);
}
