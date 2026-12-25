import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {clouds,scene,classification,resolve,varietiesFor,featuresFor,given,homes,marks,frame} from '../engine/index.mjs';
import {grid,buildForm} from '../engine/forms.mjs';
import {iceStyle} from '../engine/ice.mjs';
import {genera,features,clash} from '../engine/taxonomy.mjs';

const hosts=Object.keys(clouds).flatMap(cloud=>(clouds[cloud].variants?.species??[clouds[cloud].taxon.species??null]).map(species=>({cloud,species})));
const hash=data=>createHash('sha256').update(data).digest('hex');
const accessory=Object.keys(features).filter(f=>features[f].accessory);
test('The Atlas has eleven supplementary features and four accessory clouds, none of them a cloud of its own',()=>{
  assert.deepEqual(accessory,['pileus','velum','pannus','flumen']);
  assert.equal(Object.keys(features).length,15);
  for(const f of Object.keys(features)){
    assert.ok(!Object.hasOwn(clouds,f)&&!Object.hasOwn(genera,f),f);
    assert.ok(Object.values(genera).some(g=>g.features.includes(f)),f+' has no genus');
  }
  assert.ok(!Object.hasOwn(clouds,'mammatus'));
});
test('Every feature a genus can have is drawn on one of its clouds',()=>{
  for(const [genus,g] of Object.entries(genera))for(const f of g.features)
    assert.ok(hosts.some(({cloud,species})=>clouds[cloud].taxon.genus===genus&&featuresFor(cloud,species).includes(f)),genus+' '+f);
  for(const [f,[cloud,species]] of Object.entries(homes))assert.ok(featuresFor(cloud,species).includes(f),f);
});
test('Going through the features changes the cloud as seldom as it can',()=>{
  const at=Object.values(homes).map(([cloud,species])=>cloud+' '+species), steps=at.filter((c,i)=>i&&c!==at[i-1]).length;
  assert.deepEqual(Object.keys(homes).sort(),Object.keys(features).sort());
  assert.equal(steps,new Set(at).size-1);
  // Every storm feature is on one and the same storm, and the storms come first.
  const storms=at.filter(c=>/cumulonimbus|supercell/.test(c));
  assert.deepEqual(at.slice(0,storms.length),storms);
  assert.deepEqual([...new Set(storms)],['cumulonimbus capillatus']);
});
test('A scene has the usual features unless told otherwise, and never one its cloud cannot have',()=>{
  assert.deepEqual(scene({cloud:'cumulonimbus'}).features,['incus','praecipitatio','arcus']);
  assert.deepEqual(scene({cloud:'cumulonimbus',features:[]}).features,[]);
  assert.deepEqual(scene({cloud:'cirrostratus',features:['mamma']}).features,[]);
  assert.deepEqual(scene({cloud:'cumulus',species:'humilis',features:['tuba','fluctus']}).features,['fluctus']);
  assert.equal(classification(scene({cloud:'cumulonimbus',features:['incus','mamma']})).label,'Cb cap inc mam');
  for(const {cloud,species} of hosts)assert.deepEqual(scene({cloud,species}).features,given(cloud,species),cloud);
});
test('Mamma bring their anvil and a tail its wall cloud',()=>{
  assert.deepEqual(scene({cloud:'cumulonimbus',features:['mamma']}).features,['incus','mamma']);
  assert.deepEqual(scene({cloud:'supercell',features:['cauda']}).features,['murus','cauda']);
  assert.deepEqual(scene({cloud:'altostratus',features:['mamma']}).features,['mamma']);
});
test('Features that rule each other out never meet',()=>{
  assert.deepEqual(scene({cloud:'cumulonimbus',features:['virga','praecipitatio']}).features,['virga']);
  for(const {cloud,species} of hosts){
    const s=scene({cloud,species,varieties:varietiesFor(cloud,species),features:featuresFor(cloud,species)}),all=marks(s);
    for(const a of all)for(const b of all)assert.ok(!clash(a,b),[cloud,species,a,b].join(' '));
  }
});
test('With something high and something low on show, the whole cloud stays in the picture',()=>{
  const whole=resolve('cumulonimbus','capillatus',['incus']);
  assert.notDeepEqual(resolve('cumulonimbus','capillatus',['incus','tuba']).focus,whole.focus);
  assert.deepEqual(resolve('cumulonimbus','capillatus',['incus','mamma','tuba']).focus,whole.focus);
  assert.deepEqual(frame('cumulonimbus',16/9),frame('cumulonimbus',16/9,'capillatus',undefined,given('cumulonimbus','capillatus')));
});
test('Every feature changes its cloud, is repeatable, and is not cut by the volume',()=>{
  const open=[5,7,8,9,11,12],[nx,ny,nz]=grid;
  for(const {cloud,species} of hosts)for(const f of featuresFor(cloud,species)){
    const look=fs=>{
      const s=scene({cloud,species,features:fs}),o={species:s.species??undefined,varieties:[],features:s.features},form=buildForm(cloud,18,o),own=resolve(cloud,s.species,marks(s));
      // Shafts under towers and rain below layers are drawn by trace.glsl from `rain` and `drops`.
      const falls=s.features.filter(x=>x==='virga'||x==='praecipitatio').join();
      return {form,own,key:[hash(form.data),JSON.stringify([form.cells,form.extras,iceStyle(cloud,s.species,[],s.features),own]),falls].join()};
    };
    const a=look([f]),name=[cloud,species,f].join(' ');
    assert.notEqual(a.key,look([]).key,name+' does nothing');
    assert.equal(a.key,look([f]).key,name);
    const sides=!open.includes(a.own.kind);
    for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const wall=y===0||y===ny-1||sides&&(x===0||x===nx-1||z===0||z===nz-1);
      if(wall&&a.form.data[(z*ny+y)*nx+x]>127)assert.fail(name+' is cut');
    }
  }
});
