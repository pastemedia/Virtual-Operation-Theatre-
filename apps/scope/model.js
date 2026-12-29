// Units: mm and seconds. One fixed 1/240 s physics tick.
class Pad {
  constructor(){
    this.p=[];this.links=[];this.base=17*11;
    for(let k=0;k<4;k++)for(let j=0;j<11;j++)for(let i=0;i<17;i++){
      const n=this.p.length;
      this.p.push({x:(i-8)*8,y:(k-3)*8,z:(j-5)*8,vx:0,vy:0,vz:0});
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=0;c++){
        const m=n+a+17*b+187*c;
        if(i+a<0||i+a>16||j+b<0||j+b>10||k+c<0||m>=n||k===0)continue;
        this.links.push([n,m,8*Math.sqrt(a*a+b*b+c*c)]);
      }
    }
  }
  at(x,z){
    const u=Math.max(0,Math.min(15.999,x/8+8)),v=Math.max(0,Math.min(9.999,z/8+5));
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,n=561+i+j*17,p=this.p;
    return (1-b)*((1-a)*p[n].y+a*p[n+1].y)+b*((1-a)*p[n+17].y+a*p[n+18].y);
  }
  step(tips){
    const p=this.p;
    for(const t of p)t.ax=t.ay=t.az=0;
    for(const [i,j,l] of this.links){
      const a=p[i],b=p[j],x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
      const f=740*(1-l/Math.max(.001,Math.sqrt(x*x+y*y+z*z)));
      a.ax+=x*f;a.ay+=y*f;a.az+=z*f;b.ax-=x*f;b.ay-=y*f;b.az-=z*f;
    }
    this.indent=0;this.interior=0;
    for(let i=187;i<p.length;i++){
      const a=p[i];
      if(i>=561)for(const tip of tips){
        const d=(a.x-tip.x)**2+(a.z-tip.z)**2;
        if(d<196)a.ay-=14000*Math.max(0,a.y-tip.y-d/28);
      }
      a.vx=.9*(a.vx+a.ax/240);a.vy=.9*(a.vy+a.ay/240);a.vz=.9*(a.vz+a.az/240);
      a.x+=a.vx/240;a.y+=a.vy/240;a.z+=a.vz/240;
      if(i>=561)this.indent=Math.max(this.indent,-a.y);
      else this.interior=Math.max(this.interior,Math.abs(a.y+8*(3-Math.floor(i/187))));
    }
  }
}
class Lab {
  constructor(){
    this.pad=new Pad();
    this.tips=[-1,1].map(s=>({x:s*36,y:12,z:-21,grip:false}));
    this.beads=[-1,1].map(s=>({x:s*36,y:3,z:-21,vy:0,held:false,placed:false}));
    this.tick=0;this.blocked=false;
  }
  step(input){
    const clamp=(x,l,h)=>Math.min(h,Math.max(l,x)),next=[];
    this.blocked=false;
    for(let i=0;i<2;i++){
      const a=this.tips[i],b=this.beads[i],[dx,dy,dz,g]=input[i];
      if(!g)b.held=false;
      else if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=5)b.held=true;
      const t={x:clamp(a.x+dx*.2,-56,56),y:clamp(a.y+dy*.125,-6,36),z:clamp(a.z+dz*.2,-32,32),grip:!!g};
      // Blunt central bridge spans the full exercise width.
      if(Math.abs(t.z)<6 && t.y<(b.held?13:10)){
        this.blocked=true;
        if(Math.abs(a.z)>=6)t.z=a.z;
        else t.y=b.held?13:10;
      }
      next.push(t);
    }
    if(Math.hypot(next[0].x-next[1].x,next[0].y-next[1].y,next[0].z-next[1].z)>=9)this.tips=next;
    else this.blocked=true;
    this.pad.step(this.tips);
    for(let i=0;i<2;i++){
      const t=this.tips[i],b=this.beads[i];
      if(b.held){b.x=t.x;b.z=t.z;b.y=Math.max(t.y,this.pad.at(t.x,t.z)+3);b.vy=0}
      else{
        const floor=Math.abs(b.z)<6?13:this.pad.at(b.x,b.z)+3;
        b.vy-=980/240;b.y+=b.vy/240;
        if(b.y<=floor){b.y=floor;b.vy=0}
      }
      b.placed=!b.held&&b.vy===0&&Math.hypot(b.x-(i?36:-36),b.z-21)<=6;
    }
    this.tick++;
  }
}
