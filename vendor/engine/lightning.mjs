// Lightning in the storms that have an anvil of ice. When it comes, where and
// how strongly follow from the seed and the time alone, so the same moment always
// looks the same. trace.glsl knows nothing of it: lightning.glsl draws the light
// inside the cloud, and only while there is some.
import {generator} from './forms.mjs';
// Seconds from one turn to the next. Each turn has one flash at a moment of its
// own, or none, so they come in runs with gaps between. Real storms run from a few
// a minute to well over a hundred in a violent supercell: these are busy but not
// violent, about 12 a minute in a cumulonimbus and 17 in a supercell.
const every={cumulonimbus:4.2,supercell:3};
const QUIET=.15;
// How many of them come out of the base and reach the ground. In nature it is fewer,
// but the bolts are what people look for. Of the others half are faint, deep inside.
const GROUNDED=.5;
export const flashes=(cloud,species)=>cloud==='supercell'||cloud==='cumulonimbus'&&species==='capillatus';
// A flash brightens over a few frames and dies away. Real ones flicker many times
// a second. For the sake of people sensitive to that there are two pulses at most,
// and the dip between them is shallow.
const RISE=.07, LASTS=1.5;
const pulse=(t,fade)=>t<=0?0:t<RISE?(k=>k*k*(3-2*k))(t/RISE):Math.exp(-(t-RISE)/fade);
// What there is at a moment, or null. a, b: strength of the two places that
// light up. bolt: strength of the channel below the base, if it has one.
export function flashAt(cloud,species,seed,time){
  if(!flashes(cloud,species)||time<0)return null;
  const gap=every[cloud], turn=Math.floor(time/gap), rand=generator((seed^0x11647)+Math.imul(turn+1,0x9e3779b1));
  rand();
  // It is over before the next turn begins, so there is never more than one.
  const t=time-gap*turn-(gap-LASTS)*rand();
  if(rand()<QUIET||t<=0||t>LASTS)return null;
  const again=.26+.14*rand(), second=.55+.35*rand(), strong=.7+.3*rand(), grounded=rand()<GROUNDED;
  const power=grounded||rand()<.5?strong:.5*strong;
  const end=1-Math.max(0,(t-1)/(LASTS-1));
  return {id:[cloud,seed,turn].join('|'),grounded,rand,
    a:power*end*Math.min(1,pulse(t,.2)+.35*second*pulse(t-again,.26)),
    b:power*end*Math.min(1,.3*pulse(t,.2)+second*pulse(t-again,.26)),
    bolt:grounded?end*Math.min(1,pulse(t,.13)+.6*second*pulse(t-again,.12)):0};
}
// Where a flash is: two channels inside the cloud, each a short line, and the
// path of the bolt. Of a few places the one nearest the eye is taken, or most
// flashes would be lost behind the storm.
export function place({grounded,rand},{lobes,eye,rain,top,ground}){
  const near=(n,make)=>{
    let best,least=1/0;
    for(let i=0;i<n;i++){const p=make(),d=Math.hypot(p[0]-eye[0],p[2]-eye[2]);if(d<least){least=d;best=p;}}
    return best;
  };
  // Inside the towers, not out in the thin anvil.
  const core=[];
  for(let i=0;i<lobes.length;i+=7)if(lobes[i]>-3.5&&lobes[i+1]>1.6&&lobes[i+1]<8.4&&Math.min(lobes[i+3],lobes[i+5])>.55)core.push([lobes[i],lobes[i+1],lobes[i+2]]);
  const some=()=>core.length?core[Math.floor(rand()*core.length)]:[rain[0],3.5,rain[1]];
  const line=([x,y,z])=>{const a=rand()*6.283,l=.5+.9*rand(),h=(rand()-.35)*.9;return [[x-l*Math.cos(a),y-h,z-l*Math.sin(a)],[x+l*Math.cos(a),y+h,z+l*Math.sin(a)]];};
  const first=near(5,some);
  // The second lies within a few kilometres of the first.
  let next=first;
  for(let i=0,best=1/0;i<8;i++){const p=some(),d=Math.abs(Math.hypot(...p.map((v,j)=>v-first[j]))-2.6);if(d<best){best=d;next=p;}}
  const out={first:line(first),second:line(next),strike:null,paths:[]};
  if(grounded){
    const spot=near(3,()=>{const a=rand()*6.283,r=.85*rain[2]*Math.sqrt(rand());return [rain[0]+r*Math.cos(a),0,rain[1]+r*Math.sin(a)];});
    const from=[spot[0],top,spot[2]],lean=(rand()-.5)*.9,to=[spot[0]+lean,ground,spot[2]+(rand()-.5)*.5];
    out.first=[[from[0]-.4,top+.5,from[2]],[from[0]+.3,top+1.7,from[2]]];
    const trunk=crooked(from,to,6,.2,rand);
    out.paths.push({points:trunk,power:1,fade:0});
    // Branches leave downwards and end in the air.
    for(let i=0,n=2+Math.floor(rand()*3);i<n;i++){
      const at=trunk[Math.floor(trunk.length*(.18+.5*rand()))],l=(top-ground)*(.16+.24*rand()),a=rand()*6.283;
      out.paths.push({points:crooked(at,[at[0]+.75*l*Math.cos(a),at[1]-l,at[2]+.75*l*Math.sin(a)],4,.2,rand),power:.34,fade:1});
    }
    out.strike=[to[0],to[2]];
    out.from=from;out.to=to;
  }
  return out;
}
// A line broken in the middle again and again, each time a little to the side.
function crooked(a,b,times,wide,rand){
  let points=[a,b];
  for(let k=0;k<times;k++){
    const next=[points[0]];
    for(let i=1;i<points.length;i++){
      const p=points[i-1],q=points[i],l=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])*wide*(.6+.18*k);
      next.push([(p[0]+q[0])/2+(rand()*2-1)*l,(p[1]+q[1])/2+(rand()*2-1)*l*.4,(p[2]+q[2])/2+(rand()*2-1)*l],q);
    }
    points=next;
  }
  return points;
}
// The paths as flat ribbons on screen: x, y, distance from the middle in pixels,
// strength. Each is one strip with shared corners, so it has no beads at its bends.
export function ribbons(paths,{position,yaw,pitch,fov,roll=0},[w,h],half){
  const f=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)],r=[Math.cos(yaw),0,-Math.sin(yaw)];
  const u=[-Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)],out=[];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], s=h/2/Math.tan(fov*Math.PI/360);
  for(const {points,power,fade} of paths){
    const flat=[];
    for(const p of points){
      const d=p.map((v,i)=>v-position[i]),z=dot(d,f);
      if(z<.05)break;
      const x=dot(d,r)*s/z,y=dot(d,u)*s/z,q=[x*Math.cos(roll)+y*Math.sin(roll),y*Math.cos(roll)-x*Math.sin(roll)],e=flat.at(-1);
      if(!e||Math.hypot(q[0]-e[0],q[1]-e[1])>1.5)flat.push(q);
    }
    if(flat.length<2)continue;
    const sides=flat.map((p,i)=>{
      const a=flat[Math.max(0,i-1)],b=flat[Math.min(flat.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,k=power*(1-fade*i/(flat.length-1));
      return [-1,1].map(e=>[(p[0]-e*half*(b[1]-a[1])/l)/w*2,(p[1]+e*half*(b[0]-a[0])/l)/h*2,e*half,k]);
    });
    for(let i=1;i<sides.length;i++){const [a,b]=sides[i-1],[c,d]=sides[i];out.push(...a,...b,...c,...c,...b,...d);}
  }
  return new Float32Array(out);
}
