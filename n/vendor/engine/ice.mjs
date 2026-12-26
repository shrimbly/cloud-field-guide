// Falling ice: cirrus, and the virga under altocumulus floccus.
// Ice crystals form in small generating cells and drop through air that moves
// more slowly the lower it lies, so every cell paints a long curved streak
// behind itself. Any unevenness in the cell is drawn out along the whole
// streak, which is what makes the cloud look combed. Here the cells are laid
// out on a map that repeats every `tile` km; ice.glsl drops ice from it.
import {resolve,given} from './library.mjs';
import {generator,mood,scatter} from './forms.mjs';

export const sourceSize=1024;

// top: height of the generating cells; drop: how far the ice falls; both km.
// length: how far it is left behind; power: 1 is a straight slant, more
// starts steeply and levels out; curl: how much the wind turns on the way.
// sway: how much the wind wanders from place to place, radians; fray: how
// unevenly the streaks end. grain: strength of the fibres. fade: how fast the
// ice evaporates; head: extra ice in the cell itself.
// spread: how far neighbouring fibres diffuse into each other by the end.
// curd: how far turbulence breaks the streaks up into tufts.
// hook: how far fresh ice swings aside before it trails off, like a comma.
// onset: how gradually the streak appears, for cirrus without heads.
const base={tile:20,top:3.35,drop:.7,length:4,power:1.6,curl:.12,angle:Math.PI,sway:.35,fray:.5,grain:1,fade:1.2,head:0,onset:.02,spread:1,gain:1,curd:0,hook:0};
const styles={
  fibratus:{length:7,drop:.5,power:1.1,curl:.16,angle:Math.PI+.3,sway:.07,fade:1,onset:.3,spread:.35},
  uncinus:{length:4.6,drop:.95,power:2.1,curl:.5,angle:Math.PI+.45,sway:.2,fade:1.5,head:.3,spread:.35,hook:9},
  veil:{length:9,drop:.4,power:1,curl:.25,angle:Math.PI+.35,sway:.07,fade:.5,onset:.4,spread:1.1,grain:.42},
  spissatus:{length:4,drop:.55,power:1.3,curl:.4,angle:Math.PI+.3,sway:.3,fade:1.7,onset:.12,spread:1,grain:.9,curd:.42},
  castellanus:{tile:12,top:3.06,drop:.22,length:1.5,power:1.3,curl:.2,sway:.2,fade:1.6,spread:.8,gain:.7},
  floccus:{length:1.3,drop:.6,power:1.7,curl:.4,angle:Math.PI+.7,sway:.3,fade:2,head:1.6,spread:1,grain:.7,curd:.8},
  virga:{tile:10,top:.82,drop:.75,length:3.3,power:1.7,curl:.4,angle:Math.PI+.45,sway:.25,fray:.7,fade:1.6,head:.7,spread:.6,gain:.95},
  // Under the tufts of altocumulus floccus. `strung` draws every trail from its
  // own tuft (see meetTrails in trace.glsl); there spread is in km. The trails
  // drop steeply at first and then sweep away downwind.
  strung:{strung:true,tile:10,top:.93,drop:1.15,length:6,power:2.6,curl:.06,angle:.3,fray:.3,fade:.95,spread:.07,grain:.65,gain:3.6}
};
// Virga of the layers: [top, drop, length] of the trails, km.
const trails={altocumulus:[.8,.8,3.4],cirrocumulus:[.82,.4,1.2],stratocumulus:[.8,1,3],altostratus:[.85,1.3,4],nimbostratus:[.9,1.1,3]};
export function iceStyle(cloud,species,varieties=[],features=given(cloud,species)){
  const {kind,span}=resolve(cloud,species,[...varieties,...features]);
  if(features.includes('virga')&&trails[cloud]&&!(cloud==='altocumulus'&&species==='floccus')){
    const [top,drop,length]=trails[cloud];
    return {...base,...styles.virga,tile:span[0],top,drop,length,gain:2.2,onset:.12};
  }
  if(kind===11&&cloud==='altocumulus'&&!features.includes('virga'))return null;
  if(kind===11){
    const s={...base,...styles[species==='castellanus'?species:cloud==='altocumulus'?'strung':'virga']};
    if(species==='castellanus'&&varieties.includes('radiatus'))Object.assign(s,{angle:Math.PI/2,sway:.05,curl:.05});
    if(species==='castellanus'&&varieties.includes('duplicatus'))s.second=.62;
    return s;
  }
  if(kind!==12)return null;
  const s={...base,...styles[cloud==='cirrostratus'?'veil':species]};
  if(varieties.includes('intortus'))Object.assign(s,{sway:.75,curl:1.5,length:3.6,power:1.3,second:.12,spread:.4});
  if(varieties.includes('radiatus'))Object.assign(s,{sway:.05,curl:.04,angle:Math.PI/2,length:species==='floccus'?2.2:5,hook:0});
  if(varieties.includes('vertebratus'))Object.assign(s,{length:.9,drop:.25,sway:.3,curl:.2,angle:Math.PI+.12,onset:.05,spread:.4,grain:.8});
  if(varieties.includes('duplicatus'))s.second=.8;
  if(cloud==='cirrostratus'&&varieties.includes('undulatus'))s.waves=1;
  return s;
}

// The generating cells: [x, z, long radius, short radius, turn, strength].
export function iceCells(seed,species,varieties=[],tile=base.tile){
  const rand=generator(seed^0x1ce), jitter=a=>(2*rand()-1)*a, half=tile/2, cells=[];
  const add=(x,z,a,b,turn=0,v=1)=>cells.push([x,z,a,b,turn,v]);
  const has=v=>varieties.includes(v);
  // Radiatus: whatever the species, its cells gather into bands towards the horizon.
  if(has('radiatus')&&species!=='fibratus'){
    const bands=Array.from({length:7},(_,i)=>-half+(i+.5)*tile/7+jitter(.35));
    for(const c of iceCells(seed,species,varieties.filter(v=>v!=='radiatus'),tile)){
      const near=bands.reduce((a,b)=>Math.abs(b-c[0])<Math.abs(a-c[0])?b:a);
      c[0]=near+(c[0]-near)*.38;cells.push(c);
    }
    return cells;
  }
  if(species==='uncinus'){
    // Cells come in droves that share a patch of moist air.
    for(let g=0;g<15;g++){
      const gx=jitter(half), gz=jitter(half), turn=jitter(.6)+1.2, long=1.4+rand()*2.2, wide=.5+rand()*.9;
      for(let i=0,n=4+rand()*6;i<n;i++){
        const u=jitter(long), v=jitter(1)*wide, r=.05+rand()**1.5*.12, k=.6+rand()*.4;
        const x=gx+u*Math.cos(turn)-v*Math.sin(turn), z=gz+u*Math.sin(turn)+v*Math.cos(turn);
        add(x,z,r*(1+rand()),r,jitter(1.5),k);
        for(let j=0;j<2;j++)add(x+jitter(1.6*r),z+jitter(2.4*r),r*(.3+rand()*.5),r*(.3+rand()*.3),jitter(1.5),k*.8);
      }
    }
  }else if(species==='spissatus'){
    for(let g=0;g<10;g++){
      const gx=jitter(half), gz=jitter(half), long=1.3+rand()*2.4, wide=.7+rand()*1.2, turn=jitter(.7);
      for(let i=0;i<110;i++){
        const a=rand()*6.28, e=Math.sqrt(rand()), u=e*Math.cos(a)*long, v=e*Math.sin(a)*wide, r=.05+rand()**2*.36*(1.2-e);
        add(gx+u*Math.cos(turn)-v*Math.sin(turn),gz+u*Math.sin(turn)+v*Math.cos(turn),r*1.6,r,turn+jitter(.5),.12+.75*rand()**1.6*(1.15-e));
      }
    }
  }else if(species==='floccus'){
    const group=mood(rand,half,4);
    for(const [px,pz] of scatter(rand,half,(x,z)=>.78-.26*group(x,z),.5)){
      const g=group(px,pz);
      if(g<-.5+jitter(.3))continue;
      const r=(.06+rand()**1.8*.21)*(1+.2*g), k=.35+rand()*.6;
      add(px,pz,r*1.15,r,jitter(1.5),k);
      for(let j=0;j<8;j++){const a=rand()*6.28,d=r*(.5+rand()*.8);add(px+d*Math.cos(a),pz+d*Math.sin(a),r*(.3+rand()*.4),r*(.25+rand()*.3),jitter(1.5),k*(.5+.5*rand()));}
    }
  }else if(species==='veil'){
    // Cirrostratus: a sheet with no gaps, thicker in long bands.
    for(let i=0;i<260;i++)add(jitter(half),jitter(half),1.6+rand()*1.5,.8+rand(),jitter(1.5),.1+rand()*.1);
    for(let i=0;i<170;i++)add(jitter(half),jitter(half),.3+rand()*1.4,.05+rand()**2*.5,jitter(.5)+1.2,.1+rand()*.3);
    // Undulatus: billows lying across the fibres.
    if(has('undulatus'))for(let k=0;k<14;k++)for(let i=0;i<90;i++){
      const u=jitter(half), v=-half+(k+.5)*tile/14+.4*Math.sin(u*Math.PI/half+k*.7)+jitter(.1);
      add(u,v,.55+rand()*.5,.14+rand()*.14,jitter(.15),.25+rand()*.35);
    }
  }else if(has('vertebratus')){
    // Spines with ribs on both sides, no two alike. Ribs crowd and thin out,
    // and in places there are none.
    for(let g=0;g<6;g++){
      const gx=jitter(half), gz=(g-2.5)*tile/6+jitter(1.1), turn=jitter(.45), c=Math.cos(turn), d=Math.sin(turn);
      const long=4+rand()*6, bow=jitter(.03), p=rand()*6.28, lean=.5+rand()*.7, wide=.7+rand()*.9;
      const spine=x=>bow*(x-long/2)**2+.18*Math.sin(x*.7+p);
      const put=(u,v,a,b,t,k)=>add(gx+u*c-v*d,gz+u*d+v*c,a,b,turn+t,k);
      for(let x=0;x<long;x+=.09)if(rand()<.9)put(x,spine(x)+jitter(.03),.2,.05+rand()*.05,0,(.35+rand()*.3)*Math.sin(Math.PI*x/long)**.5);
      for(let x=.3;x<long-.2;x+=.3+rand()*.55){
        const here=.5+.5*Math.sin(x*1.1+p*2);
        for(const side of [-1,1]){
          if(rand()>.35+.6*here)continue;
          const l=wide*(.35+rand()*.9)*Math.sin(Math.PI*x/long)**.5, s=lean+jitter(.25), k=.35+rand()*.4;
          for(let t=0;t<=1;t+=.05)put(x+s*l*t*t+jitter(.02),spine(x)+side*l*t,.09,.03+rand()*.03,side*.9,k*(1-t)**.7);
        }
      }
    }
  }else if(has('radiatus')){
    for(let g=0;g<10;g++){
      const x=-half+(g+.5)*tile/10+jitter(.4), wide=.25+rand()*.6, full=.35+rand()*.65, p=rand()*6.28;
      for(let i=0;i<70*full;i++){
        const z=jitter(half), here=.55+.45*Math.sin(z*.94+p);
        add(x+jitter(1)*rand()**.6*wide,z,.02+rand()**2*.12,.3+rand()*1.1,jitter(.05),(.12+rand()*.5)*here);
      }
    }
  }else{
    // Fibratus: loose bundles of fine threads, each with sky around it.
    for(let g=0;g<17;g++){
      const gx=jitter(half), gz=jitter(half), turn=jitter(.7)+1.2, long=.8+rand()*2.6, wide=.4+rand()*1.3;
      for(let i=0,n=7+rand()*17;i<n;i++){
        const u=jitter(1)*long, v=(rand()+rand()-1)*wide, r=.02+rand()**3*.13;
        add(gx+u*Math.cos(turn)-v*Math.sin(turn),gz+u*Math.sin(turn)+v*Math.cos(turn),r*(1.5+rand()*4),r,jitter(.4),.25+rand()*.65);
      }
    }
  }
  return cells;
}

// Draw the cells onto one byte per texel, wrapping at the edges.
export function iceMap(cells,tile){
  const n=sourceSize, sum=new Float32Array(n*n), k=n/tile;
  for(const [x,z,a,b,turn,v] of cells){
    const c=Math.cos(turn), s=Math.sin(turn), cx=(x/tile+.5)*n, cz=(z/tile+.5)*n;
    const rx=Math.ceil(1.6*k*Math.hypot(a*c,b*s))+1, rz=Math.ceil(1.6*k*Math.hypot(a*s,b*c))+1;
    const x0=Math.floor(cx), z0=Math.floor(cz);
    for(let j=-rz;j<=rz;j++)for(let i=-rx;i<=rx;i++){
      const dx=(x0+i+.5-cx)/k, dz=(z0+j+.5-cz)/k;
      const d=((dx*c+dz*s)/a)**2+((dz*c-dx*s)/b)**2;
      if(d>2.5)continue;
      const w=v*(1-d/2.5)**2, at=((z0+j)%n+n)%n*n+((x0+i)%n+n)%n;
      sum[at]+=w*(1-sum[at]);
    }
  }
  return Uint8Array.from(sum,x=>255*Math.min(1,x)+.5);
}
