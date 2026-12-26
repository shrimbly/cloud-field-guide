// The cloud of the loading screen, in a worker so that it keeps moving while the page is busy.
// It is the first cloud of the app. Its picture has three parts, from the top: the colour,
// how solid it is, and when each part of it forms. scripts/make-loading.mjs makes them.
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D film;
uniform vec2 size;
uniform float grown, seconds;
out vec4 frag;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 part(vec2 p,float n,float lod){
  // Never across the border of a part, however soft.
  float edge=.5*exp2(lod)*3./float(textureSize(film,0).y);
  return textureLod(film,vec2(p.x,(clamp(p.y,edge,1.-edge)+n)/3.),lod).rgb;}
void main(){
  vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/size,q=p*vec2(size.x/size.y,1.);
  // The air it forms in never keeps still. What has formed only simmers.
  float young=1.-smoothstep(.0,1.,grown);
  vec2 stir=vec2(fbm(q*3.1+vec2(seconds*.10,seconds*.06)),fbm(q*3.1+vec2(9.-seconds*.07,seconds*.11)))-.47;
  vec2 simmer=vec2(noise(q*9.+vec2(seconds*.35,-seconds*.2)),noise(q*9.+vec2(5.+seconds*.25,seconds*.3)))-.5;
  p+=(stir*(.012+.11*young)+simmer*(.004+.012*young))*vec2(size.y/size.x,1.);
  float when=part(p,2.,1.).r+.22*(fbm(q*7.+seconds*.05)-.47)*(.25+young);
  float age=grown*1.55-when;                         // how long ago this part formed
  float formed=smoothstep(-.06,.24,age),blurry=4.5*(1.-smoothstep(.0,.34,age));
  float solid=mix(part(p,1.,blurry).r,part(p,1.,0.).r,smoothstep(.2,.36,age));
  // Before it forms there is a haze.
  float haze=.26*smoothstep(-.42,.05,grown*1.55-part(p,2.,5.).r)*part(p,1.,5.5).r*(1.-formed);
  float a=max(solid*formed,haze);
  vec2 rim=smoothstep(0.,.05,p)*smoothstep(0.,.05,1.-p);
  a*=rim.x*rim.y;
  vec3 c=part(p,0.,blurry);
  frag=vec4(c*a,a);
}`
let gl, U, start, done = false
const begin = async ({canvas, film, calm}) => {
  const picture = await createImageBitmap(await film)
  gl = canvas.getContext('webgl2', {alpha: true, premultipliedAlpha: true, antialias: false, depth: false})
  if (!gl) return
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, `#version 300 es
    void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}`], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog) || 'Loading cloud')
  gl.useProgram(prog); U = n => gl.getUniformLocation(prog, n)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.uniform2f(U('size'), canvas.width, canvas.height)
  const [grown, seconds] = ['grown', 'seconds'].map(U)
  const draw = now => {
    start ??= now
    const s = (now - start) / 1000
    // Quick at first, then slower and slower. All of it stands before the app can show its own (SHOW in index.html).
    gl.uniform1f(grown, calm ? 1 : 1 - (1 - Math.min(1, s / 1.9)) ** 2); gl.uniform1f(seconds, calm ? 0 : s)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!calm && !done) requestAnimationFrame(draw)
  }
  requestAnimationFrame(draw)
}
// When the app has its own cloud, this one leaves the GPU to it.
onmessage = e => { if (e.data === 'stop') done = true; else begin(e.data).catch(e => console.error(e)) }
