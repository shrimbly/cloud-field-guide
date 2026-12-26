// The scaffold of a cloud takes the CPU up to a third of a second to build and
// is wanted by everything that draws or measures that cloud. It is built once,
// in a worker if there is time to ask for it ahead, and the last few are kept.
import {clouds,given} from './library.mjs';
import {buildForm} from './forms.mjs';
import {iceMap,iceStyle} from './ice.mjs';
const kept=new Map(), coming=new Map(), KEEP=16;
const plain=(cloud,{species,varieties=[],features}={})=>{
  species??=clouds[cloud].taxon.species??null;
  return {species,varieties:[...varieties],features:[...features??given(cloud,species)]};
};
const keyOf=(cloud,seed,o)=>[cloud,seed,o.species,o.varieties,o.features].join('|');
function keep(key,form){
  kept.delete(key);
  kept.set(key,form);
  if(kept.size>KEEP)kept.delete(kept.keys().next().value);
  return form;
}
// buildForm() with the map of its ice, if it has any. Do not change what it returns.
export function build(cloud,seed,options){
  const o=plain(cloud,options), form=buildForm(cloud,seed,o), style=iceStyle(cloud,o.species,o.varieties,o.features);
  if(style)form.map=iceMap(form.cells,style.tile);
  return form;
}
export function shapeOf(cloud,seed,options){
  const key=keyOf(cloud,seed,plain(cloud,options));
  return keep(key,kept.get(key)??build(cloud,seed,options));
}
let worker, asked=0;
const answers=new Map();
function ask(cloud,seed,o){
  if(worker===undefined)try{
    worker=new Worker(new URL('shapes-worker.mjs',import.meta.url),{type:'module'});
    worker.onmessage=({data:{id,form}})=>{answers.get(id)?.(form);answers.delete(id);};
    // Without a worker everything still works, only less smoothly.
    worker.onerror=()=>{worker=null;for(const done of answers.values())done(null);answers.clear();};
  }catch{worker=null;}
  if(!worker)return Promise.resolve(null);
  return new Promise(done=>{answers.set(++asked,done);worker.postMessage({id:asked,cloud,seed,options:o});});
}
// Starts building a shape in the background. True once shapeOf() has it at hand.
export function shapeReady(cloud,seed,options){
  const o=plain(cloud,options), key=keyOf(cloud,seed,o);
  if(kept.has(key))return true;
  if(!coming.has(key))coming.set(key,ask(cloud,seed,o).then(form=>{coming.delete(key);keep(key,form??build(cloud,seed,o));}));
  return false;
}
