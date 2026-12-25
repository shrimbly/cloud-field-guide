import test from 'node:test';
import assert from 'node:assert/strict';
import {flashAt,flashes} from '../engine/lightning.mjs';
import {clouds} from '../engine/index.mjs';

const storms=[['cumulonimbus','capillatus'],['supercell','capillatus']];
test('Only a capillatus and a supercell have lightning',()=>{
  for(const cloud of Object.keys(clouds))for(const species of [null,...clouds[cloud].variants?.species??[]]){
    const has=storms.some(([c,s])=>c===cloud&&(s===species||c==='supercell'));
    assert.equal(flashes(cloud,species),has,cloud+' '+species);
    if(!has)for(let t=0;t<60;t+=.1)assert.equal(flashAt(cloud,species,18,t),null);
  }
});
test('A moment always looks the same',()=>{
  const strip=({rand,...rest})=>rest;
  for(let t=0;t<60;t+=.05){const a=flashAt('supercell','capillatus',7,t);if(a)assert.deepEqual(strip(a),strip(flashAt('supercell','capillatus',7,t)));}
});
// People can be sensitive to more than three flashes in a second. Every change of
// a tenth of full strength that is followed by its opposite counts.
test('Flashes are gentle',()=>{
  for(const [cloud,species] of storms)for(const seed of [0,18,512,4294967295])for(const part of ['a','b','bolt','all']){
    const rises=[];let low=0,high=0,up=false,flashCount=0,last;
    for(let t=0;t<600;t+=1/120){
      const f=flashAt(cloud,species,seed,t), v=(part==='all'?f&&Math.max(f.a,f.b,f.bolt):f?.[part])??0;
      assert.ok(v>=0&&v<=1);
      if(f&&f.id!==last){flashCount++;last=f.id;}
      if(up){high=Math.max(high,v);if(v<high-.1){up=false;low=v;}}
      else{low=Math.min(low,v);if(v>low+.1){up=true;high=v;rises.push(t);}}
    }
    for(let i=2;i<rises.length;i++)assert.ok(rises[i]-rises[i-2]>1,`${cloud} ${part}: three rises within a second`);
    assert.ok(flashCount/10<20,cloud+' flashes too often');
  }
});
