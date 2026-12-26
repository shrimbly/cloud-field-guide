// Bake one repeatable seamless noise volume locally. No third-party assets.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
let seed=773134;
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const smooth=t=>t*t*(3-2*t);
const lerp=(a,b,t)=>a+t*(b-a);
const wrap=(i,n)=>(i+n)%n;
function lattice(n,channels){
  const a=Float32Array.from({length:n*n*n*channels},random);
  const index=(x,y,z)=>channels*(wrap(x,n)+n*(wrap(y,n)+n*wrap(z,n)));
  if(channels===1)return (x,y,z)=>{
    const i=Math.floor(x*=n),j=Math.floor(y*=n),k=Math.floor(z*=n);
    const u=smooth(x-i),v=smooth(y-j),w=smooth(z-k);
    const l=(j,k)=>lerp(a[index(i,j,k)],a[index(i+1,j,k)],u);
    return lerp(lerp(l(j,k),l(j+1,k),v),lerp(l(j,k+1),l(j+1,k+1),v),w);
  };
  return (x,y,z)=>{
    const i=Math.floor(x*=n),j=Math.floor(y*=n),k=Math.floor(z*=n);
    let r=1;
    for(let c=k-1;c<=k+1;++c)for(let b=j-1;b<=j+1;++b)for(let d=i-1;d<=i+1;++d){
      const q=index(d,b,c);
      const px=d-x+a[q],py=b-y+a[q+1],pz=c-z+a[q+2];
      r=Math.min(r,px*px+py*py+pz*pz);
    }
    return 1-Math.sqrt(r);
  };
}
const f=[4,8,16,32].map(n=>lattice(n,1));
const w=[5,11,23].map(n=>lattice(n,3));
const N=96;
const data=new Uint8ClampedArray(N**3*4);
for(let z=0,i=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const q=(x+.5)/N,r=(y+.5)/N,s=(z+.5)/N;
  data[i++]=(0.58*f[0](q,r,s)+0.25*f[1](q,r,s)+0.12*f[2](q,r,s)+0.05*f[3](q,r,s))*255;
  for(let j=0;j<3;j++)data[i++]=w[j](q,r,s)*255;
}
// Stored channel by channel, each value less the one before it along z, y and x, which
// packs into half the size. unpack() in index.mjs puts it back.
const at=(x,y,z,c)=>x<0||y<0||z<0?0:data[4*(x+N*(y+N*z))+c];
const steps=Buffer.alloc(data.length);
for(let c=0,i=0;c<4;c++)for(let z=0;z<N;z++)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  let d=0;
  for(let k=0;k<8;k++)d+=(k&1^k>>1&1^k>>2?-1:1)*at(x-(k&1),y-(k>>1&1),z-(k>>2),c);
  steps[i++]=d&255;
}
writeFileSync(new URL('./cells.gz',import.meta.url),gzipSync(steps,{level:9}));
