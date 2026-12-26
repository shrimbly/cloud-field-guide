// Puts two engine renders into one picture: the clouds share a sky and stand
// over a common ground, each at its own size.
// The engine draws one opaque frame of a cloud that, if it is a layer, has no
// end. The viewer needs the light passing each pixel as alpha, layers that
// reach the horizon and stop at a ragged edge, and other clouds that fray at the
// walls of their volume instead of being cut off. It adjusts those lines of
// shader source as the engine compiles them. The engine's own files stay as
// they are.
import {createCloudRenderer} from './vendor/engine/index.mjs'
import {GROUND, createGround, dipOf} from './ground.mjs'
import {PLANES, createPlanes} from './planes.mjs'

const PATCHES = [
  ['+grain*.009,1.)', '+grain*.009,textureLod(imageTex,uv,0.).a)'],
  // cut: where the layer starts in z, a front in x, the side of it that is
  // cloudy (by its sign; its size is how far the other side has cleared) and how far the layer can be seen. For a cloud that is
  // no layer, cut.z is how far it has evaporated, up to 1. slab: the heights it
  // fills, so the empty air around it is skipped. Scene kilometres.
  ['uniform vec2 resolution,angles,subpixel;', 'uniform vec4 cut;\nuniform vec2 slab,rim;\n#ifdef WHOLE\n#define SIDE 0.\nconst float torn=0.;\n#else\n#define SIDE cut.z\nuniform float torn;\n#endif\nuniform vec2 resolution,angles,subpixel;'],
  // rim: how far down the horizon lies from here, and how thin the bright air
  // above it looks. The engine's own sky is that of an eye below 7 km.
  ['float y=ray.y+.047;', 'float y=ray.y+rim.x;'],
  ['exp(-9.1*fall)', 'exp(-rim.y*fall)'],
  ['box.xz=vec2(140.)', 'box.xz=vec2(900.)'],
  ['limit=42.*reach();', `limit=cut.w;
    float ahead=cut.x-7.-eye.z;
    if(ahead>0.&&torn>=1.)bounds.x=rd.z>0.?max(bounds.x,ahead/rd.z):1e6;
    vec2 sheet=(slab-eye.y)/(abs(rd.y)<1e-5?1e-5:rd.y);
    bounds=vec2(max(bounds.x,min(sheet.x,sheet.y)),min(bounds.y,max(sheet.x,sheet.y)));`],
  ['max(.0,run-6.*reach())*.019', 'max(.0,run-6.*reach())*.009'],
  ['smoothstep(7.*reach(),38.*reach(),travel)', 'smoothstep(.15*cut.w,.95*cut.w,travel)'],
  ['float d=textureLod(field,coord(p),0.).r-.5;', `float d=textureLod(field,coord(p),0.).r-.5;
    float veil=1.;
    if(blanket()){
      vec3 raw=eye+(t+jitter*ds)*rd;
      // Only near an edge or a front, where there is one. The noise that frays them
      // reaches less than 20 km, and at rest a layer has neither.
      if(torn>0.&&raw.z-cut.x<20.||SIDE!=0.&&(raw.x-cut.y)*sign(SIDE)<20.){
      float rag=15.*(noise3(raw*.043).r-.5)+(kind==8?1.5:7.)*(noise3(raw*.15).g-.5);
      float inside=raw.z-cut.x+rag;
      float past=SIDE==0.?1e3:(raw.x-cut.y)*sign(SIDE)+rag,gone=abs(SIDE);
      // Cells shrink and part towards the edge. A smooth veil thins out in streaks.
      if(kind==8){
        float streak=5.*(noise3(raw*vec3(.05,.3,.55)).r-.5);
        veil=mix(1.,smoothstep(-2.,9.,inside+streak),torn)*mix(1.,smoothstep(-2.,9.,past+streak),gone);
      }else d-=.75*max(torn*(1.-smoothstep(0.,7.,inside)),gone*(1.-smoothstep(0.,7.,past)));
      }
    }else{
      // A cloud too long to leave the view evaporates instead.
      d-=SIDE;
      vec2 wall=abs(coord(p).xz-.5);
      // The noise moves this by .048 at most.
      if(max(wall.x,wall.y)>.36)d-=.8*smoothstep(.41,.5,max(wall.x,wall.y)+.12*(.5*(noise3(p*.21).r-.5)+.3*(noise3(p*.63).g-.5)));
    }`],
  // Falling ice (cirrus, virga) thins out in streaks towards the edge.
  ['float extent(vec3 p){return 1.;}', `float extent(vec3 p){
    if(torn<=0.&&SIDE==0.)return 1.;
    float rag=15.*(noise3(p*.043).r-.5)+4.*(noise3(p*.15).g-.5);
    float inside=p.z-cut.x+rag;
    float past=SIDE==0.?1e3:(p.x-cut.y)*sign(SIDE)+rag,streak=5.*(noise3(p*vec3(.05,.3,.55)).r-.5);
    // From afar, edge on, it would be too faint to find. It is drawn denser
    // there, and eases to its own strength as the eye passes the edge.
    return mix(1.,smoothstep(-2.,3.,inside+streak),torn)*mix(1.,smoothstep(-2.,3.,past+streak),abs(SIDE))*(1.+1.5*torn*smoothstep(-14.,4.,cut.x-eye.z));
  }`],
  // Rain that falls from a whole layer ends where the layer does.
  ['.r-.5)):1.;', `.r-.5)):mix(1.,smoothstep(0.,6.,p.z-cut.x),torn)*mix(1.,smoothstep(0.,6.,(p.x-cut.y)*sign(SIDE)),abs(SIDE));`],
  ['float k=mask(d);\n    if(k>.0002)', 'float k=mask(d)*veil*veil;\n    if(k>.0002)']
]
export async function createLayer(arrived, first) {
  const canvas = Object.assign(document.createElement('canvas'), {width: 16, height: 16})
  const layer = {canvas, cut: [-1e4, 0, 0, 100], slab: [-1e3, 1e3], torn: 0, height: 0}   // torn: how far the edge has formed
  const gl = canvas.getContext('webgl2', {alpha: true, premultipliedAlpha: false, depth: false, antialias: false,
    preserveDrawingBuffer: true, powerPreference: 'high-performance'})
  if (gl) {
    const compile = gl.shaderSource.bind(gl), list = gl.getActiveUniform.bind(gl), use = gl.useProgram.bind(gl)
    const places = new Map()
    gl.shaderSource = (sh, src) => compile(sh, PATCHES.reduce((out, [a, b]) => out.replace(a, () => b), src))
    // The engine fills every uniform it finds by name, so it must not find these.
    gl.getActiveUniform = (prog, i) => {
      const u = list(prog, i)
      if (!['cut', 'slab', 'rim', 'torn'].includes(u.name)) return u
      places.set(prog, ['cut', 'slab', 'rim', 'torn'].map(n => gl.getUniformLocation(prog, n)))
      return {name: 'eye', type: gl.FLOAT_VEC3}
    }
    gl.useProgram = prog => { use(prog); 
      if (!places.has(prog)) return
      const [cut, slab, rim, torn] = places.get(prog), h = layer.height, dip = dipOf(h)
      gl.uniform4fv(cut, layer.cut); gl.uniform1f(torn, layer.torn); gl.uniform2fv(slab, layer.slab)
      gl.uniform2f(rim, Math.max(.047, dip), Math.max(9.1, dip * 6371 / 39))
    }
  }
  layer.engine = await createCloudRenderer(canvas, {arrived, first})
  // The least light that gets through the cloud around a place in the picture, 0 to 255,
  // once the GPU comes to it. x, y and reach are parts of the picture. Null if there is no answer.
  let asked = false, buffer
  layer.peek = async (x, y, reach) => {
    const {width: w, height: h} = canvas, n = Math.max(1, Math.round(2 * reach * w)), side = Math.min(n, w, h), P = gl.PIXEL_PACK_BUFFER
    if (asked) return null
    asked = true
    const put = (v, all) => Math.max(0, Math.min(all - side, Math.round(v * all - side / 2)))
    buffer ??= gl.createBuffer()
    gl.bindBuffer(P, buffer); gl.bufferData(P, 4 * side * side, gl.STREAM_READ)
    gl.readPixels(put(x, w), put(1 - y, h), side, side, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(P, null)
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    let state = gl.TIMEOUT_EXPIRED
    for (let i = 0; i < 60 && state === gl.TIMEOUT_EXPIRED; i++) { await new Promise(requestAnimationFrame); state = gl.clientWaitSync(done, 0, 0) }
    gl.deleteSync(done); asked = false
    if (state !== gl.ALREADY_SIGNALED && state !== gl.CONDITION_SATISFIED) return null
    const data = new Uint8Array(4 * side * side)
    gl.bindBuffer(P, buffer); gl.getBufferSubData(P, 0, data); gl.bindBuffer(P, null)
    return data.reduce((least, v, i) => i % 4 === 3 ? Math.min(least, v) : least, 255)
  }
  return layer
}

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D a0,b0; // b stands in front of a
uniform vec2 use;        // which of them are present
uniform vec2 fades;      // up to 1 as the cloud in front, or the one behind, is not there yet or any more
uniform vec2 alone;      // up to 1 as that one has the view to itself
uniform float dissolve;  // above zero: a plain fade from a to b
uniform vec2 resolution,angles,spot;
uniform float fov,alt;
layout(location=0) out vec4 frag;
layout(location=1) out vec4 more; // only used to keep the land
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
${GROUND}
${PLANES}
void main(){
  vec2 uv=(2.*gl_FragCoord.xy-resolution)/resolution.y;
  vec3 front=vec3(sin(angles.x),0.,cos(angles.x)),right=vec3(front.z,0.,-front.x);
  vec3 up=vec3(0,1,0)*cos(angles.y)-front*sin(angles.y);
  vec3 rd=normalize(front*cos(angles.y)+vec3(0,1,0)*sin(angles.y)+tan(fov*.5)*(uv.x*right+uv.y*up));
  // Hills can stand a little above the level of the eye.
  bool low=rd.y<(globe.w<relief?.12:0.);
  if(keeping==1){
    vec3 paint,clear;float hides;
    bool found=low&&surface(rd,0.,paint,clear,hides);
    frag=found?vec4(paint,hides):vec4(0.);more=found?vec4(clear,shore):vec4(0.,0.,0.,-1.);
    return;
  }
  vec2 st=gl_FragCoord.xy/resolution;
  vec4 a=texture(a0,st),b=texture(b0,st),c;
  if(dissolve>0.)c=mix(a,b,dissolve);
  else if(use.y<=0.)c=a;
  else if(use.x<=0.)c=b;
  else{
    // Each picture has the whole sky in it. Where only one has a cloud, however thin,
    // that picture is right as it is.
    float near=1.-b.a+.03,far=b.a*(1.-a.a);
    c=vec4(mix(a.rgb,b.rgb,near/(near+far)),a.a*b.a);
    c=mix(c,a,max(alone.x*b.a,fades.x));c=mix(c,b,max(alone.y,fades.y));
  }
  float open=c.a;
  if((c.a>.004||bare<.5)&&low){
    vec4 g=land(rd,c.rgb,c.a);
    c.rgb=mix(c.rgb,g.rgb,g.a);
  }
  c.rgb=planes(rd,c.rgb,open,shore,2.*tan(fov*.5)/resolution.y);
  frag=vec4(c.rgb,1);more=vec4(0.);
}`

export function createStage(canvas) {
  const gl = canvas.getContext('webgl2', {alpha: false, depth: false, antialias: false})
  if (!gl) throw Error('Cloud Field Guide needs WebGL 2. Enable graphics acceleration and reload.')
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, `#version 300 es
    void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src); gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error('Stage shader ' + gl.getShaderInfoLog(sh))
    gl.attachShader(prog, sh)
  }
  gl.linkProgram(prog)
  // Every uniform goes to both passes; window.LAND picks the one that draws.
  const own = {use: gl.useProgram.bind(gl), at: gl.getUniformLocation.bind(gl), draw: gl.drawArrays.bind(gl)}
  let trim = null, on = false; const pairs = [], state = new Map()
  gl.useProgram = p => { on = p === prog; own.use(p) }
  gl.getUniformLocation = (p, n) => { if (p !== prog) return own.at(p, n); const pair = {n, a: own.at(prog, n), b: trim && own.at(trim, n)}; pairs.push(pair); return pair }
  for (const k of ['1i', '1f', '2f', '3f', '4f', '1fv', '2fv', '3fv', '4fv', '1iv', '2iv', '3iv', '4iv']) {
    const set = gl['uniform' + k].bind(gl)
    gl['uniform' + k] = (loc, ...v) => { if (!loc?.n) return set(loc, ...v); state.set(loc, () => set(loc.b, ...v)); set(loc.a, ...v) }
  }
  gl.drawArrays = (...a) => { if (!on || !window.LAND || !trim) return own.draw(...a); own.use(trim); for (const f of state.values()) f(); own.draw(...a); own.use(prog) }
  window.TRIM = fixed => { window.LAST = fixed
    if (trim) gl.deleteProgram(trim)
    let src = FRAG
    for (const [n, [type, v]] of Object.entries(fixed)) {
      src = src.replace(new RegExp('uniform ' + type + ' ([^;]*\\b' + n + '\\b[^;]*);'), (line, names) => { const left = names.split(',').filter(x => x.trim() !== n); return (left.length ? 'uniform ' + type + ' ' + left.join(',') + ';' : '') + 'const ' + type + ' ' + n + '=' + v + ';' })
      if (!src.includes('const ' + type + ' ' + n)) throw Error('No ' + n)
    }
    trim = gl.createProgram()
    for (const [type, text] of [[gl.VERTEX_SHADER, `#version 300 es
    void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`], [gl.FRAGMENT_SHADER, src]]) { const sh = gl.createShader(type); gl.shaderSource(sh, text); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh)); gl.attachShader(trim, sh) }
    gl.linkProgram(trim); for (const p of pairs) p.b = own.at(trim, p.n)
  }
  gl.useProgram(prog)
  const at = n => gl.getUniformLocation(prog, n)
  ;['a0', 'b0'].forEach((n, i) => {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.uniform1i(at(n), i)
  })
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  const ground = createGround(gl, prog), planes = createPlanes(gl, prog)
  const U = Object.fromEntries(['use', 'alone', 'fades', 'dissolve', 'resolution', 'angles', 'spot', 'direct', 'skylight', 'fov', 'alt', 'keeping'].map(n => [n, at(n)]))
  // The land as it was drawn for one view (see `kept` in ground.mjs), on unit 14.
  const A = gl.TEXTURE_2D_ARRAY, spare = gl.createTexture(), LAND = gl.TEXTURE14
  gl.activeTexture(LAND); gl.bindTexture(A, spare)
  gl.texStorage3D(A, 1, gl.RGBA8, 1, 1, 1); gl.uniform1i(at('kept'), 14)
  let kept = null, can = !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float')), before = '', times = 0
  // Tells the shader whether to draw the land or to read it. A view is kept once it has
  // been asked for a few times in a row, so while the camera moves this costs nothing.
  function keepLand(view) {
    const {width: w, height: h} = canvas, still = (times = view === before ? times + 1 : 0) > 2
    before = view
    if (!can || !still || !ground.settled) return gl.uniform1i(U.keeping, 0)
    if (kept?.view !== view) {
      gl.activeTexture(LAND)
      if (kept?.w !== w || kept?.h !== h) {
        if (kept) { gl.deleteTexture(kept.tex); gl.deleteFramebuffer(kept.fb) }
        kept = {w, h, tex: gl.createTexture(), fb: gl.createFramebuffer()}
        gl.bindTexture(A, kept.tex); gl.texStorage3D(A, 1, gl.RGBA16F, w, h, 2)
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(A, k, gl.NEAREST)
        gl.bindFramebuffer(gl.FRAMEBUFFER, kept.fb)
        for (const i of [0, 1]) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, kept.tex, 0, i)
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
        can = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
      }
      // A texture cannot be read while it is drawn on.
      gl.bindTexture(A, spare); gl.bindFramebuffer(gl.FRAMEBUFFER, kept.fb)
      if (can) { gl.uniform1i(U.keeping, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); kept.view = view }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      if (!can) return gl.uniform1i(U.keeping, 0)
      gl.bindTexture(A, kept.tex)
    }
    gl.uniform1i(U.keeping, 2)
  }
  // The picture is not kept once it is on screen, which would cost a copy every frame.
  // `again` draws it once more, for whoever wants to copy it.
  let last
  const again = () => { if (last) show(...last) }
  // layers: the canvas behind and the one in front, null when unused.
  // under: the clouds over the ground, for their shadows.
  const show = (layers, dissolve, cam, lamp, sun, under, alone = [0, 0], fades = [0, 0]) => {
    last = [layers, dissolve, cam, lamp, sun, under, alone, fades]
    ground.set(under, lamp, sun, cam.eye, cam.centre, cam.place); planes.set(cam.planes, cam.t, lamp, cam.eye, sun, {yaw: cam.yaw, pitch: cam.pitch, fov: cam.fov, w: canvas.width, h: canvas.height})
    layers.forEach((c, i) => {
      if (!c) return
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c)
    })
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2fv(U.use, layers.map(c => c ? 1 : 0))
    gl.uniform1f(U.dissolve, dissolve)
    gl.uniform2fv(U.alone, alone)
    gl.uniform2fv(U.fades, fades)
    gl.uniform2f(U.resolution, canvas.width, canvas.height)
    gl.uniform2f(U.angles, cam.yaw, cam.pitch)
    gl.uniform2f(U.spot, cam.eye[0], cam.eye[2])
    gl.uniform3fv(U.direct, lamp.direct.map(x => x * Math.max(.06, Math.sin(sun.elevation * Math.PI / 180))))
    gl.uniform3fv(U.skylight, lamp.sky)
    gl.uniform1f(U.fov, cam.fov * Math.PI / 180)
    gl.uniform1f(U.alt, Math.max(.05, cam.eye[1]))
    keepLand(JSON.stringify([cam.eye, cam.yaw, cam.pitch, cam.fov, cam.centre, cam.place, canvas.width, canvas.height, lamp, sun, under]))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    fences.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)); gl.flush()
  }
  // Frames the GPU still has to finish. A browser lets several pile up, and then
  // everything answers late and a journey starts with a stall.
  const fences = []
  function waiting() {
    while (fences.length && (!fences[0] || gl.clientWaitSync(fences[0], 0, 0) !== gl.TIMEOUT_EXPIRED)) gl.deleteSync(fences.shift())
    return fences.length
  }
  return {show, again, waiting, get settled() { return ground.settled }}
}
