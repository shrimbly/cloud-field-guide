import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {clouds,lighting,scene,frame,direction,orbit,unpack} from '../engine/index.mjs';
import {grid,buildForm,scatter,generator} from '../engine/forms.mjs';
import {iceMap,iceStyle,sourceSize} from '../engine/ice.mjs';
import {genera,species,varieties,classify,label} from '../engine/taxonomy.mjs';
import {classification,resolve,varietiesFor} from '../engine/index.mjs';
import {Camera,aim,flight,duration} from '../examples/camera.mjs';

const ids=Object.keys(clouds);
const lights=Object.keys(lighting);
const hash=data=>createHash('sha256').update(data).digest('hex');
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
test('Every family works with every lighting rig and preserves the seed',()=>{
  assert.equal(ids.length,13);
  assert.equal(lights.length,7);
  for(const cloud of ids)for(const light of lights){
    const s=scene({cloud,lighting:light,seed:4294967295});
    assert.equal(s.cloud,cloud);
    assert.equal(s.seed,4294967295);
    assert.equal(s.bearing,lighting[light].bearing);
    assert.equal(s.elevation,lighting[light].elevation);
    assert.equal(clouds[cloud].lighting,undefined);
    assert.equal(lighting[light].cloud,undefined);
  }
  assert.equal(scene({seed:0}).seed,0);
  assert.equal(scene({seed:-1}).seed,4294967295);
  assert.deepEqual(scene({cloud:'__proto__',lighting:'missing'}),scene());
});
const thin=kind=>kind===9||kind===12;
const peak=(cloud,species)=>thin(clouds[cloud].kind)||thin(resolve(cloud,species).kind)?133:150;
test('Scaffolds are occupied, repeatable and different for each recipe and seed',()=>{
  const shapes=new Set();
  for(const cloud of ids){
    const {data,offset}=buildForm(cloud,18);
    assert.equal(data.length,grid.reduce((a,b)=>a*b));
    // Fine cells (kind 9) and falling ice (kind 12) are a few hundred metres
    // thick at most, so their peak is lower.
    assert.ok(data.some(x=>x>peak(cloud,clouds[cloud].taxon.species))&&data.includes(0),cloud);
    assert.deepEqual(offset,buildForm(cloud,18).offset);
    assert.equal(hash(data),hash(buildForm(cloud,18).data));
    shapes.add(hash(data));shapes.add(hash(buildForm(cloud,19).data));
  }
  assert.equal(shapes.size,26);
});
test('No interface or external packages are required by the renderer',()=>{
  const dir=new URL('../engine/',import.meta.url);
  for(const file of readdirSync(dir).filter(n=>n.endsWith('.mjs')&&n!=='noise.mjs')){
    const src=readFileSync(new URL(file,dir),'utf8');
    assert.doesNotMatch(src,/\b(document|window|localStorage|requestAnimationFrame)\b/);
    for(const [_,path] of src.matchAll(/from ['"]([^'"]+)['"]/g))assert.ok(path.startsWith('./'));
  }
});
test('Orbit and inverse screen projection agree at any aspect ratio',()=>{
  for(const aspect of [.52,1.6,2.35])for(const yaw of [-3.14,-.33,.5,2.9]){
    const cam=orbit([.2,2,-1],8.5,yaw,.13,49);
    const aimAt=aim(cam,.5,.5,aspect);
    near(aimAt.bearing,yaw*180/Math.PI,.051);
    near(aimAt.elevation,.13*180/Math.PI,.051);
    near(Math.hypot(...direction(yaw,.13)),1);
    const selected=aim(cam,.65,.31,aspect);
    const [x,y,z]=direction(selected.bearing*Math.PI/180,selected.elevation*Math.PI/180);
    const horiz=x*Math.sin(yaw)+z*Math.cos(yaw);
    const d=(horiz*Math.cos(cam.pitch)+y*Math.sin(cam.pitch))*Math.tan(cam.fov*Math.PI/360);
    near(.5+.5*(x*Math.cos(yaw)-z*Math.sin(yaw))/(aspect*d),.65,.003);
    near(.5-.5*(y*Math.cos(cam.pitch)-horiz*Math.sin(cam.pitch))/d,.31,.003);
  }
});
test('All camera routes loop without a jump and pass inside their volume',()=>{
  for(const id of ids)for(const aspect of [.52,16/9]){
    const start=frame(id,aspect);
    let closest=Infinity;
    for(let i=0;i<=duration*8;i++){
      const v=flight(id,i/8,aspect);
      assert.ok([...v.position,v.pitch,v.yaw,v.fov].every(Number.isFinite));
      closest=Math.min(closest,Math.hypot(...v.position.map((x,i)=>x-clouds[id].focus[i])));
    }
    const last=flight(id,duration-.00001,aspect);
    last.position.forEach((x,i)=>near(x,start.position[i],.001));
    near(Math.sin(last.yaw),Math.sin(start.yaw),.0001);
    assert.ok(closest<clouds[id].distance*.42,id);
  }
});
test('Guided flight hands over to independent first-person movement',()=>{
  const rig=new Camera('cumulus',16/9);
  const distance=rig.radius;
  rig.rotate(1.1,-.22);
  near(rig.radius,distance);
  rig.setMode('fly');rig.tick(12,new Set(),true);
  assert.ok(rig.guided);
  const start=rig.view.position;
  rig.tick(.12,new Set(['w','shift']),false);
  assert.notDeepEqual(start,rig.view.position);
  assert.ok(!rig.guided);
  rig.reset();near(rig.radius,distance);
});
test('Volume tile has four channels and a seamless 96-cube layout',()=>{
  const bytes=unpack(gunzipSync(readFileSync(new URL('../engine/cells.gz',import.meta.url))));
  assert.equal(bytes.length,4*96**3);
});

test('The inspector sees the primitives used to construct the volume',()=>{
  const first=buildForm('cumulus',18);
  assert.ok(first.lobes.length>100*7&&first.lobes.length%7===0);
  assert.deepEqual(first.lobes,buildForm('cumulus',18).lobes);
  assert.notDeepEqual(first.lobes,buildForm('cumulus',19).lobes);
  for(let i=0;i<first.lobes.length;i+=7){
    const lobe=first.lobes.slice(i,i+7);
    assert.ok(lobe.every(Number.isFinite));
    assert.ok(lobe.slice(3).every(value=>value>0));
  }
});

test('The taxonomy follows the International Cloud Atlas',()=>{
  assert.equal(Object.keys(genera).length,10);
  assert.equal(Object.keys(species).length,15);
  assert.equal(Object.keys(varieties).length,9);
  for(const g of Object.values(genera)){
    for(const s of g.species)assert.ok(species[s],s);
    for(const v of g.varieties)assert.ok(varieties[v],v);
  }
  for(const s of Object.keys(species))assert.ok(Object.values(genera).some(g=>g.species.includes(s)),s);
  assert.deepEqual(classify('cumulus',{species:'castellanus',varieties:['undulatus','radiatus']}),
    {genus:'cumulus',species:null,varieties:['radiatus']});
  assert.deepEqual(classify('altocumulus',{varieties:['translucidus','opacus','undulatus']}).varieties,['translucidus','undulatus']);
  assert.equal(label({genus:'stratocumulus',species:'castellanus',varieties:['undulatus']}),'Sc cas un');
});
test('Every family names its genus, and scenes only carry forms the recipe can draw',()=>{
  for(const cloud of ids){
    const {genus,species:sp}=clouds[cloud].taxon;
    assert.ok(genera[genus],cloud);
    if(sp)assert.ok(genera[genus].species.includes(sp),cloud+' '+sp);
    assert.equal(classification(scene({cloud})).genus,genus);
  }
  const s=scene({cloud:'altocumulus',species:'castellanus',varieties:['undulatus','intortus']});
  assert.equal(classification(s).label,'Ac cas un');
  assert.equal(scene({cloud:'cirrus',species:'nebulosus'}).species,'fibratus');
  assert.equal(scene({cloud:'cirrus',species:'uncinus'}).species,'uncinus');
  assert.deepEqual(scene({cloud:'cumulus',varieties:'radiatus'}).varieties,['radiatus']);
  for(const species of ['mediocris','congestus'])assert.deepEqual(scene({cloud:'cumulus',species,varieties:'radiatus'}).varieties,[]);
});
test('Species and varieties change the scaffold, defaults keep the authored form',()=>{
  const base=hash(buildForm('stratocumulus',18).data);
  assert.equal(hash(buildForm('stratocumulus',18,{species:'stratiformis',varieties:[]}).data),base);
  const seen=new Set([base]);
  for(const sp of clouds.stratocumulus.variants.species.slice(1))seen.add(hash(buildForm('stratocumulus',18,{species:sp,varieties:[]}).data));
  for(const v of ['undulatus','radiatus','lacunosus','perlucidus','duplicatus'])
    seen.add(hash(buildForm('stratocumulus',18,{species:'stratiformis',varieties:[v]}).data));
  assert.equal(seen.size,10);
  for(const sp of clouds.cumulus.variants.species)
    assert.ok(buildForm('cumulus',18,{species:sp,varieties:[]}).data.some(x=>x>peak('cumulus',sp)),sp);
});

test('Every Atlas genus and every species it admits can be drawn',()=>{
  for(const [genus,g] of Object.entries(genera)){
    const families=ids.filter(id=>clouds[id].taxon.genus===genus);
    assert.ok(families.length,genus);
    for(const sp of g.species){
      const drawn=families.filter(id=>clouds[id].taxon.species===sp||(clouds[id].variants?.species??[]).includes(sp));
      assert.ok(drawn.length,genus+' '+sp);
      for(const id of drawn){
        const {data}=buildForm(id,18,{species:sp,varieties:[]});
        assert.ok(data.some(x=>x>peak(id,sp)),id+' '+sp+' is empty');
      }
    }
    for(const v of g.varieties){
      const drawn=families.filter(id=>(clouds[id].variants?.varieties??[]).includes(v));
      assert.ok(drawn.length,genus+' '+v);
    }
  }
});
test('Species overrides only change the settings they name',()=>{
  assert.deepEqual(resolve('stratocumulus','stratiformis').span,clouds.stratocumulus.span);
  assert.equal(resolve('stratocumulus','lenticularis').kind,3);
  assert.equal(resolve('stratus','fractus').kind,5);
  assert.equal(resolve('altocumulus','floccus').span[0],10);
  assert.equal(resolve('cirrus','spissatus').kind,12);
  assert.equal(resolve('cirrus','spissatus').center,clouds.cirrus.center);
});

test('Falling ice comes from repeatable cells on a map that tiles',()=>{
  for(const [cloud,species] of [['cirrus','fibratus'],['cirrus','uncinus'],['cirrus','spissatus'],['cirrus','castellanus'],
    ['cirrus','floccus'],['cirrostratus','fibratus'],['altocumulus','floccus']]){
    const style=iceStyle(cloud,species),{cells}=buildForm(cloud,18,{species,varieties:[]});
    assert.equal(style.tile,resolve(cloud,species).span[0],cloud+' '+species);
    assert.ok(cells.length>50&&cells.flat().every(Number.isFinite),cloud+' '+species);
    const map=iceMap(cells,style.tile);
    assert.equal(map.length,sourceSize**2);
    assert.ok(map.some(x=>x>60),cloud+' '+species);
    assert.equal(hash(map),hash(iceMap(buildForm(cloud,18,{species,varieties:[]}).cells,style.tile)));
  }
  // A cell on the corner shows up at all four.
  const map=iceMap([[10,10,.5,.5,0,1]],20),n=sourceSize;
  for(const i of [0,n-1,n*(n-1),n*n-1])assert.ok(map[i]>200);
  assert.equal(iceStyle('cumulus','mediocris'),null);
});
test('Varieties follow the species they describe',()=>{
  assert.deepEqual(scene({cloud:'stratocumulus',species:'volutus',varieties:['undulatus','opacus']}).varieties,['opacus']);
  assert.deepEqual(scene({cloud:'stratocumulus',species:'stratiformis',varieties:['undulatus']}).varieties,['undulatus']);
  assert.ok(!varietiesFor('altocumulus','lenticularis').includes('lacunosus'));
  assert.ok(varietiesFor('altocumulus','lenticularis').includes('duplicatus'));
  assert.deepEqual(varietiesFor('cirrus','floccus'),['radiatus','duplicatus']);
  for(const cloud of Object.keys(clouds))for(const sp of clouds[cloud].variants?.species??[null])
    for(const v of varietiesFor(cloud,sp))assert.ok(genera[clouds[cloud].taxon.genus].varieties.includes(v));
});

test('Layers are scattered with room around each element, also across the edges',()=>{
  const half=5,points=scatter(generator(18),half,()=>.8,.8),gap=d=>Math.min(Math.abs(d),2*half-Math.abs(d));
  assert.ok(points.length>60);
  points.forEach(([x,z],i)=>points.slice(i+1).forEach(([u,v])=>assert.ok(Math.hypot(gap(u-x),gap(v-z))>=.8)));
});

test('Every variety on offer changes the cloud, and nothing is cut by its volume',()=>{
  const open=[5,7,8,9,11,12],[nx,ny,nz]=grid;
  for(const cloud of ids)for(const sp of clouds[cloud].variants?.species??[clouds[cloud].taxon.species??null]){
    const all=varietiesFor(cloud,sp);
    for(let m=0;m<1<<all.length;m++){
      const vs=all.filter((_,i)=>m>>i&1);
      if(classify(clouds[cloud].taxon.genus,{species:sp,varieties:vs}).varieties.length<vs.length)continue;
      const look=v=>{const f=buildForm(cloud,18,{species:sp??undefined,varieties:v});
        return [hash(f.data),JSON.stringify(f.cells),JSON.stringify(iceStyle(cloud,sp,v)),v.includes('translucidus'),v.includes('opacus')].join();};
      const now=look(vs);
      for(const v of vs)assert.notEqual(now,look(vs.filter(x=>x!==v)),[cloud,sp,...vs].join(' ')+': '+v+' does nothing');
      const {data}=buildForm(cloud,18,{species:sp??undefined,varieties:vs}),sides=!open.includes(resolve(cloud,sp,vs).kind);
      for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        const wall=y===0||y===ny-1||sides&&(x===0||x===nx-1||z===0||z===nz-1);
        if(wall&&data[(z*ny+y)*nx+x]>127)assert.fail([cloud,sp,...vs].join(' ')+' is cut');
      }
    }
  }
});
test('Exclusive varieties never meet in one scene',()=>{
  assert.deepEqual(scene({cloud:'altocumulus',varieties:['lacunosus','undulatus','opacus']}).varieties,['lacunosus','opacus']);
  assert.deepEqual(scene({cloud:'cirrus',varieties:['radiatus','vertebratus']}).varieties,['radiatus']);
  assert.deepEqual(scene({cloud:'altocumulus',varieties:['undulatus','radiatus']}).varieties,['undulatus','radiatus']);
});
