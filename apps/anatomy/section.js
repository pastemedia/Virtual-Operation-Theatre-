// Intersect the displayed triangles with a plane parallel to the viewing surface.
// A half-open crossing rule counts shared plane vertices consistently.
function sliceContours(xyz,index,z){
 const edges=[],nodes=new Map();
 function vertex(i){return 3*(index?index[i]:i)}
 function add(a,b){
  const key=a.map(v=>Math.round(v*10000)).join(',');
  if(!nodes.has(key))nodes.set(key,[]);
  nodes.get(key).push(b);
  return key;
 }
 for(let i=0;i<(index?index.length:xyz.length/3);i+=3){
  const points=[];
  for(let j=0;j<3;j++){
   const a=vertex(i+j),b=vertex(i+(j+1)%3);
   if((xyz[a+2]>z)===(xyz[b+2]>z))continue;
   const f=(z-xyz[a+2])/(xyz[b+2]-xyz[a+2]);
   points.push([xyz[a]+f*(xyz[b]-xyz[a]),xyz[a+1]+f*(xyz[b+1]-xyz[a+1])]);
  }
  if(points.length!==2)continue;
  const edge={points,keys:[],used:false};
  edge.keys=points.map(p=>add(p,edge));edges.push(edge);
 }
 const loops=[];
 for(const edge of edges){
  if(edge.used)continue;
  const path=[edge.points[0]],start=edge.keys[0];
  let current=edge,key=start;
  do{
   current.used=true;
   const side=current.keys[0]===key?1:0;
   path.push(current.points[side]);key=current.keys[side];
   current=nodes.get(key).find(e=>!e.used);
  }while(key!==start&&current);
  if(path.length>=4&&key===start)loops.push(path);
 }
 return loops;
}
if(typeof module!=='undefined')module.exports=sliceContours;
