// The land under the clouds: the Wairarapa in New Zealand, at its real size, made
// by scripts/make-land.py from LINZ heights and satellite photos (CC BY 4.0; the
// credit is in the interface). Two maps cover it: 41 km around Masterton in detail
// and 147 km from Wellington to the east coast. Every cloud on show throws its
// shadow on it, so a cloud can be measured against the ground below it.
import {marks, resolve, direction} from './vendor/engine/index.mjs'
import {grid} from './vendor/engine/forms.mjs'
import {shapeOf} from './vendor/engine/shapes.mjs'
import {isLayer, isRoll, besideRoll} from './world.mjs'

const rad = Math.PI / 180
const EARTH = 6371                       // km, the mean radius
// Where the maps lie, as in make-land.py: the middle in km east and north on
// LINZ's own grid (NZTM2000), and the side.
const NEAR = {east: 1828, north: 5469, side: 40.96}, FAR = {east: 1817, north: 5440.2, side: 147.456}
export const LEVEL = .12                 // km above the sea of the plain, from where heights count
// A place on the grid, and the compass bearing of the view along +z there.
export const placeOf = (east, north, bearing) => [east - NEAR.east, north - NEAR.north, bearing * rad]

// Everything the maps show, in km from the middle of the near one: west, east, south, north.
export const LAND = [FAR.east - NEAR.east - FAR.side / 2, FAR.east - NEAR.east + FAR.side / 2, FAR.north - NEAR.north - FAR.side / 2, FAR.north - NEAR.north + FAR.side / 2]
// How high the land stands there above the plain, km, for the camera to keep clear of.
// The first row of a map is its south edge. North of the map the land is mirrored, and
// elsewhere there is the sea.
const rows = {}
export function heightAt(east, north) {
  const read = ({h, n}, u, v) => {
    const x = Math.min(n - 1.001, Math.max(0, u * n - .5)), y = Math.min(n - 1.001, Math.max(0, v * n - .5)), i = x | 0, j = y | 0, a = x - i, b = y - j
    const at = (i, j) => h[j * n + i]
    return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) * 5e-5 - .01 - LEVEL
  }
  const u = east / NEAR.side + .5, v = north / NEAR.side + .5
  if (rows.near && Math.max(Math.abs(u - .5), Math.abs(v - .5)) < .48) return read(rows.near, u, v)
  const x = (east - LAND[0]) / FAR.side, y = (north - LAND[2]) / FAR.side
  return rows.far && x > 0 && x < 1 && y > 0 && y < 2 ? read(rows.far, x, y > 1 ? 2 - y : y) : -LEVEL
}

// Lamps come on as the sun goes down, and under the moon.
export const nightOf = (lamp, elevation) => Math.max(0, Math.min(1, lamp.direct[0] < .7 ? 1 : (7 - elevation) / 8))
// How far below level the horizon lies, as a sine, for an eye at a height in km.
export const dipOf = h => Math.sqrt(h * (h + 2 * EARTH)) / (EARTH + h)

export const GROUND = `
precision highp sampler3D;
uniform sampler2D colourTex,coverTex,heightTex,crownTex,shade0,shade1,farColourTex,farCoverTex,farHeightTex;
uniform vec4 cast0,cast1;                // where a shadow lies: middle and 1/size, km
uniform vec4 lay0,lay1;                  // edge in z, front in x, its side, for a layer 1 and how far the edge has formed
uniform vec3 sunward,direct,skylight,zenith,horizon;
uniform float ready,night,relief,bare; // bare: 1 where no land can show through solid cloud
uniform vec2 weight;                     // how much of each shadow is there
uniform vec4 globe;                      // where the land is level, and |eye - centre|^2 - EARTH^2
uniform vec4 site;                       // the place on the map below globe.xy, and the cosine and sine of the bearing
uniform sampler3D form0,form1;     // the shapes of the clouds, and where they stand:
uniform vec4 box0,box1;                  // the origin of the shape in the world, and its scale
uniform vec4 size0,size1;                // its span and the height of its middle
uniform vec4 bend0,bend1;                // how a roll bends
uniform vec4 stand0,stand1;              // the bottom and top of a layer, how far off any other begins, 1 with rain
const float SIDE=${NEAR.side.toFixed(2)},WIDE=${FAR.side.toFixed(3)},EARTH=${EARTH.toFixed(1)},SEA=-${LEVEL.toFixed(2)};
const vec2 APART=vec2(${(FAR.east - NEAR.east).toFixed(3)},${(FAR.north - NEAR.north).toFixed(3)});
// From the world to the map, km east and north, and back.
vec2 turned(vec2 v){return vec2(v.x*site.z+v.y*site.w,v.y*site.z-v.x*site.w);}
vec2 back(vec2 v){return vec2(v.x*site.z-v.y*site.w,v.x*site.w+v.y*site.z);}
vec2 chart(vec2 p){return site.xy+turned(p-globe.xy);}
float detailed(vec2 m){vec2 e=abs(m)/SIDE;return smoothstep(.498,.47,max(e.x,e.y));}
// North of the map the land goes on as its mirror image. Elsewhere the sea does.
vec2 wide(vec2 m){vec2 u=(m-APART)/WIDE+.5;u.y=u.y>1.?max(.001,2.-u.y):u.y;return u;}
// Height, km, and its slope to the east and north. lod counts from the 20 m of the near map.
vec3 high(vec2 m,float lod){
  float k=detailed(m)*smoothstep(3.2,2.4,lod);
  vec3 h=vec3(0.);
  if(k<1.)h=textureLod(farHeightTex,wide(m),max(0.,lod-2.26)).rgb;
  if(k>0.)h=mix(h,textureLod(heightTex,m/SIDE+.5,lod).rgb,k);
  return h;
}
// The Earth is a ball that touches y=0 below the cloud. A ray leaves the eye at
// t=0; its height above the ball is (c-2bt+t*t)/2R, with b as below.
float dive(vec3 rd){return -(rd.x*(spot.x-globe.x)+rd.z*(spot.y-globe.y)+rd.y*alt)-EARTH*rd.y;}
float over(float b,float t){return (globe.z+t*(t-2.*b))/(2.*EARTH);}
// Where a ray comes down to a height above the ball, or -1 if it passes by.
float meet(float b,float h){
  float c=globe.z-2.*EARTH*h,d=b*b-c;
  return b>0.&&d>=0.?c/(b+sqrt(d)):-1.;
}
// Light that gets through the air between the eye and the land: haze that thins
// out over 1.5 km and air that thins out over 8 km and scatters blue the most.
vec3 through(float b,float t){
  vec2 sum=vec2(0.);
  for(int i=0;i<8;i++){
    float s=(float(i)+.5)/8.,h=max(0.,over(b,t*(1.-s*s)));
    sum+=2.*s*exp(-h/vec2(1.5,8.));
  }
  return exp(-t/8.*(.034*sum.x+vec3(.0058,.0135,.0331)*.8*sum.y));
}
vec3 film(vec3 x){vec3 v=x*(1.32*x+.159)/(x*(1.32*x+.95)+.224);return pow(max(v,vec3(0)),vec3(.48));}
// Hills close to a low eye are held down, so that the camera is never inside one.
float hill(vec2 m,float t,float lod){
  float h=high(m,lod).r;
  float lid=.3*alt+.02*t+.03*t*t,k=clamp(.5+(lid-h)/lid,0.,1.);
  return h<0.?h:(mix(lid,h,k)-.5*lid*k*(1.-k))*smoothstep(26.,16.,alt);
}
float shadow(sampler2D map,vec4 place,vec4 lay,vec3 p){
  if(place.w<=0.)return 1.;
  vec2 q=p.xz-sunward.xz/sunward.y*p.y;  // sunward.y is held above zero
  vec2 uv=(q-place.xy)*place.zw+.5;
  float s=texture(map,uv).r;
  if(lay.w>0.){
    float inside=p.z-lay.x+14.*(noise(p.xz*.13)-.5)+6.*(noise(p.xz*.4)-.5);
    return mix(1.,s,mix(1.,smoothstep(-4.,5.,inside),lay.w-1.)*mix(1.,smoothstep(-4.,5.,(p.x-lay.y)*sign(lay.z)),abs(lay.z)));
  }
  vec2 e=abs(uv-.5);
  return mix(1.,s,smoothstep(.5,.46,max(e.x,e.y)));
}
// How far a point on a ray is above the land and what grows on it.
float above(vec3 rd,float b,float t,float px){
  vec2 m=chart(spot+rd.xz*t);
  float gap=over(b,t)-hill(m,t,max(0.,log2(t*px*50.)));
  // Trees stand up from the land where they are near enough to be made out.
  if(gap<.024&&t<9.&&detailed(m)>.5){
    float trees=smoothstep(.62,.9,textureLod(coverTex,m/SIDE+.5,max(0.,log2(t*px*100.))).r);
    if(trees>0.)gap-=trees*(.007+.011*textureLod(crownTex,m/.64,max(0.,log2(t*px*1600.))).r)*smoothstep(9.,5.,t);
  }
  return gap;
}
// How much cloud there is along part of a ray, at most.
float most(sampler3D form,vec4 box,vec4 size,vec4 course,vec3 o,vec3 rd,float a,float b){
  float m=0.;
  if(b>a)for(int i=0;i<24;i++){
    vec3 p=o+rd*mix(a,b,(float(i)+.5)/24.);
    if(course.z>0.)p-=vec3(0.,-p.x*p.x/12742.,course.x*p.x+course.y*sin(course.z*p.x+course.w));
    vec3 uv=(p-vec3(0.,size.w,0.))/size.xyz+.5,e=abs(uv-.5);
    if(max(e.x,max(e.y,e.z))<.5)m=max(m,textureLod(form,uv,0.).r);
  }
  return m;
}
// Whether land at a distance stands before a cloud (1) or behind it (0).
float before(sampler3D form,vec4 box,vec4 size,vec4 course,vec4 stand,vec4 lay,float here,vec3 rd,float b,float end){
  if(here<=0.)return 1.;
  if(lay.w>0.){
    float to=alt>stand.y?meet(b,stand.y):alt<stand.x?b+sqrt(max(0.,b*b-globe.z+2.*EARTH*stand.x)):.3;
    if(to<0.)return 1.;
    if(lay.w>=2.&&rd.z>0.)to=max(to,(lay.x-spot.y-7.)/rd.z);
    return 1.-smoothstep(.85*to,to,end);
  }
  // Nearer than all of it.
  float clear=1.-smoothstep(.9*stand.z,stand.z,end);
  if(clear>=1.)return 1.;
  // Among its towers, or below it: see what the ray meets before the land, and what
  // it would meet beyond. Where the shape shows neither, it is rain or a scrap of
  // cloud, which hang in front.
  vec3 o=(vec3(spot.x,alt,spot.y)-box.xyz)/box.w,half_=size.xyz*.5,mid=vec3(0.,size.w,0.);
  if(course.z>0.)half_+=vec3(0.,.4,abs(course.x)*half_.x+abs(course.y));
  vec3 inv=1./(sign(rd)*max(abs(rd),1e-5)),p=(mid-half_-o)*inv,q=(mid+half_-o)*inv,lo=min(p,q),hi=max(p,q);
  float t0=max(0.,max(lo.x,max(lo.y,lo.z))),t1=min(hi.x,min(hi.y,hi.z)),cut=end/box.w;
  if(t1<=t0)return clear;
  float front=most(form,box,size,course,o,rd,t0,min(t1,cut)),far=most(form,box,size,course,o,rd,max(t0,cut),t1);
  float hides=(1.-smoothstep(.36,.46,front))*smoothstep(.36,.46,far);
  return max(clear,hides*(1.-.4*stand.w*smoothstep(1.,1.3,end/max(.01,stand.z))));
}
// The clear sky low over the horizon, for the air in front of a hill that hides a cloud.
vec3 airlight(vec3 rd){float y=rd.y+.047;return film(mix(zenith,horizon,exp(-9.1*sqrt(.0009+y*y))));}
// The colour of the land along a ray, and how much of the view it fills.
float shore=1e6;                         // how far off it is, km, once land() has found it
// The land where a ray meets it: its colour, how much of that the air lets through, and
// how far it stands before the clouds. False where there is none.
bool surface(vec3 rd,float open,out vec3 paint,out vec3 clear,out float hides){
  paint=clear=vec3(0.);hides=0.;
  float px=2.*tan(fov*.5)/resolution.y, down=-rd.y;
  // Find the surface. Steps are as long as the steepest slope allows.
  float b=dive(rd),end=meet(b,SEA),t=.06;
  bool hit=end>0.;
  if(globe.w>relief){
    t=meet(b,relief);
    if(t<0.)return false;
  }
  if(!hit)end=1200.;
  float last=t;
  if(alt<26.)for(int i=0;i<200;i++){
    float gap=above(rd,b,t,px);
    if(gap<.0004+t*px*.4){
      // Close in on the surface, or the steps would show as bands.
      if(i>0)for(int j=0;j<6;j++){
        float mid=.5*(last+t);
        if(above(rd,b,mid,px)<.0004+mid*px*.4)t=mid;else last=mid;
      }
      hit=true;end=t;break;
    }
    if(t>=end||t>b&&over(b,t)>relief)break;
    last=t;
    t=min(end,t+max(gap/(.5+max(0.,down)),t*.006));
    // A ray that has skimmed the land for this long ends on it.
    if(i==199&&end<1200.){hit=true;end=t;}
  }
  if(!hit)return false;
  shore=end;
  // Land nearer than the cloud hides it.
  if(open<.996){
    hides=before(form0,box0,size0,bend0,stand0,lay0,weight.x,rd,b,end);
    if(hides>0.)hides*=before(form1,box1,size1,bend1,stand1,lay1,weight.y,rd,b,end);
  }
  t=end;
  vec3 p=vec3(spot.x,alt,spot.y)+rd*t;
  vec2 m=chart(p.xz);
  // The pixel's footprint on the ground, long towards the horizon.
  vec2 ahead=turned(normalize(rd.xz+vec2(0.,1e-5)));
  float dip=clamp((b-t)/EARTH,.03,1.);     // how steeply the ray comes down on the land
  vec2 dx=vec2(ahead.y,-ahead.x)*t*px;
  // Slopes that face the eye are not foreshortened.
  float lodge=max(0.,log2(t*px*50.)),k=detailed(m);
  vec3 slope=high(m,lodge);
  dip=clamp(dip+dot(slope.gb,ahead),dip,1.);
  vec2 dy=ahead*t*px/dip;
  vec4 near=textureGrad(crownTex,m/.64,dx/.64,dy/.64);
  // Close by, edges are ragged rather than soft.
  float close=smoothstep(.012,.002,t*px);
  vec2 q=m+close*.011*(near.bg-.5);
  vec3 soil=vec3(0.);vec2 cover=vec2(0.);
  if(k<1.){vec2 u=wide(m);soil=textureGrad(farColourTex,u,dx/WIDE,dy/WIDE).rgb;cover=textureGrad(farCoverTex,u,dx/WIDE,dy/WIDE).rg;}
  if(k>0.){vec2 u=q/SIDE+.5;soil=mix(soil,textureGrad(colourTex,u,dx/SIDE,dy/SIDE).rgb,k);cover=mix(cover,textureGrad(coverTex,u,dx/SIDE,dy/SIDE).rg,k);}
  float wet=smoothstep(.36,.14,cover.r),trees=smoothstep(.62,.9,cover.r);
  // The sides of trees are leaves, whatever the map says is at their feet.
  if(alt<9.&&t<9.){
    float rise=smoothstep(.0015,.006,over(b,t)-hill(m,t,lodge));
    soil=mix(soil,vec3(.026,.046,.016),rise*(1.-trees*.6)*.85);trees=max(trees,rise);
  }
  // From the side, crowns are as rough as from above.
  near.r=mix(near.r,textureLod(crownTex,vec2(dot(m,vec2(ahead.y,-ahead.x)),p.y)/.32,log2(max(1.,t*px*3200.))).r,trees*smoothstep(.2,.04,down)*.6);
  soil*=1.+close*(1.-wet)*mix(.7*(near.g-.5)+.4*(near.b-.5),1.5*(near.r-.42),trees);
  vec2 away=p.xz-globe.xy,lean=back(slope.gb);
  vec3 n=normalize(vec3(away.x/EARTH-lean.x*1.2,1.,away.y/EARTH-lean.y*1.2));
  // What stands towards the sun: tree lines and woods have a dark side.
  vec2 bright=turned(sunward.xz),toward=bright/max(.25,sunward.y);
  float tree=k>0.?k*smoothstep(.62,.9,textureGrad(coverTex,(q+toward*.013)/SIDE+.5,dx/SIDE,dy/SIDE).r):0.;
  float lit=max(0.,dot(n,sunward))*(1.-.62*tree*(1.-trees*.55));
  // Hills shade the land behind them when the sun is low.
  float rise=sunward.y/length(sunward.xz),lod=max(1.,log2(t*px*50./dip));
  if(rise<.9)for(int i=0;i<6;i++){
    float s=.12*exp2(float(i)),h=high(m+normalize(bright)*s,lod).r;
    lit*=1.-.75*smoothstep(-.004,.03,h-slope.x-s*rise);
  }
  float cloud=mix(1.,shadow(shade0,cast0,lay0,p),weight.x)*mix(1.,shadow(shade1,cast1,lay1,p),weight.y);
  vec3 light=direct*lit*cloud*.62+skylight*(.3+.3*cloud);
  vec3 c=soil*light*1.25;
  if(wet>0.){
    // Water mirrors the sky, and sparkles below the sun.
    vec2 w=.5*vec2(noise(m*23.),noise(m*23.+9.))+.5*vec2(noise(m*61.),noise(m*61.+5.))-.5;
    w*=.09*smoothstep(.02,.003,t*px/dip);
    vec3 up=normalize(vec3(w.x+away.x/EARTH,1.,w.y+away.y/EARTH)),r=reflect(rd,up);
    float f=.03+.97*pow(1.-max(0.,dot(up,-rd)),5.);
    vec3 above=mix(zenith,horizon,exp(-5.*max(0.,r.y)))*(.45+.55*cloud);
    float glint=pow(max(0.,dot(r,sunward)),420.)*14.+pow(max(0.,dot(r,sunward)),48.)*.35;
    c=mix(c,mix(soil*light*.7,above,f)+direct*glint*cloud*(.1+f),wet);
  }
  c+=night*cover.g*vec3(1.,.62,.27)*4.;
  paint=film(c);clear=through(b,t)*ready;
  return true;
}
// While the view rests the land does not change, only the clouds over it do. So it is
// drawn once into a picture of two layers (keeping 1), and read from there (keeping 2).
uniform int keeping;
uniform highp sampler2DArray kept;
vec4 land(vec3 rd,vec3 far,float open){
  vec3 paint,clear;float hides;
  if(keeping==2){
    vec4 a=texelFetch(kept,ivec3(gl_FragCoord.xy,0),0),b=texelFetch(kept,ivec3(gl_FragCoord.xy,1),0);
    if(b.a<0.)return vec4(far,0.);
    paint=a.rgb;hides=a.a;clear=b.rgb;shore=b.a;
  }else if(!surface(rd,open,paint,clear,hides))return vec4(far,0.);
  if(open<.996){
    far=mix(far,airlight(rd),hides*(1.-open));
    open=mix(open,1.,hides);
  }
  return vec4(mix(far,paint,clear),open);
}`

const full = `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`
// The sunlight left under a cloud, seen along the sun.
const CAST = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler3D form;
uniform vec3 span,sunward;
uniform vec2 size;
uniform vec4 course;    // how a long roll bends; see the engine's volume.glsl
uniform float thick,bottom;
out vec4 frag;
void main(){
  vec2 q=(gl_FragCoord.xy/256.-.5)*size;
  vec2 lean=sunward.xz/sunward.y;
  float sum=0.;
  for(int i=0;i<40;i++){
    float y=(float(i)+.5)/40.;
    vec2 p=q+lean*(bottom+y*span.y);
    p.y-=course.x*p.x+course.y*sin(course.z*p.x+course.w);
    p=p/span.xz+.5;
    sum+=smoothstep(.47,.56,texture(form,vec3(p.x,y,p.y)).r);
  }
  frag=vec4(vec3(exp(-thick*sum/40.*span.y*length(vec3(lean.x,1.,lean.y)))),1.);
}`

export function build(gl, type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src); gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error('Ground shader ' + gl.getShaderInfoLog(sh))
  return sh
}
// The land is large, so it waits until the first cloud has all it needs.
// Unpacking the full maps keeps the page busy, and that waits until the sky of the loading screen has cleared.
let begin, clear
const turn = new Promise(r => begin = r), room = new Promise(r => clear = r)
export const loadLand = after => { begin(); after.then(clear) }
// Browsers keep the maps for a year (vercel.json), so this goes up when one of them changes.
// tests/files.test.mjs sees to that.
const MAPS = 1
const file = name => turn.then(() => fetch(new URL(`ground/${name}?v=${MAPS}`, import.meta.url))).then(r => { if (!r.ok) throw Error(name); return r })
// Phones and tablets get the maps at half size, to spare their memory and the wait.
// scripts/make-small.py makes those.
const small = matchMedia('(pointer: coarse)').matches
async function image(name, sized) {
  const b = await (await file(small && sized ? name.replace('.', '-small.') : name)).blob()
  if (sized) await room
  const as = {colorSpaceConversion: 'none', premultiplyAlpha: 'none'}, whole = await createImageBitmap(b, as)
  if (!sized) return [whole]
  // A full map goes to the GPU in bands, because the whole of it would hold up the picture.
  const bands = []
  for (let y = 0; y < whole.height; y += BAND) bands.push(await createImageBitmap(whole, 0, y, whole.width, Math.min(BAND, whole.height - y), as))
  whole.close()
  return bands
}
const BAND = 512
// Heights are stored in 1/20 m above -10 m, each row less the one before it and then each
// column too, with the sign in the last bit, low bytes first. most: the highest.
async function heights(name, wait) {
  const b = new Uint8Array(await new Response((await file(name)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  if (wait) await room
  const pause = () => new Promise(r => setTimeout(r))
  const half = b.length / 2, n = Math.sqrt(half), h = new Uint16Array(half)
  let most = 0
  for (let i = 0, step = 0; i < half; i++) {
    if (wait && i && i % (n << 8) === 0) await pause()
    const v = b[i] + (b[half + i] << 8)
    step = (i % n ? step : 0) + (v >> 1 ^ -(v & 1))
    h[i] = step + (i < n ? 0 : h[i - n])
    if (h[i] > most) most = h[i]
  }
  return {h, n, most}
}
// Height above the plain and slopes, worked out on the graphics card.
const RELIEF = `#version 300 es
precision highp float;
precision highp usampler2D;
uniform usampler2D raw;
uniform float cell;     // km
out vec4 frag;
float at(ivec2 p){return float(texelFetch(raw,clamp(p,ivec2(0),textureSize(raw,0)-1),0).r)*5e-5-.01;}
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  frag=vec4(at(p)-${LEVEL.toFixed(2)},(at(p+ivec2(1,0))-at(p-ivec2(1,0)))/(2.*cell),(at(p+ivec2(0,1))-at(p-ivec2(0,1)))/(2.*cell),1.);
}`

// Units 2 to 5 and 10 to 12 hold the land, 6 and 7 the two shadows, 8 and 9 the
// clouds that cast them.
export function createGround(gl, prog) {
  const at = n => gl.getUniformLocation(prog, n)
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic')
  // Without this the heights cannot be scaled down for the distance.
  gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float')
  let ready = 0, since = 0, whole = 0
  const texture = (unit, target, wrap, mips) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t)
    for (const d of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(target, d, wrap)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    if (mips && sharp) gl.texParameterf(target, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    return t
  }
  gl.useProgram(prog)
  ;['colourTex', 'coverTex', 'heightTex', 'crownTex', 'shade0', 'shade1'].forEach((n, i) => gl.uniform1i(at(n), 2 + i))
  ;['form0', 'form1', 'farColourTex', 'farCoverTex', 'farHeightTex'].forEach((n, i) => gl.uniform1i(at(n), 8 + i))
  const T = gl.TEXTURE_2D
  // The maps, with the side of each at its full size and the size of a small one.
  const maps = {}
  const add = (unit, format, side, half) => {
    maps[unit] = {t: texture(unit, T, unit === 5 ? gl.REPEAT : gl.CLAMP_TO_EDGE, true), format, side: half && small ? side / 2 : side, blur: 0}
    gl.texImage2D(T, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(T)
  }
  add(2, gl.SRGB8_ALPHA8, 4096, true); add(3, gl.RG8, 4096, true); add(4, gl.RGBA16F, 2048)
  add(10, gl.SRGB8_ALPHA8, 3072, true); add(11, gl.RG8, 3072, true); add(12, gl.RGBA16F, 1536); add(5, gl.RGBA8, 1024)
  let relief = 0
  // One picture a frame, so that no frame has to wait for them all.
  const jobs = []
  // A light version of each map comes first. It fills the coarse levels of the texture,
  // and the finer ones stay out of use until the full map is there. Then it sharpens.
  // bands: work that comes before it, each in a frame of its own.
  const put = (unit, size, data, bands = []) => jobs.push(...bands.map(b => () => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    b(); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  }), () => {
    const m = maps[unit], level = Math.log2(m.side / size)
    gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    if (!m.made) { gl.texStorage2D(T, Math.floor(Math.log2(m.side)) + 1, m.format, m.side, m.side); m.made = true }
    gl.texParameteri(T, gl.TEXTURE_BASE_LEVEL, level)
    data(level); gl.generateMipmap(T)
    gl.texParameteri(T, gl.TEXTURE_BASE_LEVEL, 0)
    if (level) { m.blur = level; gl.texParameterf(T, gl.TEXTURE_MIN_LOD, level) } else m.sharp = performance.now()
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  })
  const sharpen = () => {
    for (const unit in maps) {
      const m = maps[unit]
      if (!m.blur || !m.sharp) continue
      const k = Math.min(1, (performance.now() - m.sharp) / 900)
      gl.activeTexture(gl.TEXTURE0 + +unit); gl.texParameterf(T, gl.TEXTURE_MIN_LOD, m.blur * (1 - k * k * (3 - 2 * k)))
      if (k === 1) m.blur = 0
    }
  }
  const slopes = gl.createProgram()
  gl.attachShader(slopes, build(gl, gl.VERTEX_SHADER, full)); gl.attachShader(slopes, build(gl, gl.FRAGMENT_SHADER, RELIEF)); gl.linkProgram(slopes)
  const raise = (unit, side) => ({h, n, most}) => {
    rows[unit === 4 ? 'near' : 'far'] = {h, n}   // for heightAt
    relief = Math.max(relief, most * 5e-5 - .01 - LEVEL + .02)
    put(unit, n, level => {
      const raw = gl.createTexture(), fb = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, maps[unit].t, level)
      gl.activeTexture(gl.TEXTURE15); gl.bindTexture(T, raw)
      gl.texImage2D(T, 0, gl.R16UI, n, n, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, h)
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T, k, gl.NEAREST)
      gl.useProgram(slopes); gl.uniform1i(gl.getUniformLocation(slopes, 'raw'), 15); gl.uniform1f(gl.getUniformLocation(slopes, 'cell'), side / n)
      gl.viewport(0, 0, n, n); gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(prog)
      gl.deleteFramebuffer(fb); gl.deleteTexture(raw)
      gl.activeTexture(gl.TEXTURE0 + unit)
    })
  }
  const picture = (format, unit, name, sized) => image(name, sized).then(all => {
    const fill = (b, level, y) => { gl.texSubImage2D(T, level, 0, y, format, gl.UNSIGNED_BYTE, b); b.close() }
    // Until the small map has made the texture, there is nothing to put a band in.
    const {side, made} = maps[unit], width = all[0].width, inTurn = made && width === side
    put(unit, width, level => inTurn || all.forEach((b, i) => fill(b, level, i * BAND)), inTurn ? all.map((b, i) => () => fill(b, 0, i * BAND)) : [])
  })
  const paint = (...of) => picture(gl.RGBA, ...of), mark = (...of) => picture(gl.RG, ...of)
  const appear = () => jobs.push(() => { if (!ready) { ready = 1; since = performance.now() } })
  const loaded = Promise.all([
    paint(2, 'near-first.webp'), mark(3, 'near-cover-first.webp'), paint(10, 'far-first.webp'), mark(11, 'far-cover-first.webp'), paint(5, 'crowns-first.webp'),
    heights('near-first.gz').then(raise(4, NEAR.side)), heights('far-first.gz').then(raise(12, FAR.side))
  ]).then(appear, () => {}).then(() => Promise.all([
    // The nearest land is the most of the view, so it goes first.
    paint(2, 'near.jpg', true), heights('near.gz', true).then(raise(4, NEAR.side)), mark(3, 'near-cover.webp', true)
  ])).then(() => Promise.all([
    paint(10, 'far.jpg', true), mark(11, 'far-cover.webp', true), paint(5, 'crowns.webp'), heights('far.gz', true).then(raise(12, FAR.side))
  ])).then(() => { appear(); jobs.push(() => { whole = performance.now() }) })
  loaded.catch(e => console.warn('The ground could not be loaded.', e))

  // ---- Shadows
  const cast = gl.createProgram()
  gl.attachShader(cast, build(gl, gl.VERTEX_SHADER, full)); gl.attachShader(cast, build(gl, gl.FRAGMENT_SHADER, CAST)); gl.linkProgram(cast)
  const C = Object.fromEntries(['form', 'span', 'sunward', 'size', 'thick', 'bottom', 'course'].map(n => [n, gl.getUniformLocation(cast, n)]))
  const slots = [0, 1].map(i => {
    const map = texture(6 + i, T, gl.REPEAT, false)
    gl.texImage2D(T, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    const fb = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, map, 0)
    texture(8 + i, gl.TEXTURE_3D, gl.REPEAT, false)
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, ...grid)
    return {fb, form: '', key: '', used: 0}
  })
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  let clock = 0
  function shadowOf({state: s, x, z, alt}, sun) {
    const own = resolve(s.cloud, s.species, marks(s)), layer = isLayer(s)
    const form = [s.cloud, s.seed, s.species, s.varieties, s.features].join('|'), key = form + sun
    const slot = slots.find(o => o.form === form) ?? slots.reduce((a, b) => a.used <= b.used ? a : b), i = slots.indexOf(slot)
    slot.used = ++clock
    const {span, center} = own, lean = Math.hypot(sun[0], sun[2]) / sun[1]
    // A layer's shadow repeats as the layer does. Any other needs room to lean.
    const course = shapeOf(s.cloud, s.seed, s).extras.course ?? [0, 0, 0, 0], sway = Math.abs(course[0]) * span[0] + 2 * course[1]
    const size = layer ? [span[0], span[2]] : [span[0] + 1.2 * span[1] * lean, span[2] + sway + 1.2 * span[1] * lean]
    const bottom = layer ? 0 : -span[1] / 2
    if (slot.key !== key) {
      gl.activeTexture(gl.TEXTURE8 + i)
      if (slot.form !== form) {
        const wrap = layer ? gl.REPEAT : gl.CLAMP_TO_EDGE
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, wrap)
        gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, ...grid, gl.RED, gl.UNSIGNED_BYTE, shapeOf(s.cloud, s.seed, s).data)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      }
      gl.useProgram(cast); gl.bindFramebuffer(gl.FRAMEBUFFER, slot.fb); gl.viewport(0, 0, 256, 256)
      gl.uniform1i(C.form, 8 + i); gl.uniform3fv(C.span, span); gl.uniform3fv(C.sunward, sun); gl.uniform2fv(C.size, size)
      gl.uniform1f(C.thick, own.extinction * (s.varieties.includes('translucidus') ? own.thin ?? .3 : 1) * .22); gl.uniform1f(C.bottom, bottom); gl.uniform4fv(C.course, course)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(prog)
      slot.form = form; slot.key = key
    }
    // The map is laid out at the height of the middle of the volume, or its
    // bottom for a layer, and is looked up along the sun from the ground.
    const y = alt.base + (center + (layer ? -span[1] / 2 : 0) - alt.y0) * alt.scale
    return {i, cast: [x - sun[0] / sun[1] * y, z - sun[2] / sun[1] * y, 1 / size[0] / alt.scale, 1 / size[1] / alt.scale], layer}
  }
  const U = Object.fromEntries(['cast0', 'cast1', 'lay0', 'lay1', 'sunward', 'zenith', 'horizon', 'ready', 'night', 'relief', 'weight', 'bare', 'globe', 'site', 'box0', 'box1', 'size0', 'size1', 'bend0', 'bend1', 'stand0', 'stand1'].map(n => [n, at(n)]))
  return {
    get settled() { return whole && performance.now() - whole > 900 },
    // under: the clouds that throw a shadow, with the edges of those that are layers.
    // place: the spot on the map below the centre, from placeOf.
    set(under, lamp, {bearing, elevation}, eye, centre, place) {
      jobs.shift()?.(); sharpen()
      const sun = direction(bearing * rad, Math.max(9, elevation) * rad)
      const maps = [null, null]
      for (const u of under) { const m = shadowOf(u, sun); maps[m.i] = {...m, u, weight: Math.min(1, (maps[m.i]?.weight ?? 0) + (u.weight ?? 1))} }
      gl.useProgram(prog)
      maps.forEach((m, i) => {
        gl.uniform4fv(U['cast' + i], m?.cast ?? [0, 0, 0, 0])
        gl.uniform4fv(U['lay' + i], m ? [m.u.edge ?? -1e4, m.u.front ?? 0, m.u.side ?? 0, m.layer ? 1 + (m.u.torn ?? 0) : 0] : [0, 0, 0, 0])
      })
      maps.forEach((m, i) => {
        if (!m) return
        const {state: s, x, z, alt} = m.u, {span, center, rain} = resolve(s.cloud, s.species, marks(s))
        const off = isRoll(s) ? besideRoll(m.u, eye) : Math.hypot(eye[0] - x, eye[2] - z) - .32 * span[0] * alt.scale
        const wet = rain && ['praecipitatio', 'virga'].some(f => s.features.includes(f))
        gl.uniform4f(U['box' + i], x, alt.base - alt.y0 * alt.scale, z, alt.scale)
        gl.uniform4f(U['size' + i], ...span, center)
        gl.uniform4fv(U['bend' + i], shapeOf(s.cloud, s.seed, s).extras.course ?? [0, 0, 0, 0])
        gl.uniform4f(U['stand' + i], alt.base, alt.top, Math.max(1e-3, off), wet ? 1 : 0)
      })
      gl.uniform1f(U.bare, maps.every(m => !m || m.layer && eye[1] > m.u.alt.top && m.u.alt.top > relief) ? 1 : 0)
      gl.uniform4f(U.site, place[0], place[1], Math.cos(place[2]), Math.sin(place[2]))
      // Worked out here, where numbers are exact enough for it.
      const [dx, y, dz] = [eye[0] - centre[0], eye[1], eye[2] - centre[1]], c = dx * dx + dz * dz + y * (y + 2 * EARTH)
      gl.uniform4f(U.globe, centre[0], centre[1], c, c / 2 / EARTH)
      gl.uniform2fv(U.weight, maps.map(m => m?.weight ?? 0))
      gl.uniform3fv(U.sunward, sun); gl.uniform3fv(U.zenith, lamp.zenith); gl.uniform3fv(U.horizon, lamp.horizon)
      const k = ready ? Math.min(1, (performance.now() - since) / 800) : 0
      gl.uniform1f(U.ready, k * k * (3 - 2 * k)); gl.uniform1f(U.relief, relief)
      gl.uniform1f(U.night, nightOf(lamp, elevation))
    }
  }
}
