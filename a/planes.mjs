// Airliners at cruising height, at their real size and speed, with the vapour
// trails that show where they are: from the ground a plane itself is a few pixels. The
// trails are a little bolder than in life.
// They keep to airways that lie still over the land, so the camera can fly up to one.
import {LEVEL, nightOf} from './ground.mjs'
import {createAirliner, LENGTH} from './airliner.mjs'
import {direction} from './vendor/engine/index.mjs'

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

// Beside a storm there is always one, for its size, in view as the camera arrives. It skims
// past in front of the anvil, a little higher than the top. A storm that stands higher than
// planes fly has it pass below its top, well out in front.
const STORMS = ['cumulonimbus', 'supercell']
const TALL = 13                 // km
const past = ({x, z, alt, since = 0}) => ({by: [x, z - (alt.top > TALL ? 24 : 4)], way: [Math.cos(.12), Math.sin(.12)], up: alt.top > TALL ? 9.4 : Math.min(12.5, Math.max(10.9, alt.top + 1)), gap: 64, trail: 30, first: -7 - since * SPEED})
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
  const clear = (way) => (at, long) => storms.reduce((w, {x, z, alt, weight = 1}) => {
    const dx = x - at[0], dz = z - at[2], along = Math.max(-long, Math.min(0, dx * way[0] + dz * way[1]))
    return w * (1 - weight * (1 - ramp(Math.hypot(dx - along * way[0], dz - along * way[1]), (CLEAR - 6) * alt.scale, CLEAR * alt.scale)))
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
uniform int flying,drawn;                // drawn: which of them has a picture, and where in the view that lies
uniform ivec4 drawnAt;
uniform sampler2D planeTex;
uniform vec3 flyAt[${MOST}];             // from the eye, km
uniform vec4 flyWay[${MOST}];            // the way it goes, how long its trail is, and how far it has flown
uniform vec2 flyLook[${MOST}];            // how much of it is there, and 1 while it flashes
// How near a ray passes, in metres, to a straight part of the plane: from a to b, seen from o along d.
float past(vec3 o,vec3 d,vec3 a,vec3 b){
  vec3 e=b-a,w=o-a;float de=dot(d,e),q=max(1e-3,dot(e,e)-de*de),s=clamp((dot(w,e)-dot(w,d)*de)/q,0.,1.);
  vec3 v=w-e*s;return length(v-d*dot(v,d));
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
      float at=flyWay[i].w-k,old=max(0.,k),r=.0015+.02*old/pow(1.+old,.42);
      x+=r*(1.5*(noise(vec2(at*1.1,3.))-.5)+.8*(noise(vec2(at*3.7,9.))-.5))*smoothstep(.5,6.,old);
      float wide=max(r,.7*m),two=.0099*(u.z*aside.x-u.x*aside.z);
      vec2 e=vec2(x-two,x+two)/wide;e=exp(-e*e);
      float lumps=mix(1.,.45+1.1*noise(vec2(at*2.3,x/r*.7+20.)),smoothstep(.3,5.,old));
      // Close by, fresh trails are a string of puffs.
      lumps*=mix(1.,.35+1.3*noise(vec2(at*110.,x/r*.8+5.)),smoothstep(.004,.0008,m)*smoothstep(.03,.1,old));
      float thick=1.5*(e.x+e.y)*(r/wide)/(1.+.09*old)*lumps/max(.3,sqrt(D));
      thick*=smoothstep(.015,.08,k)*smoothstep(len,len*.45,k+(noise(vec2(at*.8,31.))-.5)*len*.25);
      // Ice shines towards the sun, and is evenly white elsewhere.
      float glow=max(0.,dot(rd,sunward));
      mark=vec4(film(beam*(.32+.5*pow(glow,9.))+skylight*.85),1.-exp(-thick));
    }
    // The plane itself. The nearest has a picture of its own (see airliner.mjs). Any other
    // is no more than a few pixels: a body and two wings.
    float near=rw*px*1000.;
    vec3 miss=(rd*rw-w)*1000.;
    float reach=40.+3.*near;
    if(rw>.02&&dot(miss,miss)<reach*reach){
      vec3 right=vec3(u.z,0.,-u.x),o=vec3(dot(miss,right),miss.y,dot(miss,u)),d=vec3(dot(rd,right),rd.y,along);
      vec4 body=vec4(0.);
      if(i==drawn){
        ivec2 q=ivec2(gl_FragCoord.xy)-drawnAt.xy;
        if(all(greaterThanEqual(q,ivec2(0)))&&all(lessThan(q,drawnAt.zw)))body=texelFetch(planeTex,q,0);
      }else{
        float d0=past(o,d,vec3(0.,0.,-30.),vec3(0.,0.,30.))-2.9,d1=min(past(o,d,vec3(0.,-1.,8.),vec3(29.,1.,-9.)),past(o,d,vec3(0.,-1.,8.),vec3(-29.,1.,-9.)))-.6;
        float a=max(clamp(1.-d0/near,0.,1.),.45*clamp(1.-d1/near,0.,1.));
        body=vec4(film(beam*.25+skylight*.35)*a,a);
      }
      if(body.a>0.){mark=vec4(mark.rgb*mark.a*(1.-body.a)+body.rgb,mix(mark.a,1.,body.a));mark.rgb/=max(mark.a,1e-4);far=rw;}
      // Its lamps by night: red on the left, green on the right, and white flashes.
      if(night>0.){
        float size=max(.5,near*.8);
        vec3 lamps=vec3(0.);
        for(int j=0;j<3;j++){
          vec3 q=j==0?vec3(-29.9,1.9,-10.9):j==1?vec3(29.9,1.9,-10.9):vec3(0.,1.9,-31.3);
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
  const U = {flying: at('flying'), beam: at('beam'), flyAt: at('flyAt[0]'), flyWay: at('flyWay[0]'), flyLook: at('flyLook[0]'), drawn: at('drawn'), drawnAt: at('drawnAt')}
  let airliner
  gl.useProgram(prog); gl.uniform1i(at('planeTex'), 13)
  return {
    // list: from planesAt. cam: the view, with the size of the picture in pixels.
    set(list, t, lamp, eye, sun, cam) {
      const far = list.map(p => Math.hypot(...p.at.map((v, i) => v - eye[i]))), first = far.indexOf(Math.min(...far))
      // Large enough to be more than a speck.
      const near = list.length && LENGTH / 1000 / far[first] * cam.h / 2 / Math.tan(cam.fov * Math.PI / 360) > 5
      let box = null
      if (near) {
        const p = list[first]
        airliner ??= createAirliner(gl)
        box = airliner({...cam, off: p.at.map((v, i) => v - eye[i]), way: p.way, sun: direction(sun.bearing * rad, Math.max(9, sun.elevation) * rad), lamp, night: nightOf(lamp, sun.elevation)})
        gl.useProgram(prog)
      }
      gl.uniform1i(U.drawn, box ? first : -1); gl.uniform4iv(U.drawnAt, box ?? [0, 0, 0, 0])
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
