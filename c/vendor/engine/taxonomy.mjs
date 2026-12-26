// Classification after the WMO International Cloud Atlas.
// https://cloudatlas.wmo.int/en/descriptions-of-clouds.html
// A cloud belongs to one genus, at most one species and any number of
// compatible varieties. Supplementary features and accessory clouds are
// attached to a genus rather than nested in this hierarchy.

export const species = {
  fibratus:    {abbr:'fib', name:'Fibratus',    form:'Fine, nearly straight filaments without hooks'},
  uncinus:     {abbr:'unc', name:'Uncinus',     form:'Filaments ending in a hook or tuft'},
  spissatus:   {abbr:'spi', name:'Spissatus',   form:'Dense patches that look grey against the sun'},
  castellanus: {abbr:'cas', name:'Castellanus', form:'Turrets rising from a common horizontal base'},
  floccus:     {abbr:'flo', name:'Floccus',     form:'Small tufts with ragged lower parts'},
  stratiformis:{abbr:'str', name:'Stratiformis',form:'An extensive horizontal sheet or layer'},
  nebulosus:   {abbr:'neb', name:'Nebulosus',   form:'A featureless veil'},
  lenticularis:{abbr:'len', name:'Lenticularis',form:'Smooth lenses or almonds with sharp outlines'},
  fractus:     {abbr:'fra', name:'Fractus',     form:'Ragged shreds that change quickly'},
  humilis:     {abbr:'hum', name:'Humilis',     form:'Cumulus of small vertical extent, flattened'},
  mediocris:   {abbr:'med', name:'Mediocris',   form:'Cumulus of moderate vertical extent'},
  congestus:   {abbr:'con', name:'Congestus',   form:'Towering cumulus with a cauliflower top'},
  calvus:      {abbr:'cal', name:'Calvus',      form:'Cumulonimbus top losing its cauliflower outline'},
  capillatus:  {abbr:'cap', name:'Capillatus',  form:'Cumulonimbus with a fibrous, often anvil top'},
  volutus:     {abbr:'vol', name:'Volutus',     form:'A long, low horizontal roll'}
};

export const varieties = {
  intortus:    {abbr:'in', name:'Intortus',    form:'Irregularly curved, entangled filaments'},
  vertebratus: {abbr:'ve', name:'Vertebratus', form:'Filaments arranged like a spine and ribs'},
  undulatus:   {abbr:'un', name:'Undulatus',   form:'Parallel undulations in sheets or patches'},
  radiatus:    {abbr:'ra', name:'Radiatus',    form:'Broad parallel bands converging by perspective'},
  lacunosus:   {abbr:'la', name:'Lacunosus',   form:'A net of rounded holes with fringed edges'},
  duplicatus:  {abbr:'du', name:'Duplicatus',  form:'Superposed layers at slightly different levels'},
  translucidus:{abbr:'tr', name:'Translucidus',form:'Translucent enough to reveal the sun or moon'},
  perlucidus:  {abbr:'pe', name:'Perlucidus',  form:'Distinct gaps between the elements'},
  opacus:      {abbr:'op', name:'Opacus',      form:'Opaque enough to mask the sun or moon'}
};

// Supplementary features are attached to a cloud or merged with it; accessory
// clouds keep it company. Neither is a cloud of its own, so they are named
// after the cloud that shows them: "Cb cap inc". A cloud can have several.
export const features = {
  incus:        {abbr:'inc', name:'Incus',         form:'The top spread out as a smooth or fibrous anvil'},
  mamma:        {abbr:'mam', name:'Mamma',         form:'Pouches hanging from the underside'},
  virga:        {abbr:'vir', name:'Virga',         form:'Trails of rain or ice that do not reach the ground'},
  praecipitatio:{abbr:'pra', name:'Praecipitatio', form:'Rain, snow or hail that reaches the ground'},
  arcus:        {abbr:'arc', name:'Arcus',         form:'A dense, dark roll along the lower front'},
  tuba:         {abbr:'tub', name:'Tuba',          form:'A funnel reaching down from the base'},
  asperitas:    {abbr:'asp', name:'Asperitas',     form:'Chaotic waves in the base, like a rough sea from below'},
  fluctus:      {abbr:'flu', name:'Fluctus',       form:'Curls along the top, like breaking waves'},
  cavum:        {abbr:'cav', name:'Cavum',         form:'A round hole with ice falling from its middle, often made by a passing plane'},
  murus:        {abbr:'mur', name:'Murus',         form:'A wall cloud, lowered from the rain-free base'},
  cauda:        {abbr:'cau', name:'Cauda',         form:'A low tail from the rain to the wall cloud'},
  pileus:       {abbr:'pil', name:'Pileus',        form:'A smooth cap over a rising top', accessory:true},
  velum:        {abbr:'vel', name:'Velum',         form:'A wide, thin veil that the tops pierce', accessory:true},
  pannus:       {abbr:'pan', name:'Pannus',        form:'Ragged shreds below the base', accessory:true},
  flumen:       {abbr:'flm', name:'Flumen',        form:'Low bands of cloud flowing into a supercell', accessory:true}
};

// Species, varieties and features each genus admits, in Atlas order.
export const genera = {
  cirrus:       {abbr:'Ci', name:'Cirrus',       species:['fibratus','uncinus','spissatus','castellanus','floccus'], varieties:['intortus','radiatus','vertebratus','duplicatus'], features:['mamma','fluctus']},
  cirrocumulus: {abbr:'Cc', name:'Cirrocumulus', species:['stratiformis','lenticularis','castellanus','floccus'], varieties:['undulatus','lacunosus'], features:['mamma','virga','cavum']},
  cirrostratus: {abbr:'Cs', name:'Cirrostratus', species:['fibratus','nebulosus'], varieties:['duplicatus','undulatus'], features:[]},
  altocumulus:  {abbr:'Ac', name:'Altocumulus',  species:['stratiformis','lenticularis','castellanus','floccus','volutus'], varieties:['translucidus','perlucidus','opacus','duplicatus','undulatus','radiatus','lacunosus'], features:['mamma','virga','asperitas','fluctus','cavum']},
  altostratus:  {abbr:'As', name:'Altostratus',  species:[], varieties:['translucidus','opacus','duplicatus','undulatus','radiatus'], features:['mamma','virga','praecipitatio','pannus']},
  nimbostratus: {abbr:'Ns', name:'Nimbostratus', species:[], varieties:[], features:['virga','praecipitatio','pannus']},
  stratocumulus:{abbr:'Sc', name:'Stratocumulus',species:['stratiformis','lenticularis','castellanus','floccus','volutus'], varieties:['translucidus','perlucidus','opacus','duplicatus','undulatus','radiatus','lacunosus'], features:['mamma','virga','praecipitatio','asperitas','fluctus','cavum']},
  stratus:      {abbr:'St', name:'Stratus',      species:['nebulosus','fractus'], varieties:['opacus','translucidus','undulatus'], features:['praecipitatio','fluctus']},
  cumulus:      {abbr:'Cu', name:'Cumulus',      species:['humilis','mediocris','congestus','fractus'], varieties:['radiatus'], features:['virga','praecipitatio','arcus','fluctus','tuba','pileus','velum','pannus']},
  cumulonimbus: {abbr:'Cb', name:'Cumulonimbus', species:['calvus','capillatus'], varieties:[], features:['incus','mamma','virga','praecipitatio','arcus','murus','cauda','tuba','pileus','velum','pannus','flumen']}
};

// The Atlas lists varieties per genus, but says of some which species they
// occur in, and defines most by the arrangement of patches, sheets, layers or
// filaments. Pairs that it does not list, or that contradict the species (a
// single roll, scattered tufts and ragged shreds have no such arrangement),
// are left out.
const sheetOnly=['perlucidus','lacunosus','undulatus','radiatus'];
const filaments=['intortus','vertebratus'];
const unfit={
  volutus:[...sheetOnly,'duplicatus'],   // one isolated roll
  lenticularis:sheetOnly,                // isolated lenses; stacks are duplicatus
  floccus:filaments,                     // tufts, not filaments
  castellanus:[...filaments,'perlucidus'], // turrets in lines, with sky between them anyway
  spissatus:filaments,                   // dense patches, not filaments
  uncinus:['vertebratus'],               // hooks trail off, ribs do not
  fractus:['undulatus','radiatus','opacus'],      // ragged shreds, not a layer
  mediocris:['radiatus'],                // streets are shown with humilis only
  congestus:['radiatus'],
  // Tufts leave most of the sky open, so they cannot be opacus either.
  'altocumulus floccus':[...sheetOnly,'duplicatus','opacus'],
  'stratocumulus floccus':[...sheetOnly,'duplicatus','opacus'],
  'cirrocumulus floccus':sheetOnly,
  'altocumulus castellanus':['duplicatus'],
  'stratocumulus castellanus':['duplicatus','undulatus','radiatus']
};
// The varieties a genus admits for a given species.
export function admits(genus,sp){
  const g=genera[genus];
  if(!g)return [];
  const no=[...(unfit[sp]??[]),...(unfit[genus+' '+sp]??[])];
  return g.varieties.filter(v=>!no.includes(v));
}

// Varieties that exclude each other. A cloud is either translucent or opaque,
// and one sheet has one arrangement: a net of holes is neither in rows nor
// broken into separate elements, and filaments are tangled, ribbed or in bands.
// Undulatus and radiatus go together, as bands made of waves.
export const exclusive=[['translucidus','opacus'],['lacunosus','undulatus'],['lacunosus','radiatus'],
  ['lacunosus','perlucidus'],['intortus','vertebratus'],['intortus','radiatus'],['vertebratus','radiatus'],
  // Rain either reaches the ground or it does not.
  ['virga','praecipitatio'],
  // These features give the cloud a shape or a base of their own.
  ...['duplicatus','undulatus','radiatus','lacunosus','perlucidus','intortus','vertebratus','mamma','asperitas','cavum','virga','praecipitatio'].map(x=>['fluctus',x]),
  ...['translucidus','duplicatus','undulatus','radiatus','lacunosus','perlucidus','mamma','cavum'].map(x=>['asperitas',x]),
  ...['translucidus','perlucidus','lacunosus','cavum','duplicatus','intortus','vertebratus'].map(x=>['mamma',x]),
  ...['duplicatus','lacunosus','radiatus'].map(x=>['cavum',x]),
  // Streets are of small cumulus, seen from too far below for caps and veils.
  ['radiatus','pileus'],['radiatus','velum']];
export const clash=(a,b)=>exclusive.some(set=>a!==b&&set.includes(a)&&set.includes(b));

// Resolve a requested species and varieties against a genus. Anything the
// genus does not admit is dropped, so a scene never carries an invalid name.
export function classify(genus,requested={}){
  const g=genera[genus];
  if(!g)return {genus:null,species:null,varieties:[]};
  const sp=g.species.includes(requested.species)?requested.species:null;
  const asked=[requested.varieties??requested.variety??[]].flat();
  const out=[];
  for(const v of asked){
    if(!admits(genus,sp).includes(v)||out.includes(v))continue;
    if(exclusive.some(set=>set.includes(v)&&set.some(o=>out.includes(o))))continue;
    out.push(v);
  }
  return {genus,species:sp,varieties:out};
}

// The Atlas abbreviation, e.g. "Sc cas un" or "Ac len".
export function label({genus,species:sp,varieties:vs=[],features:fs=[]}){
  if(!genus)return '';
  return [genera[genus].abbr,sp&&species[sp].abbr,...vs.map(v=>varieties[v].abbr),...fs.map(f=>features[f].abbr)].filter(Boolean).join(' ');
}
