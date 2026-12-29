// 1 mm in plane, 1, 0.5 or 0.25 model mm in depth. +Z faces the camera.
const W=72,H=44,D=16,N=W*H;
const index=(x,y,z)=>x+W*y+N*z;
const distance2D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const bound=(v,a,b)=>Math.min(b,Math.max(a,v));

function pad(fine=false){
 const factor=fine?2:1;
 const cells=new Uint8Array(N*D*factor);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const r=Math.max(0,Math.abs(x+.5-W/2)-23)**2+Math.max(0,Math.abs(y+.5-H/2)-10)**2;
  if(r<49)for(let z=0;z<10*factor;z++)cells[index(x,y,z)]=1;
 }
 return cells;
}

function voxelize(text,fine=false){
 const factor=fine?2:1;
 const parse=typeof module==='undefined'?readSurface:require('../dashboard/surface.js');
 const {vertices,faces,min,size}=typeof text==='string'?parse(text):text;
 const scale=Math.min(64/size[0],38/size[1],D/size[2]);
 if(Math.min(...size)*scale<2)throw Error('Too thin for the grid. Rotate the short axis toward Z.');
 const points=vertices.map(p=>p.map((v,i)=>(v-min[i]-size[i]/2)*scale+[W,H,size[2]*scale][i]/2));
 const hits=Array.from({length:N},()=>[]);
 let budget=3000000;
 for(const face of faces){
  const [a,b,c]=face.map(i=>points[i]);
  const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],det=ux*vy-vx*uy;
  if(Math.abs(det)<1e-9)continue;
  for(let y=Math.floor(Math.min(a[1],b[1],c[1]));y<Math.max(a[1],b[1],c[1]);y++)
   for(let x=Math.floor(Math.min(a[0],b[0],c[0]));x<Math.max(a[0],b[0],c[0]);x++){
    if(--budget<0)throw Error('Too many overlapping faces.');
    const dx=x+.500013-a[0],dy=y+.500057-a[1];
    const u=(dx*vy-dy*vx)/det,v=(dy*ux-dx*uy)/det;
    if(u>=0&&v>=0&&u+v<=1)hits[y*W+x].push(a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]));
   }
 }
 const cells=new Uint8Array(N*D*factor);
 hits.forEach((zs,i)=>{
  zs.sort((a,b)=>a-b);
  if(zs.length%2)throw Error('Unpaired surface crossings. Check the mesh.');
  for(let j=0;j<zs.length;j+=2)for(let z=0;z<D*factor;z++)
   if((z+.5)/factor>=zs[j]&&(z+.5)/factor<zs[j+1])cells[i+z*N]=1;
 });
 return cells;
}

class Solid{
 constructor(cells=pad()){
  this.factor=cells.length/(N*D);
  if(![1,2,4].includes(this.factor))throw Error('Unsupported grid size');
  this.layers=D*this.factor;
  // Anchor repeated passes to the immutable original surface.
  this.top=new Int8Array(N).fill(-1);
  for(let i=0;i<cells.length;i++)if(cells[i])this.top[i%N]=Math.floor(i/N);
  this.cells=cells;this.original=cells.slice();
  this.initial=cells.reduce((a,b)=>a+b,0);
  this.removed=0;
  this.scan();
  if(this.initial<100*this.factor||this.pieces.length!==1)throw Error('Use one solid with at least 100 connected cubic mm after fitting.');
 }
 // Relative translation along the pull axis. Equal density implies mass ∝ voxel count.
 splitPlan(id){
  const a=this.major.find(p=>p.id===id),b=this.major.find(p=>p.id!==id);
  if(!a||!b||this.major.length!==2)return null;
  const total=a.n+b.n;
  return {other:b.id,forward:b.n/total,back:-a.n/total,
   smallerPct:100*Math.min(a.n,b.n)/total,selectedMM3:a.n/this.factor,otherMM3:b.n/this.factor};
 }
 scan(){
  // Six-neighbour connectivity excludes corner-only contacts.
  this.labels??=new Uint32Array(this.cells.length);this.labels.fill(0);
  this.pieces=[];
  const queue=this.queue??=new Int32Array(this.cells.length);
  for(let i=0;i<this.cells.length;i++){
   if(!this.cells[i]||this.labels[i])continue;
   const id=this.pieces.length+1;
   let tail=1,sx=0,sy=0;
   queue[0]=i;this.labels[i]=id;
   const visit=q=>{
    if(this.cells[q]&&!this.labels[q]){queue[tail++]=q;this.labels[q]=id}
   };
   for(let j=0;j<tail;j++){
    const p=queue[j],x=p%W,y=Math.floor(p/W)%H;
    sx+=x;sy+=y;
    if(x)visit(p-1);if(x<W-1)visit(p+1);
    if(y)visit(p-W);if(y<H-1)visit(p+W);
    visit(p-N);visit(p+N);
   }
   this.pieces.push({id,n:tail,x:sx/tail+.5-W/2,y:sy/tail+.5-H/2});
  }
  this.major=this.pieces.filter(p=>p.n>=.1*this.initial);
 }
 cut(a,b,depth,retain=false,incision=true){
  if(!Number.isInteger(depth*this.factor)||depth<1/this.factor||depth>D)throw Error('Invalid cut depth');
  const n=Math.max(1,Math.ceil(distance2D(a,b)*2));
  let count=0;
  for(let k=0;k<=n;k++){
   const u=a[0]+(b[0]-a[0])*k/n+W/2,v=a[1]+(b[1]-a[1])*k/n+H/2;
   for(let y=Math.floor(v)-1;y<=Math.floor(v)+1;y++)
    for(let x=Math.floor(u)-1;x<=Math.floor(u)+1;x++){
     if(x<0||x>=W||y<0||y>=H||(x+.5-u)**2+(y+.5-v)**2>1.25)continue;
     const start=this.top[x+y*W];
     const limit=this.factor*(retain&&Math.abs(y+.5-H/2)<2?Math.min(3,depth):depth);
     for(let z=start;z>=0&&z>start-limit;z--){
      const i=index(x,y,z);
      if(this.cells[i]){this.cells[i]=0;count++;if(incision)this.perfusion?.incisions?.add(x+y*W);this.perfusion?.damage(x,y,start-z+1)}
     }
    }
  }
  this.removed+=count;
  return count;
 }
}

// A displacement along the selected loading axis at every occupied voxel, alongside ElasticGrid's Z.
// Opposing distributed loads stretch the centre section. Only a pre-cut
// section can fracture. Erode one exposed layer per failure step.
class TensileGrid{
 constructor(solid,angle=0){
  if(![0,45,90,-45].includes(angle))throw Error('Invalid loading axis');
  this.nx=Math.round(Math.cos(angle*Math.PI/180)*1e8)/1e8;
  this.ny=Math.round(Math.sin(angle*Math.PI/180)*1e8)/1e8;
  this.side=new Int8Array(N);this.interfaces=[];
  for(let i=0;i<N;i++){
   const x=i%W+.5-W/2,y=Math.floor(i/W)+.5-H/2;
   this.side[i]=x*this.nx+y*this.ny>=0?1:-1;
  }
  // Each exposed face is tested once, on the positive side of the plane.
  for(let i=0;i<N;i++){
   if(this.side[i]<0)continue;
   const neighbours=[i-1,i+1,i-W,i+W].filter(j=>this.side[j]<0&&Math.abs(j%W-i%W)<=1);
   if(neighbours.length)this.interfaces.push({i,neighbours});
  }
  this.solid=solid;
  this.x=new Float32Array(solid.cells.length);
  this.v=new Float32Array(this.x.length);
  this.peak=0;this.failed=0;this.ticks=0;this.active=false;
 }
 step(force,material){
  if(!force&&!this.active)return 0;
  const {x,v,solid}=this,c=solid.cells;
  let moving=0,low=Infinity,high=-Infinity;
  for(let i=0;i<c.length;i++){
   if(!c[i]){x[i]=v[i]=0;continue}
   const p=x[i];
   let lap=0;
   if(c[i-1])lap+=x[i-1]-p;
   if(c[i+1])lap+=x[i+1]-p;
   if(c[i-W])lap+=x[i-W]-p;
   if(c[i+W])lap+=x[i+W]-p;
   if(c[i-N])lap+=x[i-N]-p;
   if(c[i+N])lap+=x[i+N]-p;
   const load=force*.12*this.side[i%N];
   v[i]=.69*v[i]+.076*lap-.055*material.edge*p+load;
  }
  for(let i=0;i<c.length;i++)if(c[i]){
   x[i]=bound(x[i]+v[i],-4,4);
   moving=Math.max(moving,Math.abs(x[i]),Math.abs(v[i]));
   low=Math.min(low,x[i]);high=Math.max(high,x[i]);
  }
  this.peak=Math.max(this.peak,high-low);
  this.active=moving>.001;
  if(!this.active){x.fill(0);v.fill(0)}
  if(!force||++this.ticks%5||!solid.removed||solid.major.length!==1)return 0;
  const broken=[];
  for(const face of this.interfaces){
   const top=face.i+N*solid.top[face.i];
   let i=top;
   while(i>=N&&!c[i])i-=N;
   if(i===top||!c[i])continue;
   const z=i-face.i;
   if(face.neighbours.some(j=>c[z+j]&&x[i]-x[z+j]>.82*material.edge*Math.max(Math.abs(this.nx),Math.abs(this.ny))))broken.push(i);
  }
  if(broken.length){
   for(const i of broken){c[i]=0;x[i]=v[i]=0}
   this.failed+=broken.length;solid.removed+=broken.length;solid.scan();
  }
  return broken.length;
 }
}

// Local support during paired bites. All lengths are synthetic model mm.
class WoundSupport{
 constructor(){this.release();this.pairs=[]}
 release(){this.held=false;this.shift=0}
 toggle(){if(this.held)this.release();else this.held=true}
 adjust(direction){
  if(this.held)this.shift=bound(this.shift+direction*.5,0,3);
 }
 get ready(){return this.held&&this.shift>=1.5&&this.shift<=2.5}
 get load(){return this.held?(.12+.22*this.shift+.02*this.shift**2):0}
 commit(){
  if(!this.ready||this.pairs.length>=4)return false;
  this.pairs.push(this.shift);this.release();return true;
 }
 // Match the Gaussian edge profile drawn by the renderer.
 gap(x,sign,threads){
  let pull=0;
  for(let j=0;j<threads.length;j++){
   const t=threads[j],site=t.anchors?.[sign>0?0:1]?.[0]??(-18+12*j);
   pull+=t.pull*(1-(t.damage||0))*Math.exp(-((x-site)**2)/48);
  }
  if(sign>0&&this.held)pull+=this.shift*Math.exp(-((x+18-12*threads.length)**2)/48);
  return 3.6-Math.min(3.25,pull);
 }
 meanGap(threads){
  return [-18,-6,6,18].reduce((sum,x)=>sum+this.gap(x,1,threads)+this.gap(x,-1,threads),0)/4;
 }
}


class Closure{
 constructor(level=0){
  this.level=[1,2,3].includes(level)?level:0;
  this.rotations=[];this.rotationMisses=0;
  this.depthMisses=0;this.depths=[];this.turns=[];this.pass=0;this.loops=0;this.misses=0;this.reverse=0;this.error=0;
  this.angle=0;this.last=null;this.tension=false;
 }
 get target(){return this.pass<8?[-18+12*Math.floor(this.pass/2),this.pass%2?-6:6]:null}
 get direction(){return this.loops===0?1:-1}
 get done(){return this.loops===2}
 get depthTarget(){return this.target?[2,4,6,3][Math.floor(this.pass/2)]:null}
 // Trace the projected half turn. Only a complete stroke commits both bites.
 beginArc(p,depth){
  if(!this.target||this.pass%2||this.level||this.path)return false;
  if(!Number.isFinite(depth)||Math.abs(depth-this.depthTarget)>.5){
   this.depthMisses++;this.misses++;return false;
  }
  if(!(distance2D(p,this.target)<=1.5)){this.misses++;return false}
  this.path={x:this.target[0],depth,angle:0,start:p,peak:0,points:[]};
  return this.advanceArc(p);
 }
 advanceArc(p){
  const a=this.path;
  if(!a||a.failed)return false;
  const x=p[0]-a.x,y=p[1],r=Math.hypot(x,y);
  const theta=Math.acos(bound(y/r,-1,1));
  if(!Number.isFinite(theta)||x<-.75||Math.abs(r-6)>1.25||
     theta<a.angle-.12||theta>a.angle+.55){
   a.failed=true;return false;
  }
  a.peak=Math.max(a.peak,Math.abs(r-6));
  a.angle=Math.max(a.angle,theta);
  a.end=p;
  // Store bounded, ordered 3D samples at successive angular bins.
  const bin=Math.floor(a.angle*60/Math.PI);
  if(bin!==a.bin){
   a.points.push([p[0],p[1],-a.depth*Math.sin(theta)]);
   a.bin=bin;
  }
  return true;
 }
 finishArc(cancel=false){
  const a=this.path;
  if(!a)return false;
  this.path=null;
  if(cancel||a.failed||a.angle<Math.PI-.2||distance2D(a.end,[a.x,-6])>1.5){
   this.misses++;return false;
  }
  this.error+=distance2D(a.start,[a.x,6])+distance2D(a.end,[a.x,-6]);
  this.depths.push(a.depth,a.depth);this.pass+=2;
  return true;
 }
 get radius(){return [2.5,2.5,2,1.5][this.level]}
 get tolerance(){return [0,15,10,5][this.level]}
 get bearing(){
  return this.target&&this.level?[20,-30,35,-20][Math.floor(this.pass/2)]*(this.pass%2?-1:1):0;
 }
 pierce(p,depth=this.depthTarget,rotation){
  if(!this.target)return false;
  const delta=distance2D(p,this.target);
  if(!Number.isFinite(delta)||delta>this.radius){this.misses++;return false}
  if(!Number.isFinite(depth)||Math.abs(depth-this.depthTarget)>.5){
   this.depthMisses++;this.misses++;return false;
  }
  if(this.level){
   if(!Number.isFinite(rotation)||Math.abs(rotation-this.bearing)>this.tolerance){
    this.rotationMisses++;this.misses++;return false;
   }
   this.rotations.push(rotation);
  }
  this.depths.push(depth);this.error+=delta;this.pass++;return true;
 }
 release(){this.last=null;this.angle=0;this.tension=false}
 trace([x,y]){
  if(this.target||this.done)return;
  const r=Math.hypot(x,y),a=Math.atan2(y,x);
  if(this.tension){
   if(x>=16&&Math.abs(y)<=4){this.turns.push(this.angle);this.loops++;this.release()}
   return;
  }
  if(r<6||r>14){this.release();return}
  if(this.last===null){
   if(Math.abs(a)<.38)this.last=a;
   return;
  }
  const d=this.direction*Math.atan2(Math.sin(a-this.last),Math.cos(a-this.last));
  this.last=a;
  if(Math.abs(d)>.9){this.release();return}
  if(d<-.15)this.reverse++;
  this.angle=Math.max(0,this.angle+d);
  if(this.angle>=Math.PI*1.89&&Math.abs(a)<.36)this.tension=true;
 }
}
if(typeof module!=='undefined')module.exports={Solid,Closure,WoundSupport,voxelize,pad};

// Illustrative elastic response in model units, independent of the live FEM pad.
const materials={
 pad:{name:'Practice pad',edge:1.0,spread:.072,restore:.070,drag:.74,load:.20,color:0xdb8671},
 hepatic:{name:'Liver-like',edge:.70,spread:.056,restore:.045,drag:.71,load:.25,color:0xad5852},
 renal:{name:'Kidney-like',edge:1.45,spread:.094,restore:.098,drag:.77,load:.16,color:0xc77465}
};

// One scalar (normal displacement) per occupied voxel, coupled across intact faces.
class ElasticGrid{
 constructor(solid){
  this.solid=solid;
  this.u=new Float32Array(solid.cells.length);
  this.v=new Float32Array(this.u.length);
  this.memory=new Float32Array(this.u.length);
  this.current=0;this.peak=0;this.active=false;
 }
 step(material,contact){
  const {u,v,solid,memory}=this,cells=solid.cells;
  const organ=solid.perfusion instanceof BranchFlow;
  if(!this.active&&!contact)return false;
  let max=0,displacement=0;
  const cx=contact?contact[0]+W/2:0,cy=contact?contact[1]+H/2:0;
  for(let i=0;i<cells.length;i++){
   if(!cells[i]){memory[i]=v[i]=u[i]=0;continue}
   const x=i%W,y=Math.floor(i/W)%H,z=Math.floor(i/N);
   if(!z)continue;
   const p=u[i];
   let lap=0;
   if(cells[i-1])lap+=u[i-1]-p;
   if(cells[i+1])lap+=u[i+1]-p;
   if(cells[i-W])lap+=u[i-W]-p;
   if(cells[i+W])lap+=u[i+W]-p;
   if(cells[i-N])lap+=u[i-N]-p;
   if(cells[i+N])lap+=u[i+N]-p;
   const load=contact&&!cells[i+N]?material.load*Math.max(0,1-((x+.5-cx)**2+(y+.5-cy)**2)/26):0;
   // A relaxing spring resists fast motion. Cubic stiffness limits deep indentation.
   let resistance=0;
   if(organ){
    memory[i]+=.12*(p-memory[i]);
    resistance=.055*(p-memory[i])+.012*p*p*p;
    max=Math.max(max,Math.abs(memory[i]));
   }
   v[i]=material.drag*v[i]+material.spread*lap-material.restore*p-load-resistance;
  }
  for(let i=0;i<u.length;i++){
   u[i]=Math.max(-4,Math.min(.6,u[i]+v[i]));
   displacement=Math.max(displacement,Math.abs(u[i]));
   max=Math.max(displacement,max,Math.abs(v[i]));
  }
  this.current=displacement;this.peak=Math.max(this.peak,displacement);
  this.active=max>.001;
  if(!this.active){this.current=0;u.fill(0);v.fill(0);memory.fill(0)}
  return true;
 }
}

// A tension-only chain between two spring-mounted tissue anchors.
// Local Z measures lift from the pad. Compression creates slack.
class Suture{
 constructor(guide=false){
  this.guide=guide;this.contacts=0;
  this.p=Array.from({length:11},(_,i)=>[1.6*Math.sin(i*Math.PI/10),6-1.2*i,Math.sin(i*Math.PI/10)]);
  this.v=this.p.map(()=>[0,0,0]);
  this.f=this.p.map(()=>[0,0,0]);
  this.load=0;this.pull=0;
 }
 // Project a node outside the guide or split penetration across two free nodes.
 // Remove inward velocity and bound tangential drag by the contact impulse.
 contact(i,j,r,mu){
  const a=this.p[i],b=j===null?null:this.p[j];
  const dx=a[0]-(b?.[0]||0),dy=a[1]-(b?.[1]||0);
  // The cylindrical guide permits sliding along Z.
  const dz=b?(a[2]??0)-(b[2]??0):0,d2=dx*dx+dy*dy+dz*dz;
  if(d2>=r*r)return;
  const d=Math.sqrt(d2),normal=d?[dx/d,dy/d,dz/d]:[1,0,0];
  const u=this.v[i],v=b?this.v[j]:null,w=b ? .5 : 1;
  const rel=normal.map((_,k)=>(u[k]??0)-(v?.[k]??0));
  const vn=rel.reduce((sum,x,k)=>sum+x*normal[k],0);
  const tangent=rel.map((x,k)=>x-vn*normal[k]);
  const impulse=Math.max(0,-vn);
  const drag=Math.min(1,mu*(impulse+r-d)/(Math.hypot(...tangent)||1));
  for(let k=0;k<3;k++){
   const dp=w*(r-d)*normal[k],dv=w*(impulse*normal[k]-drag*tangent[k]);
   a[k]=(a[k]??0)+dp;u[k]=(u[k]??0)+dv;
   if(b){b[k]=(b[k]??0)-dp;v[k]=(v[k]??0)-dv}
  }
  this.contacts++;
 }
 step(material,takeup){
  const rest=(13.5-.104*takeup-(this.support||0)*.45)/10;
  for(let sub=0;sub<10;sub++){
   let tension=0;
   for(let i=0;i<=10;i++){
    const p=this.p[i],f=this.f[i];
    f[2]=i===0||i===10?-14*p[2]:.035*(1.2-p[2]);
    const anchor=this.anchors?.[i===0?0:1];
    f[0]=i===0||i===10?((anchor?.[0]??0)-p[0])*14:.024;
    f[1]=i===0||i===10?material.edge*((anchor?.[1]??(i===0?6:-6))-p[1]):0;
    if(this.ends&&(i===0||i===10))for(let k=0;k<3;k++)f[k]+=this.ends[i===0?0:1][k];
   }
   for(let i=0;i<10;i++){
    const [x,y,z]=this.p[i],next=this.p[i+1],dx=next[0]-x,dy=next[1]-y,dz=next[2]-z;
    const length=Math.hypot(dx,dy,dz)||1e-9;
    const force=12*Math.max(0,length-rest);
    tension+=force;
    for(let axis=0;axis<3;axis++){
     const value=(axis===2?dz:axis?dy:dx)*force/length;
     this.f[i][axis]+=value;this.f[i+1][axis]-=value;
    }
   }
   for(let i=0;i<=10;i++)for(let axis=0;axis<3;axis++){
    this.v[i][axis]=.82*this.v[i][axis]+.012*this.f[i][axis];
    this.p[i][axis]+=this.v[i][axis];
   }
   for(let i=1;i<10;i++){
    for(let j=i+2;j<10;j++)this.contact(i,j,.58,.26);
    if(this.guide)this.contact(i,null,1.25,.32);
   }
   for(let i=0;i<=10;i++){
    if(this.p[i][2]<0){this.p[i][2]=0;this.v[i][2]=0}
   }
   this.load=tension/10;
  }
  const span=this.anchors?this.anchors[0][1]-this.anchors[1][1]:12;
  this.pull=bound((span-this.p[0][1]+this.p[10][1])/2,0,3.4);
 }
}
// Two offset turns intersect at sin(angle) = ±1/2. A signed lift alternates
// which strand is above. Project the two crossings apart along the depth axis.
function knotGeometry(takeup,turns,balance=50){
 const scale=1-.004*takeup,r=2.3*scale;
 const paths=turns.map((_,j)=>Array.from({length:49},(_,k)=>{
  const a=k*Math.PI/24,sign=j?-1:1;
  return [1.5*r*Math.cos(a),r*(Math.sin(a)-sign*.5),5+sign*.68*scale*Math.cos(a)];
 }));
 let wrap=0;
 if(paths.length===2){
  for(const [i,j] of [[4,44],[20,28]]){
   const a=paths[0][i],b=paths[1][j],delta=a[2]-b[2];
   const push=Math.sign(delta)*Math.max(0,.8-Math.abs(delta))/2;
   a[2]+=push;b[2]-=push;
   // Each seated crossing contributes half the measured turn, capped at pi.
   const seated=Math.min(1,.8/Math.abs(a[2]-b[2]));
   wrap+=seated*Math.min(Math.PI,turns[i===4?0:1]/2);
  }
 }
 // Opposed tail loads shift the knot and reduce the effective seated wrap.
 const bias=bound((balance-50)/50,-1,1);
 for(const path of paths)for(const p of path)p[0]-=bias*2;
 return {paths,wrap:wrap*(1-Math.abs(bias)),bias};
}
// Illustrative capstan-style holding index in dimensionless units.
function loadCheck(takeup,loops,friction=.18,wrap=Math.PI*loops,required=1.45){
 const capacity=takeup/100*Math.exp(friction*wrap);
 return {capacity,held:loops===2&&capacity>=required};
}
if(typeof module!=='undefined')Object.assign(module.exports,{TensileGrid,knotGeometry,loadCheck,ElasticGrid,Suture,materials});

// Two embedded channels in the synthetic pad. Each seal occludes one supply.
class PerfusedPad{
 constructor(solid){
  this.solid=solid;solid.perfusion=this;
  this.channels=[{y:6,depth:4,rate:.6},{y:-6,depth:8,rate:1.2}];
  this.anchor=null;this.pull=[0,0];this.loss=0;this.flow=0;
 }
 get bleeding(){return this.channels.some(c=>c.site&&!c.sealed)}
 damage(x,y,layer){
  const u=x+.5-W/2,v=y+.5-H/2;
  if(Math.abs(u)>24)return;
  for(const c of this.channels){
   if(c.site||Math.abs(v-c.y)>.5||layer!==c.depth*this.solid.factor)continue;
   c.protectedCut=false;c.site=[u,v];c.age=0;c.loss=0;
  }
 }
 step(tick){
  this.flow=0;
  for(const c of this.channels)if(c.site&&!c.sealed){
   const rate=c.rate*(1+.25*Math.sin(tick*.15));
   c.age++;c.loss+=rate/50;this.flow+=rate;
  }
  this.loss+=this.flow/50;
 }
 seal(p){
  const c=this.channels.find(c=>c.site&&!c.sealed&&distance2D(p,this.world(c.site))<=2.5);
  if(c)c.sealed=true;
  return c;
 }
 grip(p){
  const x=Math.floor(p[0]+W/2),y=Math.floor(p[1]+H/2);
  if(x<0||x>=W||y<0||y>=H)return false;
  const z=this.solid.top[x+y*W];
  if(z<0||!this.solid.cells[index(x,y,z)])return false;
  this.gripped=index(x,y,z);this.anchor=p.slice();this.pull=[0,0];return true;
 }
 move(p){
  if(!this.anchor)return 0;
  const d=distance2D(p,this.anchor),k=6/Math.max(6,d);
  this.pull=p.map((x,i)=>(x-this.anchor[i])*k);
  return Math.min(6,d);
 }
 release(){this.anchor=null;this.pull=[0,0]}
 weight(x,y){
  if(!this.anchor)return 0;
  const dx=x-this.anchor[0],dy=y-this.anchor[1];
  return Math.max(0,1-(dx*dx+dy*dy)/400)**2;
 }
 world(p){
  const w=this.weight(...p);
  return p.map((v,i)=>v+w*this.pull[i]);
 }
 local(p){
  if(!this.anchor)return p;
  // The maximum gradient times 6 mm is below 0.47, so iteration contracts.
  let x=p[0],y=p[1];
  for(let j=0;j<16;j++){
   const w=this.weight(x,y);
   x=p[0]-w*this.pull[0];y=p[1]-w*this.pull[1];
  }
  return [x,y];
 }
}
if(typeof module!=='undefined')module.exports.PerfusedPad=PerfusedPad;

// Synthetic outlines with varying thickness below the pointer plane.
function organCells(kind,fine=false){
 const f=fine===4?4:fine?2:1,cells=new Uint8Array(N*D*f);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const u=x+.5-W/2,v=y+.5-H/2;
  const r=kind==='renal'?
   (u/27)**2+((v+.045*u-7*Math.exp(-u*u/66)*bound((7-v)/12,0,1))/16)**2:
   ((u+2)/31)**2+((v-.14*u-2*Math.sin(u/10))/(15-.13*u))**2;
  if(r>=1)continue;
  const depth=Math.round(f*(3+9*Math.sqrt(1-r)));
  for(let z=12*f-depth;z<12*f;z++)cells[index(x,y,z)]=1;
 }
 return cells;
}

// Project in tissue coordinates. The clamped endpoint also handles zero-length strokes.
function nearestOnSegment(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1];
 const t=bound(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
 return [a[0]+dx*t,a[1]+dy*t];
}

// Squared distance between finite 3D segments, including point and parallel cases.
function segmentGap(a,b,c,d){
 const sub=(p,q)=>p.map((x,i)=>x-q[i]),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
 const u=sub(b,a),v=sub(d,c),w=sub(a,c);
 const A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w);
 const det=A*C-B*B;
 let s=det>1e-12?bound((B*E-C*D)/det,0,1):0;
 const t=C?bound((B*s+E)/C,0,1):0;
 s=A?bound((B*t-D)/A,0,1):0;
 const gap=w.map((x,i)=>x+s*u[i]-t*v[i]);
 return dot(gap,gap);
}

function instrumentFrame(p,right,wrist,pitch,roll,plane){
 const port=[right?52:-52,-34,8];
 const angle=Math.atan2(port[1]-p[1],port[0]-p[0])+wrist;
 const cos=Math.cos(angle),sin=Math.sin(angle);
 const at=(d,off,z)=>{
  const shift=(z-plane)*Math.tan(pitch);
  return [p[0]+cos*d-sin*off+Math.sin(roll)*shift,
          p[1]+sin*d+cos*off-Math.cos(roll)*shift,z];
 };
 return {at,port};
}

// Treat the shaft, wrist and working end as capsules in the rendering frame.
function instrumentParts(frame,kind,depth){
 const {at,port}=frame,pivot=at(5,0,8);
 const parts=[[pivot,port,1.18,'shaft'],[pivot,pivot,1.32,'wrist']];
 if(kind==='blade'){
  parts.push([pivot,at(0,0,7),.56,'edge'],[at(0,0,7),at(0,0,-depth),.55,'edge']);
 }else if(kind==='forceps'||kind==='prepare'||kind==='sealSite'){
  const width=kind==='forceps'?.5:1.25;
  for(const sign of [-1,1]){
   const bend=at(2,sign*width,8);
   parts.push([pivot,bend,.4,'jaw'],[bend,at(0,sign*width,kind==='prepare'?5:7),.4,'jaw']);
  }
 }else parts.push([pivot,at(0,0,6),kind==='probe'?1.6:1.05,'tip']);
 return parts;
}

// Bound the motion of every capsule endpoint over each time interval.
// Translation contributes 1 and wrist rotation contributes <= 5 / port distance.
// Discard only intervals whose entire motion envelope clears the other tool.
function sweptContact(fixed,a,b,partsAt,port=[52,-34]){
 const length=distance2D(a,b);
 const closest=distance2D(port,nearestOnSegment(port,a,b));
 const speed=length*(1+5/Math.max(closest,.001));
 function search(lo,hi){
  const t=(lo+hi)/2,reach=speed*(hi-lo)/2;
  const parts=partsAt(a.map((v,i)=>v+(b[i]-v)*t));
  let possible=null;
  pairs:for(const [u,v,r,part] of parts)for(const [x,y,s,other] of fixed){
   if(segmentGap(u,v,x,y)<=(r+s+reach)**2){
    possible=part+' / '+other;
    break pairs;
   }
  }
  if(!possible||reach<=.0001)return possible;
  return search(lo,t)||search(t,hi);
 }
 return search(0,1);
}
if(typeof module!=='undefined')Object.assign(module.exports,{segmentGap,instrumentFrame,instrumentParts,sweptContact});

class BranchFlow extends PerfusedPad{
 move(p){
  const d=super.move(p);
  this.measureStretch();
  return d;
 }
 release(){
  super.release();this.tearLoad=0;
  this.measureStretch();
 }
 // Advance the exposed cut bed only while traction is sustained nearby.
 tearStep(material){
  const solid=this.solid,force=Math.hypot(...this.pull);
  const limit=4.25+.6*material.edge;
  if(!this.anchor||!this.incisions.size||force<=limit||this.bleeding||solid.major.length!==1){
   this.tearLoad=0;return 0;
  }
  this.tearLoad+=force-limit;
  if(this.tearLoad<12/solid.factor)return 0;
  this.tearLoad=0;
  let lost=0;
  for(const col of this.incisions){
   const x=col%W,y=Math.floor(col/W);
   const dx=x+.5-W/2-this.anchor[0],dy=y+.5-H/2-this.anchor[1];
   if(dx*dx+dy*dy>100||dx*this.pull[0]+dy*this.pull[1]>=0)continue;
   let z=solid.top[col];
   while(z>=0&&!solid.cells[col+N*z])z--;
   if(z<0||z===solid.top[col])continue;
   solid.cells[col+N*z]=0;lost++;
   this.damage(x,y,solid.top[col]-z+1);
  }
  if(lost){this.torn+=lost;solid.removed+=lost;solid.scan()}
  return lost;
 }
 measureStretch(){
  for(const c of this.channels){
   let prev=this.world(c.a),length=0;
   for(let i=1;i<=16;i++){
    const next=this.world(c.a.map((v,j)=>v+(c.b[j]-v)*i/16));
    length+=distance2D(prev,next);prev=next;
   }
   c.stretch=this.anchor?length/distance2D(c.a,c.b):1;
   // Constant-volume tube approximation, bounded for synthetic training.
   c.conductance=bound(c.stretch**-3,.45,1.6);
   this.peakStrain=Math.max(this.peakStrain,Math.abs(c.stretch-1));
  }
 }
 bladeBlocked(a,b){
  if(!this.anchor)return false;
  const tip=this.world(this.anchor);
  return distance2D(tip,nearestOnSegment(tip,a,b))<=2.5;
 }
 clipAngle(target){
  const c=this.channels[target.branch],unit=c.b.map((v,i)=>(v-c.a[i])/distance2D(c.a,c.b));
  const side=d=>this.world(target.point.map((v,i)=>v+d*unit[i]));
  const a=side(-.5),b=side(.5);
  return Math.atan2(b[1]-a[1],b[0]-a[0]);
 }
 constructor(solid,kind){
  super(solid);
  const renal=kind==='renal';
  const edge=(a,b,depth,rate,parent=-1)=>({a,b,depth,rate,parent,stretch:1,conductance:1});
  const fork=[-10,0],upper=[7,6],lower=[7,-6];
  this.channels=[
   edge([-22,0],fork,7,2.4),
   edge(fork,upper,5,1.2,0),edge(fork,lower,5,1.2,0),
   edge(upper,[18,renal?10:12],3,.6,1),edge(upper,[21,3],3,.6,1),
   edge(lower,[18,-2],3,.6,2),edge(lower,[14,renal?-10:-6],3,.6,2)];
  this.stress=0;this.hr=72;this.bp=118;this.stable=0;
  this.contact=null;this.hold=0;this.interruptions=0;
  this.drained=0;this.peakPool=0;this.peakHeat=0;this.nozzle=null;
  this.rinseAdded=0;this.rinseDrained=0;this.peakSmoke=0;
  this.lens=0;this.wipes=0;this.peakLens=0;
  this.incisions=new Set();this.tearLoad=0;this.torn=0;
  this.peakStrain=0;this.targets=[];
  for(const i of [1,2]){
   const c=this.channels[i];
   c.clips=0;
   for(const x of [-4,4]){
    const y=c.a[1]+(x-c.a[0])*(c.b[1]-c.a[1])/(c.b[0]-c.a[0]);
    this.targets.push({branch:i,point:[x,y],exposed:false,clipped:false});
   }
  }
  for(const c of this.channels)Object.assign(c,{pool:0,heat:0,damage:0,smoke:0,rinse:0,bursts:0});
 }
 soil(amount){
  this.lens=Math.min(1,this.lens+amount);
  this.peakLens=Math.max(this.lens,this.peakLens);
 }
 wipe(){
  if(!this.lens)return false;
  this.lens=0;this.wipes++;return true;
 }
 prepare(p){
  if(this.bleeding||this.pool||this.solid.major.length!==1)return 'blocked';
  const local=this.local(p);
  let target=this.targets.find(t=>t.exposed&&distance2D(p,this.world(t.point))<=1.35);
  if(target?.clipped)return 'miss';
  let point=target?.point;
  if(!target){
   // A margin at each fork keeps the branch choice unambiguous.
   let best=1.35;
   for(const i of [1,2]){
    const c=this.channels[i],q=nearestOnSegment(local,c.a,c.b);
    const error=distance2D(p,this.world(q));
    if(error>best||distance2D(q,c.a)<3||distance2D(q,c.b)<1.5)continue;
    const sites=this.targets.filter(t=>t.branch===i);
    if(sites.some(t=>t.exposed&&distance2D(t.point,q)<3))continue;
    const free=sites.filter(t=>!t.exposed).sort((a,b)=>distance2D(a.point,q)-distance2D(b.point,q));
    if(free.length){target=free[0];point=q;best=error}
   }
  }
  if(!target)return 'miss';
  const channel=this.channels[target.branch];
  if(channel.site||channel.sealed)return 'blocked';
  const [u,v]=point,x=Math.floor(u+W/2),y=Math.floor(v+H/2);
  const top=this.solid.top[x+y*W],layer=top-channel.depth*this.solid.factor+1;
  if(!this.solid.cells[index(x,y,layer)])return 'blocked';
  if(!target.exposed){
   target.point=point;
   this.solid.cut(target.point,target.point,channel.depth-1,false,false);
   this.solid.scan();target.exposed=true;return 'exposed';
  }
  target.clipped=true;channel.clips++;
  if(channel.clips===2){
   channel.span=this.targets.filter(t=>t.branch===target.branch).map(t=>t.point[0]).sort((a,b)=>a-b);
  }
  return 'clipped';
 }
 get rinsePool(){return this.channels.reduce((sum,c)=>sum+c.rinse,0)}
 get smoke(){return Math.max(...this.channels.map(c=>c.smoke))}
 irrigate(p){
  if(this.bleeding||this.nozzle)return false;
  let nearest=null,radius=3.2;
  for(const c of this.channels){
   if(!c.site||!c.pool)continue;
   const d=distance2D(p,this.world(c.site));
   if(d<=radius){nearest=c;radius=d}
  }
  if(!nearest||nearest.bursts>=3)return false;
  nearest.bursts++;nearest.rinse+=.75;this.rinseAdded+=.75;
  nearest.heat*=.7;nearest.smoke*=.35;
  return true;
 }
 get pool(){return this.channels.reduce((sum,c)=>sum+c.pool,0)}
 get damageIndex(){return this.channels.reduce((sum,c)=>sum+c.damage,0)}
 observe(pulse){
  if(!Array.isArray(pulse)||pulse.length!==6||!pulse.every(Number.isFinite)||pulse[0]<=0||pulse[2]<=0)
   throw Error('Invalid Pulse observation');
  this.connected=true;this.hr=pulse[0];this.bp=pulse[2];
 }
 exchangeHeat(){
  // Dissipate local energy and diffuse some heat across adjacent tissue.
  for(const c of this.channels){
   c.heat*=.985;
   if(this.contact){
    const d=distance2D(this.contact.site,c.site||c.b);
    c.heat+=.044*Math.exp(-d*d/18);
   }
   c.damage+=Math.max(0,c.heat-.83)*.1;
   c.smoke=Math.min(1,c.smoke*.984+(this.contact===c?.09*Math.max(0,c.heat-.34):0));
   if(c.smoke<.001)c.smoke=0;
   this.peakSmoke=Math.max(this.peakSmoke,c.smoke);
   this.peakHeat=Math.max(this.peakHeat,c.heat);
  }
 }
 evacuate(){
  if(!this.nozzle)return;
  let budget=.24;
  for(const c of this.channels){
   if(!c.pool||distance2D(this.nozzle,this.world(c.site))>3.2)continue;
   c.smoke*=.65;
   const mixture=c.pool+c.rinse;
   const taken=Math.min(budget,mixture);
   const rinse=taken===mixture?c.rinse:taken*c.rinse/mixture;
   const blood=taken===mixture?c.pool:taken-rinse;
   c.rinse-=rinse;this.rinseDrained+=rinse;
   c.pool-=blood;this.drained+=blood;budget-=taken;
  }
 }
 damage(x,y,layer){
  const u=x+.5-W/2,v=y+.5-H/2;
  for(const c of this.channels){
   if(c.site||c.sealed||layer!==c.depth*this.solid.factor)continue;
   const dx=c.b[0]-c.a[0],dy=c.b[1]-c.a[1];
   const t=bound(((u-c.a[0])*dx+(v-c.a[1])*dy)/(dx*dx+dy*dy),0,1);
   if(Math.hypot(u-c.a[0]-t*dx,v-c.a[1]-t*dy)>.74)continue;
   if(c.span&&u>c.span[0]&&u<c.span[1]){c.protectedCut=true;continue}
   c.protectedCut=false;c.site=[u,v];c.age=0;c.loss=0;this.stable=0;this.soil(.17);
  }
 }
 get open(){return this.channels.filter(c=>c.site&&!c.sealed)}
 get ready(){return !this.bleeding&&this.stable>=25}
 begin(p){
  const candidates=this.open.map(c=>[c,distance2D(p,this.world(c.site))]).sort((a,b)=>a[1]-b[1]);
  if(!candidates.length||candidates[0][1]>2.5)return false;
  this.contact=candidates[0][0];this.hold=0;return true;
 }
 cancel(){
  if(this.contact)this.interruptions++;
  this.contact=null;this.hold=0;
 }
 step(tick){
  let closed=null;
  this.exchangeHeat();
  if(this.contact&&++this.hold>=30&&this.contact.heat>=1){
   closed=this.contact;closed.sealed=true;
   // Parents precede their daughters. An upstream seal shuts the subtree.
   for(const c of this.channels)if(this.channels[c.parent]?.sealed)c.sealed=true;
   this.contact=null;this.hold=0;
  }
  this.flow=0;
  for(const c of this.channels)c.currentFlow=0;
  for(const c of this.open){
   let rate=c.rate*c.conductance;
   for(let k=c.parent;k>=0;k=this.channels[k].parent)if(this.channels[k].site)rate*=.25;
   if(c===this.contact)rate*=1-.8*this.hold/30;
   rate*=this.bp/118*(1+.2*Math.sin(tick*.15));
   c.currentFlow=rate;this.flow+=rate;c.loss+=rate/50;c.pool+=rate/50;c.age++;
  }
  this.loss+=this.flow/50;
  this.soil(.0015*this.flow+.003*this.smoke);
  this.peakPool=Math.max(this.peakPool,this.pool);this.evacuate();
  if(this.connected){
   this.stable=this.bleeding?0:Math.min(25,this.stable+1);
   return closed;
  }
  this.stress=bound(this.stress+(this.bleeding?this.flow*.003:-.012),0,1);
  this.hr=72+54*this.stress;this.bp=118-45*this.stress;
  this.stable=!this.bleeding&&this.stress<.1?Math.min(25,this.stable+1):0;
  return closed;
 }
}
if(typeof module!=='undefined')Object.assign(module.exports,{BranchFlow,organCells});

// Free bites are stored in the undeformed pad frame. A crossing locks the
// loose strand until it is slack enough to withdraw the lower bite.
class FreeClosure{
 constructor(){
  this.bites=[];this.repairs=[];this.clearances=[];this.crossings=0;this.retries=0;this.damage=[];
  this.stroke=null;this.snag=null;this.peak=0;
 }
 begin(p,depth){
  if(this.snag||this.stroke||this.bites.length>=8)return false;
  const sign=this.bites.length%2?-1:1;
  if(!p.every(Number.isFinite)||Math.abs(p[0])>26||sign*p[1]<4.5||sign*p[1]>9||
     !Number.isFinite(depth)||depth<1||depth>8||
     this.repairs.some(r=>r.bites.some(q=>distance2D(p,q)<2))||
     this.bites.some((q,i)=>i%2===this.bites.length%2&&distance2D(p,q)<2)){
   this.retries++;return false;
  }
  this.stroke={p:p.slice(),depth,z:0,v:0,peak:0,pierced:false,ready:false};
  return true;
 }
 advance(material){
  const a=this.stroke;
  if(!a||a.ready)return;
  // Damped insertion with a puncture threshold and lower sliding resistance.
  const resistance=material.edge*(a.pierced?.12:.4*a.z);
  a.peak=Math.max(a.peak,resistance);this.peak=Math.max(this.peak,resistance);
  a.v=.65*a.v+.14*(a.depth-a.z)-.08*resistance;
  a.z=bound(a.z+a.v,0,a.depth);
  if(!a.pierced&&a.z>=.55){
   a.peak=Math.max(a.peak,.22*material.edge);this.peak=Math.max(this.peak,a.peak);
   a.v*=.65;a.pierced=true;
  }
  a.ready=a.pierced&&a.z>=a.depth-.1;
 }
 finish(p,cancel=false){
  const a=this.stroke;
  if(!a)return 'idle';
  this.stroke=null;
  if(cancel||!a.ready||!(distance2D(p,a.p)<=1.2)){this.retries++;return 'retry'}
  const q=[...a.p,a.depth,a.peak];
  if(this.bites.length%2){
   const start=this.bites.at(-1),clear=[];
   let nearest=null;
   for(let j=0;j<this.bites.length-1;j+=2){
    const c=this.bites[j],d=this.bites[j+1];
    const hit=FreeClosure.closest(start,q,c,d);
    if(hit.distance<=.58){
     if(!nearest||hit.distance<nearest.distance)nearest={...hit,end:q,other:j/2};
    }else if(FreeClosure.intersection(start,q,c,d)){
     clear.push({pair:this.damage.length,other:j/2,distance:hit.distance});
    }
   }
   if(nearest){this.snag=nearest;this.crossings++;return 'crossing'}
   this.clearances.push(...clear);
   this.damage.push(0);
  }
  this.bites.push(q);return this.bites.length%2?'entry':'pair';
 }
 // Closest points on two buried straight segments in pad coordinates.
 // Minimize squared distance over the interior and all four boundary edges.
 static closest(a,b,c,d){
  const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];
  const dot=(p,q)=>p.reduce((sum,x,i)=>sum+x*q[i],0);
  const u=sub(b,a),v=sub(d,c),w=sub(a,c);
  const A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w);
  const det=A*C-B*B;
  let best={distance:Infinity};
  function test(t,r){
   const p=u.map((x,i)=>a[i]+t*x),q=v.map((x,i)=>c[i]+r*x);
   const distance=Math.hypot(...sub(p,q));
   if(distance<best.distance)best={distance,t,r,point:p.slice(0,2),depth:p[2],otherDepth:q[2]};
  }
  for(const k of [0,1]){
   test(k,C?bound((E+k*B)/C,0,1):0);
   test(A?bound((k*B-D)/A,0,1):0,k);
  }
  if(det>1e-12){
   const t=(B*E-C*D)/det,r=(A*E-B*D)/det;
   if(t>=0&&t<=1&&r>=0&&r<=1)test(t,r);
  }
  return best;
 }
 removeDamaged(takeup,loops){
  if(loops!==0||this.stroke||this.snag||this.bites.length%2||!(takeup>=0&&takeup<=35))return -1;
  const damage=Math.max(...this.damage);
  if(!(damage>0))return -1;
  const i=this.damage.indexOf(damage);
  this.repairs.push({index:i,bites:this.bites.splice(i*2,2),damage,takeup});
  this.damage.splice(i,1);
  return i;
 }
 get totalDamage(){
  return this.repairs.reduce((n,r)=>n+r.damage,0)+this.damage.reduce((n,d)=>n+d,0);
 }
 static intersection(a,b,c,d){
  const cross=(x,y)=>x[0]*y[1]-x[1]*y[0],sub=(x,y)=>[x[0]-y[0],x[1]-y[1]];
  const r=sub(b,a),s=sub(d,c),w=sub(c,a),den=cross(r,s);
  if(Math.abs(den)<1e-9){
   if(Math.abs(cross(w,r))>1e-8)return null;
   const y=(Math.min(a[1],c[1])+Math.max(b[1],d[1]))/2;
   return [a[0]+r[0]*(y-a[1])/r[1],y];
  }
  const t=cross(w,s)/den,u=cross(w,r)/den;
  return t>=0&&t<=1&&u>=0&&u<=1?[a[0]+t*r[0],a[1]+t*r[1]]:null;
 }
 untangle(takeup){
  if(!this.snag||!(takeup<=35))return false;
  this.snag=null;return true;
 }
 attach(thread){
  const [a,b]=this.bites.slice(-2);
  thread.anchors=[a,b];thread.damage=0;thread.overload=0;
  for(let i=0;i<=10;i++){
   thread.p[i][0]+=a[0]+(b[0]-a[0])*i/10;
   thread.p[i][1]=a[1]+(b[1]-a[1])*i/10;
  }
 }
 strain(thread,i){
  thread.overload=thread.load>2.6?thread.overload+1:0;
  if(thread.overload<10)return false;
  const old=thread.damage;
  thread.damage=Math.min(1,old+.018*(thread.load-2.6));
  this.damage[i]=thread.damage;
  return old===0&&thread.damage>0;
 }
 score(loops){
  if(this.bites.length!==8||this.snag||loops!==2)return null;
  const sites=[];
  let alignment=0,depth=0;
  for(let i=0;i<8;i+=2){
   const a=this.bites[i],b=this.bites[i+1];
   sites.push((a[0]+b[0])/2);
   alignment+=Math.abs(a[0]-b[0])+Math.abs(a[1]+b[1]);
   depth+=Math.abs(a[2]-4)+Math.abs(b[2]-4);
  }
  sites.sort((a,b)=>a-b);
  const spread=sites.reduce((sum,x,i)=>sum+Math.abs(x-(-18+12*i)),0);
  const points=(max,loss)=>Math.max(0,Math.round(max-loss));
  const parts={placement:points(35,spread*.8+alignment),needle:points(25,depth+3*this.retries),
   handling:points(20,5*this.crossings),tissue:points(20,20*this.totalDamage)};
  return {...parts,total:Object.values(parts).reduce((a,b)=>a+b,0)};
 }
}
if(typeof module!=='undefined')module.exports.FreeClosure=FreeClosure;


// Dynamic exercise. Buried bites remain fixed in material coordinates.
// The visible threads are chains of capsules with a 0.29 mm radius.
class DynamicClosure extends FreeClosure{
 constructor(){
  super();
  this.tears=[];this.attempts=[];this.contactTicks=0;this.peakOverlap=0;
 }
 get needsRepair(){return this.damage.includes(1)&&this.bites.length%2===0}
 begin(p,depth){
  return !this.needsRepair&&super.begin(p,depth);
 }
 static project(a,i,b,j){
  const p=a.p[i],q=a.p[i+1],x=b.p[j],y=b.p[j+1];
  for(let k=0;k<3;k++){
   if(Math.min(p[k],q[k])>Math.max(x[k],y[k])+.58||
      Math.min(x[k],y[k])>Math.max(p[k],q[k])+.58)return 0;
  }
  const {distance,t,r}=FreeClosure.closest(p,q,x,y);
  const overlap=.58-distance;
  if(!(overlap>1e-8))return 0;
  // At coincident centres the newer strand rides above the older one.
  const n=distance<1e-7?[0,0,1]:p.map((v,k)=>
   (x[k]+r*(y[k]-x[k])-v-t*(q[k]-v))/distance);
  const nodes=[[a,i,t-1],[a,i+1,-t],[b,j,1-r],[b,j+1,r]];
  let weight=0,vn=0;
  for(const [s,h,w] of nodes){
   if(h>0&&h<10)weight+=w*w;
   for(let k=0;k<3;k++)vn+=w*n[k]*s.v[h][k];
  }
  if(weight<.01)return 0;
  for(const [s,h,w] of nodes){
   if(h===0||h===10)continue;
   for(let k=0;k<3;k++){
    s.p[h][k]+=w*n[k]*Math.min(1,overlap/weight);
    s.v[h][k]-=w*n[k]*Math.min(0,vn)/weight;
   }
   if(s.p[h][2]<0){s.p[h][2]=0;s.v[h][2]=Math.max(0,s.v[h][2])}
  }
  return overlap;
 }
 resolve(threads){
  let peak=0;
  for(let pass=0;pass<3;pass++){
   let moved=false;
   for(let i=0;i<threads.length;i++)for(let j=i+1;j<threads.length;j++){
    const a=threads[i],b=threads[j];
    if(a.torn||b.torn)continue;
    for(let u=0;u<10;u++)for(let v=0;v<10;v++){
     const depth=DynamicClosure.project(a,u,b,v);
     if(depth){moved=true;peak=Math.max(peak,depth)}
    }
   }
   if(!moved)break;
  }
  if(peak)this.contactTicks++;
  this.peakOverlap=Math.max(this.peakOverlap,peak);
  return peak;
 }
 strain(thread,i){
  if(thread.torn)return false;
  const started=super.strain(thread,i);
  if(thread.damage===1){
   thread.torn=true;thread.load=thread.pull=0;
   this.tears.push({pair:i,sites:thread.anchors.map(p=>p.slice(0,2))});
  }
  return started;
 }
 notch(x,sign){
  let gap=0;
  for(const tear of this.tears){
   const site=tear.sites[sign>0?0:1];
   gap=Math.max(gap,Math.max(0,1-Math.abs(x-site[0])/2.3)*(Math.abs(site[1])-3));
  }
  return gap;
 }
 seat(seam,takeup,balance){
  if(seam.loops!==2||this.bites.length!==8||this.needsRepair)return null;
  const turns=seam.turns.slice();
  const {wrap}=knotGeometry(takeup,turns,balance);
  const check={...loadCheck(takeup,2,.18,wrap),takeup,balance,wrap,turns};
  this.attempts.push(check);
  if(!check.held){seam.turns.pop();seam.loops=1;seam.release()}
  return check;
 }
 score(loops){
  if(!this.attempts.at(-1)?.held)return null;
  const result=super.score(loops);
  if(!result)return null;
  const penalty=Math.min(result.handling,3*(this.attempts.length-1));
  result.handling-=penalty;result.total-=penalty;
  return result;
 }
}
if(typeof module!=='undefined')module.exports.DynamicClosure=DynamicClosure;

// One working needle and one continuous strand. Fixed sites share the
// curved-drive exercise's pad coordinates. Connector forces use world space.
class RunningSuture{
 constructor(){
  this.phase='drive';this.count=0;this.history=[];this.errors=0;
  this.links=[];this.peak=0;
 }
 get owner(){
  return {drive:1,catch:1,carry:0,park:0,tie:-1}[this.phase];
 }
 get goal(){
  switch(this.phase){
   case 'drive':case 'carry':return [-18+12*this.count,6];
   case 'catch':return [-18+12*(this.count-1),-6];
   case 'park':return [24,-12];
   default:return null;
  }
 }
 commit(){
  if(this.phase!=='drive'||this.count>=4)return false;
  this.count++;this.phase='catch';return true;
 }
 transfer(left,right,s=0){
  const target=this.goal;
  if(!target||this.phase==='drive')return false;
  const park=this.phase==='park';
  const ok=distance2D(left,target)<=1.5&&(park||
    distance2D(right,target)<=1.5&&distance2D(left,right)<=1.5);
  this.history.push({s,step:this.phase,pair:this.count,left:left.slice(),right:right.slice(),ok});
  if(!ok){this.errors++;return false}
  if(this.phase==='catch')this.phase=this.count===4?'park':'carry';
  else this.phase=park?'tie':'drive';
  return true;
 }
 static span(start,end,takeup){
  const span=Math.hypot(...end.map((x,k)=>x-start[k]));
  const rest=17.5-.08*takeup;
  return {start,end,takeup,span,rest,load:Math.max(0,span-rest)*.24};
 }
 // Snapshot both ends before integration so each connector contributes
 // equal and opposite tensile forces, independent of integration order.
 couple(threads,takeup){
  this.links=[];
  for(const thread of threads)thread.ends=[[0,0,0],[0,0,0]];
  for(let i=1;i<threads.length;i++){
   const a=threads[i-1],b=threads[i];
   const start=a.p[10].slice(),end=b.p[0].slice();
   start[0]+=-18+12*(i-1);end[0]+=-18+12*i;
   const link=RunningSuture.span(start,end,takeup);
   const force=end.map((x,k)=>(x-start[k])*link.load/(link.span||1));
   a.ends[1]=force;b.ends[0]=force.map(x=>-x);
   this.links.push(link);
   if(link.load>this.peak){this.peak=link.load;this.peakSample=link}
  }
 }
}
if(typeof module!=='undefined')module.exports.RunningSuture=RunningSuture;

// Quarter-circle needle. Jaw positions and bite targets share the pad frame.
class PrecisionNeedle extends RunningSuture{
 constructor(){
  super();this.angle=0;this.grip=30;this.dropped=null;
  this.actions=[];this.drives=[];this.drops=0;this.recoveries=0;this.pickupMisses=0;
 }
 get owner(){return this.dropped?-1:super.owner}
 get receiverGrip(){return this.grip<=50?85:15}
 offset(percent=this.grip){
  const a=this.angle*Math.PI/180,b=percent*Math.PI/200;
  return [4*(Math.sin(a+b)-Math.sin(a)),4*(Math.cos(a)-Math.cos(a+b))];
 }
 point(jaw,percent=0){
  const v=this.offset(),w=this.offset(percent);
  return [jaw[0]+w[0]-v[0],jaw[1]+w[1]-v[1]];
 }
 jawGoal(){
  if(this.dropped)return this.dropped.jaw;
  if(!this.goal)return null;
  return this.goal.map((x,i)=>x+this.offset()[i]);
 }
 adjust(key){
  if(this.owner<0)return false;
  if(key==='KeyQ'||key==='KeyE')this.angle=(this.angle+(key==='KeyQ'?355:5))%360;
  else if(key==='KeyZ'||key==='KeyX')this.grip=bound(this.grip+(key==='KeyZ'?-5:5),15,85);
  else return false;
  return true;
 }
 release(jaws,s){
  if(this.owner<0)return false;
  const jaw=jaws[this.owner];
  if(!jaw.every(Number.isFinite)||Math.abs(jaw[0])>40||Math.abs(jaw[1])>24)return false;
  this.dropped={jaw:jaw.slice(),hand:this.owner,phase:this.phase,angle:this.angle,grip:this.grip,s};
  this.actions.push({...this.dropped,kind:'drop'});this.drops++;return true;
 }
 trackRelease(jaws,s){
  const d=this.dropped;
  if(!d||d.clear||!(distance2D(jaws[d.hand],d.jaw)>=2))return;
  d.clear=true;
  this.actions.push({kind:'withdraw',s,hand:d.hand,jaw:jaws[d.hand].slice()});
 }
 pickup(jaws,s){
  const d=this.dropped;
  if(!d)return false;
  const jaw=jaws[d.hand],ok=!!d.clear&&distance2D(jaw,d.jaw)<=1;
  this.actions.push({kind:'pickup',s,hand:d.hand,jaw:jaw.slice(),ok});
  if(!ok){this.pickupMisses++;return false}
  this.dropped=null;this.recoveries++;return true;
 }
 commit(){
  if(this.dropped||!super.commit())return false;
  this.drives.push({angle:this.angle,grip:this.grip});return true;
 }
 transfer(left,right,s=0){
  if(this.owner<0||this.phase==='drive')return false;
  const jaws=[left,right],jaw=jaws[this.owner],park=this.phase==='park';
  const receiver=this.point(jaw,this.receiverGrip);
  const ok=distance2D(this.point(jaw),this.goal)<=1.5&&
   (park||distance2D(jaws[1-this.owner],receiver)<=1&&distance2D(left,right)>=1.4);
  this.history.push({step:this.phase,pair:this.count,s,left:left.slice(),right:right.slice(),
   angle:this.angle,grip:this.grip,ok});
  if(!ok){this.errors++;return false}
  if(!park)this.grip=this.receiverGrip;
  this.phase=park?'tie':this.phase==='carry'?'drive':this.count===4?'park':'carry';
  return true;
 }
}
if(typeof module!=='undefined')module.exports.PrecisionNeedle=PrecisionNeedle;

// Heights are measured above the pad. The drive still uses a guided arc.
class SpatialNeedle extends PrecisionNeedle{
 constructor(){
  super();
  this.height=[8,8];this.moves=[];this.contacts=[];this.previous=null;this.touching=false;
 }
 get targetZ(){return this.dropped||this.phase==='park'?3:8}
 shift(hand,delta,s){
  if(this.phase==='tie'||![0,1].includes(hand)||![-1,1].includes(delta))return false;
  const z=bound(this.height[hand]+delta,2,14);
  if(z===this.height[hand])return false;
  this.height[hand]=z;this.moves.push({hand,z,s});return true;
 }
 get ready(){
  if(this.dropped)return this.height[this.dropped.hand]===3;
  if(this.phase==='park')return this.height[0]===3;
  if(this.phase==='drive')return this.height[1]===8;
  return this.height.every(z=>z===8);
 }
 release(jaws,s){
  if(!super.release(jaws,s))return false;
  this.dropped.releaseZ=this.height[this.dropped.hand];
  Object.assign(this.actions.at(-1),{releaseZ:this.dropped.releaseZ,landingZ:3});
  return true;
 }
 trackRelease(jaws,s){
  const d=this.dropped;
  if(!d||d.clear)return;
  const z=this.height[d.hand];
  if(Math.hypot(distance2D(jaws[d.hand],d.jaw),z-d.releaseZ)<2)return;
  d.clear=true;
  this.actions.push({kind:'withdraw',s,hand:d.hand,jaw:jaws[d.hand].slice(),z});
 }
 pickup(jaws,s){
  const d=this.dropped;
  if(!d)return false;
  const jaw=jaws[d.hand],z=this.height[d.hand];
  const ok=!!d.clear&&this.ready&&Math.hypot(distance2D(jaw,d.jaw),z-3)<=1;
  this.actions.push({kind:'pickup',s,hand:d.hand,jaw:jaw.slice(),z,ok});
  if(!ok){this.pickupMisses++;return false}
  this.dropped=null;this.recoveries++;return true;
 }
 transfer(left,right,s=0){
  if(this.owner<0||this.phase==='drive')return false;
  if(!this.ready){
   this.history.push({step:this.phase,pair:this.count,s,left:left.slice(),right:right.slice(),
    angle:this.angle,grip:this.grip,heights:this.height.slice(),ok:false});
   this.errors++;return false;
  }
  const ok=super.transfer(left,right,s);
  if(ok){
   // The releasing jaw starts in contact. Ignore its departure only until
   // it clears the needle, then count a new approach normally.
   this.departing=true;this.touching=false;this.previous=null;
  }
  this.history.at(-1).heights=this.height.slice();
  return ok;
 }
 commit(){
  if(!this.ready||!super.commit())return false;
  this.drives.at(-1).z=this.height[1];return true;
 }
 curve(jaw,depth){
  const z=this.dropped?3:this.height[this.owner];
  return Array.from({length:41},(_,j)=>{
   const f=j*2.5;
   return [...this.point(jaw,f),this.dropped?3:z-(6+depth)*Math.max(0,1-f/this.grip)];
  });
 }
 // Sweep the free jaw relative to the holding jaw. Rebase after a pose
 // change so a transfer never creates an artificial sweep between hands.
 inspect(jaws,depth,s){
  const hand=this.owner;
  if(hand<0){this.previous=null;this.touching=false;this.departing=false;return false}
  const other=1-hand,base=jaws[hand],p=jaws[other];
  const key=[hand,this.angle,this.grip,depth].join('/');
  const end=[p[0]-base[0],p[1]-base[1],this.height[other]-this.height[hand]];
  const start=this.previous?.key===key?this.previous.end:end;
  this.previous={key,end};
  const curve=this.curve([0,0],depth);
  let min=Infinity,index=-1;
  for(let i=0;i<curve.length;i++)curve[i][2]-=this.height[hand];
  for(let i=1;i<curve.length;i++){
   const d=segmentGap(start,end,curve[i-1],curve[i]);
   if(d<min){min=d;index=i-1}
  }
  const intended=['catch','carry'].includes(this.phase)&&this.ready&&
   distance2D(this.point(base),this.goal)<=1.5&&distance2D(p,this.point(base,this.receiverGrip))<=1&&distance2D(p,base)>=1.4;
  if(this.departing){
   this.departing=curve.some((p,i)=>i&&segmentGap(end,end,curve[i-1],p)<=.75**2);
   return false;
  }
  const hit=min<=.75**2&&!intended;
  const newHit=hit&&!this.touching;
  if(newHit)this.contacts.push({s,hand,start,end,index,gap:Math.sqrt(min),angle:this.angle,grip:this.grip,depth});
  this.touching=hit;
  return newHit;
 }
}
if(typeof module!=='undefined')module.exports.SpatialNeedle=SpatialNeedle;

// Distal wrist rotations about the jaw centre. Heights and pad coordinates
// are in model millimetres. Force readings are dimensionless.
class MechanicalNeedle extends SpatialNeedle{
 constructor(){
  super();this.selected=1;this.rotation=[[0,0,0],[0,0,0]];
  this.poses=[];this.stops=[];this.falls=[];this.strokes=[];this.motion=[null,null];
 }
 rotate(code,s){
  if(this.phase==='tie'||this.fall)return false;
  if(code==='Digit1'||code==='Digit2'){this.selected=code==='Digit1'?0:1;return true}
  const r=this.rotation[this.selected];
  const k=['KeyJ','KeyL','KeyK','KeyI','KeyU','KeyO'].indexOf(code);
  if(code==='Digit0')r.fill(0);
  else if(k>=0){
   const axis=k>>1,limit=[60,45,90][axis];
   r[axis]=bound(r[axis]+(k%2?5:-5),-limit,limit);
  }else return false;
  this.poses.push({s,hand:this.selected,angles:r.slice()});
  return true;
 }
 orient(hand,[x,y,z]){
  const [a,b,c]=this.rotation[hand].map(v=>v*Math.PI/180);
  const C=Math.cos,S=Math.sin;
  const v=C(c)*y-S(c)*z,w=S(c)*y+C(c)*z;
  const u=C(b)*x-S(b)*w;
  return [C(a)*u-S(a)*v,S(a)*u+C(a)*v,S(b)*x+C(b)*w];
 }
 // Clip a requested lateral motion at the first capsule contact by
 // bisecting the swept prefix. Permit retreat from an existing contact.
 move(jaws,hand,to,s,depth=0){
  const h=this.owner,from=jaws[hand];
  let point=to;
  if(h>=0&&this.phase!=='tie'&&!this.departing){
   const other=1-h,trial=jaws.slice();trial[hand]=to;
   const allowed=['catch','carry'].includes(this.phase)&&this.ready&&
    distance2D(this.point(trial[h]),this.goal)<=1.5&&
    distance2D(trial[other],this.point(trial[h],this.receiverGrip))<=1&&distance2D(...trial)>=1.4;
   const curve=this.curve([0,0],depth);
   const rel=pair=>[pair[other][0]-pair[h][0],pair[other][1]-pair[h][1],this.height[other]];
   const a=rel(jaws),b=rel(trial);
   const hit=t=>{
    const end=a.map((x,i)=>x+t*(b[i]-x));
    return curve.some((p,i)=>i&&segmentGap(a,end,curve[i-1],p)<.75**2);
   };
   if(!allowed&&!hit(0)&&hit(1)){
    let low=0,high=1;
    for(let i=0;i<18;i++){
     const mid=(low+high)/2;
     if(hit(mid))high=mid;else low=mid;
    }
    point=from.map((v,i)=>v+(to[i]-v)*low);
    this.stops.push({s,hand,owner:h,from:from.slice(),requested:to.slice(),actual:point.slice(),
     start:a,end:b,angle:this.angle,grip:this.grip,z:this.height[h],depth,fraction:low});
   }
  }
  if(point!==to)this.motion[hand]={s,v:[0,0]};
  else if(distance2D(point,from)>1e-6){
   const previous=this.motion[hand];
   const dt=Math.max(.02,s-(previous?.s??s));
   this.motion[hand]={s,v:point.map((v,i)=>bound((v-from[i])/dt,-35,35))};
  }
  jaws[hand]=point;
  return point!==to;
 }
 release(jaws,s){
  if(this.owner<0||this.height[this.owner]<3||this.press||!super.release(jaws,s))return false;
  const d=this.dropped,m=this.motion[d.hand];
  const velocity=m&&s-m.s<=.12?m.v.slice():[0,0];
  this.fall={s,hand:d.hand,origin:d.jaw.slice(),initial:velocity.slice(),z:d.releaseZ,
   vz:0,velocity,impacts:0,frames:[]};
  this.falls.push(this.fall);return true;
 }
 advanceFall(){
  const f=this.fall;
  if(!f)return false;
  // 1 ms gravity steps inside the 50 Hz exercise clock.
  for(let i=0;i<20;i++){
   f.vz-=9.81;f.z+=f.vz*.001;
   for(let k=0;k<2;k++)this.dropped.jaw[k]+=f.velocity[k]*.001;
   if(f.z<=3){
    f.z=3;f.vz*=-.24;f.impacts++;
    f.velocity=f.velocity.map(v=>v*.56);
    if(f.vz<12){f.vz=0;f.velocity=[0,0];this.fall=null;break}
   }
  }
  f.frames.push([...this.dropped.jaw,f.z]);
  return !this.fall;
 }
 trackRelease(jaws,s){if(!this.fall)super.trackRelease(jaws,s)}
 pickup(jaws,s){return !this.fall&&super.pickup(jaws,s)}
 curve(jaw,depth){
  const points=super.curve(jaw,depth);
  if(this.fall)for(const p of points)p[2]=this.fall.z;
  return points;
 }
 beginPress(material,s){
  const pitch=this.rotation[1][1]*Math.PI/180;
  this.press={s,edge:material.edge,pitch:this.rotation[1][1],ticks:0,force:0,peak:0,
   threshold:.8*material.edge,rate:.12*Math.cos(pitch),pierced:false};
 }
 advancePress(){
  const p=this.press;
  if(!p||p.pierced)return false;
  p.ticks++;p.force=p.ticks*p.rate;p.peak=p.force;
  if(p.force>=p.threshold){p.pierced=true;p.force=.2*p.edge}
  return p.pierced;
 }
 finishPress(ok){
  if(this.press)this.strokes.push({...this.press,ok});
  this.press=null;
 }
}
if(typeof module!=='undefined')module.exports.MechanicalNeedle=MechanicalNeedle;
