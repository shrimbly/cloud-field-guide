import {genera,classify,label,admits,clash} from './taxonomy.mjs';
// All distances are in kilometres. Camera angles are radians, artist controls degrees.
// Seen from underneath, near enough to read the base.
const under={focus:[0,1,0],distance:6,pitch:.5,gaze:.46,fov:62};
// A detached bank with breaking waves along its top, seen from the side.
const bank={kind:3,span:[12.6,3.6,6.6],center:1.5,relief:2.2,focus:[0,1.35,0],distance:11,pitch:.04,gaze:.04,fov:38};
// A solid deck for features that belong to the base of a layer.
const deck={kind:8,span:[21,5,21],center:1.5,relief:.8,...under};
// Each family's variants list what its recipe can draw. `given` are the
// features a species has unless a scene says otherwise.
export const clouds = {
  // Heaps are met from just below the base, where it shows flat and dark.
  cumulus: {kind:0, name:'Cumulus', span:[11.6, 7.5, 11.6], center:2.4, focus:[0,1.75,0], distance:9.6, pitch:.23, fov:40.5, extinction:36,
    taxon:{genus:'cumulus',species:'humilis'}, variants:{species:['humilis','mediocris','congestus','fractus'], varieties:['radiatus'],
      features:{humilis:['fluctus'],mediocris:['pileus','velum'],congestus:['virga','praecipitatio','arcus','tuba','pileus','velum','pannus']},
      forms:{'humilis+fluctus':{...bank,relief:3.2,extinction:22},'congestus+pileus':{focus:[0,5,0],distance:11,pitch:.2},'congestus+tuba':{base:1.3,focus:[0,1.2,0],distance:10.5,pitch:.12,gaze:.1},humilis:{focus:[0,1,0],pitch:.17,distance:9},congestus:{span:[11.6,10.5,11.6],center:3.9,focus:[0,3.4,0],distance:14.5,pitch:.2,rain:[0,0,1.7,2.4],drops:[-1.25,.5,.3]},
        fractus:{kind:5,span:[14,4,14],center:1.2,relief:1.5,focus:[0,1.3,0],distance:6,pitch:.5,fov:55,extinction:10},
        'humilis+radiatus':{kind:5,span:[21,5,21],center:1.4,relief:.7,focus:[0,1.1,0],distance:9,pitch:.5,fov:58,extinction:30},
        'mediocris+radiatus':{kind:5,span:[21,6,21],center:1.7,relief:.75,focus:[0,1.4,0],distance:9,pitch:.5,fov:58,extinction:30}}}},
  cumulonimbus: {kind:1, name:'Cumulonimbus', span:[33,14,20], center:5, focus:[-2,5.1,0], distance:27, pitch:.15, fov:44, extinction:24, anvil:[2,0,6.5,1], rain:[2.6,0,4,1.9],
    taxon:{genus:'cumulonimbus',species:'capillatus'}, variants:{species:['calvus','capillatus'],
      features:{calvus:['virga','praecipitatio','arcus','tuba','pileus','velum','pannus'],capillatus:['incus','mamma','virga','praecipitatio','arcus','murus','cauda','tuba','pileus','velum','pannus','flumen']},
      given:{calvus:['praecipitatio'],capillatus:['incus','praecipitatio','arcus']},
      // Without its anvil the storm is smaller and stands to one side.
      bare:{capillatus:{focus:[4.4,4.1,0],distance:21}},
      forms:{'calvus+praecipitatio':{base:1.4,drops:[-1.2,1.5,.3]},'capillatus+praecipitatio':{base:1.6,drops:[-1.2,1.5,.3]},'calvus+virga':{base:1.6,drops:[-1.1,1.1,.3]},'capillatus+virga':{base:1.6,drops:[-1.1,1.1,.3]},'calvus+pannus':{focus:[4,1.8,0],distance:14,pitch:.08,gaze:.08,base:1.6,drops:[-1.4,1.5,.3]},'capillatus+pannus':{focus:[2.5,1.8,0],distance:14,pitch:.08,gaze:.08},'calvus+arcus':{focus:[3.2,2.3,0],distance:14,pitch:.09,gaze:.09,base:1.4},'calvus+tuba':{focus:[5.4,1.3,0],base:1.5,drops:[-1.1,1.5,.3],distance:11,pitch:.06,gaze:.06},'capillatus+tuba':{focus:[6.4,1.3,0],distance:11,pitch:.06,gaze:.06},'capillatus+murus':{focus:[6,1.3,0],distance:12,pitch:.07,gaze:.07},'capillatus+cauda':{focus:[4.6,1.1,0],distance:12,pitch:.06,gaze:.06},'capillatus+flumen':{focus:[8.4,2.2,0],distance:19,pitch:.08,gaze:.08},
        'capillatus+mamma':{focus:[-2.4,5.6,0],distance:17,pitch:.3,gaze:.3,hang:[1,.95,.68]},calvus:{focus:[4.2,4.2,0],distance:22,anvil:undefined,rain:[3.4,0,3.6,1.7]}}}},
  // Kind 12 is falling ice (see ice.mjs): an open sheet, seen from below.
  cirrus: {kind:12, name:'Cirrus', span:[20,4,20], center:3, focus:[0,3,0], distance:7, pitch:.6, fov:58, extinction:.95,
    taxon:{genus:'cirrus',species:'fibratus'}, variants:{species:['fibratus','uncinus','spissatus','castellanus','floccus'],
      varieties:['intortus','radiatus','vertebratus','duplicatus'], features:{spissatus:['mamma','fluctus']}, forms:{'spissatus+mamma':{extinction:3.4,hang:[1,.75,.4],distance:5.5},'spissatus+fluctus':{...bank,relief:3.4,extinction:3.2},uncinus:{extinction:1},spissatus:{extinction:2.6},castellanus:{kind:11,span:[12,4,12],extinction:9},floccus:{extinction:1.2}}}},
  lenticular: {kind:3, name:'Lenticular', span:[18,8,14], center:2, focus:[0,1.7,0], distance:10.5, pitch:.16, fov:36, extinction:19, relief:0,
    taxon:{genus:'altocumulus',species:'lenticularis'}},
  stratocumulus: {kind:5, name:'Stratocumulus', span:[21,6,21], center:1.1, focus:[0,1.25,0], distance:7.6, pitch:-.39, fov:51, extinction:26, relief:.5, thin:.06,
    taxon:{genus:'stratocumulus',species:'stratiformis'}, variants:{species:['stratiformis','lenticularis','castellanus','floccus','volutus'],
      varieties:['translucidus','perlucidus','opacus','duplicatus','undulatus','radiatus','lacunosus'],
      features:{stratiformis:['mamma','virga','praecipitatio','asperitas','fluctus','cavum'],floccus:['virga']},
      forms:{'stratiformis+mamma':{...deck,extinction:15,hang:[1,1.05,.62]},'stratiformis+asperitas':{...deck,gaze:.32,extinction:13,hang:[2,1.85,.6]},'stratiformis+fluctus':{...bank,extinction:15},
        'stratiformis+virga':{...under,distance:7},'stratiformis+praecipitatio':{...under,distance:8,gaze:.3,rain:[0,0,0,.22],drops:[-1.2,1,.4]},'stratiformis+cavum':{...under,distance:7,hole:[0,.3,2.2,1.25]},
        lenticularis:{kind:3,relief:0,thin:.12,span:[16,6,14],center:1.6,focus:[0,1,0],distance:11.5,pitch:.12,fov:40},castellanus:{relief:.6,focus:[0,1.4,0],distance:8,pitch:.38,fov:50},'stratiformis+lacunosus':{relief:.22},'castellanus+lacunosus':{relief:.3},'castellanus+opacus':{relief:.3},volutus:{kind:3,relief:1,thin:.12,span:[176,6,9],focus:[0,1.1,0],distance:12,pitch:.09,yaw:-.86,fov:46},floccus:{relief:.62,span:[16,7,16],focus:[0,1.2,0],distance:7,pitch:.5,fov:58}}}},
  supercell: {kind:6, name:'Supercell', span:[42,15,32], center:5.5, focus:[.2,4.9,0], distance:38, pitch:.04, gaze:.035, fov:38, extinction:27, base:1.9, anvil:[3.6,0,7,1], rain:[-3.6,.5,8.7,1], drops:[-.18,1.7,.5],
    taxon:{genus:'cumulonimbus',species:'capillatus'}, variants:{features:{capillatus:['incus','mamma','virga','praecipitatio','murus','cauda','tuba','flumen']},given:{capillatus:['incus','praecipitatio','murus']},
      bare:{capillatus:{focus:[3.4,3.9,0],distance:20,gaze:.2,fov:44}},
      forms:{'capillatus+virga':{base:2,drops:[-1,1.5,.3]},'capillatus+cauda':{focus:[3.2,1.3,-1],distance:11.5,fov:44,pitch:.06,gaze:.06},'capillatus+tuba':{fov:44,focus:[5.2,1.5,-1],base:2.2,drops:[-.37,1.45,.25],distance:10,pitch:.06,gaze:.06},'capillatus+flumen':{fov:44,focus:[5.6,2.6,0],distance:19,pitch:.08,gaze:.08},
        'capillatus+mamma':{fov:44,focus:[-3.8,5.4,0],distance:17,pitch:.28,gaze:.28,hang:[1,1,.7]}}}},
  sea: {kind:7, name:'Sea of clouds', span:[24,9,24], center:1.8, focus:[0,1.94,0], distance:6.9, pitch:-.17, fov:50, extinction:21,
    taxon:{genus:'stratocumulus',species:'stratiformis'}},
  altocumulus: {kind:9, name:'Altocumulus', span:[14,5,14], center:1.1, focus:[0,1.05,0], distance:8, pitch:.68, fov:55, extinction:46, thin:.17,
    taxon:{genus:'altocumulus',species:'stratiformis'}, variants:{species:['stratiformis','lenticularis','castellanus','floccus','volutus'],
      varieties:['translucidus','perlucidus','opacus','duplicatus','undulatus','radiatus','lacunosus'],
      features:{stratiformis:['mamma','virga','asperitas','fluctus','cavum'],castellanus:['virga'],floccus:['virga']}, given:{floccus:['virga']},
      forms:{'stratiformis+mamma':{...deck,span:[14,4,14],center:1.2,extinction:16,hang:[1,.66,.42],distance:5},'stratiformis+asperitas':{...deck,span:[14,4,14],center:1.2,gaze:.36,extinction:13,hang:[2,1.3,.44],distance:5},'stratiformis+fluctus':{...bank,relief:2.6,extinction:9},
        'stratiformis+cavum':{hole:[0,.2,1.75,1.2],gaze:.5},
        lenticularis:{kind:3,relief:0,extinction:22,thin:.12,span:[16,5,14],focus:[0,.85,0],distance:9.5,pitch:.12,fov:40},castellanus:{extinction:34,focus:[0,1.2,0],distance:6.5,pitch:.4,fov:50},volutus:{kind:3,relief:1,extinction:22,thin:.12,span:[150,5,7],focus:[0,1,0],distance:9,pitch:.13,yaw:-.86,fov:46},floccus:{kind:11,span:[10,5,10],center:.9,focus:[0,1,0],distance:7,pitch:.62,fov:58,extinction:6.5,relief:2}}}},
  // Genera added from the International Cloud Atlas. Kind 8 is a smooth veil,
  // kind 9 a layer of fine cells. High layers are seen from well below, or
  // their grains would look as large as altocumulus.
  cirrocumulus: {kind:9, name:'Cirrocumulus', span:[6,1.6,6], center:.9, focus:[0,.85,0], distance:10, pitch:.6, fov:55, extinction:13,
    taxon:{genus:'cirrocumulus',species:'stratiformis'}, variants:{species:['stratiformis','lenticularis','castellanus','floccus'],
      varieties:['undulatus','lacunosus'], features:{stratiformis:['mamma','cavum'],castellanus:['virga'],floccus:['virga']},
      forms:{'stratiformis+mamma':{kind:8,relief:.35,extinction:9,hang:[1,.3,.16],distance:3,gaze:.5},'stratiformis+cavum':{hole:[0,.1,1.15,1.15],distance:6,gaze:.5},lenticularis:{kind:3,relief:0,span:[12,2.6,10],focus:[0,.7,0],distance:5.6,pitch:.16,fov:40,extinction:12},castellanus:{distance:9,extinction:15},floccus:{span:[5,2.6,5],extinction:11,focus:[0,.85,0],distance:9,pitch:.55,fov:58}}}},
  cirrostratus: {kind:8, name:'Cirrostratus', span:[24,3,24], center:1.2, focus:[0,1.2,0], distance:8, pitch:.61, fov:62, extinction:.24, relief:.1, sunward:true,
    taxon:{genus:'cirrostratus',species:'nebulosus'}, variants:{species:['fibratus','nebulosus'], varieties:['duplicatus','undulatus'],
      forms:{fibratus:{kind:12, span:[20,4,20], center:3, focus:[0,3,0], distance:9, pitch:.6, fov:60, extinction:.11}}}},
  altostratus: {kind:8, name:'Altostratus', span:[21,5,21], center:1.8, focus:[0,1.35,0], distance:5, pitch:.62, fov:62, extinction:11, thin:.068,
    taxon:{genus:'altostratus'}, variants:{varieties:['translucidus','opacus','duplicatus','undulatus','radiatus'], features:{'':['mamma','virga','praecipitatio','pannus']},
      forms:{'+mamma':{hang:[1,1.05,.6],distance:6},'+praecipitatio':{rain:[0,0,0,.05],drops:[-2,1.1,.4],gaze:.3},'+pannus':{gaze:.34}}}},
  nimbostratus: {kind:8, name:'Nimbostratus', span:[21,6,21], center:1.9, focus:[0,1.5,0], distance:6.2, pitch:.58, fov:58, extinction:30, rain:[0,0,0,.13],
    taxon:{genus:'nimbostratus'}, variants:{features:{'':['virga','praecipitatio','pannus']},given:{'':['praecipitatio']}}},
  stratus: {kind:8, name:'Stratus', span:[21,3,21], center:.6, focus:[0,.6,0], distance:3.6, pitch:.6, fov:60, extinction:16, thin:.16,
    taxon:{genus:'stratus',species:'nebulosus'}, variants:{species:['nebulosus','fractus'], varieties:['opacus','translucidus','undulatus'], features:{nebulosus:['praecipitatio','fluctus']},
      forms:{'nebulosus+praecipitatio':{rain:[0,0,0,1],drops:[.0,.55,.15]},'nebulosus+fluctus':{...bank,extinction:7},'nebulosus+undulatus':{extinction:9},fractus:{kind:5,relief:1.8,thin:.5,shade:.42,span:[14,3.6,14],center:.8,focus:[0,.7,0],distance:3.4,pitch:.6,fov:60,extinction:5}}}}
};
// A family's settings with any overrides its species brings (kind, extinction,
// volume and framing). Families without a species, or overrides, are unchanged.
// A variety or a feature can bring its own as well, under 'species+name'. Pass
// both, as marks(state) does.
export const marks=({varieties=[],features=[]})=>[...varieties,...features];
const HIGH=['mamma','pileus','velum'], LOW=['tuba','murus','cauda','flumen'];
export function resolve(cloud,species,varieties){
  const usual=!varieties; varieties??=[];
  const family=clouds[cloud], {forms,bare}=family.variants??{};
  const out=Object.assign({...family,...forms?.[species]},usual||varieties.includes('incus')?{}:bare?.[species]);
  // A close view of the base would leave out what sits up high, so with both
  // on show the whole cloud stays in the picture.
  const whole=varieties.some(v=>HIGH.includes(v))&&varieties.some(v=>LOW.includes(v));
  for(const v of varieties){
    const {focus,distance,pitch,gaze,...rest}=forms?.[(species??'')+'+'+v]??{};
    Object.assign(out,rest);
    if(!whole)Object.assign(out,Object.fromEntries(Object.entries({focus,distance,pitch,gaze}).filter(([,x])=>x!==undefined)));
  }
  return out;
}

// Linear RGB. Separate sky, scattered skylight and key spectra let the cloud
// keep a cool fill even when the direct beam is strongly reddened.
export const lighting = {
  alpine: {name:'High altitude', bearing:73, elevation:38,
    zenith:[.006,.062,.215], horizon:[.52,.89,1.32], below:[.076,.22,.47],
    direct:[2.68,2.53,2.32], sky:[.32,.52,.83], bounce:[.13,.16,.23], mist:.62, halo:.32},
  silver: {name:'Silver lining', bearing:-11, elevation:12.4,
    zenith:[.008,.029,.082], horizon:[.17,.26,.38], below:[.042,.076,.135],
    direct:[2.44,2.43,2.36], sky:[.29,.4,.6], bounce:[.072,.092,.14], mist:.77, halo:1.06},
  dawn: {name:'Pastel dawn', bearing:-54, elevation:7,
    zenith:[.049,.135,.38], horizon:[1.35,.77,.62], below:[.167,.137,.29],
    direct:[3.45,1.49,.93], sky:[.62,.52,.91], bounce:[.21,.147,.24], mist:.86, halo:.67},
  gold: {name:'Golden hour', bearing:56, elevation:13,
    zenith:[.009,.061,.185], horizon:[.96,.69,.49], below:[.047,.121,.248],
    direct:[4.84,2.27,.89], sky:[.24,.37,.65], bounce:[.089,.105,.152], mist:1.04, halo:.92},
  ember: {name:'Afterglow', bearing:-19, elevation:2,
    zenith:[.012,.015,.056], horizon:[1.17,.228,.071], below:[.061,.024,.064],
    direct:[5.85,1.04,.25], sky:[.255,.153,.34], bounce:[.112,.039,.056], mist:1.15, halo:1.14},
  storm: {name:'Storm light', bearing:32, elevation:9,
    zenith:[.01,.025,.041], horizon:[.257,.334,.34], below:[.022,.051,.077],
    direct:[1.71,1.64,1.29], sky:[.11,.19,.26], bounce:[.056,.076,.1], mist:1.32, halo:.745},
  moon: {name:'Moonlight', bearing:21, elevation:11.5,
    zenith:[.002,.004,.016], horizon:[.037,.08,.16], below:[.003,.009,.034],
    direct:[.292,.51,.84], sky:[.047,.093,.2], bounce:[.011,.021,.041], mist:.78, halo:.52}
};
export const defaults = Object.freeze({
  cloud:'cumulus', lighting:'gold', seed:18, density:1, erosion:1.38, wind:1,
  scattering:1, rays:1, exposure:0, haze:1,
  shear:.36, lift:.55, swirl:.32, pass:0, reveal:1, slice:0, assembly:1
});
function angles(id){
  const {bearing,elevation}=lighting[id];
  return {bearing,elevation};
}
export function scene(options={}){
  const id=Object.hasOwn(lighting,options.lighting)?options.lighting:defaults.lighting;
  const cloud=Object.hasOwn(clouds,options.cloud)?options.cloud:defaults.cloud;
  return {...defaults,...angles(id),...options,lighting:id,cloud,...taxon(cloud,options),seed:(options.seed??defaults.seed)>>>0};
}
// A family's genus is fixed. Species and varieties are honoured where its
// recipe can draw them and the Atlas admits them for that genus.
export function taxon(cloud,{species,varieties,variety,features}={}){
  const {taxon:t,variants={}}=clouds[cloud];
  const sp=(variants.species??[]).includes(species)?species:t.species??null;
  const asked=classify(t.genus,{species:sp,varieties:varieties??variety});
  const vs=asked.varieties.filter(v=>(variants.varieties??[]).includes(v));
  // Some features only come with another: mamma hang from an anvil, a tail from a wall cloud.
  const fs=[], own=featuresFor(cloud,sp), want=[...new Set((features??given(cloud,sp)).flatMap(f=>own.includes(NEEDS[f])?[NEEDS[f],f]:[f]))].sort((a,b)=>own.indexOf(a)-own.indexOf(b));
  for(const f of want)if(own.includes(f)&&![...vs,...fs].some(x=>clash(x,f)))fs.push(f);
  return {species:sp,varieties:vs,features:fs};
}
export const NEEDS={mamma:'incus',cauda:'murus'};
// The features a family can draw for one of its species, and those it has
// unless told otherwise.
export function featuresFor(cloud,species){
  const {taxon:t,variants={}}=clouds[cloud];
  return (variants.features?.[species??t.species??'']??[]).filter(f=>genera[t.genus].features.includes(f));
}
export function given(cloud,species){
  const {taxon:t,variants={}}=clouds[cloud];
  return variants.given?.[species??t.species??'']??[];
}
// Where a feature is best seen: a cloud that shows it often and clearly, and
// what else that cloud should have if not its usual features. They are in the
// order they are gone through. All that a storm can have is on the same one, from
// its top down, and the rest goes cloud by cloud, so that few steps change the cloud.
const storm=['cumulonimbus','capillatus'];
export const homes={
  mamma:storm, incus:storm, arcus:storm, praecipitatio:storm, pannus:[...storm,['incus','praecipitatio']], murus:[...storm,['incus','praecipitatio']],
  cauda:[...storm,['incus','praecipitatio','murus']], tuba:[...storm,['incus','praecipitatio']], flumen:[...storm,['incus','praecipitatio']],
  pileus:['cumulus','congestus'], velum:['cumulus','congestus'], asperitas:['stratocumulus','stratiformis'],
  fluctus:['altocumulus','stratiformis'], cavum:['altocumulus','stratiformis'], virga:['altocumulus','floccus']};
// The varieties a family can draw for one of its species.
export function varietiesFor(cloud,species){
  const {taxon:t,variants={}}=clouds[cloud];
  const ok=admits(t.genus,species??t.species);
  return (variants.varieties??[]).filter(v=>ok.includes(v));
}
export function classification(state){
  const {genus}=clouds[state.cloud].taxon, {species,varieties,features}=state;
  return {genus,species,varieties,features,label:label({genus,species,varieties,features})};
}
export const rad=Math.PI/180;
export function direction(yaw,pitch){
  return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
}
export function orbit(target,distance,yaw,pitch,fov){
  const f=direction(yaw,pitch);
  return {position:target.map((x,i)=>x-distance*f[i]),yaw,pitch,fov};
}
// Veils that show a halo open facing the sun when its bearing is given. A roll
// opens with a view along it.
export function frame(cloud,aspect=16/9,species,bearing,varieties){ // varieties: or marks(state)
  const {focus,distance,pitch,fov,sunward,yaw:own=0}=resolve(cloud,species,varieties);
  const yaw=sunward&&bearing!=null?bearing*rad:own;
  return orbit(focus,distance*Math.pow(Math.max(1,1.53/aspect),.68),yaw,pitch,fov);
}
