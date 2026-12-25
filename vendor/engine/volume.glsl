// Shared by the volume builders and the camera pass.
precision highp float;
precision highp sampler3D;
precision highp sampler2D;
uniform sampler3D cells, form, field, lighting;
uniform vec3 span, origin, offset, sun;
uniform float extinction, erosion;
uniform float relief; // how far noise pushes the surface about: low for flat layers
uniform int kind;
uniform vec3 hang;  // what shapes the underside: 1 mamma, 2 asperitas; width and depth, km
uniform vec4 sunk; // where a wall cloud lowers the base. x, z, reach, depth
uniform float rags; // 1 where scraps may float below the condensation level
uniform vec4 anvil; // where the updraught meets the lid, height where ice begins, 0 for none
// Storms: an updraught with an anvil of ice.
bool storm(){return kind==1||kind==6;}
bool blanket(){return kind==5||kind==7||kind==8||kind==9||kind==11||kind==12;}
float textureStrength(){
  if(kind==3)return .132;
  if(kind==4)return .305;
  if(kind==8)return .2;
  if(kind==9)return .3;
  if(kind==11)return .42;
  return 1.;
}
const vec3 UP=vec3(0.,1.,0.);
float sat(float v){return clamp(v,0.,1.);}
vec4 noise3(vec3 p){return textureLod(cells,p+offset,0.);}
float cell(vec4 a){return dot(a.gba,vec3(.64,.265,.095))-.485;}
// A long roll (volutus) lies straight in its volume and bends through the world:
// its slope, then the width, wave number and phase of a slow swing. Over its
// length the Earth falls away a few hundred metres, and it follows.
uniform vec4 course;
bool rolled(){return course.z>0.;}
vec3 bend(float x){return vec3(0.,-x*x/12742.,course.x*x+course.y*sin(course.z*x+course.w));}
vec3 coord(vec3 p){if(rolled())p-=bend(p.x);return (p-origin)/span+.5;}
vec3 world(vec3 uv){vec3 p=(uv-.5)*span+origin;return rolled()?p+bend(p.x):p;}
// The skin of a roll: smooth folds combed along it. Its volume is too coarse
// along its length to hold them, so they are added where it is drawn.
const float FOLDS=.075;
float folds(vec3 p){
  p-=bend(p.x);
  vec4 c=noise3(vec3(.34*p.x+.45*p.y,1.15*p.y,1.15*p.z)),d=noise3(vec3(1.15*p.x,1.9*p.y,1.9*p.z)+.06*(c.rgb-.5));
  return clamp(erosion*relief*(.12*cell(c)+.05*cell(d)+.03*(c.r-.5)),-FOLDS,FOLDS);
}
// Where mamma hang from an anvil: its underside, but not over the updraught
// and not out to the rim, which stays thin, smooth and combed.
float udder(vec3 p){
  if(hang.x!=1.||anvil.w<=0.)return 0.;
  vec2 s=p.xz-anvil.xy;
  float rim=kind==6?length((s+vec2(7.,0.))/vec2(12.5,10.)):length((s+vec2(3.6,0.))/vec2(9.4,6.1));
  return smoothstep(2.6,4.6,length(s))*smoothstep(1.5,-1.5,s.x)*smoothstep(1.04,.62,rim)*smoothstep(8.6,7.8,p.y)*smoothstep(6.,6.9,p.y);
}
vec3 pick(vec2 c){
  vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)+offset);
  q+=dot(q,q.yzx+33.33);
  return fract((q.xxy+q.yzz)*q.zyx);
}
// One wave of an asperitas: a smooth arch from 0 up to 1 at the crest.
float crest(float a,float soft){float s=sin(a);return 1.-(sqrt(s*s+soft*soft)-soft)/(sqrt(1.+soft*soft)-soft);}
// How far the underside hangs down at a point.
float sag(vec2 x){
  vec4 n=noise3(vec3(x.x,2.1,x.y)*.31/hang.y);
  if(hang.x==1.){
    // Mamma: rounded pouches side by side, wide, smooth and full, with narrow
    // creases between them. No two hang alike, and in places they fade out.
    vec2 count=floor(span.xz/hang.y+.5), g=(x/span.xz+.5)*count+.55*(n.rg-.5), c=floor(g);
    float down=0.;
    for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
      vec2 at=c+vec2(i,j);
      vec3 h=pick(mod(at,count));
      vec2 d=g-at-.15-.7*h.xy;
      float r=(anvil.w>0.?.56:.5)+.36*h.z, e=dot(d,d)/(r*r);
      // Round under an anvil, where they are seen from the side as well.
      if(e<1.)down=max(down,pow(1.-e,anvil.w>0.?.72:.5)*(.45+.55*h.z)*(.75+.5*h.x));
    }
    return hang.z*down*smoothstep(.3,.56,noise3(vec3(x.x,.4,x.y)*.085/hang.y).b+.12);
  }
  // Asperitas: a rough sea seen from below. Trains of waves cross at odd angles.
  // Between crests the base arches up smoothly, and along them it is drawn down to
  // an edge, sharp in some places and soft in others. No crest runs far.
  vec4 m=noise3(vec3(x.x,.9,x.y)*.1/hang.y);
  vec2 q=x+hang.y*(2.6*(m.rg-.5)+.2*(n.gb-.5));
  float k=3.14159/hang.y;
  float here=smoothstep(.3,.66,m.b), there=smoothstep(.36,.64,m.a);
  float a=crest(k*(q.x*.3+q.y),mix(.3,.04,here));
  float b=crest(k*1.3*(q.y*.8-q.x*.62)+2.+2.*m.r,mix(.35,.06,there));
  float c=crest(k*2.6*(q.x*.5+q.y*.85)+3.*m.g,.35);
  // They ride on a slower swell of the whole base.
  return hang.z*(a*(.34+.5*here)+b*(.16+.46*there)+.09*c*(.4+here+there)+.8*(m.r-.5));
}
// Arcus: the shelf ahead of a cumulonimbus is laminar, so the low rim of cloud
// beyond the towers on the downwind side keeps its smooth surface. The storm's
// core sits at x 3.4 (see cumulonimbus()).
uniform float front; // 1 where there is an arcus, or a flumen of a supercell. Of a cumulonimbus: 2 for a cauda, 3 for a flumen
float shelfAt(vec3 p){
  if(front<=0.)return 0.;
  // So are the tail of a wall cloud and the bands of air that feed the storm.
  if(front>2.5)return .8*smoothstep(-1.6,-3.,p.z)*smoothstep(2.6,4.6,p.x)*smoothstep(2.6,1.9,p.y);
  if(front>1.5)return .7*smoothstep(-.02,-.2,p.y);
  vec2 s=p.xz-vec2(3.4,0.);
  return smoothstep(3.2,5.,length(s))*smoothstep(1.4,-2.4,s.x)*smoothstep(3.8,2.6,p.y);
}
// The low air that feeds a supercell flows in smoothly.
float calm(vec3 p){return max(smoothstep(.95,.6,p.y)*.6,.6*front*smoothstep(-2.8,-3.9,p.z)*smoothstep(3.5,5.,p.x)*smoothstep(2.9,2.3,p.y));}
// The updraught of a supercell turns as it climbs. Its wall is smooth, and
// shallow grooves wind up round it. x, z: from the axis, which leans downwind.
vec2 fromAxis(vec3 p){return p.xz-vec2(4.6-.112*(p.y-1.9),0.);}
float wound(vec3 p){
  return smoothstep(4.5,3.5,length(fromAxis(p)))*smoothstep(1.,1.8,p.y)*smoothstep(8.,6.4,p.y);
}
float mask(float d){return smoothstep(-.018,.181,d);}
// The anvil of a cumulonimbus is falling ice, like cirrus. Air pours out of the
// updraught into the wind at the lid: a source in a stream, whose streamlines
// are known. Fibres follow them. x: across the flow, y: along it, both km.
const float SOURCE=4.;
float iced(vec3 p){
  if(anvil.w<=0.)return 0.;
  vec2 s=p.xz-anvil.xy;
  // The overshooting top is still bubbling water cloud.
  float fresh=smoothstep(2.6,1.2,length(s))*smoothstep(8.9,9.4,p.y);
  // A supercell pushes a whole dome of it through the lid.
  if(kind==6)fresh=1.25*smoothstep(4.3,3.5,length(s))*smoothstep(9.,9.45,p.y);
  // Downwind of the towers all of it is ice, right down to the underside.
  float low=anvil.z-1.6*smoothstep(3.5,6.5,length(s))*smoothstep(-1.,-4.,s.x);
  return smoothstep(low,low+1.4,p.y)*(1.-.8*fresh);
}
vec2 stream(vec3 p){
  vec2 s=vec2(anvil.x-p.x,p.z-anvil.y);
  return vec2(s.y+SOURCE*atan(s.y,s.x),s.x+SOURCE*log(max(.3,length(s))));
}
vec2 streamWay(vec3 p){
  vec2 s=vec2(anvil.x-p.x,p.z-anvil.y);
  vec2 v=vec2(1.,0.)+SOURCE*s/max(.5,dot(s,s));
  return normalize(v)*vec2(-1.,1.);
}
// Fibres: n is how many times the noise repeats around the updraught, so that
// it closes on itself upwind.
vec4 fibre(vec3 p,vec2 s,float n,float tall,float along){
  return noise3(vec3(s.x*n/(6.28318*SOURCE),(p.y+.05*s.y)*tall,s.y*along));
}
// Ice has no crisp edge. It thins out.
float thaw(float d,float ice){return mix(d,-.018+.199*.62*pow(smoothstep(-.24,.62,d),1.5),ice);}
float macro(vec3 p){
  return (textureLod(form,coord(p),0.).x-.5)*1.68;
}
float structure(vec3 p){
  if(kind==12)return -.5; // falling ice has no solid body
  float base=macro(p), ice=storm()?iced(p):0.;
  if(ice<=0.&&base<-.61&&kind!=7&&kind!=3)return -.5;
  vec4 m=noise3(p*.077);
  vec4 a=noise3(.147*p+.064*(m.brg-.5));
  vec4 b=noise3(.359*p+.046*(a.rab-.5));
  vec4 c=noise3(.782*p+.041*(b.rga-.5));
  if(rolled())return base+erosion*.05*(m.r-.5);
  if(kind==3){
    vec3 q=p;
    // Air follows the wave over the hill: a slight arch, and a surface as
    // smooth as the flow. Relief brings back the combed skin of a roll.
    q.y+=.004*p.x*p.x+.002*p.z*p.z+.02*sin(p.x*1.1+offset.y*6.);
    float d=macro(q+.05*(a.rgb-.5));
    vec4 skin=noise3(vec3(.55*p.x+.4*p.y,1.1*p.y,1.1*p.z)+.05*(b.rgb-.5));
    return d+erosion*(.05*(m.r-.5)+.012*cell(b)+relief*(.1*cell(skin)+.05*cell(c)));
  }
  if(kind==8){
    // Veils (Cs, As, Ns, St): a continuous layer with soft, low-contrast relief.
    vec3 q=p+.22*(a.rgb-.5)+.12*(m.gbr-.5);
    if(hang.x>0.)return max(macro(q),macro(vec3(q.x,p.y+sag(p.xz+.1*(b.rg-.5)*hang.y),q.z)))+relief*.45*(.06*(m.r-.5)+erosion*(.05*cell(b)+.04*cell(c)));
    return macro(q)+relief*(.1*(m.r-.5)+erosion*(.07*cell(b)+.045*cell(c)+.03*(b.r-.5)));
  }
  if(kind==9){
    // Fine cells (Cc): the same breakup at a third of the scale, so grains a
    // few hundred metres across keep their shape.
    vec4 f1=noise3(p*1.9+.05*(c.rgb-.5));
    vec4 f2=noise3(p*4.3+.04*(f1.gba-.5));
    return macro(p+.07*(c.rbg-.5)+.05*(f1.rgb-.5))+.05*(m.r-.5)+erosion*(.055*cell(f1)+.032*cell(f2)+.02*(f2.r-.5));
  }
  if(kind==11){
    // Floccus tufts. The virga below them is falling ice, drawn in trace.glsl.
    vec4 f1=noise3(p*1.9+.05*(c.rgb-.5));
    vec4 f2=noise3(p*4.3+.04*(f1.gba-.5));
    vec3 q=p+.07*(c.rbg-.5)+.05*(f1.rgb-.5);
    float body=macro(q);
    if(hang.x>0.)body=max(body,macro(q+UP*sag(p.xz)));
    // What sheds ice is torn to fleece, and more so towards its foot.
    if(relief>1.)body+=erosion*(relief-1.)*(.16*cell(b)+.2*cell(c)+.17*cell(f1)+.14*cell(f2)+.015);
    return body+.05*(m.r-.5)+erosion*(hang.x>0.?.5:1.)*(.055*cell(f1)+.032*cell(f2)+.02*(f2.r-.5));
  }
  if(kind==4){
    return macro(p+.235*(m.gbr-.5)+.133*(a.rgb-.5))+
           .25*(m.r-.5)+erosion*(.106*cell(a)+.06*cell(b)+.053*cell(c));
  }
  float shelf=kind==1?shelfAt(p):kind==6?calm(p):0.;
  float turning=kind==6?wound(p):0.;
  vec3 q=p+(1.-max(.85*shelf,.75*turning))*(.49*(a.rbg-.5)+.28*(m.gbr-.5));
  float d=macro(q);
  if(kind==7){
    float sea=1.26+1.22*(m.r-.5)+.91*cell(a)-p.y;
    d=max(d,min(sea,p.y+.6));
  }
  // Glaciated tops lose the cauliflower relief and turn smooth and fibrous.
  float lumps=1.;
  if(kind==1&&anvil.w<=0.&&p.y>5.6){
    float frozen=smoothstep(5.6,7.4,p.y);
    vec4 ice=noise3(p*vec3(.038,.58,.21)+.044*(a.grb-.5));
    vec4 hair=noise3(p*vec3(.07,1.3,.55)+.04*(ice.rgb-.5));
    d+=smoothstep(6.4,8.,p.y)*(.3*(ice.r-.5)+.12*cell(ice))+.1*frozen;
    lumps=1.-.95*frozen;
    d*=1.-.45*frozen; // a soft edge
  }
  if(ice>0.){
    // Every fibre is carried its own distance before it evaporates.
    vec2 s=stream(p);
    vec4 f0=fibre(p,s,4.,.75,.012),f1=fibre(p,s+.1*(a.rg-.5),9.,2.3,.018),f2=fibre(p,s+.06*(b.rg-.5),26.,4.2,.03);
    float gone=sat(.5+1.2*(f0.r-.5)+1.*(f1.r-.5)+.4*(f2.r-.5));
    float far=smoothstep(-6.,9.,anvil.x-p.x);
    vec3 from=p+.35*(m.gbr-.5);
    from.xz-=streamWay(p)*gone*mix(.3,1.7,far);
    from.y+=.22*gone*far;
    float v=macro(from)+.12*(f0.g-.5)+.4*cell(f1)+.32*cell(f2)-.04;
    // The far end frays, fibre by fibre.
    // The lowest go first, which leaves a thin tail along the lid.
    float tail=(anvil.x-p.x)*(kind==6?.7:1.);
    v-=smoothstep(4.,14.5,tail)*(.2*gone+.75*max(0.,8.9-p.y))+.8*smoothstep(11.3,14.6,tail);
    // That of a supercell runs out in long wisps, no two of one length.
    if(kind==6)v-=.9*smoothstep(8.5,15.,tail+6.*(f0.b-.5)+7.*(f1.r-.5)+3.*(f2.r-.5));
    // Nothing of it rises past the lid.
    v=min(v,.9*(9.75-p.y)+.25*(f1.g-.5));
    float full=udder(p);
    if(full>0.){
      // Beyond the last of them the anvil frays as before.
      float down=sag(p.xz+.12*(b.rg-.5))*smoothstep(12.,8.,tail);
      v=mix(v,max(v,macro(mix(from,p,smoothstep(9.,5.,tail))+.1*(a.rbg-.5)+UP*down)+.03*cell(b)+.03*(m.r-.5)),full);
    }
    d=mix(d,v,ice);
    lumps=1.-ice;
  }
  if(shelf>0.){
    lumps=min(lumps,1.-.86*shelf);
    d+=shelf*.1*(noise3(vec3(.04*p.x,1.2*p.y,.04*p.z)).r-.5);
    // Its layers lie on each other like plates, and its lower edge is torn.
    if(kind==1)d+=shelf*smoothstep(2.7,1.9,p.y)*(.13*sin(6.28318*(1.55*p.y+.5*(m.r-.5)+.12*(a.g-.5)))+.5*smoothstep(1.1,.4,p.y)*cell(b));
  }
  if(turning>0.){
    // Two grooves climb round it side by side, the way a southern storm turns:
    // clockwise seen from above, as its rain and wall cloud are laid out. They
    // come and go, or the tower would look like a stack of plates.
    vec2 axis=fromAxis(p);
    float at=.8*p.y+2.*atan(axis.y,axis.x)/6.28318+.3*(m.g-.5)+.12*(a.r-.5);
    float wide=.5+.5*cos(6.28318*at), slim=.5+.5*cos(6.28318*(2.*at+.31+.4*m.b));
    d-=turning*(1.-ice)*smoothstep(1.7,2.5,p.y)*(.42*wide*wide*wide+.12*slim*slim)*smoothstep(.22,.58,m.r+.3*(a.g-.5))*smoothstep(3.4,1.9,axis.x);
    lumps*=1.-.85*turning;
  }
  // No crumbs float above the dome.
  if(kind==6)d-=.5*smoothstep(10.2,11.,p.y);
  // Noise shapes the skin of a cloud. It does not seed scraps in the air around it.
  lumps*=relief*smoothstep(-.4,-.03,base);
  d+=lumps*(.58*(m.r-.5)+.52*cell(a)+.23*(a.r-.5))-.2*max(0.,relief-1.);
  d+=erosion*lumps*(.43*cell(b)+.275*cell(c)+.24*(b.r-.5)-.045);
  float under=-.17-p.y;
  if(kind!=0){
    // Steep, so that relief on it stays shallow: the base is level.
    float level=kind==1?3.*(p.y-.4+.14*(m.g-.5)+.06*cell(b)):p.y+.08+.14*(m.g-.5)+.15*cell(b);
    // A supercell's base is higher. What hangs clear below it is left alone,
    // but not under the cloud that rains.
    if(kind==6){
      // Crisp under the updraught, torn and blurred where the rain falls out.
      float wet=smoothstep(2.5,-1.5,p.x);
      level=mix(3.,1.3,wet)*max(p.y-1.25-.12*wet+mix(.1,.75,wet)*(m.g-.5)+mix(.04,.42,wet)*cell(b),.7-p.y-2.*smoothstep(-.8,-2.,p.x));
    }
    if(sunk.z>0.)level+=sunk.w*smoothstep(sunk.z,.6*sunk.z,length(p.xz-sunk.xy));
    return min(d,rags>0.&&storm()?max(level,under):level);
  }
  // The condensation level flattens only the underside.
  float level=p.y+.06+.07*(m.g-.5)+.05*cell(b);
  d=min(d,rags>0.?max(level,under):level);
  return d;
}
