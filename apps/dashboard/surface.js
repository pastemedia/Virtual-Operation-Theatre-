// Parse closed triangular surfaces only. Discard metadata and never load references.
function readSurface(text){
 const vertices=[],faces=[],edges=new Map();
 if(text.length>2000000)throw Error('OBJ exceeds 2 MB.');
 for(const line of text.split(/\r?\n/)){
  const [tag,...parts]=line.split('#')[0].trim().split(/\s+/);
  if(tag==='v'){
   const p=parts.map(Number);
   if(p.length!==3||p.some(v=>!Number.isFinite(v)||Math.abs(v)>1e6)||vertices.length>=20000)
    throw Error('Invalid vertex or more than 20,000 vertices.');
   vertices.push(p);
  }else if(tag==='f'){
   const f=parts.map(s=>Number(s.split('/')[0])-1);
   if(f.length!==3||new Set(f).size!==3||f.some(i=>!Number.isInteger(i)||!vertices[i])||faces.length>=30000)
    throw Error('Use triangulated OBJ with positive indices and at most 30,000 faces.');
   const [a,b,c]=f.map(i=>vertices[i]);
   const u=b.map((v,i)=>v-a[i]),w=c.map((v,i)=>v-a[i]);
   if(!Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]))
    throw Error('Degenerate triangle.');
   faces.push(f);
   for(let k=0;k<3;k++){
    const a=f[k],b=f[(k+1)%3],key=Math.min(a,b)+','+Math.max(a,b);
    edges.set(key,1+(edges.get(key)||0));
   }
  }
 }
 if(!faces.length||Array.from(edges.values()).some(n=>n!==2))throw Error('Use a closed triangular surface without open or shared seams.');
 const min=[0,1,2].map(i=>Math.min(...vertices.map(p=>p[i])));
 const size=min.map((v,i)=>Math.max(...vertices.map(p=>p[i]))-v);
 if(Math.min(...size)<1e-7)throw Error('The mesh has no solid extent.');
 return {vertices,faces,min,size};
}
if(typeof module!=='undefined')module.exports=readSurface;
