import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const endpoint='https://local.pokemon.jp/manhole/search/?keyword=';
const response=await fetch(endpoint);
if(!response.ok)throw new Error('Official source HTTP '+response.status);
const raw=await response.json();
if(!Array.isArray(raw.list)||!raw.list.length||raw.total!==raw.list.length)throw new Error('Official response incomplete; old data kept.');
const items=raw.list.map(p=>{
 const latitude=Number(p.lat),longitude=Number(p.lng);
 if(!p.lat||!p.lng||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw new Error('Missing or invalid coordinates for '+p.manhole_no+'; old data kept.');
 return {id:String(p.manhole_no),title:p.name,prefecture:p.pref_name,city:p.city,address:p.pref_name+p.city+p.address,pokemon:p.pokemon_list.map(x=>x.name),latitude,longitude,image:new URL(p.picture.url_m,'https://local.pokemon.jp').href,source:`https://local.pokemon.jp/manhole/desc/${p.manhole_no}/`,installationDate:p.installation_date||''};
});
if(new Set(items.map(p=>p.id)).size!==items.length)throw new Error('Duplicate IDs; old data kept.');
const updatedOn=new Date().toISOString().slice(0,10),data={updatedOn,source:'https://local.pokemon.jp/manhole/',dataSource:endpoint,count:items.length,prefectures:new Set(items.map(p=>p.prefecture)).size,items};
const dir=new URL('../web/data/',import.meta.url);
await writeFile(new URL('pokefuta.json',dir),JSON.stringify(data,null,2)+'\n');
await writeFile(new URL('pokefuta.js',dir),'window.TRAVEL_DATA=window.TRAVEL_DATA||{};window.TRAVEL_DATA.pokefuta='+JSON.stringify(data)+';\n');
console.log(`Updated ${items.length} official locations at ${fileURLToPath(dir)}. Does not change trip records.`);
