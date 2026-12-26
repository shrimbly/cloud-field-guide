uniform vec3 texel;
uniform float slice;
layout(location=0) out vec4 a;
layout(location=1) out vec4 b;
layout(location=2) out vec4 c;
layout(location=3) out vec4 d;

#ifdef NEARBY
// What there is around small cells of a cloud with sides, for trace.glsl to cross clear air
// by. Each takes four passes: the first looks at the field, the others go along x, y and z.
uniform int pass;
uniform ivec3 widen; // 0, or how many cells the air can carry a point by
uniform sampler3D most;
const int FAR=15;
vec4 sampleVolume(vec3 uv){
  ivec3 at=ivec3(uv/texel);
  if(widen.x>0){
    // Cells of 2 x 2 x 2: the most of the field in one, or in those within reach of it.
    float m=0.;
    if(pass==0)for(int i=0;i<8;i++)m=max(m,texelFetch(field,at*2+ivec3(i&1,i>>1&1,i>>2),0).r);
    else{
      int axis=pass-1;
      ivec3 end=textureSize(most,0)-1;
      for(int i=-widen[axis];i<=widen[axis];i++){ivec3 q=at;q[axis]=clamp(q[axis]+i,0,end[axis]);m=max(m,texelFetch(most,q,0).r);}
    }
    return vec4(m,0.,0.,1.);
  }
  // Cells of 4 x 4 x 4. r: how many cells away the nearest is that has any of the coarse
  // mips which the long steps go by. g: 1 where both mips have some all through the cell.
  if(pass==0){
    // Between the middles of a mip it changes evenly, so the corners of a cell are its extremes.
    float some=0.,least=1.;
    for(int i=0;i<8;i++){
      vec3 p=uv+(vec3(i&1,i>>1&1,i>>2)-.5)*texel;
      float a=textureLod(field,p,4.).r;
      some=max(some,a);least=min(least,min(a,textureLod(field,p,3.).r));
    }
    return vec4(some<.0015?float(FAR)/255.:0.,least>.0025?1.:0.,0.,1.);
  }
  ivec3 end=textureSize(most,0)-1;
  int axis=pass-1;
  float near=float(FAR);
  for(int i=-FAR;i<=FAR;i++){
    ivec3 q=at;q[axis]+=i;
    if(q[axis]>=0&&q[axis]<=end[axis])near=min(near,max(float(abs(i)),texelFetch(most,q,0).r*255.));
  }
  return vec4(near/255.,texelFetch(most,at,0).g,0.,1.);
}
#elif defined(BUILD_FIELD)
vec4 sampleVolume(vec3 uv){
  vec3 p=world(uv),edge=abs(uv-.5);
  float f=structure(p);
  if(blanket()){
    // The fine relief does not repeat by itself. Towards an edge, fade into
    // what lies beyond the opposite one.
    vec3 far=-sign(uv-.5)*span;
    vec2 w=.5*smoothstep(vec2(.4),vec2(.5),edge.xz);
    if(w.x>0.)f=mix(f,structure(p+vec3(far.x,0.,0.)),w.x);
    if(w.y>0.){
      float g=structure(p+vec3(0.,0.,far.z));
      if(w.x>0.)g=mix(g,structure(p+vec3(far.x,0.,far.z)),w.x);
      f=mix(f,g,w.y);
    }
  }
  float wall=blanket()?edge.y:max(max(edge.x,edge.z),edge.y);
  f=mix(f,-.5,smoothstep(.456,.498,wall));
  float ice=storm()?iced(world(uv)):0.;
  return vec4(sat(f+.5),mask(ice>0.?thaw(f,ice*(1.-.8*udder(world(uv)))):f),0.,1.);
}
#else
float densityAt(vec3 uv,float lod){
  return textureLod(field,uv,lod).g;
}
vec4 sampleVolume(vec3 uv){
  // Exponentially expanding light cone, evaluated even in clear air. Its
  // shadow footprint is later integrated along the line of sight for shafts.
  vec3 v=uv, dir=sun/span;
  float tau=0., s=.063;
  for(int i=0;i<15;++i){
    tau+=s*densityAt(uv+dir*(.49*s),max(0.,float(i)*.28-.8));
    if(tau*extinction>85.)break;
    uv+=dir*s;
    s*=1.304;
  }
  tau*=extinction;
  // Elevation-dependent ambient occlusion from a widening sky cone.
  vec3 up=UP/span;
  float cover=.31*densityAt(v+up*.11,1.)+.30*densityAt(v+up*.32,2.)
             +.23*densityAt(v+up*.74,3.)+.16*densityAt(v+up*1.54,4.);
  float openSky=exp(-3.8*cover);
  float mass=densityAt(v,1.);
  float reflected=mass*(exp(-.21*tau)*.67+.33*exp(-.047*tau));
  // Side and lower hemisphere visibility keeps the underside modelled
  // when the upper cone is completely blocked by a thick cloud deck.
  vec3 side=normalize(vec3(sun.x,.001,sun.z))/span;
  float lower=.26*densityAt(v-up*.12,1.)+.28*densityAt(v-up*.29,2.)
      +.24*densityAt(v+side*.38-up*.16,2.)+.22*densityAt(v+side*.89-up*.3,3.);
  return vec4(1./(1.+.24*tau),openSky,reflected,exp(-4.15*lower));
}
#endif
void main(){
  vec3 v=vec3(gl_FragCoord.xy,slice+.5)*texel;
  a=sampleVolume(v);
  v.z+=texel.z;b=sampleVolume(v);
  v.z+=texel.z;c=sampleVolume(v);
  v.z+=texel.z;d=sampleVolume(v);
}
