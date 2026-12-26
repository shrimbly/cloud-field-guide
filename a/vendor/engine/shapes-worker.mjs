import {build} from './shapes.mjs';
onmessage=({data:{id,cloud,seed,options}})=>{
  const form=build(cloud,seed,options);
  postMessage({id,form},[form.data.buffer,form.lobes.buffer,...form.map?[form.map.buffer]:[]]);
};
