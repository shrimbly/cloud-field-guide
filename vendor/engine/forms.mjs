import {clouds,resolve,given} from './library.mjs';
import {iceCells,iceStyle} from './ice.mjs';

export function generator(seed) {
  let n=seed>>>0;
  return ()=>{
    n=(n+0x6D2B79F5)>>>0;
    let v=Math.imul(n^(n>>>15),1|n);
    v^=v+Math.imul(v^(v>>>7),61|v);
    return ((v^(v>>>14))>>>0)/4294967296;
  };
}

export const grid=[112,80,112];
// Splat ellipsoidal distance fields into a coarse scaffold once per seed.
// The edge width is expressed in km so that tiny lobes can break into mist.
// Open layers repeat, so there a lobe that crosses an edge returns on the
// far side.
const open=kind=>[5,7,8,9,11,12].includes(kind);
function scaffold({span,center,kind}){
  const tiled=open(kind);
  const [nx,ny,nz]=grid;
  const data=new Uint8Array(nx*ny*nz), lobes=[];
  const [sx,sy,sz]=span.map((s,i)=>grid[i]/s);
  function puff(x,y,z,rx,ry,rz,k=.095){
    lobes.push(x,y,z,rx,ry,rz,k);
    const r=Math.min(rx,ry,rz);
    const gain=127.5/.84, rel=1+Math.min(.86,.49/r);
    const cx=x*sx+nx*.5-.5,cy=(y-center)*sy+ny*.5-.5,cz=z*sz+nz*.5-.5;
    const ax=rx*sx,ay=ry*sy,az=rz*sz;
    const low=v=>tiled?v:Math.max(0,v), high=(v,n)=>tiled?v:Math.min(n,v), wrap=(v,n)=>((v%n)+n)%n;
    const x0=low(Math.floor(cx-ax*rel)),x1=high(Math.ceil(cx+ax*rel)+1,nx);
    const y0=Math.max(0,Math.floor(cy-ay*rel)),y1=Math.min(ny,Math.ceil(cy+ay*rel)+1);
    const z0=low(Math.floor(cz-az*rel)),z1=high(Math.ceil(cz+az*rel)+1,nz);
    const width=k*gain;
    for(let l=z0;l<z1;l++){
      const dz=((l-cz)/az)**2;
      for(let j=y0;j<y1;j++){
        const d=dz+((j-cy)/ay)**2;
        if(d>rel*rel)continue;
        const row=(wrap(l,nz)*ny+j)*nx;
        for(let m=x0;m<x1;m++){
          const i=row+wrap(m,nx);
          const dist=(d+((m-cx)/ax)**2);
          if(dist>rel*rel)continue;
          const v=127.5+gain*r*(1-Math.sqrt(dist));
          const b=data[i];
          const t=Math.max(0,width-Math.abs(b-v));
          data[i]=Math.min(255,Math.max(v,b)+.25*t*t/width+.5);
        }
      }
    }
  }
  return {data,puff,lobes};
}
// Layouts. Nothing in a natural layer sits on a grid. Elements are scattered
// at random with room around each, and slow changes across the sky make them
// larger here, sparser there. Both close on themselves at the edges, so a
// layer can go on for ever.
//
// mood: a smooth random field over the tile, about -1 to 1.
export function mood(rand,half,fine=3){
  const waves=[];
  while(waves.length<6){
    const i=Math.round((2*rand()-1)*fine), j=Math.round((2*rand()-1)*fine), size=Math.hypot(i,j);
    if(size>0&&size<=fine)waves.push([i*Math.PI/half,j*Math.PI/half,rand()*6.28,1/Math.sqrt(size)]);
  }
  const all=Math.sqrt(waves.reduce((sum,w)=>sum+w[3]**2,0))*1.25;
  return (x,z)=>waves.reduce((sum,[i,j,p,a])=>sum+a*Math.sin(i*x+j*z+p),0)/all;
}
// scatter: points at least room(x,z) apart, with no direction or rhythm.
export function scatter(rand,half,room,least){
  const points=[], n=Math.max(1,Math.floor(2*half/(least*2))), bins=Array.from({length:n*n},()=>[]);
  const at=v=>Math.min(n-1,Math.floor((v+half)/(2*half)*n)), gap=d=>Math.min(Math.abs(d),2*half-Math.abs(d));
  for(let t=Math.ceil(9*(2*half/least)**2);t>0;t--){
    const x=(2*rand()-1)*half, z=(2*rand()-1)*half, r=room(x,z), reach=Math.min(n-1,Math.ceil(r/(2*half/n)));
    let free=true;
    const seen=new Set();
    for(let i=-reach;i<=reach&&free;i++)for(let j=-reach;j<=reach&&free;j++){
      const b=((at(x)+i)%n+n)%n*n+((at(z)+j)%n+n)%n;
      if(seen.has(b))continue;
      seen.add(b);
      free=!bins[b].some(([u,v])=>gap(u-x)**2+gap(v-z)**2<r*r);
    }
    if(!free)continue;
    bins[at(x)*n+at(z)].push([x,z]);points.push([x,z]);
  }
  return points;
}
// One heap of cumulus: a level base with thermals of unequal height on it.
// Nothing is fixed but the proportions, so every seed grows another cloud.
function heap({puff,rand,jitter},{x=0,z=0,y=.12,wide,tall,towers,k=.095}){
  const turn=rand()*3.14, c=Math.cos(turn), d=Math.sin(turn), deep=wide*(.68+rand()*.3), u=wide/2.6;
  const at=(a,e)=>{const p=e*wide*Math.cos(a), q=e*deep*Math.sin(a);return [x+p*c-q*d,z+p*d+q*c];};
  for(let i=0;i<20;i++){
    const [px,pz]=at(rand()*6.28,Math.sqrt(rand())*.86), r=u*(.6+rand()*.45);
    puff(px,y+.3*u,pz,r*1.25,.3*u+.1*r,r*1.15,k);
  }
  for(let i=0;i<towers;i++){
    const e=i?.25+.6*Math.sqrt(rand()):rand()*.3, [ox,oz]=at(rand()*6.28,e);
    const h=Math.max(.5*u,tall*(i?(.3+.62*rand())*(1.1-.5*e):.92+rand()*.12));
    const r0=wide*(i?.25+rand()*.14:.4+rand()*.08), lean=jitter(.16), swing=jitter(.16);
    let px=ox,pz=oz;
    for(let v=r0*.5;v<h;v+=r0*.5){
      const f=v/h, r=r0*(1.08-.36*f)*(.82+rand()*.36);
      px+=lean*r0*.5+jitter(.12*r0);pz+=swing*r0*.5+jitter(.12*r0);
      puff(px,y+v,pz,r,r*.95,r,k);
      for(let j=0;j<4;j++){
        const a=rand()*6.28, b=r*(.34+rand()*.32);
        puff(px+r*.85*Math.cos(a),y+v+jitter(.4*r),pz+r*.85*Math.sin(a),b,b*.95,b,k*.7);
      }
    }
    // The head bulges like a cauliflower.
    const r=r0*(.62+rand()*.2);
    puff(px,y+h,pz,r,r*.85,r,k);
    for(let j=0;j<9;j++){
      const a=rand()*6.28, q=rand()*.95, b=r*(.3+rand()*.28), g=Math.sqrt(1-q*q);
      puff(px+r*.9*g*Math.cos(a),y+h+r*.8*q,pz+r*.9*g*Math.sin(a),b,b,b,k*.6);
    }
  }
}
function cumulus(form){
  const {species,varieties=[]}=form;
  if(species==='fractus')return shreds(form,{y:1.25,groups:20,extent:7,size:.23});
  if(varieties.includes('radiatus'))return streets(form);
  const {features}=form;
  if(features.includes('fluctus'))return breakers(form,{thick:.42,rough:1});
  if(features.includes('arcus'))lip(form.more);
  if(features.includes('pannus'))rags(form.more,{y:-.5,extent:2.6,count:26,size:.2});
  if(features.includes('tuba'))form.extras.tube=[.5+form.more.jitter(.4),-1.1,.3,-1.1];
  heap(form,species==='humilis'?{wide:3,tall:.95,towers:9}:species==='congestus'?{wide:2.7,tall:6.6,towers:12}:{wide:2.7,tall:2.9,towers:7});
}
// Cumulus radiatus. Cloud streets: heaps in files along the wind.
function streets(form){
  const {rand,jitter,species}=form, half=10.5, n=5, squat=species==='humilis'?.42:1;
  for(let i=0;i<n;i++){
    const x0=-half+(i+.5)*2*half/n+jitter(.4), p=rand()*6.28;
    for(let z=-half+rand()*2;z<half-.6;z+=1.7+rand()*1.7){
      if(rand()<.1)continue;
      const w=.55+rand()*.55;
      heap(form,{x:x0+.35*Math.sin(z*Math.PI/half+p)+jitter(.3),z,wide:w,tall:w*(.75+rand()*.75)*squat,towers:3,k:.08});
    }
  }
}
function cumulonimbus(form){
  const {puff:put,rand,jitter,species,features,extras}=form, has=f=>features.includes(f), more={...form.more,puff:(x,...rest)=>put(-x,...rest)};
  // Atlas: a heavy, dense cloud of great vertical extent, like a mountain
  // or huge towers, over a dark, flat base. Capillatus has a fibrous top
  // that spreads into an anvil; calvus is the stage before, its summit
  // losing the cumuliform outline but with no ice cap yet.
  // Nothing here is placed on a ring or a lattice: the storm is grown from
  // thermals that wander as they climb, a line of younger towers feeding
  // it from upwind, and an anvil that streams off downwind. The recipe is
  // written with the wind towards +x and mirrored, so the anvil trails
  // away from the afternoon sun and leaves the towers lit.
  const puff=(x,...rest)=>put(-x,...rest);
  const calvus=species==='calvus', top=calvus?.74:1;
  const cx=-3.4, lean=.07+rand()*.05, lid=9.15;
  // A thermal: a stack of bulges that drifts and narrows as it rises.
  const turret=(x,z,h,r,taper=.3,base=.9)=>{
    let px=x, pz=z;
    for(let y=base+r*.5;y<h;y+=r*.5){
      const f=(y-base)/(h-base), rr=r*(1-taper*f)*(.8+rand()*.4);
      px+=jitter(.28*r)+lean*r*.5; pz+=jitter(.28*r);
      puff(px,y,pz,rr,rr*.92,rr,.15);
      for(let j=0;j<3;j++){
        const a=rand()*6.28, b=rr*(.4+rand()*.4);
        puff(px+rr*.8*Math.cos(a),y+jitter(.35*rr),pz+rr*.8*Math.sin(a),b,b*.95,b,.15);
      }
    }
    puff(px,h,pz,r*.68,r*.6,r*.68,.15);
  };
  // Broad, level base, wider than the towers and longest upwind where the
  // inflow feeds new cells.
  puff(cx-2.2,1.2,.2,6.4,.7,3.6);
  puff(cx+1.4,1.25,-.4,4.4,.75,3.2);
  for(let i=0;i<34;i++){
    const x=cx-2+jitter(6.2), z=jitter(3), h=1+rand()**2*2.6;
    puff(x,.75+.5*h,z,.8+rand()*.9,.55*h,.8+rand()*.8);
  }
  // The mature core: thermals of unequal height packed around the main
  // updraught, taller downwind, stepping down on the upwind side.
  puff(cx+.8,4.8,0,2.9,4.4,2.6);
  // A few great towers carry the outline; lesser ones crowd their flanks.
  for(let i=0;i<8;i++){
    const a=rand()*6.28, w=.7+rand()*1.9;
    turret(cx+.5+1.2*w*Math.cos(a),.85*w*Math.sin(a),(8.7+jitter(.5))*top,1.7+rand()*.55,.08);
  }
  for(let i=0;i<18;i++){
    const a=rand()*6.28, w=1.2+Math.sqrt(rand())*2.6, c=Math.cos(a);
    const h=(8.6-w*1.05-Math.max(0,-c)*w*.7+jitter(1))*top;
    turret(cx+.5+1.15*w*c,.85*w*Math.sin(a),Math.max(2.4,h),.95+rand()*.7);
  }
  // Flanking line: younger towers march in from upwind, each lower than
  // the last and none quite in line.
  const sway=rand()*6.28;
  for(let k=0;k<7;k++){
    const x=cx-3.3-k*1.2+jitter(.45), z=1.1*Math.sin(sway+k*.8)+jitter(.7), h=Math.max(2,(6.6-k*.8+jitter(.6))*top);
    turret(x,z,h,1.3-.07*k+jitter(.15));
    turret(x+jitter(.9),z+jitter(1.2),h*(.6+rand()*.25),1+jitter(.2));
  }
  if(has('murus')){murus(more,cx-3,-1.2,-.5,1.7);extras.sunk=[-cx+3,-1.2,2.5,2.9];}
  // The tail lies level with the foot of the wall cloud, and the bands with the base.
  if(has('cauda'))tail(more,cx-3,-1.2,-.44,5);
  if(has('flumen'))inflow(more,cx+.9,[[-3,.6,12.7,3.3,-3,1],[-7.6,.6,7,.8,-1,0]]);
  if(has('pannus'))rags(form.more,{x:-cx+1,z:-.6,y:-.42,extent:5,count:46,size:.34});
  if(has('tuba'))extras.tube=[-cx+2.6+more.jitter(.3),-2,.45,-1];
  if(!has('incus')){
    // Smooth, swelling summits. Those of capillatus are higher, and fibrous.
    for(let i=0;i<20;i++){
      const a=rand()*6.28, w=rand()*2.3, b=1.3+rand()*.8;
      puff(cx+.8+w*Math.cos(a),(calvus?6.7:8.1)+jitter(.3)-.3*w,w*Math.sin(a),b*1.35,b*.8,b*1.25,.5);
    }
    if(has('arcus'))arcus(more,cx);
    return;
  }
  incus({puff,rand,jitter},cx+lean*8+.6,lid);
  if(has('arcus'))arcus({puff,rand,jitter},cx);
}
// Murus. A lower, ragged lump of base, to one side of the rain.
function murus({puff,rand,jitter},wx,wz,y,wide=1.05){
  // A solid neck joins it to the base. The rest hangs from that, lowest on one side.
  puff(wx,y+.6,wz,wide*1.05,.85,wide*.9,.15);
  for(let i=0;i<26;i++){
    const a=rand()*6.28, e=Math.sqrt(rand());
    puff(wx+wide*e*Math.cos(a),y+.12+.14*Math.cos(a)+jitter(.08),wz+.8*wide*e*Math.sin(a),.4+rand()*.3,.26+rand()*.2,.36+rand()*.3,.14);
  }
}
// Cauda. A smooth, slim tail that comes out of the rain ahead of the updraught and
// joins the wall cloud, level with its foot and clear of the base above.
function tail({puff,rand,jitter},wx,wz,y0,long){
  const p=rand()*6.28;
  for(let t=0;t<=1;t+=.012){
    const r=.4*(1-t)**1.3+.24, x=wx+.6+long*t, y=y0-.04*t+.05*Math.sin(5*t+p), z=wz-.3+1.1*t+.14*Math.sin(4*t+p);
    puff(x,y+jitter(.02),z+jitter(.05),r*1.5,Math.min(.4,r*.7),r,.1);
  }
}
// Flumen. Bands of low cloud run in along the wind, level with the base. The
// chief one is a beaver's tail: as wide as the base it joins, long, flat below, and
// sloping down to a thin, blunt end. It curves in under the towers at the storm's
// end. Lesser bands run beside it.
// from: the storm's end. Each band: z and height there, length, half its width, how
// far it swings out to the side, and how much of it is a broad tail.
function inflow({puff,rand,jitter},from,bands){
  for(const [z0,y0,long,wide,swing,tail] of bands){
    const p=rand()*6.28, n=Math.round(long*9);
    for(let i=0;i<=n;i++){
      const t=i/n, root=Math.max(0,1-t/.3), end=Math.sqrt(Math.max(0,1-t**6))*(1-.5*root**2), w=wide*(tail*(1-.62*t**1.2)+(1-tail)*(.5+.5*Math.sin(Math.PI*Math.min(1,t+.2))))*end*(1+.1*Math.sin(8*t+p));
      const x=from-long*t, z=z0+swing*t**1.4+wide*.8*root**2+.22*wide*Math.sin(3.1*t+p), high=(.22+.36*w*(1-.5*t))*(1.35-.7*t+.9*root);
      // Across it: thickest along the middle, thin at both edges.
      for(let j=0;j<5;j++){
        const u=(j-2)/2+jitter(.2), r=w*(.34+rand()*.14), h=high*(1-.62*u*u)*(.8+rand()*.35);
        puff(x+jitter(.15),y0+.55*h,z+.72*w*u,r*1.7,Math.max(.13,h*.75),r,.14);
      }
    }
  }
}
// Pannus. Shreds in the damp air below a base: groups of torn scraps.
function rags({puff,rand,jitter},{x=0,z=0,y,extent,count,size}){
  for(let g=0;g<count;g++){
    const a=rand()*6.28, e=extent*Math.sqrt(rand()), gx=x+e*Math.cos(a), gz=z+.8*e*Math.sin(a), r=size*(.5+rand()**2*1.3), h=y+jitter(size*.6);
    for(let j=0,n=2+rand()*5;j<n;j++)puff(gx+(j-n/2)*r*.9+jitter(r*.5),h+jitter(r*.5),gz+jitter(r),r*(.6+rand()*.9),r*(.22+rand()*.25),r*(.5+rand()*.5),.1);
  }
}
// Arcus under a great cumulus: a low roll along the front, towards the viewer.
function lip({puff,rand,jitter}){
  const p=rand()*6.28;
  for(let a=-1.25;a<=1.25;a+=.05){
    const end=1-(Math.abs(a)/1.25)**2.4, out=3.3+1.05*end+.14*Math.sin(3*a+p), w=a-2;
    for(const [r,y,b] of [[out,.2,.34],[out-.55,.42,.42]])
      puff(r*Math.cos(w),y+jitter(.03),r*Math.sin(w),b*(.7+.4*end),(.13+.13*end),b*(.7+.4*end),.16);
  }
}
// Fluctus. Wind shear along the top of a cloud lifts it into a row of waves
// that lean over, curl and break. They are evenly spaced and short-lived: at
// the upwind end they only swell, and at the other they are thrown right over.
// The flow that shapes them is smooth, so each is one clean sweep from trough
// to crest, and the crest thins out to a tip over a clear hollow.
function breakers({puff,rand,jitter},{thick=.3,rough=0}){
  const bend=rand()*6.28, n=6, gap=1.62, y0=.8, top=y0+thick*.35;
  // Crests are not ruled lines, but they are nearly parallel.
  const sway=z=>.07*Math.sin(z*.9+bend)+.03*z;
  // The layer they rise from is thin and uneven. It runs on past them and
  // frays out into streaks along the wind.
  const fade=(x,z)=>Math.max(0,1-Math.abs(x/5.5)**2.4)*Math.max(0,1-(z/2.6)**4);
  for(let i=0;i<330;i++){
    const x=jitter(4.85), z=jitter(2.1), e=fade(x,z)*(.7+.3*Math.sin(x*1.7+z*1.3+bend));
    puff(x,y0-.05+.06*Math.sin(x*.8+bend)+jitter(.05),z,.35+rand()*.6,.03+thick*e*(.3+rand()*.42),.12+(.15+rand()*.4)*e,.08);
  }
  for(let i=0;i<110;i++){
    const x=jitter(4.85), z=jitter(2.2);
    puff(x,y0-thick*fade(x,z)*(.5+rand()*.7)+jitter(.04),z,.3+rand()*.5,.035+rand()*.05,.08+rand()*.14,.07);
  }
  for(let i=0;i<n;i++){
    const age=(i+.5+jitter(.15))/n, h=.95*Math.min(1,.5+age*.9)*(.93+rand()*.14)*(i===n-1?.85:1);
    const cx=(i-(n-1)/2)*gap-.2+jitter(.08), curl=(.7+.6*Math.min(1,age*1.2))*Math.PI, mid=jitter(.2), long=1.05+rand()*.4, p=rand()*6.28;
    for(let z=mid-long;z<=mid+long;z+=.15){
      // Towards its ends a wave is lower, and has not curled as far. It stops
      // short there: rounded off, it would look like a ball of wool.
      const end=Math.max(0,1-(Math.abs(z-mid)/long)**5), a=h*(.72+.28*end)*(1+.07*Math.sin(z*2.6+p)), turn=curl*(.65+.35*end), x=cx+sway(z);
      // The long slope behind it steepens towards the crest.
      for(let u=-1.8;u<=-.22;u+=.06){
        const f=(u+1.8)/1.58, tall=a*(.03+.68*f**1.9);
        puff(x+u*a+.22*tall,top-.06+tall*.5,z,.1*a+.03,.06+tall*.5,.24,.07);
      }
      // The crest is thrown over a hollow, ever thinner, and ends in a tip.
      for(let t=0;t<=1;t+=.02){
        const q=Math.PI*1.2-turn*t, r=a*(.5-.24*t**1.5), b=a*(.14*(1-t)+.015)*(.55+.45*end)*(1+rough*jitter(.3));
        puff(x+a*(.3+.3*t)+r*1.3*Math.cos(q)+.3*r*Math.sin(q),top+a*(.4+.1*t)+r*.92*Math.sin(q),z,Math.max(.075,b*1.3),Math.max(.045,b),.24,.05);
      }
    }
  }
}
function incus({puff,rand,jitter},ax,lid){
  // Incus. The tower spreads under the lid into a broad sheet, flat on top
  // and thin for its width. It runs far ahead downwind and only a short way
  // back upwind. A narrow collar eases the tower into it.
  for(let i=0;i<34;i++){
    const f=rand(), y=6.9+1.5*f, a=rand()*6.28, c=Math.cos(a);
    const d=(1.4+(c>0?2:.9)*f*f)*(.5+.5*rand());
    puff(ax+d*c,y,.9*d*Math.sin(a),1.3+.5*f,.6+.25*rand(),1.2+.5*f,.22);
  }
  const fore=13, aft=3.6;
  // One broad slab fixes the outline; lobes roughen it without breaking it.
  // Two would leave a notch in the rim where they meet.
  puff(ax+3.6,lid-.45,0,9.4,.5,6.1,.25);
  // As many lobes to the area ahead as behind, or it would bulge at the tower.
  for(let i=0;i<150;i++){
    const a=(rand()<.76?0:Math.PI)+jitter(1.57), c=Math.cos(a), e=Math.sqrt(rand());
    const reach=c>0?fore-1.2:aft, x=ax+(c>0?1.2:0)+e*reach*c, z=e*(6-.4*Math.max(0,c))*Math.sin(a);
    const thick=(.75*(1-.65*e*e)+.12)*(.8+rand()*.4);
    puff(x,lid-thick,z,1.4+rand()*1.4,thick,1.2+rand()*1.1,.25);
  }
  // Fibrous fringe: short streamers comb the downwind rim.
  for(let i=0;i<16;i++){
    const phi=jitter(.5), l=fore+rand()*1.4, y=lid-.3-rand()*.35;
    for(let k=10;k<=14;k++){
      const t=k/14, d=l*t;
      puff(ax+1.2+d*Math.cos(phi),y,.56*d*Math.sin(phi)*1.9,1.3,.3*(1.6-t)+.08,.6+.4*rand(),.2);
    }
  }
  // Overshooting top: the strongest thermals punch through the lid.
  for(let i=0;i<9;i++){
    const b=.7+rand()*.6, w=rand();
    puff(ax-.3+jitter(1.3*w),lid+1.3-.8*w,jitter(1.2*w),b*1.25,b*.85,b*1.15,.2);
  }
}
// Arcus. Cold outflow undercuts the warm air ahead of the storm and lifts it
// into a shelf along the leading edge. It reaches out furthest where the
// outflow is strongest, sinks back into the base at both ends, and is ragged
// underneath.
function arcus({puff,rand,jitter},cx){
  const p=rand()*6.28, q=rand()*6.28;
  for(let a=-1.45;a<=1.45;a+=.055){
    const c=Math.cos(a), sn=Math.sin(a), end=1-(Math.abs(a)/1.45)**2.6;
    const push=end*(.8+.2*Math.sin(a*2.3+p)+.09*Math.sin(a*6.1+q)), out=3.6+4.6*push;
    for(const [lip,y,ry] of [[0,.72,.3],[1.5,1.32,.3]]){
      const r0=out-lip-.5*Math.sin(a*3.1+q+lip)*end;
      for(let back=0;back<r0-1.6;back+=.8)
        puff(cx+(r0-back)*c,y+.3*back+.1*Math.sin(a*3.7+p)+jitter(.05),(r0-back)*sn*1.08,.62+.1*back,(ry+.05*back)*(.45+.55*end),.7+.1*back,.2);
    }
    if(rand()<.55)puff(cx+(out-.4-rand()*2)*c,.42+rand()*.2,(out-.4-rand()*2)*sn,.35+rand()*.4,.1+rand()*.12,.3+rand()*.4,.16);
  }
}
function cirrus(form){
  if(form.features.includes('fluctus'))return breakers(form,{thick:.16});
  fallen(form);
}
function fallen({puff:put,rand,jitter,species,cells,varieties,style:{top,drop,length,power,angle}}){
  const puff=put;
  if(species==='castellanus'){
    // Atlas: small rounded, fibrous turrets rising from a common base. Each
    // line keeps its own heading. Duplicatus adds a sheet of bases above.
    const wrap=v=>((v+6)%12+12)%12-6, rad=varieties.includes('radiatus');
    for(let line=0;line<(rad?9:10);line++){
      const turn=rad?Math.PI/2+jitter(.05):jitter(.65), c=Math.cos(turn), d=Math.sin(turn), long=1.1+rand()*(rad?4:2.2), bow=jitter(.06);
      const x0=rad?-6+(line+.5)*12/9+jitter(.25):jitter(6), z0=jitter(6), p=rand()*6.28;
      const put=(u,v,h,a,b,k)=>puff(wrap(x0+u*c-v*d),h,wrap(z0+u*d+v*c),a,b,a*.95,k);
      for(let u=-long;u<=long;u+=.13){
        const e=(1-(u/long)**2)**.5, v=bow*u*u+.05*Math.sin(u*2+p)+jitter(.03);
        cells.push([wrap(x0+u*c-v*d),wrap(z0+u*d+v*c),.17+rand()*.14,.04+rand()*.07,turn+jitter(.2),(.25+rand()*.45)*e]);
        put(u,v,3,.17,.05+.03*e,.05);
        if(rand()>(.62+.35*Math.sin(u*2.6+p))*e)continue;
        const h=.1+rand()**1.5*.42, b=.075+rand()*.055;
        for(let k=0;k<h;k+=b*.6)put(u+.2*k+jitter(.02),v+jitter(.03),3.03+k,b*(1.05-.2*k/h),b*.9,.04);
        for(let j=0;j<3;j++)put(u+.2*h+jitter(.07),v+jitter(.07),3.03+h+jitter(.03),b*.62,b*.6,.03);
      }
    }
    return;
  }
  for(const [x,z,a,b] of cells)for(const h of [0,.35,.75]){
    const l=length*h**power;
    put(x+l*Math.cos(angle),top-.12-(drop-.15)*h,z+l*Math.sin(angle),Math.max(.16,a),.14,Math.max(.16,b),.05);
  }
}
// Wave clouds. One lens, or a few of unequal size and spacing, none quite over
// the next. Duplicatus sets a second group above the first.
function lenticular({puff,rand,jitter,varieties=[]}){
  const group=(y0,k,n)=>{
    let y=y0, x=jitter(.5);
    for(let i=0;i<n;i++){
      const r=k*(i?1.7+rand()*2:3.6+rand()*.9), t=k*(i?.2+rand()*.16:.4+rand()*.22), z=jitter(.4);
      // Built of thin sheets that slide over each other: full near the leading
      // edge, tapering behind it, with a hollow under the crest.
      const lead=(rand()<.5?-1:1)*(.12+rand()*.16), sheets=4+Math.floor(rand()*3), deep=.5+rand()*.22;
      for(let j=0;j<sheets;j++){
        const f=j/(sheets-1), w=1-.62*Math.abs(f-.32)**1.3-jitter(.07);
        puff(x+lead*r*(1-f)+jitter(.1*r),y+t*(1.5*f-.6),z+jitter(.08*r),r*w,t*(.34+rand()*.14),r*w*deep,.07);
      }
      puff(x+lead*r*1.5,y+.1*t,z,r*.6,t*.62,r*deep*.6,.14);
      y+=k*(.42+rand()*.62);x+=jitter(1.3);
    }
    return y;
  };
  const top=group(1.35,1,[1,1,2,3,3,4][Math.floor(rand()*6)]);
  if(varieties.includes('duplicatus'))group(top+.5,.68,1+Math.floor(rand()*2));
}
// Fractus (Cu, St). Atlas: small ragged shreds with no flat base, their
// outlines torn and changing. They come in loose groups, of all sizes, and
// each is a broken string of thin scraps leaning its own way.
function shreds({puff,rand,jitter},{y,groups,extent,size,flat=.5}){
  for(let g=0;g<groups;g++){
    const gx=jitter(extent), gz=jitter(extent), wide=.5+rand()*1.6;
    for(let i=0,n=1+Math.floor(rand()**1.6*8);i<n;i++){
      let x=gx+jitter(wide), z=gz+jitter(wide), h=y+jitter(size*.9), a=rand()*6.28;
      const r=size*(.5+rand()**2*1.5), steps=3+Math.floor(rand()*6);
      for(let j=0;j<steps;j++){
        a+=jitter(.8);
        x+=Math.cos(a)*r*(.6+rand()*.7);z+=Math.sin(a)*r*(.6+rand()*.7);h+=jitter(r*.35);
        const b=r*(.45+rand()*.75);
        puff(x,h,z,b*1.35,b*flat*1.3,b*1.1,.12);
        for(let w=0;w<3;w++)if(rand()<.6)puff(x+jitter(b*1.9),h+jitter(b*.8),z+jitter(b*1.9),b*(.4+rand()*.6),b*.24,b*(.25+rand()*.3),.14);
      }
    }
  }
}
// Volutus (Sc, Ac): one long, horizontal tube, detached from other cloud. The
// morning glory of the Gulf of Carpentaria is 1 to 2 km across and 100 km or
// more long. It is laid out straight here, where a cell of the grid is long and
// narrow, and the shaders bend it along its course (see course in volume.glsl).
// Length, bend and girth are its own; the ends fray out.
function roll({puff,rand,jitter,extras},y,r,long){
  const from=-long*(.82+rand()*.18), to=long*(.82+rand()*.18), p=rand()*6.28, q=rand()*6.28, girth=.9+rand()*.25;
  extras.course=[-.12-rand()*.14, 1+rand()*1.1, 6.28/(62+rand()*40), rand()*6.28];
  for(let u=from;u<=to;u+=.7){
    const left=Math.min(1,(u-from)/16,(to-u)/16), end=Math.max(.05,left)**.6;
    const b=r*girth*(1+.13*Math.sin(u*.19+p)+.1*Math.sin(u*.47+q)+.07*Math.sin(u*1.03+2*p)+jitter(.05))*end;
    const h=y+.07*r*Math.sin(u*.31+p), z=.12*r*Math.sin(u*.62+q);
    puff(u,h,z,2.1,b*.85,b,.1);
    // Wisps wind over and round it.
    if(rand()<.5){const a=rand()*6.28;puff(u,h+b*.75*Math.sin(a),z+b*.9*Math.cos(a),1.7+rand()*2,b*.24,b*.3,.1);}
  }
}
// Mamma and asperitas belong to the underside of a closed layer. The deck is
// even, and volume.glsl shapes its base.
function base(form,{y,thick,cell,half=10.5}){veil({...form,varieties:form.varieties.filter(v=>['opacus','undulatus','radiatus'].includes(v))},{y,thick,cell,half,calm:.35});}
const shaped=({features:f})=>f.includes('mamma')||f.includes('asperitas');
function stratocumulus(form){
  const cavum=form.features.includes('cavum');
  if(shaped(form))return base(form,{y:1.8,thick:.6,cell:1.4});
  if(form.features.includes('fluctus'))return breakers(form,{thick:.34});
  if(form.species==='lenticularis')return lens(form,1.05,.35,1.15);
  if(form.species==='volutus')return roll(form,.95,.62,68);
  if(form.species==='floccus')return tufts(form,{y:1,size:.62,spacing:2.6,extent:8,trail:.6});
  layer(form,1,{flat:.8,tower:1.25,room:cavum?1.05:1.4,fill:cavum?.98:.71,clear:cavum?-.8:-.05});
}
function altocumulus(form){
  const cavum=form.features.includes('cavum');
  if(shaped(form))return base(form,{y:1.4,thick:.4,cell:.95,half:7});
  if(form.features.includes('fluctus'))return breakers(form,{thick:.26});
  if(form.species==='lenticularis')return lens(form,.8,.45,1.4);
  if(form.species==='volutus')return roll(form,1,.36,58);
  if(form.species==='floccus')return tufts(form,{y:.9,size:.23,spacing:1.25,extent:5,trail:.95,virga:form.features.includes('virga')});
  layer(form,.27,{flat:1.05,tower:1.8,half:7,room:cavum?1.15:1.4,fill:cavum?.86:.6,soft:.03,clear:cavum?-.8:-.2});
}
function cirrocumulus(form){
  const {puff,rand,jitter,species,varieties}=form;
  if(species==='lenticularis')return lens(form,.42,.5,1.5);
  if(shaped(form))return base(form,{y:1,thick:.13,cell:.36,half:3});
  if(species==='floccus')return tufts(form,{y:.85,size:.13,spacing:.36,extent:2.5,soft:.09,trail:.6});
  ripples(form);
  if(species!=='castellanus')return;
  // The same thin sheet, with files of grains sprouting into tiny turrets.
  for(const [px,pz] of scatter(rand,3,()=>.7,.7)){
    const turn=jitter(.5), n=4+Math.floor(rand()*7);
    for(let i=0;i<n;i++){
      const u=(i-n/2)*(.12+rand()*.04), x=px+u*Math.cos(turn), z=pz+u*Math.sin(turn)+jitter(.02), h=.1+rand()**1.3*.34, b=.055+rand()*.035;
      puff(x,.84,z,.075,.03,.06,.04);
      for(let v=0;v<h;v+=b*.7)puff(x+.12*v+jitter(.008),.86+v,z+jitter(.008),b*(1.1-.15*v/h),b,b*1.05,.03);
      puff(x+.12*h,.87+h,z,b*1.15,b*.95,b*1.15,.03);
    }
  }
}
// Cirrocumulus stratiformis. Atlas: a thin white sheet of very small
// elements, grains and ripples, without shading. Short rolls a couple of
// hundred metres apart lie across the wind in patches that each go their own
// way; the shader breaks them into grains.
function ripples({puff,rand,jitter,varieties=[],features=[]}){
  const full=features.includes('cavum'); // a hole needs a layer to be a hole in
  const und=varieties.includes('undulatus'), net=varieties.includes('lacunosus');
  const y=.83, half=3, bend=mood(rand,half,2), dense=mood(rand,half);
  const grain=(x,z,t,b=.085)=>puff(x,y+jitter(.02),z,b*(.8+rand()*.5),t*(.75+rand()*.5),b*(.8+rand()*.4),.05);
  if(net){
    const holes=scatter(rand,half,()=>.5,.5).map(p=>[...p,.15+rand()*.13]);
    const gap=d=>Math.min(Math.abs(d),2*half-Math.abs(d));
    for(const [x,z] of scatter(rand,half,()=>.085,.085))
      if(!holes.some(([u,v,r])=>gap(u-x)**2+gap(v-z)**2<r*r))grain(x,z,.075,.11);
    return;
  }
  if(und){
    // One continuous sheet of waves lying across the view.
    const rows=22, step=2*half/rows, bow=mood(rand,half,2);
    for(const [x,z0] of scatter(rand,half,()=>.088,.088)){
      const p=(z0+half)/step+1.1*bend(x,z0)+.5*bow(x,z0), z=z0-(p-Math.round(p))*step*.85;
      if(dense(x,z)<-.95+jitter(.2))continue;
      grain(x,z+jitter(.015),.075*(1+.3*dense(x,z)),.082);
    }
    return;
  }
  // Grains strewn at random, closing up into ripples in some places only.
  for(const [x,z] of scatter(rand,half,(x,z)=>(full?.105:.145)-(full?.008:.035)*dense(x,z),full?.095:.11)){
    const d=dense(x,z);
    if(!full&&d<-.8+jitter(.4))continue;
    grain(x,z,(full?.105:.08)+.02*d,(full?.12:.074)+(full?.006:.012)*d);
    if(rand()<.35)grain(x+jitter(.09),z+jitter(.09),.05,.06);
  }
  for(const [px,pz] of scatter(rand,half,()=>1.5,1.5)){
    if(rand()<.35)continue;
    const turn=.6*bend(px,pz)+jitter(.5), c=Math.cos(turn), d=Math.sin(turn), long=.35+rand()*.6, deep=.3+rand()*.6, bow=jitter(.35);
    for(let u=-deep;u<=deep;u+=.16+rand()*.09){
      const l=long*Math.sqrt(1-(u/deep)**2)*(.6+rand()*.4), shift=jitter(.15);
      for(let v=-l;v<=l;v+=.07){
        if(rand()<.1)continue;
        const w=u+bow*v*v+jitter(.015);
        grain(px+(v+shift)*c-w*d,pz+(v+shift)*d+w*c,.095*(1-.4*Math.abs(v/l)),.07);
      }
    }
  }
}
// Floccus (Ci, Cc, Ac, Sc). Atlas: each element is a small cumuliform tuft,
// the lower part more or less ragged and often trailing virga. Tufts are
// separate and spread evenly over the sky, never on a regular lattice.
function tufts({puff,rand,jitter,cells},{y,size,spacing,extent,soft=.05,trail=.6,virga=false}){
  // Tufts come in loose groups: crowded and larger here, thin on the ground there.
  const group=mood(rand,extent);
  for(const [x,z] of scatter(rand,extent,(x,z)=>spacing*(.86-.3*group(x,z)),.52*spacing)){
    const g=group(x,z), h=y+jitter(.35*size);
    if(g<-.5+jitter(.4))continue;
    if(virga){shedding({puff,rand,jitter,cells},x,y+jitter(.03),z,size*(.45+.6*rand()+1.9*rand()**7)*(1+.25*g));continue;}
    const r=size*(.4+1.1*rand()**1.8)*(1+.22*g), way=rand()*6.28, side=.3+rand()*.55, wide=.8+rand()*.75;
    // A sprouting head, heaped up on one side and open on the other.
    const c=Math.cos(way), d=Math.sin(way), n=4+Math.floor(rand()*7);
    puff(x,h+.2*r,z,.62*r*wide,.34*r,.6*r,soft);
    for(let k=0;k<n;k++){
      const a=way+jitter(2.4), e=(.25+rand()*.65)*r, b=(.2+rand()**1.4*.36)*r, u=h+(.15+rand()*.75*side)*r;
      const bx=x+e*Math.cos(a)*wide, bz=z+e*Math.sin(a);
      puff(bx,u,bz,b*1.1,b*.9,b,soft);
      for(let j=0;j<2;j++)puff(bx+jitter(.8*b),u+rand()*.8*b,bz+jitter(.8*b),b*(.3+rand()*.3),b*(.3+rand()*.3),b*.45,soft*.8);
    }
    // Below, the tuft dissolves into rags.
    for(let k=0;k<9;k++){
      const t=rand();
      puff(x+(jitter(.8)-.45*t)*r*wide,h-(.05+.55*t)*r,z+jitter(.7)*r,(.12+rand()*.26)*r*(1-.5*t),(.05+rand()*.07)*r,(.1+rand()*.18)*r*(1-.5*t),.12*Math.min(1,r*2));
    }
    if(rand()>trail)continue;
    // Short trails that lag behind in the shear.
    const len=(1+rand()*1.3)*r;
    for(let k=1;k<=7;k++){
      const t=k/7, w=.26*r*(1-.7*t);
      puff(x-(.8*c+.6)*len*t**1.3+jitter(.05*r),h-.2*r-.5*t*len,z+.3*d*len*t+jitter(.06*r),1.5*w,.5*w,w,.12);
    }
  }
}
// A tuft that sheds ice (Ac floccus virga): a torn, fleecy scrap with no base,
// most of them small and a few very large. It is densest where it bubbles up
// and dissolves downwards into the ice that falls from it (see ice.mjs).
function shedding({puff,rand,jitter,cells},x,y,z,r){
  const turn=rand()*3.14, c=Math.cos(turn), d=Math.sin(turn), long=1+rand()*.9, flat=Math.min(1,.42/r);
  const put=(u,h,v,a,b,e,k)=>puff(x+u*c-v*d,y+h*flat,z+u*d+v*c,a,b*flat,e,k);
  // Clumps of unequal size, strung out unevenly, each a handful of shreds.
  const clumps=2+Math.floor(rand()*3+3*Math.min(1,r));
  for(let i=0;i<clumps;i++){
    const a=rand()*6.28, e=i?(.35+.6*rand())*r:0, u=e*Math.cos(a)*long, v=e*Math.sin(a)*.8, b=r*(i?.2+.3*rand():.5), up=jitter(.12)*r;
    put(u,up+.05*r,v,.95*b,.6*b,.85*b,.1);
    for(let j=0;j<9;j++){
      const t=rand()*6.28, s=b*(.45+.75*rand()), w=b*(.14+.3*rand());
      put(u+s*Math.cos(t),up+b*(.55*rand()-.12),v+s*Math.sin(t),w*(1+rand()),w*.8,w,.07);
    }
    // Ice falls from the whole clump, in strands: a few strong, the rest faint.
    for(let j=0;j<7;j++){
      const t=rand()*6.28, s=b*Math.sqrt(rand())*.8, w=b*(.1+.32*rand()), p=u+s*Math.cos(t), q=v+s*Math.sin(t);
      cells.push([x+p*c-q*d,z+p*d+q*c,w*(1+.6*rand()),w,jitter(1.5),(j?.14+.7*rand()**2:.75)*Math.min(1,.5+2*r)]);
    }
  }
}
// Lenticularis for the layer genera: the authored lens stack, scaled.
function lens({puff,rand,jitter,varieties},k,y0,long=2){
  // Atlas: lens or almond shaped, often very elongated, with well-defined
  // outlines. Stretch the lenticular recipe along the wind.
  lenticular({rand,jitter,varieties,puff:(x,y,z,rx,ry,rz,w)=>puff(x*k*long,y0+(y-1)*k*.8,z*k*.85,rx*k*long,ry*k*.8,rz*k*.85,w*k)});
}
// Layer clouds (Sc, Ac). The scale is the apparent size of the elements:
// Atlas Ac cells subtend 1 to 5 degrees, Sc cells more than 5. Without a
// variety that says otherwise the elements have no common direction.
function layer({puff,rand,jitter,species,varieties},scale,{flat=1,tower=1.2,half=10.5,room=1.5,fill=.56,soft=.12,clear=.12}={}){
  const has=v=>varieties.includes(v), base=.83;
  const und=has('undulatus'), rad=has('radiatus'), holes=has('lacunosus'), lanes=has('perlucidus'), solid=has('opacus'), two=has('duplicatus');
  const turrets=species==='castellanus', near=d=>Math.min(Math.abs(d),2*half-Math.abs(d));
  // A tower of bubbles, about as wide at the top as at the foot.
  const turret=(x,y,z,r,h)=>{
    const lean=.06+jitter(.08), swing=jitter(.08);
    let v=0;
    for(;v<h;v+=r*.55){
      const b=r*(1.02-.2*v/h)*(.85+rand()*.3);
      puff(x+lean*v+jitter(.12*r),y+v,z+swing*v+jitter(.12*r),b,b*.9,b,soft*.5);
    }
    for(let j=0;j<5;j++){
      const a=rand()*6.28, b=r*(.42+rand()*.3);
      puff(x+lean*h+.55*r*Math.cos(a),y+h+jitter(.25*r),z+swing*h+.55*r*Math.sin(a),b,b*.95,b,soft*.4);
    }
  };
  // Duplicatus: a finer, thinner sheet well above a lower one that has opened up.
  for(const [n,y0] of (two?[base,base+1.3]:[base]).entries()){
    const s=scale*(two?n?.55:1.3:1), dense=mood(rand,half), drift=mood(rand,half,2), swell=mood(rand,half,2);
    const lift=(x,z)=>y0+.16*s*swell(x,z)+jitter(.08*s), open=two&&!n?.85:clear;
    // An element is a huddle of lobes, rounded or drawn out along the local drift.
    const cell=(x,y,z,r,turn)=>{
      const c=Math.cos(turn), d=Math.sin(turn), long=1+rand()**2*.9;
      puff(x,y,z,.8*r,.5*r*flat,.8*r,soft);
      for(let i=3+Math.floor(rand()*4),a=rand()*6.28;i>0;i--){
        a+=1+rand()*1.2;
        const e=(.45+rand()*.6)*r, u=e*Math.cos(a)*long, v=e*Math.sin(a)/Math.sqrt(long), b=(.35+rand()*.4)*r;
        puff(x+u*c-v*d,y+.1*r+jitter(.16*r),z+u*d+v*c,b*1.1,b*.72*flat,b*1.1,soft);
      }
    };
    // Opacus closes whatever gaps the arrangement leaves.
    if(solid&&!holes)for(const [x,z] of scatter(rand,half,()=>.8*s,.8*s)){const w=lanes?.56:.95;puff(x,lift(x,z)+.08*s,z,w*s,.32*s,w*s,lanes?soft*.4:soft*1.5);}
    if(und||rad){
      // Waves lie across the view, bands run towards the horizon. Their spacing
      // changes across the sky, and here and there two of them join.
      const waves=(count,wobble)=>{
        const bend=mood(rand,half,2), forks=Array.from({length:count>12?4:2},()=>[jitter(half),jitter(half),rand()<.5?1:-1]), gap=2*half/count;
        return (u,v)=>{
          let phase=(u+half)/gap+wobble*count*bend(u,v);
          for(const [a,b,sign] of forks){
            const du=u-a, dv=v-b, reach=Math.exp(-(du*du+dv*dv)/(2.2*gap)**2/3);
            phase+=sign*reach*Math.atan2(dv,du)/6.28;
          }
          return phase;
        };
      };
      const across=Math.round(2*half/(1.75*s)), along=Math.round(2*half/(5.2*s));
      const wave=und&&waves(across,soft>.1?.045:.085), band=rad&&waves(along,und?.03:.04);
      for(let [x,z] of scatter(rand,half,()=>(und?.58:.72)*s,(und?.58:.72)*s)){
        const d=dense(x,z);
        let k=1+.25*d;
        if(!solid&&d<-1.05+open*.5+jitter(.2))continue;
        if(rad){
          const p=band(x,z), f=p-Math.round(p);
          if(und){if(Math.abs(f)>.36)continue;k*=1.15-1.6*Math.abs(f);}
          else{x-=f*2*half/along*.55;k*=.75+.5*rand();}
        }
        if(und){const p=wave(z,x), f=p-Math.round(p);z-=f*2*half/across*.88;k*=.85+.4*rand();}
        const y=lift(x,z), r=s*(lanes?.43:.5)*k*(.8+rand()*.4);
        if(und)puff(x,y,z,r*1.45,.62*r*flat,r*.92,soft);
        else puff(x,y,z,r*1.3,.66*r*flat,r*1.7,soft);
        if(rand()<.4)puff(x+jitter(.5*s),y+.12*s,z+jitter(.25*s),.45*r,.4*r,.45*r,soft);
        if(turrets&&k>.95&&rand()<(und?.1:.07))turret(x,y+.1*s,z,.3*s*(.8+rand()*.5),s*(.35+rand()**1.5*1.3)*tower);
      }
      continue;
    }
    if(holes){
      // A net: rounded holes, with cloud only between them, thin at their edges.
      const net=soft>.1?1.25:1.08, gaps=scatter(rand,half,()=>net*2.35*s,net*2.35*s).map(p=>[...p,(.62+rand()*.42)*net*s*(turrets?.85:1)*(solid?.72:1)]);
      for(const [x,z] of scatter(rand,half,()=>.42*s,.42*s)){
        let edge=9;
        for(const [u,v,r] of gaps)edge=Math.min(edge,Math.hypot(near(u-x),near(v-z))-r);
        if(edge<0)continue;
        const r=(.46+rand()*.22)*s*Math.min(1,.55+edge/s), y=lift(x,z);
        puff(x,y,z,r*1.1,.62*r*flat,r*1.1,soft*.7);
        if(turrets&&edge>.25*s&&rand()<.09)turret(x,y+.1*s,z,.3*s*(.8+rand()*.5),s*(.3+rand()**1.5*1.2)*tower);
      }
      continue;
    }
    if(turrets){
      // Atlas: turrets on a common level base, usually set in lines. The lines
      // are of all lengths, each on its own heading, with clear sky between.
      for(const [px,pz] of scatter(rand,half,(x,z)=>s*(5.2-1.3*dense(x,z)),3.6*s)){
        const turn=.4*drift(px,pz)+jitter(.14), long=s*(3+rand()**1.6*8), bow=jitter(.02/s), p=rand()*6.28, y=lift(px,pz), c=Math.cos(turn), d=Math.sin(turn);
        const spot=(u,v)=>[px+u*c-v*d,pz+u*d+v*c], line=u=>bow*u*u+.45*s*Math.sin(u*.4/s+p);
        for(let u=-long;u<=long;u+=.4*s){
          const e=(1-(u/long)**4)**.5||0, r=s*(.45+rand()*.25)*(.45+.55*e), [x,z]=spot(u,line(u)+jitter(.2*s));
          puff(x,y,z,1.35*r,.4*s*(.5+.5*e)*flat,1.1*r,soft);
          if(rand()<.6){const [a,b]=spot(u,line(u)+jitter(.75*s));puff(a,y+jitter(.05*s),b,1.1*r,.3*s*flat,.8*r,soft);}
        }
        // Turrets crowd together in places, side by side, no two the same height.
        for(let u=-long*.86;u<long*.86;u+=s*(.42+rand()*.5)){
          if(rand()>.6+.4*Math.sin(u*.9/s+p))continue;
          const [x,z]=spot(u,line(u)+jitter(.15*s));
          turret(x,y+.2*s,z,s*(soft>.1?.36+rand()*.24:.52+rand()*.26),s*(.25+rand()**1.6*1.15)*tower);
        }
      }
      continue;
    }
    for(const [x,z] of scatter(rand,half,(x,z)=>s*room*(lanes?1.14:1)*(1+.2*dense(x,z)),room*.76*s)){
      const d=dense(x,z);
      // Clear sky opens where the layer is thin, with stragglers round it.
      if(!solid&&d<-1.12+open+jitter(.3))continue;
      const r=s*room*(solid?fill+.1:lanes?fill-.09:fill)*(1+(soft>.1?.18:.06)*d)*(.74+rand()*(soft>.1?.46:.34));
      cell(x,lift(x,z),z,r,1.5*drift(x,z)+jitter(.6));
    }
  }
}
// The anvil of a supercell. What the updraught pours out at the lid meets the
// wind: a source in a stream (see stream() in volume.glsl). The air it brought
// up stays inside one known curve, blunt upwind and ever wider downwind.
const UPWIND=3;
function canopy({puff,rand,jitter},ax,lid){
  for(let i=0;i<40;i++){
    const f=rand(), y=6.7+1.6*f, a=rand()*6.28, c=Math.cos(a), d=(1.5+(c>0?2.6:1.1)*f*f)*(.5+.5*rand());
    puff(ax+d*c,y,1.05*d*Math.sin(a),1.4+.6*f,.6+.25*rand(),1.4+.6*f,.22);
  }
  // Its edge is never even: it reaches out further here than there.
  const [p,q,r,s]=[0,0,0,0].map(()=>rand()*6.28);
  const edge=a=>{
    const t=Math.abs(a), side=t<.01?99:4.6*(Math.PI-t)/Math.sin(t);
    const end=18-4.5*Math.min(1,(a/.8)**2)+1.5*Math.sin(3.1*a+p)+1.1*Math.sin(7.3*a+q);
    return (side**-5+end**-5)**-.2*(1+.07*Math.sin(2.3*a+r)+.055*Math.sin(5.9*a+s));
  };
  // Even over its whole area, or it would thicken near the tower.
  for(let x=-6;x<20;x+=1.05)for(let z=-14;z<14;z+=1.05){
    const u=x+jitter(.5), v=z+jitter(.5), far=Math.hypot(u,v), e=far/edge(Math.atan2(v,u));
    if(e>.93)continue;
    // Thickest where it leaves the tower, thin at the rim, flat on top.
    const thick=(.3+.95*Math.exp(-((far/6.5)**2))+.18*rand())*(1-.5*e**4)*(1-.55*Math.max(0,u)/18), b=1.25+rand()*.6;
    puff(ax+u,lid-thick,v,b*1.2,thick,b,.25);
  }
  // Fibres comb out of the rim along the wind, some long, some short.
  for(let i=0;i<46;i++){
    const a=jitter(1.5), e=edge(a), long=.6+rand()**2*2.6, y=lid-.25-rand()*.3;
    for(let k=0;k<=5;k++){
      const f=k/5, x=(e-1.6)*Math.cos(a)+f*long, z=(e-1.2)*Math.sin(a)*(1+.02*f*long);
      if(x<17.6)puff(ax+x,y,Math.max(-12.4,Math.min(12.4,z)),1.1,.34*(1-.6*f),.5+.3*rand(),.2);
    }
  }
}
function supercell({puff:put,rand,jitter,features,extras,more}){
  // One great rotating updraught. The shader winds smooth bands round it.
  // Under a level, rain-free base hangs a small wall cloud. Rain falls ahead,
  // younger towers feed it from behind, and its top spreads as an anvil.
  // The storm stands well upwind in its volume, for the anvil needs the room.
  const puff=(x,...rest)=>put(UPWIND-x,...rest);
  const cx=-1.6, lid=9.05, has=f=>features.includes(f);
  // One solid, broad tower, its skin crowded with thermals of every size.
  for(let y=1.9;y<8.6;y+=.5){
    const f=(y-1.9)/6.7, r=2.95-.4*Math.sin(Math.PI*f), x=cx+.75*f;
    puff(x+jitter(.15),y,jitter(.15),r,.85,r*.96,.2);
    for(let j=0;j<(y<5.4?3:9);j++){
      const a=rand()*6.28, b=(.4+rand()**2*.9)*(y<5.4?.8:1), e=r-(y<5.4?.75:.45)*b;
      puff(x+e*Math.cos(a),y+jitter(.3),e*.96*Math.sin(a),b,b*.9,b,.14);
    }
  }
  // What joins it to the cloud on either side is solid too.
  for(let y=2.2;y<5.3;y+=.6){puff(cx-3.2,y,0,2.7,.9,3-.2*y,.2);puff(cx+3-.1*y,y,0,1.8,.8,1.7,.2);}
  puff(cx-3.2,3.6,0,2.6,1.9,2.4,.2);
  // The base: level, dark and much wider than the tower. The shader cuts it
  // flat, so its lobes reach a little below the cut.
  const bed=(x,z,a,c,n)=>{
    puff(x,1.85,z,a*.92,.72,c*.92,.2);
    for(let i=0;i<n;i++){
      const t=rand()*6.28, e=Math.sqrt(rand());
      puff(x+a*e*Math.cos(t),1.8+rand()*.3,z+c*e*Math.sin(t),1.1+rand()*.8,.66,1.1+rand()*.7,.2);
    }
  };
  bed(cx-1,.1,5,4.6,44);
  // Ahead of the updraught, under the anvil, lies the broad cloud that rains.
  // It is wide to both sides, highest against the tower, and uneven.
  const p1=rand()*6.28, p2=rand()*6.28;
  // One side runs on further than the other, and its rim is broken by bays.
  // It is lower on the near side, where the turning tower shows.
  const skew=rand()<.5?-1:1, rim=t=>1+.13*Math.sin(2*t+p1)+.1*Math.sin(5*t+p2);
  bed(cx+8.2,0,5.6,5.8,40);
  for(let i=0;i<210;i++){
    const u=Math.sqrt(rand()), t=rand()*6.28, x=6.9*u*rim(t)*Math.cos(t), z=7*u*rim(t)*Math.sin(t)+.09*skew*(x+6)**1.5*(x>-6);
    if(Math.abs(z)>9.5||x>7.6)continue;
    const near=Math.max(0,1-Math.hypot(x+5,.75*(z-2.4))/7.5), top=2.7+(3.1*near+.75*Math.sin(.95*z+p1)+.65*Math.sin(.8*x+.5*z+p2))*(1-u**4);
    const y=2+Math.max(0,top-2)*Math.sqrt(rand()), b=.75+rand()**2*1.1;
    puff(cx+8.2+x,y,z,b*1.3,b*.8,b*1.15,.22);
  }
  // The heart of the rain is deep. It climbs from there into the anvil, so
  // tower, rain and anvil are one mass, and the tower stands clear on the near
  // side only. Its lobes are large and soft: it is raining out, not growing.
  for(let i=0;i<150;i++){
    const f=rand(), t=rand()*6.28, e=Math.sqrt(rand()), wide=1-.3*Math.sin(Math.PI*f);
    const x=cx+5+.9*f+3.7*wide*e*Math.cos(t), z=1.7+3.9*wide*e*Math.sin(t), b=1.2+rand()*.8;
    puff(x,2.4+6*f,z,b*1.25,b*.9,b*1.2,.34);
  }
  // Murus: an abrupt lowering of the base, clear of the rain.
  const wx=cx-1.4+jitter(.3), wz=-1+jitter(.3);
  if(has('murus')){murus({puff,rand,jitter},wx,wz,.55,1.6);extras.sunk=[UPWIND-wx,wz,2.3,1.6];}
  if(has('cauda'))tail({...more,puff},wx,wz,.42,6);
  if(has('tuba'))extras.tube=[UPWIND-wx,wz,.75,-.62];
  if(has('flumen'))inflow({...more,puff},cx+1,[[-4,1.45,15.5,3.2,-4,1],[-8.6,1.45,9.5,.95,-2.2,0]]);
  // The flanking line: solid towers joined to the storm, each lower than the last.
  puff(cx-5.6,1.85,0,3.9,.6,1.4,.2);
  for(let k=0;k<7;k++){
    const x=cx-3.5-k*.92+jitter(.25), h=Math.max(2.3,6.2-k*.62+jitter(.4)), r=1.4-.06*k;
    let px=x,pz=.9*Math.sin(k*.9)+jitter(.6);
    for(let y=2.1;y<h;y+=r*.55){
      const b=r*(1.05-.35*(y/h))*(.8+rand()*.4);
      px+=jitter(.2);pz+=jitter(.2);puff(px,y,pz,b,b*.92,b,.15);
      for(let j=0;j<3;j++){const a=rand()*6.28,c=b*(.35+rand()*.35);puff(px+b*.85*Math.cos(a),y+jitter(.4*b),pz+b*.85*Math.sin(a),c,c,c,.12);}
    }
  }
  if(has('incus')){
    canopy({puff,rand,jitter},cx+1.1,lid);
    // The updraught is so strong that it bulges up through its own anvil: a
    // low, broad dome.
    puff(cx+.8,lid-.45,0,2.9,1.75,2.7,.2);
    for(let i=0;i<34;i++){
      const a=rand()*6.28, e=Math.sqrt(rand()), b=.45+rand()*.5;
      puff(cx+.8+2.5*e*Math.cos(a),lid-.55+1.65*Math.sqrt(1-.93*e*e),2.35*e*Math.sin(a),b*1.1,b*.75,b*1.1,.14);
    }
  }
  else for(let i=0;i<16;i++){const a=rand()*6.28,w=rand()*2,b=1.4+rand()*.7;puff(cx+.9+w*Math.cos(a),8.3+jitter(.3)-.25*w,w*Math.sin(a),b*1.3,b*.7,b*1.2,.4);}
}
function sea({puff,rand,jitter}){
  // Long swell is computed in the shader. These towers breach its surface.
  for(let i=0;i<138;i++){
    const x=jitter(12),z=jitter(12),r=.34+rand()*1.42;
    const h=.52+rand()**3*1.2;
    puff(x,1.05,z,r,h,r,.21);
    puff(x+.59,1.08+h*.35,z+.34,r*.61,h*.59,r*.6);
  }
}
// Veils: overlapping flat lobes that merge into a continuous layer. Waves,
// bands and a second layer follow the Atlas varieties.
// Billows lie across the opening view, which for a turned veil looks along x.
function veil({puff,rand,jitter,varieties=[]},{y,thick,cell=1.3,half=10.5,second,turned=false,calm=1,close=.6,waves=8,crest=.34}){
  const has=v=>varieties.includes(v), two=has('duplicatus'), turn=Math.PI/half;
  // Narrow billows need more pieces, or gaps open between them.
  const tight=has('undulatus')||has('radiatus')?Math.min(close,waves>9&&has('undulatus')?.17:.36):close;
  // Duplicatus: the lower layer is broken, and a finer one shows above it.
  for(const [n,[y0,t0]] of [[y,thick],...(two?[[y+(second??thick*2+.5),thick*.5]]:[])].entries()){
    const dense=mood(rand,half), warp=mood(rand,half,2), size=cell*(n?.7:1);
    for(const [x,z] of scatter(rand,half,()=>tight*size,tight*size)){
      if(two&&!n&&dense(x,z)<-.12+jitter(.14))continue;
      const r=size*(.9+rand()*.45);
      let t=t0*(.86+rand()*.26)*(1+.22*calm*dense(x,z)), h=y0+jitter(t0*.1)+t0*.12*warp(x,z), slim=1;
      // Waves and bands swell and thin the layer. They never tear it.
      if(has('undulatus')){const w=Math.sin((turned?9*x:waves*z)*turn+1.5*warp(x,z));slim*=waves>9?1.05+.75*w:.72+.46*w;h-=crest*(waves>9?1.1:1)*t0*w;}
      if(has('radiatus')){const b=Math.sin(5*turn*x+.7*warp(x,z));slim*=.74+.42*b;h-=.2*t0*b;}
      if(has('translucidus'))slim=.78+.26*slim; // a thin sheet would tear in the troughs
      t*=Math.max(waves>9?.38:.42,slim);
      const wave=has('undulatus');
      puff(x,h,z,has('radiatus')||wave&&turned?r*.62:r*1.1,t,wave&&!turned?r*(waves>9?.17:.55):r*1.05,waves>9&&wave?.12:.2);
    }
  }
}
function cirrostratus(form){
  if(form.species==='fibratus'){
    // A fibrous veil, falling ice like cirrus.
    fallen(form);
    return;
  }
  veil(form,{y:1.25,thick:.34,cell:1.6,half:12,second:.6,turned:true,calm:.25,close:.36});
}
function altostratus(form){
  veil(form,{y:form.features.includes('mamma')?1.7:1.25,thick:.5,cell:1.4,second:1.7});
  if(form.features.includes('pannus'))scraps(form.more,.55);
}
function nimbostratus(form){
  veil(form,{y:1.9,thick:1.1,cell:1.5,calm:.5});
  if(form.features.includes('pannus'))scraps(form,.62);
}
// Pannus under a layer: a few low rags, everywhere.
function scraps({puff,rand,jitter},y){
  for(let i=0;i<90;i++){
    const x=jitter(10.5),z=jitter(10.5),r=.2+rand()*.45;
    for(let j=0;j<3;j++)puff(x+jitter(r*2),y+jitter(.1),z+jitter(r),r*(.6+rand()),.07+rand()*.09,r*.6,.12);
  }
}
function stratus(form){
  if(form.features.includes('fluctus'))return breakers(form,{thick:.3});
  if(form.species==='fractus')return shreds(form,{y:.72,groups:34,extent:7,size:.24,flat:.32});
  veil(form,{y:.6,thick:.24,cell:1.3,calm:.4,waves:24,crest:1});
}
const recipes={cumulus,cumulonimbus,cirrus,lenticular,stratocumulus,supercell,sea,altocumulus,
  cirrocumulus,cirrostratus,altostratus,nimbostratus,stratus};
// Where a layer lets virga go: loose groups of cells all over the tile.
function streaks({rand,jitter,cells},tile,size){
  const half=tile/2, group=mood(rand,half);
  for(const [x,z] of scatter(rand,half,()=>.85*size,.85*size)){
    const g=group(x,z);
    if(g<-.15+jitter(.3))continue;
    const r=size*(.16+rand()**1.6*.3);
    for(let k=0;k<6;k++){const b=(.12+rand()*.3)*r;cells.push([x+jitter(1.4*r),z+jitter(1.4*r),b*(1+rand()),b,jitter(1.5),(.35+rand()*.6)*Math.min(1,.7+.4*g)]);}
  }
}
// The highest lobe, among those that pass: where a pileus settles.
// Its middle is that of everything near the top, not of one lobe at the edge.
function summit(lobes,ok=()=>true){
  let best;
  for(let i=0;i<lobes.length;i+=7)if(ok(lobes[i],lobes[i+3],lobes[i+1]+lobes[i+4])&&(!best||lobes[i+1]+lobes[i+4]>best[1]+best[4]))best=lobes.slice(i,i+7);
  const top=best[1]+best[4], deep=1.1*Math.max(.5,best[3]);
  let sum=0,x=0,z=0;
  for(let i=0;i<lobes.length;i+=7){
    const high=lobes[i+1]+lobes[i+4]-top+deep;
    if(high<0||Math.hypot(lobes[i]-best[0],lobes[i+2]-best[2])>2*deep||!ok(lobes[i],lobes[i+3],lobes[i+1]+lobes[i+4]))continue;
    const w=high*lobes[i+3]**2;sum+=w;x+=w*lobes[i];z+=w*lobes[i+2];
  }
  if(sum>0){best[0]=x/sum;best[2]=z/sum;}
  return best;
}
// `extras` are smooth, fine or see-through parts that the coarse scaffold
// cannot hold. trace.glsl draws them. tube: x, z, top, tip. cap: middle of the
// summit, its radius. sunk: x, z, reach and depth of a lowered base. sail: x, height, z, radius.
export function buildForm(id,seed,{species=clouds[id].taxon.species??null,varieties=[],features=given(id,species)}={}){
  const own=resolve(id,species,[...varieties,...features]);
  const rand=generator(seed);
  const jitter=amount=>(2*rand()-1)*amount;
  const {data,puff,lobes}=scaffold(own);
  const offset=[rand(),rand(),rand()], extras={};
  const style=iceStyle(id,species,varieties,features);
  const cells=style&&own.kind===12?iceCells(seed,id==='cirrostratus'?'veil':species,varieties):[];
  const dice=generator(seed^0xfea7), more={puff,rand:dice,jitter:amount=>(2*dice()-1)*amount};
  recipes[id]({puff,rand,jitter,more,species,varieties,features,cells,style,extras});
  if(style&&!cells.length)streaks({...more,cells},style.tile,style.tile/12);
  // A trail is as strong as the tuft it falls from. The thinnest tufts wear
  // away altogether, and ice would seem to fall out of clear air.
  if(species==='floccus'&&own.kind===11)for(const c of cells){
    const [nx,ny,nz]=grid, at=(v,n,s)=>((Math.round((v/s+.5)*n-.5)%n)+n)%n, x=at(c[0],nx,own.span[0]), z=at(c[1],nz,own.span[2]);
    let full=0;
    for(let y=0;y<ny;y++)full=Math.max(full,data[(z*ny+y)*nx+x]);
    c[5]*=Math.min(1,Math.max(0,(full-134)/6));
  }
  const storm=id==='cumulonimbus', anvil=storm&&features.includes('incus');
  // Under an anvil the pileus sits on one of the younger towers beside it.
  if(features.includes('pileus')){const t=summit(lobes,(x,r,top)=>r<2&&(!(storm&&species==='capillatus')||x>5.8&&x<9&&top<6.6));const r=Math.max(storm?1.25:.62,1.2*t[3]);extras.cap=[t[0],t[1]+t[4]+.07*r,t[2],r];}
  if(features.includes('velum'))extras.sail=storm?[4.4,4.4+more.jitter(.4),0,7.6]:species==='congestus'?[.2,3.5+more.jitter(.4),0,4.9]:[.1,1.75+more.jitter(.15),0,4.6];
  return {data,offset,cells,extras,lobes:Float32Array.from(lobes)};
}
