// The light of a flash inside a storm. It replaces main() of trace.glsl, whose
// density it marches, in fewer and longer steps. Red and green are the light of
// the two channels, apart from how bright they are just now, as square roots.
// Alpha is what is left of the light of a bolt behind this much cloud and rain.
uniform vec3 one[2],two[2];
uniform vec4 bolt; // where it leaves the base, and 1 if there is one
uniform vec3 foot;
float away(vec3 p,vec3 a,vec3 b){
  vec3 d=b-a;
  return length(p-a-d*sat(dot(p-a,d)/dot(d,d)));
}
// Light in dense cloud spreads by scattering, and fades with distance. A supercell
// is a far bigger cloud, and its flashes are bigger with it.
float spread(float r){r*=kind==6?.55:.75;return 1.25*exp(-.55*r)/(1.+.55*r*r);}
void main(){
  vec2 uv=(2.*gl_FragCoord.xy-resolution)/resolution.y;
  uv=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*uv;
  vec3 front=vec3(sin(angles.x),0.,cos(angles.x)),right=vec3(front.z,0.,-front.x),up=UP*cos(angles.y)-front*sin(angles.y);
  vec3 rd=normalize(front*cos(angles.y)+UP*sin(angles.y)+tan(fov*.5)*(uv.x*right+uv.y*up));
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+sequence);
  vec2 bounds=intersect(eye,rd),sum=vec2(0.);
  float T=1.,t=bounds.x,pixel=2.*tan(fov*.5)/resolution.y,left=1.,reached=bolt.w>0.?length(.5*(bolt.xyz+foot)-eye):1e6;
  bool passed=false;
  vec3 coarse=span/vec3(10.,7.,10.);
  float vacant=min(.4,.25*min(coarse.x,min(coarse.y,coarse.z)));
  for(int i=0;i<420;i++){
    if(!passed&&t>=reached){left=T;passed=true;}
    if(t>=bounds.y||T<.01)break;
    float ds=.085*(.55+.45*smoothstep(0.,.72,t)+.04*t);
    vec3 open=eye+t*rd;
    if(textureLod(field,coord(open),4.).r<.002){t+=max(ds,vacant);continue;}
    vec3 p=advect(eye+(t+jitter*ds)*rd);
    float d=textureLod(field,coord(p),0.).r-.5;
    if(d<-.24){t+=ds;continue;}
    footprint=t*pixel;
    if(d<.39)d=boundary(p,d,false);
    float k=mask(d);
    if(k>.0002){
      // It comes from within: creases let it out, and what bulges towards the
      // eye stands dark before it.
      float deep=textureLod(field,coord(p),2.5).r-.5,openSky=textureLod(lighting,coord(p),0.).g;
      float out_=mix(.5,1.2,smoothstep(-.15,.3,deep))*mix(1.15,.7,openSky);
      vec2 r=vec2(away(p,one[0],one[1]),away(p,two[0],two[1]));
      float w=T*(1.-exp(-k*extinction*ds));
      sum+=w*out_*exp(-.0062*haze*t)*vec2(spread(r.x),spread(r.y));
      T-=w;
    }
    t+=ds;
  }
  if(!passed)left=T;
  if(bolt.w>0.){
    left*=exp(-.75*rainfall(rd,reached,jitter)-.0062*haze*reached);
    // Rain and wet air around it catch some of its light.
    vec3 d=foot-bolt.xyz,c=eye-bolt.xyz;
    float b=dot(d,rd),dd=dot(d,d),q=sat((dot(c,d)-b*dot(c,rd))/max(1e-4,dd-b*b));
    vec3 at=bolt.xyz+q*d;
    float far=length(cross(at-eye,rd));
    sum.x+=left*.05*exp(-1.6*far)*smoothstep(1.05,.6,q);
  }
  frag=vec4(sqrt(clamp(vec2(sum),0.,1.)),0.,left);
}
