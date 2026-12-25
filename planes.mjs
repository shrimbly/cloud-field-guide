// Airliners at cruising height, at their real size and speed, with the vapour
// trails that show where they are: from the ground a plane itself is a few pixels. The
// trails are a little bolder than in life.
// They keep to airways that lie still over the land, so the camera can fly up to one.
import {LEVEL} from './ground.mjs'

const rad = Math.PI / 180, EARTH = 6371
const SPEED = .25               // km a second, 900 km/h
const SEEN = 130                // how far off a plane or its trail is still drawn, km
const MOST = 6                  // how many can be in view at once
const foot = .3048e-3           // km
// Airways: the compass bearing they are flown on, the point they pass (km across and
// ahead of the opening view), the flight level, how far apart the planes are and the
// longest trail, km. `first` is where one of them is as the app opens, from that point.
// As in the real sky, those bound east fly at odd levels and those bound west at even.
const HEADING = 325             // the compass bearing of +z (HOME in core.mjs)
const AIRWAYS = [
  {bearing: 38, by: [0, 42], level: 370, gap: 104, trail: 34, first: -2},
  {bearing: 218, by: [0, 58], level: 340, gap: 128, trail: 17, first: -46},
  {bearing: 284, by: [-14, 26], level: 380, gap: 142, trail: 26, first: 62}
].map(a => { const b = (a.bearing - HEADING) * rad; return {...a, way: [Math.sin(b), Math.cos(b)], up: a.level * 100 * foot - LEVEL} })
const chance = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) }

// Beside a storm there is always one, for its size: it skims past in front of the anvil,
// a little higher than the top, and is in view as the camera arrives.
const STORMS = ['cumulonimbus', 'supercell']
const past = ({x, z, alt, since = 0}) => ({by: [x, z - 4], way: [Math.cos(.12), Math.sin(.12)], up: Math.min(12.5, Math.max(10.9, alt.top + 1)), gap: 64, trail: 30, first: -7 - since * SPEED})
const ramp = (v, a, b) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k) }
const CLEAR = 20                // how far from a storm the airways pass, km

// Where the plane `k` of an airway is, in the world.
const place = ({by, way, up, gap, first}, k, t, centre) => {
  const s = first + t * SPEED + k * gap, x = by[0] + way[0] * s, z = by[1] + way[1] * s
  // Level flight follows the ball of the Earth, as the land does.
  return {s, at: [x, centre ? up - ((x - centre[0]) ** 2 + (z - centre[1]) ** 2) / 2 / EARTH : up, z]}
}
// The planes near an eye at a time, nearest first. `at` is in the world, km. `under`: the
// clouds on show, with how much of each is there. `kept` stays whatever happens.
export function planesAt(t, eye, centre, under = [], kept) {
  const out = [], storms = under.filter(u => STORMS.includes(u.state.cloud))
  const add = (lane, key, weight) => {
    const {by, way, gap, trail} = lane, flown = lane.first + t * SPEED, near = (eye[0] - by[0]) * way[0] + (eye[2] - by[1]) * way[1]
    for (let k = Math.ceil((near - SEEN - flown) / gap); k <= Math.floor((near + SEEN + trail - flown) / gap); k++) {
      const {s, at} = place(lane, k, t, centre), d = at.map((v, i) => v - eye[i]), id = `${key}|${k}`
      // The same plane always gets the same trail.
      const long = trail * (.6 + .4 * chance(key.length, k)), back = Math.min(long, Math.max(0, d[0] * way[0] + d[2] * way[1]))
      const off = Math.hypot(d[0] - way[0] * back, d[1], d[2] - way[1] * back), shown = id === kept?.id ? 1 : weight(at, long)
      if (off < SEEN && shown > .01) out.push({id, lane, k, at, way, long, flown: s, beat: chance(k, key.length), off, weight: shown})
    }
  }
  // No airway leads through a storm.
  const clear = (way) => (at, long) => storms.reduce((w, {x, z, weight = 1}) => {
    const dx = x - at[0], dz = z - at[2], along = Math.max(-long, Math.min(0, dx * way[0] + dz * way[1]))
    return w * (1 - weight * (1 - ramp(Math.hypot(dx - along * way[0], dz - along * way[1]), CLEAR - 6, CLEAR)))
  }, 1)
  AIRWAYS.forEach((a, i) => add(a, 'airway'.padEnd(7 + i, '+'), clear(a.way)))
  // Two pictures of one storm, as in a change of light, share its plane.
  const beside = new Map()
  for (const u of storms) { const key = `storm ${u.x} ${u.z} ${u.since ?? 0}`; beside.set(key, [u, Math.min(1, (beside.get(key)?.[1] ?? 0) + (u.weight ?? 1))]) }
  for (const [key, [u, weight]] of beside) add(past(u), key, () => weight)
  // The one that is followed is there even when its storm has gone.
  if (kept && !out.some(p => p.id === kept.id)) {
    const {s, at} = place(kept.lane, kept.k, t, centre)
    out.push({...kept, at, flown: s, off: 0, weight: 1})
  }
  return out.sort((a, b) => a.off - b.off).slice(0, MOST)
}
// Where a plane is by now, over level ground.
export const planeNow = (plane, t) => place(plane.lane, plane.k, t).at

export const PLANES = `
uniform vec3 beam;                       // the light of the sun up there
uniform int flying;
uniform vec3 flyAt[${MOST}];             // from the eye, km
uniform vec4 flyWay[${MOST}];            // the way it goes, how long its trail is, and how far it has flown
uniform vec2 flyLook[${MOST}];            // how much of it is there, and 1 while it flashes
// An airliner 63 m long and 60 m across, in metres: x to its right, z ahead.
float blade(float u,float along,float across,float span,float lead,float sweep,vec2 chord,float thick){
  float k=clamp(u/span,0.,1.),c=mix(chord.x,chord.y,k)*.5;
  vec3 d=vec3(u-span,(abs(along-lead+c+sweep*k*span)-c)*.85,abs(across)-thick*(1.-.6*k));
  return length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.);
}
float airliner(vec3 p){
  float s=clamp(p.z,-29.,28.6),aft=smoothstep(-8.,-29.,s),nose=clamp((s-20.)/11.5,0.,1.),r=2.9*(1.-.86*aft)*sqrt(1.-nose*nose);
  float d=length(p-vec3(0.,1.9*aft,s))-r,u=abs(p.x);
  d=min(d,blade(u,p.z,p.y+1.6-.0022*u*u,30.,11.,.62,vec2(12.,2.2),.55));
  d=min(d,blade(u,p.z,p.y-1.6,9.8,-22.,.68,vec2(6.2,2.2),.3));
  if(p.y>0.)d=min(d,blade(p.y,p.z,p.x,11.,-17.,.8,vec2(8.5,3.2),.35));
  vec3 q=vec3(u-9.9,p.y+3.1,p.z-clamp(p.z,4.,9.));
  return min(d,length(q)-1.75);
}
// Lays the planes and their trails over c. open: how much light the clouds let
// through. ground: how far off the land is. px: the angle of a pixel.
vec3 planes(vec3 rd,vec3 c,float open,float ground,float px){
  float b=dive(rd);
  // The nearest comes first in the list, and is laid on last.
  for(int i=flying-1;i>=0;i--){
    vec3 w=flyAt[i],u=vec3(flyWay[i].x,0.,flyWay[i].y);
    float along=dot(rd,u),D=max(1e-5,1.-along*along),rw=dot(rd,w),uw=dot(u,w);
    float k=(uw-along*rw)/D,t=(rw-along*uw)/D;           // km behind the plane, and from the eye
    float len=flyWay[i].z,m=max(0.,t)*px;
    vec4 mark=vec4(0.);float far=t;
    // The trail: two at first, one from each engine, that spread into one and thin out.
    vec3 aside=cross(rd,u)/sqrt(D);
    float x=-dot(w,aside);
    if(t>0.&&k>-.1&&k<len&&abs(x)<.9+2.*m){
      float at=flyWay[i].w-k,old=max(0.,k),r=.0015+.029*old/pow(1.+old,.42);
      x+=r*(1.5*(noise(vec2(at*1.1,3.))-.5)+.8*(noise(vec2(at*3.7,9.))-.5))*smoothstep(.5,6.,old);
      float wide=max(r,.8*m),two=.0099*(u.z*aside.x-u.x*aside.z);
      vec2 e=vec2(x-two,x+two)/wide;e=exp(-e*e);
      float lumps=mix(1.,.45+1.1*noise(vec2(at*2.3,x/r*.7+20.)),smoothstep(.3,5.,old));
      // Close by, fresh trails are a string of puffs.
      lumps*=mix(1.,.35+1.3*noise(vec2(at*110.,x/r*.8+5.)),smoothstep(.004,.0008,m)*smoothstep(.03,.1,old));
      float thick=2.4*(e.x+e.y)*(r/wide)/(1.+.09*old)*lumps/max(.3,sqrt(D));
      thick*=smoothstep(.015,.08,k)*smoothstep(len,len*.45,k+(noise(vec2(at*.8,31.))-.5)*len*.25);
      // Ice shines towards the sun, and is evenly white elsewhere.
      float glow=max(0.,dot(rd,sunward));
      mark=vec4(film(beam*(.32+.5*pow(glow,9.))+skylight*.85),1.-exp(-thick));
    }
    // The plane itself, once the ray comes near it.
    float near=rw*px*1000.;
    vec3 miss=(rd*rw-w)*1000.;
    float reach=36.+3.*near;
    if(rw>.02&&dot(miss,miss)<reach*reach){
      vec3 right=vec3(u.z,0.,-u.x),o=vec3(dot(miss,right),miss.y,dot(miss,u)),d=vec3(dot(rd,right),rd.y,along);
      float s=-36.,best=1e3,to=s;
      for(int j=0;j<56;j++){
        float gap=airliner(o+d*s);
        if(gap<best){best=gap;to=s;}
        if(gap<.02||s>36.)break;
        s+=max(gap*.8,.05);
      }
      float cover=best<.03?1.:clamp(1.-best/max(near,.03),0.,1.);
      if(cover>0.){
        vec3 p=o+d*to;vec2 h=vec2(max(.05,.5*near),0.);
        vec3 n=normalize(vec3(airliner(p+h.xyy)-airliner(p-h.xyy),airliner(p+h.yxy)-airliner(p-h.yxy),airliner(p+h.yyx)-airliner(p-h.yyx))+1e-6);
        vec3 l=vec3(dot(sunward,right),sunward.y,dot(sunward,u));
        // A blue tail, a row of windows and a windscreen, and dark metal inside the engines.
        vec3 paint=mix(vec3(.8),vec3(.03,.13,.27),smoothstep(3.2,4.2,p.y-.12*(p.z+20.))*step(p.z,-15.));
        float fine=1.-smoothstep(.15,.6,near),hull=step(abs(p.x),3.2);
        paint*=1.-.75*fine*hull*smoothstep(.34,.22,abs(p.y-.55))*step(abs(p.z+1.),21.)*smoothstep(.35,.2,abs(fract(p.z)-.5));
        paint*=1.-.8*hull*step(24.8,p.z)*step(p.z,27.2)*smoothstep(.55,.4,abs(p.y-.95));
        paint*=1.-.7*step(abs(abs(p.x)-9.9),1.3)*step(10.2,p.z)*step(p.y,-1.8);
        vec3 body=film(paint*(beam*max(0.,dot(n,l))*.62+skylight*(.42+.2*n.y)));
        mark=vec4(mix(mark.rgb*mark.a,body,cover),mix(mark.a,1.,cover));mark.rgb/=max(mark.a,1e-4);far=rw;
      }
      // Its lamps by night: red on the left, green on the right, and white flashes.
      if(night>0.){
        float size=max(.5,near*.8);
        vec3 lamps=vec3(0.);
        for(int j=0;j<3;j++){
          vec3 q=j==0?vec3(-30.,.4,-9.):j==1?vec3(30.,.4,-9.):vec3(0.,3.,-28.);
          vec3 v=q-o;v-=d*dot(v,d);
          float shine=exp(-dot(v,v)/size/size);
          lamps+=shine*(j==0?vec3(.8,.08,.05):j==1?vec3(.05,.6,.25):vec3(.35)+flyLook[i].y*2.);
        }
        float a=min(1.,max(lamps.r,max(lamps.g,lamps.b))*night);
        vec3 hue=lamps/max(1e-4,max(lamps.r,max(lamps.g,lamps.b)));
        mark=vec4(mix(mark.rgb*mark.a,hue,a),mix(mark.a,1.,a));mark.rgb/=max(mark.a,1e-4);far=rw;
      }
    }
    if(mark.a<.002||far>ground)continue;
    // Behind a cloud it shows as far as the cloud lets light through, before one it is whole.
    float seen=open;
    if(open<.996){
      // Rain does not matter up there, and over the top of a cloud nothing is in the way.
      float up=min(alt,alt+rd.y*far),clear=up>stand0.y?1.:before(form0,box0,size0,bend0,vec4(stand0.xyz,0.),lay0,weight.x,rd,b,far);
      if(clear>0.&&up<=stand1.y)clear*=before(form1,box1,size1,bend1,vec4(stand1.xyz,0.),lay1,weight.y,rd,b,far);
      seen=mix(open,1.,clear);
    }
    vec3 air=through(b,far);
    c=mix(c,mark.rgb,mark.a*seen*flyLook[i].x*air*smoothstep(${SEEN.toFixed(1)},${(SEEN * .6).toFixed(1)},far));
  }
  return c;
}`

export function createPlanes(gl, prog) {
  const at = n => gl.getUniformLocation(prog, n)
  const U = {flying: at('flying'), beam: at('beam'), flyAt: at('flyAt[0]'), flyWay: at('flyWay[0]'), flyLook: at('flyLook[0]')}
  return {
    // list: from planesAt.
    set(list, t, lamp, eye) {
      gl.uniform1i(U.flying, list.length); gl.uniform3fv(U.beam, lamp.direct)
      if (!list.length) return
      // Worked out here, where numbers are exact enough for it.
      gl.uniform3fv(U.flyAt, list.flatMap(p => p.at.map((v, i) => v - eye[i])))
      gl.uniform4fv(U.flyWay, list.flatMap(p => [...p.way, p.long, p.flown]))
      // A flash a little less than once a second, each plane in its own time.
      gl.uniform2fv(U.flyLook, list.flatMap(p => [p.weight, (t * .85 + p.beat) % 1 < .07 ? 1 : 0]))
    }
  }
}
