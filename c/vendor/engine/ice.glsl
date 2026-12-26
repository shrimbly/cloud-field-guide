// Two passes over one tile of sky. The first breaks the generating cells into
// fibres; the second lets ice fall from them (see ice.mjs).
precision highp float;
precision highp sampler3D;
uniform sampler3D cells;
uniform sampler2D source;
uniform vec3 offset;
uniform float tile, texel, hook;
uniform vec4 trail;   // length, power, curl, angle
uniform vec4 habit;   // sway, fray, spread, fade
uniform vec4 crystal; // grain, head, onset, curd
out vec4 frag;
// Whole multiples of the tile keep the pattern seamless.
vec4 grain(vec2 uv,float times,float w){return textureLod(cells,vec3(uv.x*times,w,uv.y*times)+offset,0.);}
#ifdef SEED_ICE
void main(){
  vec2 uv=gl_FragCoord.xy*texel;
  vec4 a=grain(uv,5.,.2),b=grain(uv+.0012*(a.gb-.5),13.,.7),c=grain(uv,31.,.45);
  vec2 torn=.09*(a.rg-.5)+.055*(b.rg-.5)+.02*(c.rg-.5);
  float mass=textureLod(source,uv+torn/tile*2.,0.).r;
  // Strands within strands, down to a few tens of metres.
  vec4 d=grain(uv+.0006*(c.gb-.5),53.,.88);
  float fibre=.55*(b.a-.45)+.5*(c.b-.45)+.45*(c.a-.45)+.55*(d.b-.45)+.5*(c.r-.5);
  float k=mass*mix(1.,2.2*pow(clamp(.62+1.5*fibre,0.,1.5),2.6),crystal.x);
  // Unevenness to be combed into fibres: some 25 m across, and some 90 m.
  vec4 e=grain(uv,89.,.15);
  frag=vec4(min(k*.5,1.),.5+.9*(.5*(d.a-.45)+.5*(e.b-.45)),.5+.9*(.5*(c.b-.45)+.5*(b.a-.45)),1.);
}
#else
// A smooth wandering field. The wind has to vary gently: any sharp change
// tears the far end of every streak apart.
float wander(vec2 uv,vec2 k,float phase){
  vec3 o=offset*6.2832+phase;
  return .5*sin(6.2832*dot(uv,k)+o.x)+.3*sin(6.2832*dot(uv,k.yx*vec2(-2.,1.))+o.y)+.2*sin(6.2832*dot(uv,k*vec2(3.,-2.)+vec2(1.,2.))+o.z);
}
// The wind at a place: how far it carries the ice, along and across.
mat2 windAt(vec2 uv){
  float turn=trail.w+habit.x*wander(uv,vec2(1.,1.),0.);
  float len=trail.x*(1.+.35*wander(uv,vec2(2.,-1.),5.))/tile;
  float curl=trail.z*(1.+.45*wander(uv,vec2(1.,-2.),6.));
  vec2 along=vec2(cos(turn),sin(turn));
  return mat2(len*along,len*curl*vec2(-along.y,along.x));
}
vec2 meander(vec2 uv){
  return uv+(.06*vec2(wander(uv,vec2(3.,4.),1.),wander(uv,vec2(4.,-3.),2.))+.006*vec2(wander(uv,vec2(11.,7.),3.),wander(uv,vec2(-8.,13.),4.)))/tile;
}
// The hook: fresh ice falls through the cell's own swirl before the wind takes it.
vec2 carry(float h){return vec2(pow(h,trail.y),pow(h,trail.y+1.)+hook*h*exp(-9.*h));}
void main(){
  vec2 at0=gl_FragCoord.xy*texel,uv=meander(at0);
  // Denser ice is curdled by its own turbulence, which tears the streaks
  // into tufts and hides their direction.
  vec4 j=grain(at0,5.,.33),m=grain(at0+.004*(j.gb-.5),12.,.6),q=grain(at0+.002*(m.gb-.5),29.,.1);
  uv+=crystal.w*(.42*(j.rg-.5)+.26*(m.rg-.5)+.1*(q.rg-.5))/tile;
  mat2 wind=windAt(uv);
  // Seen from any one place a streak is a thin ribbon, so the ice is kept as
  // two sheets, upper and lower: how much there is, and how far it has fallen.
  const int N=240;
  vec2 ice=vec2(0.),fell=vec2(0.);
  for(int i=0;i<N;i++){
    float h=(float(i)+.5)/float(N);
    vec2 back=wind*carry(h);
    // Never step over a cell smaller than the stride.
    float stride=length(wind[0])*trail.y*pow(h,trail.y-1.)/float(N);
    vec3 cell=textureLod(source,uv-back,max(habit.z*h,log2(max(1.,stride/texel)))).rgb;
    float k=cell.r*2.;
    // Each fibre evaporates at its own height, which frays the ends.
    float life=clamp(1.-habit.y*(.55-2.*(cell.b-.5)),.2,1.);
    k*=pow(max(0.,1.-h/life),habit.w)*smoothstep(-.001,crystal.z,h)+crystal.y*exp(-h*h*400.);
    vec2 part=k*vec2(1.-smoothstep(.2,.5,h),smoothstep(.2,.5,h));
    ice+=part;fell+=part*h;
  }
  fell=(fell+vec2(.2,.6)*.3)/(ice+.3);
  ice*=4./float(N);
  // Many cells overlap along a streak and average out. Comb the fibres back in
  // by smearing the unevenness along the way the ice is moving.
  for(int s=0;s<2;s++){
    float h=fell[s];
    // Which way does a streak run through this point? Follow one cell as it falls.
    vec2 lift=wind*(carry(h+.01)-carry(h)),e=vec2(.004,0.);
    vec2 c=uv-wind*carry(h);
    mat2 slope=mat2(uv+e.xy-windAt(uv+e.xy)*carry(h)-c,uv+e.yx-windAt(uv+e.yx)*carry(h)-c)/e.x;
    vec2 way=normalize(inverse(slope)*lift);
    float fine=0.,broad=0.;
    for(int i=-44;i<=44;i++){
      float u=float(i)/45.,w=1.-u*u;
      vec2 at=way*u;
      fine+=w*(textureLod(source,uv-at*(.45/tile),0.).g-.5);
      broad+=w*(textureLod(source,uv-at*(1.6/tile),1.).b-.5);
    }
    float comb=1.+crystal.x*(.22*fine+.17*broad);
    ice[s]*=pow(clamp(comb,0.,2.4),1.8);
  }
  float curd=.75*(j.a-.45)+.75*(m.a-.45)+.5*(q.a-.45);
  ice*=mix(1.,pow(clamp(.8+1.5*curd,.05,2.),1.8),min(1.,crystal.w));
  // Square root keeps the faint ends apart in eight bits.
  ice=sqrt(clamp(ice*.25,0.,1.));
  frag=vec4(ice.x,fell.x,ice.y,fell.y);
}
#endif
