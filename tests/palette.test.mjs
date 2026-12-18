import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const external=readFileSync(new URL('../web/assets/palette.js',import.meta.url),'utf8');
const standalone=readFileSync(new URL('../旅行口袋-單檔預覽.html',import.meta.url),'utf8');
const bundled=[...standalone.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('travel-pocket-palette-v1:'));
function simulate(code,{initial='default',id='trip-a',demo=false,map=new Map(),noStorage=false}={}){
 const root={dataset:{initialPalette:initial}},options=[],events={};
 const menu={value:'',hidden:true,append:e=>options.push(e),addEventListener:(type,fn)=>events[type]=fn};
 let calls=0;
 const document={documentElement:root,getElementById:()=>menu,createElement:()=>({})};
 const localStorage={getItem:k=>{if(noStorage)throw Error('blocked');return map.get(k);},setItem:(k,v)=>{if(noStorage)throw Error('blocked');map.set(k,v);}};
 runInNewContext(code,{document,localStorage,window:{TRAVEL_DATA:{demo,trip:{id}}},fetch:()=>{calls++;throw Error('unexpected fetch');}});
 return {root,menu,options,choose:v=>{menu.value=v;events.change();},calls:()=>calls};
}
test('theme takes effect immediately, stays in this browser and cannot modify the itinerary',()=>{
 assert.equal(bundled,external);
 for(const code of [external,bundled]){
  const map=new Map([['unrelated-itinerary','original']]);
  const page=simulate(code,{initial:'ocean',map});
  assert.equal(page.root.dataset.pocketPalette,'ocean');
  assert.equal(page.menu.hidden,false);
  page.choose('rose');
  assert.equal(page.root.dataset.pocketPalette,'rose');
  assert.equal(simulate(code,{initial:'tea',map}).menu.value,'rose');
  assert.equal(simulate(code,{id:'another',initial:'tea',map}).menu.value,'tea');
  page.choose('default');
  assert(!Object.hasOwn(page.root.dataset,'pocketPalette'));
  assert.equal(map.get('unrelated-itinerary'),'original');
  assert.deepEqual([...map.keys()],['unrelated-itinerary','travel-pocket-palette-v1:trip-a']);
  assert.equal(page.calls(),0);
  const custom=simulate(code,{initial:'custom'});
  assert.equal(custom.options[0].value,'custom');assert.equal(custom.menu.value,'custom');
  const blocked=simulate(code,{noStorage:true});blocked.choose('forest');
  assert.equal(blocked.root.dataset.pocketPalette,'forest');
  blocked.choose('bad-choice');assert.equal(blocked.menu.value,'forest');
 }
});
