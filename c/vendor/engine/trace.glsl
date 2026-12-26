uniform vec4 hole; // cavum. x,z: middle, z: radius, w: how much longer than wide
uniform vec2 resolution,angles,subpixel;
uniform vec3 eye, zenith,horizon,below,direct,sky,bounce;
uniform float fov, seconds, scattering, rays, haze, halo, exposure, sequence, blend;
uniform sampler2D history;
uniform int quality, diagnostic;
uniform float shade; // below 1 for scud, which hangs in the shadow of other cloud
uniform float reveal, cutPlane, roll;
uniform vec3 flow; // horizontal shear, thermal lift, vorticity

out vec4 frag;

// A soft horizon through the entire lower hemisphere. No surface intersection.
vec3 skyLight(vec3 ray,float mu,out vec3 air){
  float y=ray.y+.047;
  float fall=sqrt(.0009+y*y);
  vec3 high=mix(zenith,horizon,exp(-9.1*fall));
  vec3 low=mix(below,horizon,exp(-6.5*fall));
  vec3 color=mix(low,high,smoothstep(-.09,.06,y));
  float a=max(.0,1.-mu);
  vec3 haloColor=direct*halo;
  color+=haloColor*(.028*exp(-4.9*a)+.152*exp(-30.*a));
  // Wind-streaked vapour at the tropopause. Project a thin shell onto
  // the view sphere, with smooth coordinates even below the horizon.
  vec3 uv=ray*vec3(1.16,5.7,1.85)+eye*.011-vec3(seconds*.00027,0.,0.);
  vec4 a0=noise3(uv*.51);
  vec4 a1=noise3(uv*1.45+.23*(a0.rga-.5));
  vec4 a2=noise3(uv*4.7+.19*(a1.rbg-.5));
  float vapour=smoothstep(.52,.81,a0.r*.53+a1.r*.29+a2.r*.18);
  color+=vapour*(.028+halo*.018)*(direct*.33+sky)*(.43+.57*exp(-9.*abs(y)));
  air=color;
  color+=haloColor*(.34*exp(-170.*a)+1.5*exp(-1470.*a)+7.*exp(-14500.*a));
  float moon=1.-smoothstep(.38,.63,direct.r);
  float disk=smoothstep(.99997-moon*.000076,.999984-moon*.000076,mu);
  return color+direct*42.*disk;
}

// Keep advection bounded. Eddy phases, condensation and edge peel continue
// independently at three scales. The density and light cache move together.
// This is the part of it that needs no noise.
vec3 lean(vec3 p){
  float h=coord(p).y;
  float t=seconds*.018;
  vec3 q=p;
  // Sample backwards along a sheared streamline. Open decks can advect
  // indefinitely, isolated towers taper to zero displacement at the walls.
  // A deck drifts for ever, all of it at one speed. Shear only leans it to and
  // fro: left to add up, it would draw every cloud out into streaks.
  // A layer with a hole in it stays where it is, or the hole would leave.
  float drift=blanket()?.22*sin(t):sin(t)*.84;
  q.x-=flow.x*(drift*(.1+h*h)+(blanket()&&hole.z<=0.?.55*t:0.));
  float spin=rolled()?0.:flow.z*.23*sin(t*.86)*(.4+.7*h);
  q.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*q.xz;
  return q;
}
// How far a point is towards the walls, up to .5. Nothing moves there.
float wallAt(vec3 uv){
  vec3 edge=abs(uv-.5);
  return blanket()?edge.y:max(max(edge.x,edge.y),edge.z);
}
// The rest of it. q: from lean(). w: the noise there.
vec3 stirred(vec3 p,vec3 q,vec4 w){
  vec3 uv=coord(p);
  float h=uv.y,t=seconds*.018;
  float billow=sin(t*1.27+.54*q.x+.75*q.z)-sin(.54*q.x+.75*q.z);
  float layer=kind==3?.33:kind==4?-.52:kind==8?.12:1.;
  q.y-=layer*flow.y*(.22*sin(t*1.67)*(.5+w.r)+.142*billow)*smoothstep(.05,.52,h);
  q+=textureStrength()*(.174+.21*flow.z*sin(.68*t))*(w.rgb-.5);
  q.x+=.09*sin(.017*seconds+.8*p.y);
  if(blanket())q.y+=(kind==8?.05:.34)*min(1.,span.x/21.)*sin(q.x*.43+q.z*.13+seconds*.002);
  return mix(q,p,smoothstep(.396,.499,wallAt(uv)));
}
vec4 swirls(vec3 q){return noise3(q*.126+seconds*vec3(-.0011,-.00053,.00034));}
vec3 advect(vec3 p){
  // Light comes in through the walls, so this is asked for there as well.
  if(wallAt(coord(p))>=.499)return p;
  vec3 q=lean(p);
  return stirred(p,q,swirls(q));
}
// Made by bake.glsl. nearby: the most there is of the cloud within reach of a cell. The
// noise in stirred() moves a point by less than that (see build() in index.mjs). around, in
// larger cells: r is how many of them hold nothing at all, in every direction, in 255ths,
// and g is 1 where no long step can start.
uniform sampler3D nearby,around;
// A layer is one tile that repeats, and the eye finds repeats at once. So the
// sky is cut into ragged patches, and each shows a different part of the tile.
// Rolls only slide along themselves, so they carry on from patch to patch.
uniform vec2 loose;
struct Patches{vec3 weight;vec2 shift[3];float thin;};
vec2 anywhere(vec2 c){
  vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)+offset);
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
Patches patches(vec2 x,float blur){
  Patches o;
  vec4 torn=blur>.5?noise3(vec3(x.x,1.3,x.y)*.16):vec4(.5);
  float size=.66*span.x;
  vec4 n=noise3(vec3(x.x,.37*span.x,x.y)*(.31/span.x));
  vec2 g=x/size+1.1*(n.rg-.5)+.55*(torn.rg-.5);
  vec2 s=vec2(g.x-.57735*g.y,1.1547*g.y),c=floor(s),f=s-c;
  bool low=f.x+f.y<1.;
  vec3 w=low?vec3(1.-f.x-f.y,f):vec3(f.x+f.y-1.,1.-f.y,1.-f.x);
  float top=max(w.x,max(w.y,w.z));
  o.weight=max(vec3(0.),w-top+blur)/blur;
  o.shift[0]=anywhere(low?c:c+1.)*span.xz*loose;
  o.shift[1]=anywhere(c+vec2(1.,0.))*span.xz*loose;
  o.shift[2]=anywhere(c+vec2(0.,1.))*span.xz*loose;
  o.thin=n.b-.5;
  return o;
}
// The patch that shows at a point.
vec3 laid(vec3 p){
  if(!blanket())return p;
  Patches o=patches(p.xz,.2);
  p.xz+=o.weight.x>=1.?o.shift[0]:o.weight.y>=o.weight.z?o.shift[1]:o.shift[2];
  return p;
}
// Width of a pixel at the sample, km. Detail finer than that would only glitter.
float footprint=0.;
float seenAt(float size){return smoothstep(.9*size,.25*size,footprint);}
// Whether a distance that lies between these is surely solid or surely clear.
bool settled(float low,float high){return low>=.181||high<=-.018;}
float boundary(vec3 p,float d,bool fine){
  vec3 scroll=seconds*vec3(-.0031,-.0018,.00048);
  float ice=storm()?iced(p):0.,hair=0.;
  if(ice>0.){
    vec2 s=stream(p);
    vec4 h1=fibre(p,s,55.,3.4,.035);
    vec4 h2=fibre(p,s+.02*(h1.rg-.5),140.,7.5,.07);
    // Some of it is combed, some of it smooth.
    float comb=mix(.2,.7,smoothstep(.36,.62,fibre(p,s,9.,.3,.05).b));
    float firm=udder(p);
    comb*=1.-.85*firm;
    hair=thaw(d+erosion*comb*(.4*cell(h1)+.24*(h1.r-.5)+.26*cell(h2)+.14*(h2.r-.5)),ice*(1.-.8*firm));
    if(ice>.99)return hair;
  }
  if(rolled()){
    if(settled(d-FOLDS-.04,d+FOLDS+.04))return d;
    // The light that reaches it is softer than its folds.
    if(fine)d+=folds(p);
  }
  // How strongly the relief shows here.
  float gain=erosion*textureStrength()*(kind==8?relief:mix(1.,relief,.5));
  // The skin of a storm is seen from far off, where fine relief turns to wool.
  if(storm())gain*=.45;
  // Relief digs into a cloud more than it adds outside it, or crumbs float round it.
  gain*=mix(.4,1.,smoothstep(-.12,.04,d));
  if(kind==1)gain*=1.-.8*shelfAt(p);
  if(kind==6)gain*=1.-max(.6*calm(p),.5*wound(p));
  // Each octave is read only while it can still change what mask() makes of the
  // sum. The numbers are the most an octave can add or take away: change them
  // with the weights below.
  float A=seenAt(.09),B=seenAt(.035),C=fine?seenAt(.014):0.;
  bool plain=ice<=0.&&diagnostic==0;
  float most=.05*B+.042*C,least=.047*B+.04*C;
  if(plain&&settled(d-gain*(.152*A+least),d+gain*(.158*A+most)))return d;
  float ripple=0.;
  if(A>0.){
    vec4 a=noise3(p*1.48+scroll);
    ripple=(.207*cell(a)+.101*(a.r-.5))*A;
    if(B>0.&&!(plain&&settled(d+gain*(ripple-least),d+gain*(ripple+most)))){
      vec4 b=noise3(p*3.84+.047*(a.brg-.5)+scroll*1.72);
      ripple+=.096*cell(b)*B;
      if(C>0.&&!(plain&&settled(d+gain*(ripple-.04*C),d+gain*(ripple+.042*C)))){
        vec4 c=noise3(p*9.5+.052*(b.rab-.5)+scroll*2.96);
        ripple+=(.052*cell(c)+.029*(c.r-.5))*C;
      }
    }
  }
  d+=gain*ripple;
  return ice>0.?mix(d,hair,ice):d;
}

float forwardPhase(float mu,float g){
  float d=1.+g*g-2.*g*mu;
  return (1.-g*g)/(d*sqrt(d));
}
// How far the base hangs down where two patches of a layer blend.
float hung=-10.;
vec3 scatter(vec3 p,float mu,float k,float phase){
  vec3 uv=coord(p);
  vec3 dir=sun/span;
  // Resolve the first two hundred metres at the actual erosion frequency.
  vec3 nearP=p+(storm()?mix(.035,.11,iced(p)):.035)*sun;
  float d=textureLod(field,coord(nearP),0.).r-.5;
  if(quality>0&&abs(d)<.28)d=boundary(nearP,d,false);
  float k1=mask(d);
  float k2=textureLod(field,uv+.128*dir,0.).g;
  vec4 cache=textureLod(lighting,uv+.205*dir,0.);
  float tau=(.014*k+.063*k1+.128*k2)*extinction
            +(1./max(.022,cache.r)-1.)/.24;
  float h=sat((p.y+.22)/(origin.y*2.2));
  vec4 aperture=textureLod(lighting,uv,0.);
  float openSky=aperture.g;
  // Successive orders have shorter effective optical paths and broader lobes.
  float beam=phase*exp(-tau);
  float multiple=(.406+.103*mu)*exp(-.32*tau)+(.221+.02*mu)*exp(-.094*tau)+.068*exp(-.034*tau);
  // Irradiance from illuminated neighbours at two radii. The B channel
  // contains the product of occupied fraction and outgoing radiance.
  vec4 local=textureLod(lighting,uv,2.);
  vec4 wide=textureLod(lighting,uv+UP*.042,3.6);
  float indirect=local.b*.31+wide.b*.52;
  vec3 fill=sky*(.038+.095*h+(.16+.34*h)*openSky)+bounce*(.245+.19*(1.-h));
  float baseLight=kind==4?1.06:.24;
  fill+=aperture.a*baseLight*(bounce*.76+direct*.041+sky*.092);
  // Little light finds its way under a deep cloud.
  float under=storm()?mix(.34,1.,smoothstep(.7,3.6,p.y)):kind==0?mix(.55,1.,smoothstep(.0,.8,p.y)):1.;
  vec3 reflected=(direct*(multiple+indirect)+fill)*under;
  // In frontal light, leave headroom for surface relief. Broadly occluded
  // pockets collect less diffuse light than the sun-facing ridges.
  float back=smoothstep(.03,.91,-mu);
  float relief=mix(.42,1.,openSky);
  float shoulder=mix(1.,.49*relief+.06,back);
  if(blanket())reflected*=kind==9?.68:kind==8&&eye.y>origin.y?.62:.8;
  if(kind==3)reflected*=.66;
  beam*=shade*shade;reflected*=shade;
  if(rags>0.&&kind==8)reflected*=mix(.5,1.,smoothstep(origin.y-1.15,origin.y-.75,p.y));
  // Light from the sides and the ground reaches what hangs down. The creases
  // between stay dark.
  if(hang.x>0.){
    float low=anvil.w>0.?udder(p):smoothstep(origin.y+.35*span.y*.2,origin.y-.1,p.y);
    if(low>0.){
      float down=(hung>-9.?hung:sag(p.xz))/hang.z;
      if(hang.x==2.){
        // The base is lit softly, by three things. Daylight that soaks through the
        // cloud: more where it is thin. Light off the ground, for what faces down.
        // And the brighter air round the horizon, for what leans towards it, most
        // of all on the sun's side.
        // Three heights round the point give the way it faces.
        float reach=.15*hang.y;
        float h0=sag(p.xz+reach*vec2(0.,1.)),h1=sag(p.xz+reach*vec2(.866,-.5)),h2=sag(p.xz-reach*vec2(.866,.5));
        vec2 tip=-vec2(.577*(h1-h2),.667*(h0-.5*(h1+h2)))/reach;
        // Far off, less of each wave is told apart.
        tip*=1.-.7*smoothstep(4.,14.,footprint*resolution.y/(2.*tan(fov*.5)*hang.y));
        vec3 n=normalize(vec3(tip,-1.));
        vec2 to=normalize(sun.xz+1e-4);
        float soaked=exp(-1.45*max(0.,down)), side=.5+.5*dot(n.xz,to);
        vec3 lit=soaked*vec3(.98,1.,1.03)+.27*(-n.y)*vec3(.97,1.,1.01)+.62*side*side*vec3(1.05,1.,.94);
        reflected*=mix(vec3(1.),1.25*lit,low);
      }else
      reflected*=mix(1.,anvil.w>0.?mix(.58,1.42,smoothstep(.05,.75,down)):hang.x==1.?mix(.6,1.17,smoothstep(0.,1.,down)):mix(.62,1.22,smoothstep(-.1,1.1,down)),low);
    }
  }
  return (direct*beam+scattering*reflected*(diagnostic==4&&gl_FragCoord.x<resolution.x*reveal?0.:1.))*shoulder;
}

// Decks of small elements fade into haze sooner, before the march can no
// longer resolve them. The authored decks (21 km and wider) are unchanged.
float reach(){return clamp(span.x/21.,.25,1.);}
vec2 intersect(vec3 p,vec3 rd){
  vec3 box=span;
  if(rolled()){
    // Around the straight part of its course, with room for the swing.
    p.z-=course.x*p.x;rd.z-=course.x*rd.x;
    box.yz+=vec2(1.2,2.*course.y);
  }
  vec3 r=mix(vec3(-1.),vec3(1.),step(0.,rd))/max(abs(rd),vec3(1e-6));
  if(blanket())box.xz=vec2(140.);
  vec3 a=(origin-.5*box-p)*r, b=(origin+.5*box-p)*r;
  vec3 lo=min(a,b),hi=max(a,b);
  return vec2(max(0.,max(lo.x,max(lo.y,lo.z))),min(hi.x,min(hi.y,hi.z)));
}

// Falling ice. The map holds two sheets: how much ice, and how far it fell.
uniform sampler2D ice;
uniform vec4 fall; // top, drop, tile, strength
uniform vec4 blown;  // how far its trails are carried: length, power, curl, angle
uniform sampler2D grains; // the cells it falls from, broken into fibres
// Trails under single tufts: 1 where they are drawn at their true depth, then
// how unevenly they end, how fast they evaporate and how far they diffuse.
uniform vec4 strung;
uniform float second; // height of a second layer above the first, or 0
uniform float tilt;   // how far the second layer is turned, radians
uniform float billow; // 1 for waves across a sheet of ice
uniform float ring;   // 1 where ice crystals ring the sun
uniform float gloom;  // how far a dark layer shuts out the light around the horizon
// Rain or snow under a cloud. x,z: middle, z: radius (0 for everywhere), w: strength.
uniform vec4 rain;
// Heights it falls between, how gently it begins, and 1 for virga, which dries
// up on the way.
uniform vec4 drops;
// Parts too fine, smooth or thin for the volume; see buildForm.
uniform vec4 tube,cap,sail;
// Tuba: a tapering funnel that sways a little as it hangs.
float funnel(vec3 p){
  float f=(tube.z-p.y)/(tube.z-tube.w), size=tube.z-tube.w;
  if(f<-.1||f>1.)return -1.;
  vec2 way=vec2(sin(2.6*f+seconds*.05+offset.x*6.),cos(2.1*f+offset.y*6.)-1.)*.13*size*f;
  float turn=noise3(vec3(p.x*.7,p.y*.9-seconds*.01,p.z*.7)).r-.5;
  float r=size*(.36*exp(-5.*max(0.,f))+.15*(1.-f)+.02)*(1.+.35*turn);
  return min(.16,1.6*(r-length(p.xz-tube.xy-way)))-.12*smoothstep(.8,1.,f);
}
// Pileus: a thin, smooth hood, draped over a summit.
float hood(vec3 p){
  float r=cap.w, wide=2.15*r, R=2.35*r;
  vec3 q=p-vec3(cap.x,cap.y+.1*r-R,cap.z);
  // Its edge is uneven, as the moist layer it forms in is.
  float e=length(q.xz*vec2(1.,1.15))/wide+.22*(noise3(vec3(p.x*.3/r,.4,p.z*.3/r)).r-.5);
  if(e>1.||q.y<0.)return -1.;
  float edge=1.-e*e;
  return min(.016,.1*r*edge-abs(length(q)-R))-.05*(1.-smoothstep(0.,.6,edge));
}
// Velum: a wide, thin, level veil. The towers stand through it.
float awning(vec3 p){
  vec4 n=noise3(vec3(p.x,.6,p.z)*.55/sail.w);
  float e=length((p.xz-sail.xz)*vec2(1.,1.25))/sail.w+.5*(n.r-.5);
  float h=p.y-sail.y-.035*sail.w*(n.g-.5);
  // Thicker than a step of the march, and thin in density instead.
  float t=.03*sail.w*(1.-e*e)*(.6+.8*noise3(vec3(p.x*.12,.2,p.z*.3)).r);
  return e>1.?-1.:min(.003,.35*(t-abs(h)))-.018*smoothstep(.6,1.,e);
}
bool fine(){return tube.z>tube.w||cap.w>0.||sail.w>0.;}
float parts(vec3 p){
  float d=-1.;
  if(tube.z>tube.w)d=funnel(p);
  if(cap.w>0.)d=max(d,hood(p));
  if(sail.w>0.)d=max(d,awning(p));
  return d;
}
// Whether a point is far from all of them, however the air has moved.
bool clearOfParts(vec3 p){
  const float room=1.;
  if(tube.z>tube.w&&p.y<tube.z+room&&length(p.xz-tube.xy)<tube.z-tube.w+room)return false;
  if(cap.w>0.&&length(p-cap.xyz)<2.7*cap.w+room)return false;
  if(sail.w>0.&&abs(p.y-sail.y)<.1*sail.w+room&&length(p.xz-sail.xz)<1.3*sail.w+room)return false;
  return true;
}
// Cavum: the layer has frozen and fallen out of a round patch.
float cleared(vec3 p){
  vec2 q=(p.xz-hole.xy)/vec2(hole.w,1.);
  float e=length(q)/hole.z+.34*(noise3(vec3(p.x*.21/hole.z,.3,p.z*.21/hole.z)).r-.5)+.16*(noise3(vec3(p.x*.8/hole.z,.3,p.z*.8/hole.z)).r-.5);
  return smoothstep(1.06,.9,e);
}
// What fell out: a tuft of ice trailing from the middle of the hole.
float wisp(vec3 rd,float jitter){
  if(hole.z<=0.)return 0.;
  // It sways with the layer it fell from.
  vec3 mid0=vec3(hole.x,origin.y,hole.y), sway=mid0-advect(mid0);
  vec3 size=vec3(.85*hole.w,.34,.62)*hole.z, c=(eye-mid0-vec3(sway.x,-.12*hole.z,sway.z))/size, d=rd/size;
  float a=dot(d,d),b=dot(c,d),q=b*b-a*(dot(c,c)-1.);
  if(q<=0.)return 0.;
  float t0=max(0.,(-b-sqrt(q))/a),len=(-b+sqrt(q))/a-t0,sum=0.;
  if(len<=0.)return 0.;
  // Read the fibres near one level, or a low view would average them out.
  vec3 level=c+clamp(-c.y/(abs(d.y)<1e-4?1e-4:d.y),t0,t0+len)*d;
  for(int i=0;i<20;i++){
    vec3 p=(c+(t0+len*(float(i)+jitter)/20.)*d);
    vec3 s=mix(level,p,.2), u=vec3(s.x-.9*s.y*s.y*sign(-s.y),s.y,s.z+.25*s.x*s.x);
    // Fibres fall from the middle and trail along the hole, each its own way.
    // The same through its whole depth, or they would average out from below.
    vec2 f=vec2(u.x,u.z+.16*sin(2.3*u.x+6.*offset.x)+.3*(noise3(vec3(u.x*.12,.3,u.z*.12)).r-.5));
    float n=.5*noise3(vec3(f.x*.14,.2,f.y*1.3)).r+.5*noise3(vec3(f.x*.2,.6,f.y*3.7)).g+.9*(noise3(vec3(f.x*.34,.1,f.y*9.)).r-.5);
    float tuft=noise3(vec3(p.x*.23,.4,p.z*.31)).b+.5*(noise3(vec3(p.x*.7,.8,p.z*.8)).g-.5);
    float mid=max(0.,1.-dot(p,p)-1.1*max(0.,.62-tuft));
    sum+=(.06+1.5*smoothstep(.45,.7,n))*mid*sqrt(mid);
  }
  return 3.4*len/hole.z*sum/20.;
}
// How much of an open sheet is present here. The viewer gives sheets an edge.
float extent(vec3 p){return 1.;}
vec3 carried(vec3 p){
  if(kind==11)return advect(p);
  p.xz-=seconds*vec2(-.004,.0008);
  return p;
}
// Is there a tuft above the head of this trail? The trail belongs to the patch
// its tuft stands in, and tufts wear thin near a border and in dry regions.
float rooted(vec2 x,float fell,vec2 shift){
  vec2 along=vec2(cos(blown.w),sin(blown.w));
  x-=blown.x*(pow(fell,blown.y)*along+blown.z*pow(fell,blown.y+1.)*vec2(-along.y,along.x));
  Patches o=patches(x,.2);
  float here=0.;
  for(int j=0;j<3;j++)if(distance(o.shift[j],shift)<.001)here=max(here,o.weight[j]);
  return smoothstep(.55,.9,here)*smoothstep(-.06,-.015,.028*span.x*o.thin*mix(.3,1.,loose.x*loose.y));
}
// Virga under a tuft. Every trail is followed back up to the cell it fell from,
// so it begins inside its tuft from wherever it is seen. The ray crosses the
// falling ice in four parts, which gives the tufts something to stand between.
vec3 meetTrails(vec3 rd,int part,vec2 bounds,float jitter){
  const float cut[5]=float[5](0.,.13,.32,.6,1.);
  const int N=18;
  float slant=abs(rd.y)<.004?(rd.y<0.?-.004:.004):rd.y;
  vec2 h=vec2(cut[part],cut[part+1]);
  vec2 ends=(fall.x-fall.y*h-eye.y)/slant;
  if(ends.x>ends.y)ends=ends.yx;
  ends=vec2(max(ends.x,max(0.,bounds.x)),min(ends.y,bounds.y));
  if(ends.x>=ends.y)return vec3(-1.);
  vec3 r0=eye+ends.x*rd,r1=eye+ends.y*rd,a0=carried(r0),a1=carried(r1);
  float turn=blown.w+.3*(noise3(vec3(a0.x*.02,.6,a0.z*.02)).r-.5);
  vec2 along=vec2(cos(turn),sin(turn)),across=vec2(-along.y,along.x);
  float dt=(ends.y-ends.x)/float(N),pixel=2.*tan(fov*.5)/resolution.y;
  float f0=(fall.x-a0.y)/fall.y,f1=(fall.x-a1.y)/fall.y;
  vec2 was=vec2(0.);
  float sum=0.,mean=0.;
  for(int i=-1;i<N;i++){
    float u=(float(i)+jitter)/float(N);
    float f=clamp(mix(f0,f1,u),0.,1.),t=mix(ends.x,ends.y,u);
    vec2 root=mix(a0.xz,a1.xz,u)-blown.x*(pow(f,blown.y)*along+blown.z*pow(f,blown.y+1.)*across);
    vec2 step=root-was;was=root;
    if(i<0)continue;
    Patches o=patches(root,.2);
    float some=smoothstep(-.06,-.015,.028*span.x*o.thin)*smoothstep(0.,.05,f);
    if(some<=0.)continue;
    vec2 at=root/fall.z+.5,dx=step/fall.z;
    vec2 dy=vec2(-step.y,step.x)/max(length(step),1e-5)*max(pixel*t,strung.w*f)/fall.z;
    float k=0.;
    for(int j=0;j<3;j++){
      float w=smoothstep(.55,.9,o.weight[j]);
      if(w<=0.)continue;
      vec3 c=textureGrad(grains,at+o.shift[j]/fall.z,dx,dy).rgb;
      // Each fibre evaporates at its own height, which frays the ends.
      float life=clamp(1.-strung.y*(.5-2.4*(c.b-.5)),.2,1.);
      k+=w*2.*c.r*pow(max(0.,1.-f/life),strung.z)*(1.+1.2*(c.g-.5));
    }
    k*=some;
    sum+=k;mean+=k*t;
  }
  if(sum<=0.)return vec3(-1.);
  mean/=sum;
  return vec3(mean,sum*dt/fall.y*fall.w*extent(eye+mean*rd),.12*fall.w*float(part));
}
// Where a ray meets one sheet, x: distance, y: optical depth, z: ice above.
vec3 meetIce(vec3 rd,int index,vec2 bounds){
  int sheet=index&1;
  // The upper layer is the same map seen from elsewhere, turned a little.
  float top=fall.x+(index>1?second:0.);
  mat2 turned=index>1?mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt)):mat2(1.);
  float slant=abs(rd.y)<.004?(rd.y<0.?-.004:.004):rd.y;
  float y=top-fall.y*(sheet==0?.15:.6),t=0.;
  vec3 raw,p;
  vec2 uv;
  for(int i=0;i<6;i++){
    t=(y-eye.y)/slant;
    if(t<=0.||t>bounds.y)return vec3(-1.);
    raw=eye+t*rd;
    p=carried(raw);
    uv=turned*p.xz/fall.z+(index>1?.21:.5);
    vec4 c=textureLod(ice,uv,7.);
    float lift=.42*(noise3(vec3(p.x*.045,.2,p.z*.045)).r-.5);
    y=mix(y,raw.y-p.y+top+lift-fall.y*(sheet==0?c.g:c.a),.6);
  }
  if(t<bounds.x)return vec3(-1.);
  // The pixel's footprint on the sheet, long towards the horizon.
  float px=t*2.*tan(fov*.5)/resolution.y/fall.z;
  vec2 far=normalize(rd.xz+1e-6);
  vec2 dx=vec2(far.y,-far.x)*px,dy=far*px/max(abs(rd.y),.03);
  vec4 c=vec4(0.),soft=vec4(0.);
  // Thin ice shows a border at once, so its patches melt into each other.
  Patches o=patches(p.xz,.8);
  o.weight*=o.weight;
  o.weight/=o.weight.x+o.weight.y+o.weight.z;
  for(int j=0;j<3;j++)if(o.weight[j]>0.||kind==11){
    vec2 at=uv+turned*o.shift[j]/fall.z;
    vec4 c1=textureGrad(ice,at,dx,dy),c2=textureLod(ice,at+sun.xz*.12/fall.z,4.);
    if(kind==11)o.weight[j]=rooted(p.xz,sheet==0?c1.g:c1.a,o.shift[j]);
    c+=o.weight[j]*c1*c1;soft+=o.weight[j]*c2*c2;
  }
  // Moist and dry regions, larger than the tile, so it never seems to repeat.
  float air=1.;
  if(kind==12)air=mix(.2,1.,smoothstep(.36,.56,noise3(vec3(p.x*.0173,.7,p.z*.0173)).r));
  float some=sheet==0?c.r:c.b,above=sheet==0?.5*soft.r:soft.r+.5*soft.b;
  if(billow>0.)some*=.6+.75*smoothstep(-1.,1.,sin(6.2832*(p.x/1.3+.9*noise3(vec3(p.x*.05,.4,p.z*.05)).r+.25*noise3(vec3(p.x*.2,.4,p.z*.2)).g)));
  // Mamma under dense ice: full, soft pouches with thinner creases between.
  if(hang.x==1.&&some>.002){
    vec2 to=normalize(sun.xz+1e-4)*.2*hang.y, by=vec2(-to.y,to.x)*.6;
    float near=.5*(sag(p.xz+to)+sag(p.xz+to*.4+by)), far=.5*(sag(p.xz-to)+sag(p.xz-to*.4-by));
    float full=.5*(near+far)/hang.z, thick=smoothstep(.004,.05,some);
    some*=mix(1.,.3+1.7*full,thick);
    // The side of a pouch away from the sun lies in its own shade.
    above=mix(above,above*(.55+.8*full)+1.6*max(0.,near-far)/hang.z,thick);
  }
  float path=fall.w*air*extent(raw)/max(abs(rd.y),.1);
  return vec3(t,some*path,above*fall.w*air);
}
vec3 iceLight(float mu,float phase,float above,float own){
  float tau=above/max(.2,sun.y);
  // Seen against the sun, the thickest ice lets least of its light through.
  float beam=phase*exp(-tau-1.3*own);
  tau+=own;
  float multiple=(.406+.103*mu)*exp(-.32*tau)+(.221+.02*mu)*exp(-.094*tau)+.068*exp(-.034*tau)+.16;
  // Thick patches turn grey underneath.
  float grey=mix(mix(.24,.12,smoothstep(.5,.95,mu)),1.,exp(-mix(.5,1.1,smoothstep(.5,.95,mu))*tau));
  return grey*(direct*(beam+scattering*multiple)+scattering*(sky*.27+bounce*.3));
}

// How much rain or snow a ray crosses. It falls in shafts, slanting a little.
float rainfall(vec3 rd,float reach,float jitter){
  if(rain.w<=0.)return 0.;
  float slant=abs(rd.y)<1e-4?1e-4:rd.y;
  vec2 slab=(drops.xy-eye.y)/slant;
  vec2 way=vec2(max(0.,min(slab.x,slab.y)),min(reach,max(slab.x,slab.y)));
  if(rain.z>0.){
    // Wide enough that the shaft fades out by itself before it gets here.
    vec2 o=eye.xz-rain.xy-vec2(.175*(drops.x+drops.y),0.);
    float a=dot(rd.xz,rd.xz),b=dot(o,rd.xz),c=dot(o,o)-rain.z*rain.z*4.,q=b*b-a*c;
    if(q<=0.)return 0.;
    way=vec2(max(way.x,(-b-sqrt(q))/a),min(way.y,(-b+sqrt(q))/a));
  }
  float len=way.y-way.x,sum=0.;
  if(len<=0.)return 0.;
  for(int i=0;i<12;i++){
    vec3 p=eye+(way.x+len*(float(i)+jitter)/12.)*rd;
    p.x-=.35*p.y;
    vec2 at=p.xz-rain.xy;
    float shaft=rain.z>0.?smoothstep(1.35*rain.z,0.,length(at)+rain.z*(kind==6?.5:.9)*(noise3(vec3(p.x,0.,p.z)*.06).r-.5)):1.;
    // Heavy in the middle, and a thin veil far out.
    if(kind==6)shaft*=shaft;
    // The shaft stays under its cloud. Only the streaks in it drift.
    p.x+=seconds*.004;
    float k=noise3(vec3(p.x*.11,p.y*.012,p.z*.11)).g+.5*(noise3(vec3(p.x*.6,p.y*.03-seconds*.01,p.z*.6)).r-.5);
    float here=mix(.3,1.,smoothstep(.36,.62,k))*smoothstep(drops.y,drops.y-drops.z,p.y);
    if(drops.w>0.){
      // Virga: every trail ends at its own height, combed out on the way.
      float f=(p.y-drops.x)/(drops.y-drops.x), end=.2+.75*(noise3(vec3(p.x*.17,.5,p.z*.17)).b-.25);
      here=smoothstep(end,end+.45,f)*smoothstep(.4,.66,k)*1.25;
    }
    sum+=shaft*here;
  }
  return rain.w*len*sum/12.*(1.+drops.w);
}
vec3 integrate(vec3 rd,float mu,float jitter,vec3 background,vec3 air,out float transmittance){
  vec2 bounds=intersect(eye,rd);
  float limit=max(length(origin-eye)+.54*length(span),1.);
  if(blanket()){
    limit=42.*reach();
    bounds.y=min(bounds.y,limit);
  }
  float phase=.22+.335*forwardPhase(mu,.64)+.043*forwardPhase(mu,.89)+.13*forwardPhase(mu,-.28);
  float T=1.;
  vec3 sum=vec3(0.);
  float t=bounds.x;
  float stepSize=quality==2?.023:quality==1?.045:.062;
  float first=0.,pixel=2.*tan(fov*.5)/resolution.y;
  // At the finest step the longest diagonal takes ~930 intervals.
  // Preserve coverage even for a ray starting inside the volume.
  vec3 met[4]=vec3[4](vec3(-1.),vec3(-1.),vec3(-1.),vec3(-1.));
  int sheets=second>0.||strung.x>0.?4:2;
  bool trails=fall.w>0.;
  if(trails){
    for(int i=0;i<sheets;i++)met[i]=strung.x>0.?meetTrails(rd,i,bounds,jitter):meetIce(rd,i,bounds);
    // Nearest first; what was missed goes last.
    for(int i=0;i<sheets;i++)if(met[i].x<0.)met[i].x=1e7;
    for(int i=0;i<sheets-1;i++)for(int j=0;j<sheets-1-i;j++)
      if(met[j].x>met[j+1].x){vec3 swap=met[j];met[j]=met[j+1];met[j+1]=swap;}
  }
  if(kind==12)t=1e6;
  int next=trails?0:sheets;
  // A quarter of a cell of that mip, and less where the volume is large.
  vec3 coarse=span/vec3(10.,7.,10.);
  float vacant=min(.4,.25*min(coarse.x,min(coarse.y,coarse.z)));
  // Below this a point is clear of the cloud, whatever its relief does.
  float skirt=.15*textureStrength()*min(1.48,erosion*.74)+(rolled()?FOLDS:0.),empty=.5-skirt-.016-.004;
  vec3 cellsOf=vec3(textureSize(around,0));
  // Patches change slowly, so one lookup serves a short stretch of the ray.
  Patches o;
  float known=-1.;
  for(int i=0;i<1024;++i){
    bool last=t>=bounds.y||T<.004;
    // Virga and cirrus are met on the way, in order of distance.
    for(;next<sheets&&met[next].x<1e6&&(last||t>=met[next].x);next++){
      vec3 hit=met[next];
      float w=T*(1.-exp(-hit.y));
      first+=w*hit.x;
      vec3 shown=iceLight(mu,phase,hit.z,hit.y);
      // Under a closed layer virga hangs in its shadow, a little darker still.
      if(kind==8)shown=dot(horizon,vec3(.3,.5,.2))*mix(vec3(.48,.49,.51),vec3(.09,.098,.11),gloom);
      else if(kind==5)shown*=.42;
      else if(kind==9)shown*=.85;
      sum+=w*shown;
      T-=w;
    }
    if(last)break;
    // Steps lengthen with distance. For fine cells most of the way to the sheet
    // does not count: sampled only once or twice, they would show moiré.
    float run=kind==9?t-.7*bounds.x:t;
    float ds=stepSize*(.55+.45*smoothstep(.0,.72,t)+.04*run)*(kind==9?.8:kind==8?(hang.x==2.?1.6:2.2):rolled()?1.35:1.);
    if(blanket())ds+=max(.0,run-6.*reach())*.019;
    // A coarse mip that reads nothing means clear air for some way around, so
    // the ray can cross it in long steps.
    if(!blanket()){
      vec3 open=eye+t*rd;
      vec3 at=coord(open);
      vec2 cell=textureLod(around,at,0.).rg;
      if(cell.r>0.&&!rolled()&&!fine()){
        // The steps of the next line, up to where the clear cells end, all at once.
        float clear=cell.r*255.;
        at*=cellsOf;
        vec3 way=rd/span*cellsOf,room=mix(at-floor(at),1.-(at-floor(at)),step(0.,rd))+clear-1.;
        vec3 gap=room/max(abs(way),1e-6);
        float far=min(gap.x,min(gap.y,gap.z));
        if(stepSize*(1.+.04*(t+far))<vacant){far+=t;do t+=vacant;while(t<far);continue;}
      }
      if(rolled()){
        // How far to one side of the roll this is, and how fast the ray closes in.
        float side=abs(open.z-bend(open.x).z)-.4*span.z;
        if(side>0.){t+=max(ds,side/(abs(rd.z)+(abs(course.x)+course.y*course.z)*abs(rd.x)));continue;}
      }
      if(cell.g<1.){
        if(textureLod(field,coord(open),4.).r<.002&&(!fine()||clearOfParts(open))){t+=max(ds,vacant);continue;}
        if(textureLod(field,coord(open),3.).r<.002&&(!fine()||clearOfParts(open))){t+=max(ds,.5*vacant);continue;}
      }
    }
    vec3 p=eye+(t+jitter*ds)*rd;
    if(blanket())p=advect(p);
    else if(wallAt(coord(p))<.499){
      // Most steps beside a cloud meet nothing. Finding that out here spares them the rest.
      vec3 q=lean(p);
      if(textureLod(nearby,coord(stirred(p,q,vec4(.5))),0.).r<empty&&(!fine()||clearOfParts(p))){t+=ds;continue;}
      p=stirred(p,q,swirls(q));
    }
    float seam=0., extra=-1., read=-1.;   // read: the field at p, where it is known already
    if(fine()&&!blanket())extra=parts(p);
    if(hole.z>0.)seam=-.9*cleared(p);
    float gap=seam;
    if(blanket()){
      // Where patches meet, clouds of each shrink away past the border.
      if(t>known){o=patches(p.xz,.2);known=t+.012*span.x;}
      vec3 at=p;
      float best=-9.,sum=0.,sheet=0.;read=-1.;
      for(int j=0;j<3;j++)if(o.weight[j]>0.){
        vec3 q=at+vec3(o.shift[j].x,0.,o.shift[j].y);
        float lost=-.7*(1.-o.weight[j])*(1.-o.weight[j]);
        float found=o.weight[j]>=1.&&o.weight.x+o.weight.y+o.weight.z<=1.?-1.:textureLod(field,coord(q),0.).r,here=found<0.?0.:found+lost;
        sum+=o.weight[j];sheet+=o.weight[j]*(here-lost);
        if(here>best){best=here;p=q;seam=lost;read=found;}
      }
      // An unbroken veil has no gaps to hide a border, so there patches blend.
      if((kind==7||kind==8)&&best!=0.)seam=sheet/sum-best+seam;
      hung=-10.;
      if(hang.x==2.&&max(o.weight.x,max(o.weight.y,o.weight.z))<.999*sum){
        hung=0.;
        for(int j=0;j<3;j++)if(o.weight[j]>0.)hung+=o.weight[j]/sum*sag(at.xz+o.shift[j]);
      }
      seam+=gap;
      // And the whole layer is thicker in some regions than in others.
      if(kind!=8)seam+=(kind==9?.007:.028)*span.x*o.thin*mix(.3,1.,loose.x*loose.y)*min(1.,relief*2.);
    }
    float d=(read<0.?textureLod(field,coord(p),0.).r:read)-.5;
    d+=seam;
    if(d< -skirt-.016&&extra<-.018){
      // Well clear of a layer the field is a fair guide to the way ahead.
      if(blanket()&&d<-.3)ds*=1.+9.*(-.3-d);
      // After erosion and advection d is not a safe distance. Skipping
      // ahead can cross a thin wisp and shift every subsequent sample.
      t+=ds;
      continue;
    }
    footprint=t*pixel;
    if(d<.39&&d>=-skirt-.016)d=boundary(p,d,quality>0);
    d=max(d,extra);
    float k=mask(d);
    if(k>.0002){
      vec3 light=scatter(p,mu,k,phase);
      // Undulatus in a flat, low sheet: thin crests let more light through.
      if(billow>0.&&kind==8)light*=.6+.5*smoothstep(-.8,.8,sin(6.2832*(p.z/.42+1.6*noise3(vec3(p.x*.05,.4,p.z*.05)).r+.2*noise3(vec3(p.x*.22,.4,p.z*.22)).g)));
      // Resolve depth inside saturated fog with a short near-field fade.
      // It keeps eddies visible while flying a few metres from a dense lobe.
      float local=k;
      if(t<1.4){
        vec4 eddy=noise3(p*.93-seconds*.001);
        float wet=smoothstep(.12,.84,.62*eddy.r+.38*eddy.b);
        float nearFade=smoothstep(.16,1.4,t);
        local*=mix(.024+.14*wet,1.,nearFade);
        light*=mix(.54+wet*.87,1.,nearFade);
      }
      float w=T*(1.-exp(-local*extinction*ds));
      first+=w*t;
      sum+=w*light;
      T-=w;
    }
    t+=ds;
  }
  T*=smoothstep(.004,.008,T);
  transmittance=T;
  float travel=first+T*limit;
  // Thin ice is as far away as the ice itself, not the sky seen through it.
  if(kind==11||kind==12)travel=first/max(1.-T,1e-4);
  float fog=1.-exp(-.0062*haze*travel);
  if(blanket())fog=1.-(1.-fog)*(1.-smoothstep(7.*reach(),38.*reach(),travel));
  vec3 rad=mix(sum,air*(1.-T),fog), behind=background;
  // Rain in front of the cloud and rain behind it, each over its own part.
  float wet=1.;
  if(rain.w>0.){
    vec3 grey=dot(horizon,vec3(.3,.5,.2))*vec3(.1,.11,.125)+sky*.07;
    if(T<.99){float near=exp(-rainfall(rd,first/max(1.-T,.01),jitter));rad=mix(grey*(1.-T),rad,near);}
    if(T>.004){wet=exp(-rainfall(rd,rain.z>0.?200.:60.,jitter));behind=mix(grey,behind,wet);}
  }
  rad+=T*behind;
  float ice=wisp(rd,jitter)*(eye.y>origin.y?T:1.);
  if(ice>0.){
    float seen=(1.-exp(-ice))*exp(-.0062*haze*length(eye-vec3(hole.x,origin.y,hole.y)));
    rad=mix(rad,iceLight(mu,phase,0.,ice),seen);T*=1.-seen;transmittance=T;
  }
  transmittance*=wet;
  travel=first+T*limit;
  // Sample actual sun visibility along the camera ray in unoccupied air.
  float len=min(23.,travel);
  if(len>.0&&rays>0.){
    float occluded=0.;
    // A sky of falling ice alone casts no shafts: its volume is empty.
    int n=kind==12?0:quality==2?28:quality==1?16:13;
    for(int i=0;i<28;++i){
      if(i>=n)break;
      vec3 q=eye+len*((float(i)+jitter)/float(n))*rd;
      vec2 interval=intersect(q,sun);
      if(interval.x>=interval.y)continue;
      vec3 uv=coord(laid(advect(q+sun*interval.x)));
      float visibility=textureLod(lighting,uv,.0).r;
      occluded+=(1.-visibility*visibility)*exp(-.093*interval.x);
    }
    float path=occluded*len/float(max(n,1));
    float strength=rays*haze*path;
    float forward=pow(max(0.,mu),8.);
    rad*=exp(-min(1.37,strength*(.079+forward*.103)*(.66+.34*T)*(blanket()?1.:1.-.97*T)));
    rad+=direct*rays*haze*(.0003+.0056*forward)
           *max(0.,len-path)*exp(-.086*path);
  }
  // Ice crystals in a thin veil refract a 22 degree halo around the sun:
  // sharp on the inside, fading outwards, and only where the veil is thin.
  if(ring>0.){
    float thin=4.*T*(1.-T);
    float ang=degrees(acos(clamp(mu,-1.,1.)))-22.3;
    float arc=ang<0.?exp(-ang*ang/.5):.45*exp(-ang*ang/14.)+.55*exp(-ang*ang/1.6);
    rad+=direct*vec3(1.,.93,.86)*thin*arc*.16*smoothstep(.02,.16,rd.y);
  }
  return rad;
}

vec3 labBackground(){
  vec2 xy=gl_FragCoord.xy/resolution, p=(xy-.5)*vec2(resolution.x/resolution.y,1.);
  float dots=1.-smoothstep(.4,1.24,length(mod(gl_FragCoord.xy,28.)-14.));
  float g=exp(-3.7*dot(p,p));
  return vec3(.015,.026,.051)+vec3(.031,.075,.104)*g+vec3(.11,.15,.18)*dots*.70;
}

// SDF isopleths, clipped voxel sections and irradiance with light paths.
vec3 inspectVolume(vec3 rd,float jitter){
  vec2 hit=intersect(eye,rd);
  float t=hit.x,T=1.;
  vec3 result=vec3(0.);
  vec3 cyan=vec3(.16,.7,.99),ivory=vec3(.85,.99,1.),gold=vec3(1.,.42,.095);
  vec3 start=eye;
  float plane=origin.z+(cutPlane-.5)*span.z;
  float crossing=abs(rd.z)>.0001?(plane-eye.z)/rd.z:-1.;
  vec3 hitP=eye+rd*crossing;
  bool cut=diagnostic==2&&cutPlane>0.;
  if(cut&&rd.z>0.)t=max(t,crossing);
  if(cut&&rd.z<0.)hit.y=min(hit.y,crossing);
  vec3 beamDir=normalize(cross(sun,vec3(0.,0.,1.))+vec3(1e-7));
  float q=dot(beamDir,eye-origin);
  float b=dot(beamDir,rd);
  for(int i=0;i<282;i++){
    if(t>=hit.y||T<.006||t>39.)break;
    vec3 v=eye+rd*t;
    if(diagnostic==1){
      float d=macro(v);
      if(d>-.002){
        vec2 e=vec2(.039,0.);
        vec3 n=normalize(vec3(macro(v-e.xyy)-macro(v+e.xyy),
                    macro(v-e.yxy)-macro(v+e.yxy),macro(v-e.yyx)-macro(v+e.yyx))+1e-6);
        float rim=pow(1.-abs(dot(rd,n)),2.);
        float width=max(.002,t/resolution.y)*1.16;
        float h=v.y+.03*v.z;
        float curve=abs(fract(h*12.+.5)-.5)/12.;
        float isoline=1.-smoothstep(width*.11,width*.88,curve);
        float major=1.-smoothstep(width*.18,width,abs(fract(3.*h+.5)-.5)/3.);
        float intensity=pow(max(.0,.5+.5*dot(n,normalize(vec3(.33,.72,-.7)))),2.);
        float edge=exp(-abs(v.y-origin.y-(cutPlane-.5)*span.y)*10.);
        vec3 tint=mix(cyan,ivory,intensity);
        vec3 lit=tint*(.038+intensity*.21+rim*.44)
          +mix(tint,gold,edge)*(isoline*(.5+.37*intensity)+.46*major)+gold*edge*(.65+.3*rim);
        result=lit;T=0.;break;
      }
      t+=max(.003,-d*.65);
      continue;
    }
    float ds=.037+.002*t;
    vec3 p=advect(v+jitter*ds*rd);
    vec3 uv=coord(p);
    float d=textureLod(field,uv,0.).r-.5;
    if(diagnostic==2&&d<-.24){t+=max(ds,-d*.45);continue;}
    if(abs(d)<.35)d=boundary(p,d,true);
    float k=mask(d);
    vec4 cache=textureLod(lighting,uv,0.);
    float depth=(1./max(.015,cache.r)-1.)/.24;
    float vis=exp(-.21*depth);
    vec3 c;
    float tau;
    if(diagnostic==2){
      float rim=smoothstep(.0,.32,d);
      c=mix(cyan*.45,ivory,rim)*(.67+.81*vis);
      c+=gold*.42*cache.b;
      tau=k*ds*1.35;
    }else{
      // A sheet of parallel test rays in the plane spanned by the sun
      // and its projected normal. Beam energy is the cached transmission.
      vec3 orth=cross(beamDir,sun);
      float sheet=exp(-abs(dot(orth,v-origin))*6.);
      float axis=(q+b*t)*5.25;
      float lines=pow(.5+.5*cos(axis*6.283185),9.);
      float lengthwise=dot(sun,v-origin);
      float glint=pow(.5+.5*cos(lengthwise*4.4+seconds*2.2+floor(axis+.5)*17.),7.);
      float leak=exp(-depth);
      float beam=lines*sheet*(.52+1.26*glint)*leak;
      float density=k*8.5;
      float vapour=(.044+.07*sheet)*vis*(1.-k);
      tau=ds*(density+vapour);
      c=mix(vec3(.05,.061,.14),cyan*.59,vis);
      c+=(ivory*.59+gold*.85)*leak*k;
      result+=T*ds*(gold+.28*ivory)*beam*3.14;
    }
    float a=T*(1.-exp(-tau));
    result+=a*c;T-=a;
    t+=ds;
  }
  vec3 color=result+labBackground()*T;
  if(cut&&crossing>=0.){
    vec3 uv=coord(hitP);
    vec2 halfWidth=abs(uv.xy-.5);
    if(max(halfWidth.x,halfWidth.y)<.482){
      // The section is evaluated at the intersection, independent of step jitter.
      vec3 pos=advect(hitP);
      float d=textureLod(field,coord(pos),0.).r-.5;
      if(abs(d)<.38)d=boundary(pos,d,true);
      float rho=mask(d);
      float levels=.5+.5*cos(99.*d);
      float iso=pow(levels,5.);
      vec2 gr=abs(fract(hitP.xy*4.+.5)-.5);
      float grid=(1.-smoothstep(.015,.042,min(gr.x,gr.y)));
      float mark=step(.480,max(halfWidth.x,halfWidth.y));
      vec3 scan=gold*(.11*grid+.015+mark*.52);
      vec3 probe=mix(vec3(.51,.062,.024),gold+.43*ivory,smoothstep(.02,.48,d));
      float weight=rd.z>0.?1.:T;
      color+=weight*scan;
      color=mix(color,probe+iso*.32*ivory+grid*.11,min(.98,weight*(.17+.82*rho)*smoothstep(-.028,.034,d)));
      color+=weight*exp(-abs(d)*72.)*vec3(1.,.65,.27);
    }
  }
  return color;
}

// Compress the upper stops gently. Encode the history before quantization.
vec3 film(vec3 x){
  x*=exp2(exposure);
  vec3 v=x*(1.32*x+.159)/(x*(1.32*x+.95)+.224);
  return pow(max(v,vec3(0.)),vec3(.48));
}
void main(){
  vec2 uv=(2.*(gl_FragCoord.xy+subpixel)-resolution)/resolution.y;
  uv=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*uv;
  vec3 front=vec3(sin(angles.x),0.,cos(angles.x));
  vec3 right=vec3(front.z,0.,-front.x);
  vec3 up=UP*cos(angles.y)-front*sin(angles.y);
  vec3 rd=normalize(front*cos(angles.y)+UP*sin(angles.y)+tan(fov*.5)*(uv.x*right+uv.y*up));
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+sequence);
  float mu=clamp(dot(rd,sun),-1.,1.);
  vec3 air;
  vec3 bg=skyLight(rd,mu,air);
  // Under a dark layer the horizon is dim as well.
  if(gloom>0.&&eye.y<origin.y){
    vec3 dim=dot(horizon,vec3(.3,.5,.2))*mix(vec3(.5,.53,.57),vec3(.2,.215,.235),gloom);
    bg=mix(bg,dim,min(1.,gloom*1.5)*smoothstep(.3,.02,rd.y));
    air=mix(air,dim,min(1.,gloom*1.5));
  }
  // A milky veil pales the sky down to the horizon.
  if(gloom<0.&&eye.y<origin.y){
    vec3 milk=dot(horizon,vec3(.3,.5,.2))*vec3(.92,.98,1.06);
    bg=mix(bg,milk,-gloom*smoothstep(.35,.0,rd.y));
    air=mix(air,milk,-gloom*smoothstep(.35,.0,rd.y));
  }
  float transmittance=0.;
  vec3 color;
  float edgeX=gl_FragCoord.x-resolution.x*reveal;
  if(diagnostic>=5&&edgeX<0.){
    color=labBackground();
  }else if(diagnostic>0&&diagnostic<4&&edgeX<0.){
    color=inspectVolume(rd,jitter);
  }else{
    vec3 rad=integrate(rd,mu,jitter,bg,air,transmittance);
    vec2 edge=gl_FragCoord.xy/resolution-.5;
    color=film(rad*(1.-.47*dot(edge,edge)));
  }
  if(diagnostic>0&&reveal>0.&&reveal<1.&&abs(edgeX)<1.)color=vec3(1.);
  vec4 old=textureLod(history,gl_FragCoord.xy/resolution,0.);
  frag=mix(vec4(color,transmittance),old,blend)+vec4(vec3((jitter-.5)/255.),0.);
}
