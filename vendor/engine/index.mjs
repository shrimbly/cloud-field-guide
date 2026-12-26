import {clouds, lighting, scene, direction, frame, rad, resolve,marks} from './library.mjs';
import {makeSamples,makeProbe} from './samples.mjs';
import {grid} from './forms.mjs';
import {iceStyle,sourceSize} from './ice.mjs';
import {shapeOf,shapeReady} from './shapes.mjs';
import {flashAt,flashes,place,ribbons} from './lightning.mjs';
export {flashAt,flashes} from './lightning.mjs';
export {clouds, lighting, scene, frame, direction, orbit, defaults, classification, resolve, marks, varietiesFor, featuresFor, given, homes, NEEDS} from './library.mjs';
export {genera, species, varieties, features, admits, exclusive, clash} from './taxonomy.mjs';
const header='#version 300 es\n';
const vertex=header+`
void main(){
  gl_Position=vec4(gl_VertexID==1 ? 3. : -1.,gl_VertexID==2 ? 3. : -1.,0.,1.);
}`;
const finish=header+`
precision highp float;
uniform highp sampler2D imageTex;
uniform vec2 resolution;
uniform float filtering;
uniform vec2 emitter;
uniform vec3 shaft;
out vec4 frag;
#ifdef LIGHTNING
// Lightning: its light in the cloud (see lightning.glsl) and the strength of each part.
uniform highp sampler2D glowTex;
uniform vec2 flash;
uniform vec3 tint;
uniform float exposure;
// film() in trace.glsl, and the light that gives a colour. A flash is added to
// the light, so that it shows in the shade and hardly at all in the sun.
vec3 film(vec3 x){return pow(max(x*(1.32*x+.159)/(x*(1.32*x+.95)+.224),vec3(0.)),vec3(.48));}
vec3 unfilm(vec3 c){
  vec3 v=min(pow(max(c,vec3(0.)),vec3(1./.48)),vec3(.97)),a=1.32*(1.-v),b=.159-.95*v;
  return (sqrt(b*b+.896*a*v)-b)/(2.*a);
}
#endif
vec3 denoise(vec2 uv,vec3 center){
  // Range-weighted neighbours reduce the dither during single-sample motion.
  vec3 sum=center;
  float total=1.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    if(x==0&&y==0)continue;
    vec3 next=textureLod(imageTex,uv+vec2(x,y)/resolution,0.).rgb;
    vec3 delta=next-center;
    float w=1./(1.+dot(delta,delta)*17.);
    sum+=w*next;
    total+=w;
  }
  return sum/total;
}
// Supplement the 3D haze integral with higher-frequency shafts at openings.
// Use actual camera transmittance, never the brightness of a sunlit surface.
vec3 lightShafts(vec2 uv,float noise){
  vec2 ray=emitter-uv;
  float r=length(ray*vec2(resolution.x/resolution.y,1.));
  if(shaft.r<=.0||r>.96)return vec3(0.);
  float stop=min(.99,.41/max(r,.001));
  float flux=0.;
  float lod=clamp(log2(resolution.y*.0018),.0,3.);
  for(int i=0;i<22;i++){
    float t=(float(i)+noise)/22.;
    vec2 p=uv+ray*(t*stop);
    float aperture=textureLod(imageTex,p,lod).a;
    float base=textureLod(imageTex,p,lod+4.).a;
    flux+=max(0.,aperture-.83*base)*(.4+t);
  }
  return shaft*(flux/22.)*exp(-4.6*r)*(1.-smoothstep(.68,.96,r));
}
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec3 image=textureLod(imageTex,uv,0.).rgb;
  vec3 soft=textureLod(imageTex,uv,1.35).rgb;
  vec3 bloom=textureLod(imageTex,uv,3.).rgb*.64+textureLod(imageTex,uv,5.).rgb*.36;
  float grain=fract(52.982*fract(dot(gl_FragCoord.yx,vec2(.06711056,.00583715))))-.5;
  vec3 glow=max(bloom-.57,0.)*.21;
  if(filtering>0.)image=mix(image,denoise(uv,image),filtering);
  vec3 beams=lightShafts(uv,grain+.5);
  image+=.33*(1.-filtering)*(image-soft)+(glow+beams)*(1.-image);
#ifdef LIGHTNING
  vec4 lit=textureLod(glowTex,uv,0.);
  float lift=dot(lit.rg*lit.rg,flash)*exp2(exposure);
  if(lift>.0005)image+=film(unfilm(image)+lift*tint)-film(unfilm(image));
#endif
  frag=vec4(image+grain*.009,1.);
}`;
// The channel of a bolt, a pixel or so wide with a faint glow around it.
const boltVertex=header+`
layout(location=0) in vec4 at;
out vec2 side;
void main(){side=at.zw;gl_Position=vec4(at.xy,0.,1.);}`;
const boltFragment=header+`
precision highp float;
uniform highp sampler2D glowTex;
uniform vec2 resolution;
uniform float strength,thick;
in vec2 side;
out vec4 frag;
void main(){
  float d=side.x/thick,k=(exp(-d*d*1.4)+.13*exp(-abs(d)*.75)*smoothstep(7.,3.,abs(d)))*side.y*strength*textureLod(glowTex,gl_FragCoord.xy/resolution,0.).a;
  frag=vec4(k*vec3(.93,.95,1.),k);
}`;
const cellBytes=1738459;            // the size of cells.gz
// Every renderer needs the same files, so each is fetched once.
const files=new Map();
function source(name,arrived){
  if(!files.has(name)){
    const file=read(name,arrived);
    files.set(name,file);
    file.catch(()=>files.delete(name));
  }
  return files.get(name);
}
async function read(name,arrived){
  let response=await fetch(new URL(name,import.meta.url));
  if(!response.ok)throw Error('Cloud Lab could not load '+name);
  if(arrived&&response.body){
    let come=0;
    response=new Response(response.body.pipeThrough(new TransformStream({transform(part,out){
      come+=part.length;arrived(Math.min(1,come/cellBytes));out.enqueue(part);
    }})));
  }
  if(!name.startsWith('cells'))return response.text();
  return unpack(new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
}
// The noise is stored channel by channel, each value less the one before it along
// x, then y, then z (see noise.mjs). That halves the file, and nothing is lost.
export function unpack(b,n=96){
  const out=new Uint8Array(b.length),line=n,sheet=n*n,all=n*n*n;
  for(let c=0;c<4;c++){
    const a=b.subarray(c*all,(c+1)*all);
    for(let i=sheet;i<all;i++)a[i]+=a[i-sheet];
    for(let i=0;i<all;i++)if(i%sheet>=line)a[i]+=a[i-line];
    for(let i=0;i<all;i++)if(i%line)a[i]+=a[i-1];
    for(let i=0;i<all;i++)out[4*i+c]=a[i];
  }
  return out;
}
const shapeSize=[160,112,160],lightSize=[96,72,96];

// The renderer owns its WebGL2 context. No DOM, input events or animation loop.
// Genera whose precipitation falls in shafts rather than all over.
const cloudShafts=new Set(['cumulus','cumulonimbus']);
// Atlas varieties defined by transparency scale the extinction directly.
function optical(v){return v.includes('opacus')?2.4:1;}
// general: always draw with the camera pass that can do every kind. It suits small
// pictures of many different clouds, where a pass of its own costs more than it saves.
// arrived: told how much of the largest file has come, from 0 to 1.
// first: the scene that will be drawn first, so that its camera pass can be compiled
// while the noise is still on its way.
export async function createCloudRenderer(canvas,{general=false,arrived,first}={}){
  const gl=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,
    preserveDrawingBuffer:true,powerPreference:'high-performance'});
  if(!gl)throw Error('Cloud Lab needs WebGL 2. Enable graphics acceleration and reload.');
  const noise=source('cells.gz?v=1',arrived);
  noise.catch(()=>{});              // it is waited for below
  const [shared,bake,trace,fall,spark]=await Promise.all(['volume.glsl','bake.glsl','trace.glsl','ice.glsl','lightning.glsl'].map(name=>source(name)));
  const resources=[];
  function make(type){
    const id=gl['create'+type]();
    resources.push(()=>gl['delete'+type](id));
    return id;
  }
  // Compiling is started and finished separately, so that the browser can do it
  // in the background in between.
  function compile(fragment,name,vert=vertex){
    const prog=make('Program'), shaders=[];
    for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,src);
      gl.compileShader(sh);
      gl.attachShader(prog,sh);
      shaders.push(sh);
    }
    gl.linkProgram(prog);
    return {prog,name,shaders};
  }
  const program=(...source)=>link(compile(...source));
  function link({prog,name,shaders}){
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){
      for(const sh of shaders)if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(name+' shader '+gl.getShaderInfoLog(sh));
      throw Error(name+' '+gl.getProgramInfoLog(prog));
    }
    for(const sh of shaders)gl.deleteShader(sh);
    const uniforms={};
    for(let i=0;i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS);++i){
      const {name,type}=gl.getActiveUniform(prog,i);
      const location=gl.getUniformLocation(prog,name);
      uniforms[name]=[location,type];
    }
    return (values)=>{
      gl.useProgram(prog);
      for(const [key,[loc,type]] of Object.entries(uniforms)){
        const value=values[key];
        if(value===undefined)throw Error('Missing uniform '+key);
        if(type===gl.FLOAT)gl.uniform1f(loc,value);
        else if(type===gl.FLOAT_VEC4)gl.uniform4fv(loc,value);
        else if(type===gl.FLOAT_VEC3)gl.uniform3fv(loc,value);
        else if(type===gl.FLOAT_VEC2)gl.uniform2fv(loc,value);
        else gl.uniform1i(loc,value);
      }
    };
  }
  // A camera pass made for one kind of cloud, without the construction views, is
  // faster than the one that can draw everything, and quicker to compile.
  const parallel=general?null:gl.getExtension('KHR_parallel_shader_compile'), own=new Map();
  const only=(source,kind)=>source.replace('uniform int kind;',`const int kind=${kind};`).replace('uniform int quality, diagnostic;','uniform int quality;\nconst int diagnostic=0;');
  // Starts compiling the pass of a kind. Returns it once that is done, or null.
  function passOf(kind,wait){
    if(!own.has(kind))own.set(kind,compile(header+only(shared+trace,kind),'Cloud '+kind));
    let pass=own.get(kind);
    if(typeof pass!=='function'){
      if(!wait&&!gl.getProgramParameter(pass.prog,parallel.COMPLETION_STATUS_KHR))return null;
      own.set(kind,pass=link(pass));
    }
    return pass;
  }
  // What a scene does not use is a constant in a pass made for that scene, and so is the
  // quality. A GPU then leaves it out of the loop instead of asking at every step.
  const none=v=>v<=0, last=v=>v[3]<=0, zero=v=>v.every(x=>x===0), UNUSED={hole:v=>v[2]<=0,strung:v=>v[0]<=0,second:none,billow:none,ring:none,rain:last,course:v=>v[2]<=0,sunk:v=>v[2]<=0,rags:none,front:none,hang:v=>v[0]===0,anvil:last,gloom:v=>v===0,fall:last,shade:v=>v===1,roll:v=>v===0,tube:zero,cap:zero,sail:zero};
  const real=x=>Number.isInteger(+x)?`${+x}.`:String(+x), fitted=new Map(), KEEP=16;
  function constants(values){
    const found={quality:`const int quality=${values.quality};`};
    for(const name in UNUSED)if(UNUSED[name](values[name])){
      const v=values[name], type=v.length?'vec'+v.length:'float';
      found[name]=`const ${type} ${name}=${v.length?`${type}(${Array.from(v,real)})`:real(v)};`;
    }
    return found;
  }
  const fit=(source,fixed)=>source.replace(/^uniform (\w+) ([\w, ]+);/gm,(line,type,names)=>{
    const all=names.split(',').map(n=>n.trim()), left=all.filter(n=>!fixed[n]);
    return left.length===all.length?line:[...left.length?[`uniform ${type} ${left.join(',')};`]:[],...all.filter(n=>fixed[n]).map(n=>fixed[n])].join('\n');
  });
  // The pass for a scene, or null while it is not there. ask: start compiling it.
  function fittedTo(kind,values,known,ask){
    const fixed=constants(values), id=[kind,known,...Object.values(fixed)].join();
    let pass=fitted.get(id);
    if(!pass){
      if(!ask)return null;
      fitted.set(id,pass=compile(header+(known?`#define ${known}\n`:'')+fit(only(shared+trace,kind),fixed),'Fitted cloud '+kind));
      if(fitted.size>KEEP){const [oldest,{prog}]=fitted.entries().next().value;fitted.delete(oldest);gl.deleteProgram(prog);}
    }
    if(!pass.use){
      if(!gl.getProgramParameter(pass.prog,parallel.COMPLETION_STATUS_KHR))return null;
      pass.use=link(pass);
    }
    return pass;
  }
  let ready=!parallel;   // whether the last still view had its passes
  let every;
  const integrator=(kind,pass)=>parallel&&!pass?passOf(kind,true):every??=program(header+shared+trace,'Cloud');
  // All of them start compiling at once, and the browser goes on with that while the
  // noise arrives. Only then are they waited for.
  const begun=[compile(header+'#define BUILD_FIELD\n'+shared+bake,'Structure'),compile(header+shared+bake,'Sunlight'),
    compile(header+'#define SEED_ICE\n'+fall,'Ice cells'),compile(header+fall,'Falling ice'),compile(finish,'Lens')];
  if(parallel&&first)passOf(resolve(first.cloud,first.species,marks(first)).kind);
  const cells=await noise;
  const [prepare,illuminate,seedIce,dropIce,finishFrame]=begun.map(link);
  // Lightning is prepared the first time a storm may have some.
  const sparks=new Map();
  let bolt,glow,strikes;
  function sparkOf(kind){
    if(!sparks.has(kind))sparks.set(kind,compile(header+only(shared+trace.slice(0,trace.lastIndexOf('void main(){'))+spark,kind),'Lightning '+kind));
    let pass=sparks.get(kind);
    if(typeof pass!=='function'){
      if(parallel&&!gl.getProgramParameter(pass.prog,parallel.COMPLETION_STATUS_KHR))return null;
      sparks.set(kind,pass=link(pass));
    }
    return pass;
  }
  // While there is a flash, the lens pass that knows about it takes over.
  let finishFlash;

  const V=gl.TEXTURE_3D,T=gl.TEXTURE_2D,F=gl.FRAMEBUFFER;
  function bind(unit,target,texture){
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(target,texture);
  }
  function texture(unit,target,mips,repeat=false){
    const id=make('Texture');
    bind(unit,target,id);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(!repeat)for(const dim of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])
      gl.texParameteri(target,dim,gl.CLAMP_TO_EDGE);
    return id;
  }
  texture(0,V,false,true);
  gl.texImage3D(V,0,gl.RGBA8,96,96,96,0,gl.RGBA,gl.UNSIGNED_BYTE,cells);
  texture(1,V,false);
  gl.texStorage3D(V,1,gl.R8,...grid);
  function volume(unit,size,format){
    const tex=texture(unit,V,true);
    gl.texStorage3D(V,1+Math.floor(Math.log2(Math.max(...size))),format,...size);
    return {tex,size};
  }
  const field=volume(2,shapeSize,gl.RG8), light=volume(3,lightSize,gl.RGBA8);
  const layers=make('Framebuffer');
  const attachments=[0,1,2,3].map(i=>gl.COLOR_ATTACHMENT0+i);
  // Asking for the status waits for everything the GPU still has to do, so it is
  // asked now and not while a volume is built on the way to another cloud.
  gl.bindFramebuffer(F,layers);
  for(const {tex} of [field,light]){
    for(let a=0;a<4;a++)gl.framebufferTextureLayer(F,attachments[a],tex,0,a);
    if(gl.checkFramebufferStatus(F)!==gl.FRAMEBUFFER_COMPLETE)
      throw Error('Cannot render volume slices on this WebGL device.');
  }
  const targets=[0,1].map(()=>{
    const fb=make('Framebuffer'),tex=texture(4,T,true);
    gl.bindFramebuffer(F,fb);
    gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,tex,0);
    return {fb,tex};
  });
  gl.bindFramebuffer(F,null);
  gl.disable(gl.DITHER);
  const triangle=()=>gl.drawArrays(gl.TRIANGLES,0,3);
  function* bakeVolume({tex,size},unit,use,params){
    const values={...params,texel:size.map(x=>1/x)};
    for(let z=0;z<size[2];z+=4){
      if(z%32===0){
        if(z)yield;
        gl.bindFramebuffer(F,layers);
        gl.drawBuffers(attachments);
        gl.viewport(0,0,size[0],size[1]);
      }
      for(let a=0;a<4;a++)gl.framebufferTextureLayer(F,attachments[a],tex,0,z+a);
      values.slice=z;
      use(values);
      triangle();
    }
    yield;
    gl.bindFramebuffer(F,null);
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.generateMipmap(V);
  }

  // Falling ice: the cells (5), the cells broken into fibres (6) and the ice
  // that has fallen from them (7).
  const sharp=gl.getExtension('EXT_texture_filter_anisotropic');
  const iceSize=canvas.width<=480?1024:2048;
  const cellsMap=texture(5,T,false,true);
  gl.texStorage2D(T,1,gl.R8,sourceSize,sourceSize);
  const [grains,streaks]=[6,7].map(unit=>{
    const tex=texture(unit,T,true,true),fb=make('Framebuffer');
    gl.texStorage2D(T,1+Math.log2(iceSize),gl.RGBA8,iceSize,iceSize);
    if(sharp)gl.texParameterf(T,sharp.TEXTURE_MAX_ANISOTROPY_EXT,8);
    gl.bindFramebuffer(F,fb);
    gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,tex,0);
    gl.bindFramebuffer(F,null);
    return {tex,fb,unit};
  });
  function* bakeIce(style,map,offset){
    bind(5,T,cellsMap);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    gl.texSubImage2D(T,0,0,0,sourceSize,sourceSize,gl.RED,gl.UNSIGNED_BYTE,map);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);
    const values={cells:0,offset,tile:style.tile,texel:1/iceSize,hook:style.hook,trail:[style.length,style.power,style.curl,style.angle],
      habit:[style.sway,style.fray,style.spread,style.fade],crystal:[style.grain,style.head,style.onset,style.curd]};
    for(const [use,{tex,fb,unit},from] of (style.strung?[[seedIce,grains,5]]:[[seedIce,grains,5],[dropIce,streaks,6]])){
      gl.bindFramebuffer(F,fb);
      use({...values,source:from});
      gl.viewport(0,0,iceSize,iceSize);
      triangle();
      gl.bindFramebuffer(F,null);
      bind(unit,T,tex);
      gl.generateMipmap(T);
      yield;
    }
  }

  let lobes,extras,measureState,points,style;
  let formKey='',fieldKey='',lightKey='',previous='',stood='',offset,sequence=0,size='',pending=null;
  // Builds the volumes of a scene, those that are not there yet, and pauses
  // between pieces of work. A key is cleared while its volume is unfinished.
  function* build(s){
    const {cloud,seed,erosion,density,elevation,bearing}=s;
    const {span,center,extinction,kind,anvil=[0,0,0,0],relief=1,thin=.3,hang=[0,1,0]}=resolve(cloud,s.species,marks(s));
    const sheer=s.varieties.includes('translucidus')?thin:optical(s.varieties);
    const formID=[cloud,seed,s.species,s.varieties,s.features].join('|');
    if(formID!==formKey){
      const form=shapeOf(cloud,seed,s);
      formKey='';
      offset=form.offset;
      lobes=form.lobes;
      extras=form.extras;
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage3D(V,0,0,0,0,...grid,gl.RED,gl.UNSIGNED_BYTE,form.data);
      style=iceStyle(cloud,s.species,s.varieties,s.features);
      yield;
      if(style)yield* bakeIce(style,form.map,offset);
      formKey=formID;
    }
    const sun=direction(bearing*rad,elevation*rad);
    const common={span,kind,anvil,relief,hang,sunk:extras.sunk??[0,0,0,0],course:extras.course??[0,0,0,0],rags:s.features.includes('pannus')||s.cloud==='cumulonimbus'&&s.features.includes('cauda')?1:0,front:s.cloud==='cumulonimbus'&&s.features.includes('flumen')?3:s.cloud==='cumulonimbus'&&s.features.includes('cauda')?2:s.features.includes('arcus')||s.features.includes('flumen')?1:0,origin:[0,center,0],offset,sun,extinction:extinction*density*sheer,
      erosion,cells:0,form:1,field:2,lighting:3,history:4};
    const fieldID=[formID,erosion].join();
    if(fieldID!==fieldKey){
      for(const unit of [1,2,3]){
        gl.activeTexture(gl.TEXTURE0+unit);
        // Open layers repeat; trace.glsl hides it.
        const wrap=[5,7,8,9,11,12].includes(kind)?gl.REPEAT:gl.CLAMP_TO_EDGE;
        gl.texParameteri(V,gl.TEXTURE_WRAP_S,wrap);
        gl.texParameteri(V,gl.TEXTURE_WRAP_R,wrap);
      }
      fieldKey='';
      yield* bakeVolume(field,2,prepare,common);
      fieldKey=fieldID;
    }
    yield;
    const lightID=[fieldID,elevation,bearing,density].join();
    if(lightKey!==lightID){
      lightKey='';
      yield* bakeVolume(light,3,illuminate,common);
      lightKey=lightID;
    }
    return {common,lightID};
  }
  function volumes(s){
    pending=null;
    const work=build(s);
    for(;;){const {done,value}=work.next();if(done)return value;}
  }
  // Gets ready to draw a scene, one short piece of work a call. True once
  // draw() has nothing left to build or compile for it.
  function warm(options={}){
    const s=scene(options), id=JSON.stringify([s.cloud,s.seed,s.species,s.varieties,s.features,s.erosion,s.density,s.elevation,s.bearing]);
    // Compiling goes on in the background, alongside the rest.
    const pass=parallel&&passOf(resolve(s.cloud,s.species,marks(s)).kind);
    if(!shapeReady(s.cloud,s.seed,s))return false;
    if(pending?.id!==id)pending={id,work:build(s)};
    if(!pending.done){pending.done=pending.work.next().done;return false;}
    return !parallel||!!pass;
  }
  // known: a name to define in a pass made for the scene, for what the caller can promise.
  // Without one, no such pass is started.
  // adrift: the camera moves so little between frames that they are still averaged.
  function draw(options={},camera,time=0,{quality=1,accumulate=true,history=.88,lightning=0,ground,known='',adrift=false}={}){
    const s=scene(options);
    const {cloud,seed,erosion,density,elevation,bearing,wind,scattering,rays,haze,exposure}=s;
    const {span,center,extinction,kind,anvil=[0,0,0,0],relief=1,thin=.3,shade=1,hang=[0,1,0],hole=[0,0,0,1],...own}=resolve(cloud,s.species,marks(s));
    // Rain reaches the ground, virga does not. Layers trail theirs as ice (see ice.mjs).
    const wet=s.features.includes('praecipitatio'), dry=s.features.includes('virga')&&cloudShafts.has(clouds[cloud].taxon.genus);
    const rain=wet||dry?own.rain??[0,0,0,0]:[0,0,0,0], drops=[...own.drops??(rain[2]>0?[-.24,1.5,.3]:[-.95,1,.4]),dry?1:0];
    const sheer=s.varieties.includes('translucidus')?thin:optical(s.varieties);
    // Ice veils ring the sun; clouds of droplets do not. Dark layers shut out the horizon.
    const genus=clouds[cloud].taxon.genus, ring=genus==='cirrostratus'||genus==='cirrus'?1:0;
    const gloom=cloud==='nimbostratus'?1:kind===8&&genus!=='cirrostratus'?s.varieties.includes('translucidus')?.12:s.varieties.includes('opacus')?.85:.4:genus==='cirrostratus'?-.65:genus==='cirrus'||genus==='cirrocumulus'?-.3:0;
    const lamp=lighting[s.lighting];
    const w=canvas.width,h=canvas.height;
    const {position,yaw,pitch,fov,roll=0}=camera??frame(cloud,w/h,s.species,bearing,marks(s));
    const {common,lightID}=volumes(s), {sun}=common;
    const res=[w,h].join();
    if(res!==size){
      for(const {tex} of targets){
        bind(4,T,tex);
        gl.texImage2D(T,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.generateMipmap(T);
      }
      size=res;
    }
    const stand=[position,yaw,pitch,fov].join(), id=[lightID,s.lighting,scattering,rays,haze,exposure,s.shear,s.lift,s.swirl,s.pass,s.reveal,s.slice,roll,s.assembly,res,quality].join();
    if(id!==previous||stand!==stood&&!adrift||!accumulate||s.pass>=5)sequence=0;
    previous=id;stood=stand;
    const write=targets[sequence%2],read=targets[1-sequence%2];
    gl.viewport(0,0,w,h);
    bind(4,T,read.tex);
    gl.bindFramebuffer(F,write.fb);
    const values={...lamp,...common,ice:7,grains:6,strung:style?.strung?[1,style.fray,style.fade,style.spread]:[0,0,0,0],fall:style?[style.top,style.drop,style.tile,style.gain*(kind===12?extinction*density*sheer:density)]:[0,1,1,0],second:style?.second??0,blown:style?[style.length,style.power,style.curl,style.angle]:[0,1,0,0],ring,gloom,rain,drops,hole,tube:extras.tube??[0,0,0,0],cap:extras.cap??[0,0,0,0],sail:extras.sail??[0,0,0,0],shade,tilt:s.varieties.includes('radiatus')?.3:s.varieties.includes('duplicatus')?.85:.35,billow:style?.waves??(cloud==='stratus'&&s.varieties.includes('undulatus')?1:0),loose:[s.varieties.includes(s.cloud==='cirrostratus'?'undulatus':'radiatus')?0:1,s.varieties.includes('undulatus')&&s.cloud!=='cirrostratus'?0:1],resolution:[w,h],angles:[yaw,pitch],eye:position,fov:fov*rad,
      subpixel:[(sequence*.754877666+.5)%1-.5,(sequence*.56984029+.5)%1-.5],
      sequence:(sequence*.61803398875)%1,blend:Math.min(history,sequence/(sequence+1)),
      quality,roll,flow:[s.shear,s.lift,s.swirl],diagnostic:s.pass,reveal:s.reveal,cutPlane:s.slice,
      seconds:time*wind,scattering,rays,haze:haze*lamp.mist,exposure};
    let best=null;
    if(parallel&&!s.pass&&quality<2){
      // Both are made while the view is still, and tried on one pixel: a browser may leave
      // a part of the work until a pass is first used, and that must not be on the move.
      if(quality===1)ready=true;
      if(quality===1)for(const q of [0,1]){
        const it=fittedTo(kind,{...values,quality:q},known,known!=='');
        if(it&&!it.tried){it.tried=true;gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,1,1);it.use({...values,quality:q});triangle();gl.disable(gl.SCISSOR_TEST);}
        ready&&=!!it;
      }
      best=fittedTo(kind,values,known);
    }
    (best?best.use:integrator(kind,s.pass))(values);
    triangle();
    measureState={...common,cutPlane:s.slice,diagnostic:s.pass};
    if(s.pass>=5){
      points??=makeSamples(gl,make,program,header,shared);
      points(lobes,{...measureState,eye:position,angles:[yaw,pitch],fov:fov*rad,
        roll,resolution:[w,h],assembly:s.assembly,reveal:s.reveal});
    }
    gl.bindFramebuffer(F,null);
    bind(4,T,write.tex);
    gl.generateMipmap(T);
    const pass=lightning>0&&flashes(cloud,s.species)&&!s.pass?sparkOf(kind):null, now=pass&&flashAt(cloud,s.species,seed,time);
    // The eye is used to the light there is, so by night a flash need not be as bright.
    const bright=now?lightning*(.2+.5*Math.min(2.6,lamp.direct[1])):0;
    // It looks white by day and blue beside the moon.
    const day=Math.min(1,lamp.direct[1]/2), tint=[.42+.51*day,.66+.3*day,1];
    if(now)drawGlow(pass,now,values,{position,yaw,pitch,fov,roll},ground??drops[0],id+(adrift?'':stand));
    const plane=2*Math.tan(fov*rad*.5);
    const horizontal=sun[0]*Math.sin(yaw)+sun[2]*Math.cos(yaw);
    const depth=horizontal*Math.cos(pitch)+sun[1]*Math.sin(pitch);
    const x=sun[0]*Math.cos(yaw)-sun[2]*Math.sin(yaw);
    const y=sun[1]*Math.cos(pitch)-horizontal*Math.sin(pitch);
    const q=Math.max(.01,depth)*plane;
    const emitter=[.5+(x*Math.cos(roll)+y*Math.sin(roll))*h/(q*w),.5+(y*Math.cos(roll)-x*Math.sin(roll))/q];
    const edge=Math.min(emitter[0],emitter[1],1-emitter[0],1-emitter[1]);
    const energy=!(s.pass&&s.reveal>=1)&&depth>0?Math.min(1,Math.max(0,edge*8))*rays*haze*lamp.halo:0;
    const shaft=lamp.direct.map(c=>Math.sqrt(c)*energy*1.54);
    (now?finishFlash??=program(finish.replace(header,header+'#define LIGHTNING\n'),'Lens with lightning'):finishFrame)({imageTex:4,resolution:[w,h],emitter,shaft,filtering:quality===0?.74:0,glowTex:8,exposure,tint,flash:now?[2*bright*now.a,2*bright*now.b]:[0,0]});
    triangle();
    if(now?.bolt>.004)drawBolt(now.bolt*Math.min(1,.55+.4*bright),{position,yaw,pitch,fov,roll},w,h);
    sequence++;
    return canvas;
  }
  // The light in the cloud is soft, so it is drawn at a third of the size.
  function drawGlow(pass,now,values,camera,ground,view){
    const w=Math.ceil(canvas.width/3),h=Math.ceil(canvas.height/3);
    if(!glow){
      const fb=make('Framebuffer'),tex=texture(8,T,false);
      glow={fb,tex,size:'',passes:0};
    }
    const size=[w,h].join();
    if(glow.size!==size){
      bind(8,T,glow.tex);
      gl.texImage2D(T,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(F,glow.fb);
      gl.framebufferTexture2D(F,gl.COLOR_ATTACHMENT0,T,glow.tex,0);
      glow.size=size;glow.view='';
    }
    if(strikes?.id!==now.id)strikes={id:now.id,...place(now,{lobes,eye:camera.position,rain:values.rain[2]>0?values.rain:[2,0,2.5,0],top:values.drops[1]+.35,ground})};
    const key=now.id+view;
    glow.passes=glow.view===key?glow.passes+1:0;glow.view=key;
    const {first,second,strike,from,to}=strikes;
    bind(8,T,null);
    gl.bindFramebuffer(F,glow.fb);
    gl.viewport(0,0,w,h);
    // Frames of one flash are averaged, which takes the grain out.
    if(glow.passes){gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendColor(0,0,0,Math.max(.15,1/(glow.passes+1)));gl.blendFunc(gl.CONSTANT_ALPHA,gl.ONE_MINUS_CONSTANT_ALPHA);}
    pass({...values,resolution:[w,h],'one[0]':first.flat(),'two[0]':second.flat(),bolt:strike?[...from,1]:[0,0,0,0],foot:to??[0,0,0]});
    triangle();
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(F,null);
    bind(8,T,glow.tex);
    gl.viewport(0,0,canvas.width,canvas.height);
  }
  function drawBolt(strength,camera,w,h){
    bolt??={use:program(boltFragment,'Bolt',boltVertex),array:make('VertexArray'),buffer:make('Buffer')};
    const thick=Math.max(.8,h/900),data=ribbons(strikes.paths,camera,[w,h],7*thick);
    if(!data.length)return;
    gl.bindVertexArray(bolt.array);
    gl.bindBuffer(gl.ARRAY_BUFFER,bolt.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
    gl.enable(gl.BLEND);
    // Alpha is the sky that shows through, which a bolt stands in front of.
    gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_COLOR,gl.ZERO,gl.ONE_MINUS_SRC_ALPHA);
    bolt.use({glowTex:8,resolution:[w,h],strength,thick});
    gl.drawArrays(gl.TRIANGLES,0,data.length/4);
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.bindVertexArray(null);
  }
  function still(options,camera,time=0,samples=8){
    for(let i=0;i<samples;i++)draw(options,camera,time,{quality:2,accumulate:i!==0,history:1});
    return canvas;
  }
  let read;
  function profile(){
    if(!measureState)return null;
    read??=makeProbe(gl,make,program,header,shared);
    return {lobes,...read(measureState)};
  }
  return {get fitted(){return ready;},draw,still,warm,profile,dispose(){for(const release of resources.splice(0))release();}};
}
