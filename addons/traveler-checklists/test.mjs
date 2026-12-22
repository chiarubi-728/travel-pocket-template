import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,copyFile,mkdtemp,cp,rm,stat} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {runInNewContext} from 'node:vm';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
async function fixture(){
 const wd=await mkdtemp(path.join(os.tmpdir(),'travel-checklists-'));
 for(const dir of ['addons','web','worker','scripts','drizzle','migrations'])await cp(path.join(root,dir),path.join(wd,dir),{recursive:true});
 await copyFile(path.join(root,'package.json'),path.join(wd,'package.json'));
 return wd;
}
const run=(wd,...args)=>execFileSync(process.execPath,args,{cwd:wd,stdio:'pipe'});
const read=(wd,p)=>readFile(path.join(wd,p),'utf8');
function makeDB(){const sql=new DatabaseSync(':memory:');return {sql,prepare(query){
  const methods=(args=[])=>({first:async()=>sql.prepare(query).get(...args),all:async()=>({results:sql.prepare(query).all(...args)}),run:async()=>({meta:{changes:sql.prepare(query).run(...args).changes}})});
  return {...methods(),bind:(...args)=>methods(args)};
 },batch:async function(list){sql.exec('BEGIN');try{for(const q of list)await q.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};}
const origin='https://example.com';
const makeClient=(worker,env)=>async(p,body,headers={})=>{
 const request=new Request(origin+p,body===undefined?{}:{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
 return worker.fetch(request,env);
};
test('default build remains opt-out, optional install produces worker and isolated traveler state',async()=>{
 const wd=await fixture();try{
  assert.doesNotMatch(await read(wd,'web/index.html'),/travelers\.html/);
  const originalWorker=await read(wd,'worker/pocket.js');
  assert.doesNotMatch(originalWorker,/TRAVELER-CHECKLISTS:ENABLED/);
  run(wd,'scripts/build-sites.mjs');
  const plain=(await import(pathToFileURL(path.join(wd,'dist/server/index.js'))+'?baseline')).default;
  assert.equal((await plain.fetch(new Request(origin+'/api/travelers'),{})).status,404);
  assert.equal((await plain.fetch(new Request(origin+'/travelers.html'),{})).status,404);
  run(wd,'addons/traveler-checklists/enable.mjs','--people','4');
  assert.match(await read(wd,'web/index.html'),/href="travelers.html">我的待辦/);
  assert.match(await read(wd,'worker/pocket.js'),/TRAVELER-CHECKLISTS:ENABLED/);
  assert.throws(()=>run(wd,'addons/traveler-checklists/enable.mjs'),/已啟用/);
  const journal=JSON.parse(await read(wd,'drizzle/meta/_journal.json'));
  assert.equal(journal.entries[1].tag,'0001_traveler_checklists');
  assert.equal(await read(wd,'drizzle/0001_traveler_checklists.sql'),await read(wd,'migrations/0003_traveler_checklists.sql'));
  run(wd,'scripts/build-sites.mjs');
  const worker=(await import(pathToFileURL(path.join(wd,'dist/server/index.js'))+'?enabled')).default;
  const cloudflare=(await import(pathToFileURL(path.join(wd,'worker/index.js')))).default;
  const db=makeDB();
  for(const p of ['drizzle/0000_pocket_records.sql','drizzle/0001_traveler_checklists.sql'])db.sql.exec((await read(wd,p)).replaceAll('--> statement-breakpoint',''));
  const a=makeClient(worker,{DB:db,POCKET_CHECKLIST_WRITES:'1'}),b=makeClient(cloudflare,{DB:db,POCKET_CHECKLIST_WRITES:'1'}),ro=makeClient(worker,{DB:db});
  assert.equal((await a('/travelers.html')).status,200);
  assert.match(await (await a('/travelers.html')).text(),/我的行前待辦/);
  assert.equal((await a('/assets/travelers.js')).status,200);
  const initial=await(await a('/api/travelers')).json();
  assert.deepEqual(initial.members.map(x=>x.name),['1','2','3','4']);
  assert.equal(initial.editable,true);
  assert.equal((await(await a('/api/travelers/1')).json()).hasName,false);
  assert.equal((await(await a('/api/travelers/4/name',{name:'4'})).json()).hasName,true);
  assert.equal((await(await b('/api/travelers/4')).json()).hasName,true);
  assert.equal((await(await a('/api/travelers/3')).json()).hasName,false);
  assert.equal((await b('/api/travelers/5')).status,404);
  const check=(await(await ro('/api/travelers')).json());assert.equal(check.editable,false);
  assert.equal((await ro('/api/travelers/1/name',{name:'不能寫'})).status,403);
  assert.equal((await a('/api/travelers/1/name',{name:'阻擋跨站'},{origin:'https://elsewhere.com'})).status,403);
  assert.equal((await a('/api/travelers/1/name',{name:'旅伴甲'})).status,200);
  assert.equal((await b('/api/travelers/2/name',{name:'旅伴乙'})).status,200);
  await Promise.all([a('/api/travelers/1/check',{task:'passport',done:true}),b('/api/travelers/2/check',{task:'flights',done:true})]);
  const ap=await(await b('/api/travelers/1')).json(),bp=await(await a('/api/travelers/2')).json();
  assert.equal(ap.name,'旅伴甲');assert.equal(bp.name,'旅伴乙');assert.equal(ap.hasName,true);assert.equal(bp.hasName,true);
  assert.equal(ap.checks.passport,true);assert.equal(bp.checks.passport,undefined);assert.equal(bp.checks.flights,true);assert.equal(ap.checks.flights,undefined);
  const created=await(await a('/api/travelers/1/custom',{op:'add',label:'測試待辦 <tag>'})).json();
  const task=created.custom[0];assert.equal(task.label,'測試待辦 <tag>');
  assert.equal((await b('/api/travelers/2/check',{task:task.id,done:true})).status,404);
  assert.equal((await a('/api/travelers/1/check',{task:task.id,done:true})).status,200);
  assert.equal((await b('/api/travelers/1/custom',{op:'delete',id:task.id})).status,200);
  const reloaded=await(await a('/api/travelers/1')).json();assert.equal(reloaded.custom.length,0);assert.equal(reloaded.checks[task.id],undefined);
  assert.equal((await a('/api/travelers/1/check',{task:'passport',done:false})).status,200);
  assert.equal((await(await b('/api/travelers/1')).json()).checks.passport,false);
  assert.equal((await(await a('/api/journal')).json()).editable,false);
  assert.equal((await(await a('/api/bookmarks')).json()).editable,false);
  assert.equal((await makeClient(worker,{})('/api/travelers')).status,503);
 }finally{await rm(wd,{recursive:true,force:true})}
});
test('installer accepts 1–16 people and rejects bad config before writing files',async()=>{
 const wd=await fixture();try{
  const original=await read(wd,'web/index.html');
  assert.throws(()=>run(wd,'addons/traveler-checklists/enable.mjs','--people','17'));
  assert.equal(await read(wd,'web/index.html'),original);
  await assert.rejects(stat(path.join(wd,'web/travelers.html')));
  run(wd,'addons/traveler-checklists/enable.mjs','--people','6');
  assert.match(await read(wd,'worker/pocket.js'),/const travelerConfig=\{"members":6/);
 }finally{await rm(wd,{recursive:true,force:true})}
});


test('UI asks unrenamed members on explicit choice only; skip and autosync do not open a naming dialog',async()=>{
 const nodes=new Map(),events={},profiles={
  1:{id:1,name:'1',hasName:false,editable:true,checks:{},custom:[]},
  2:{id:2,name:'旅伴乙',hasName:true,editable:true,checks:{},custom:[]},
  3:{id:3,name:'3',hasName:true,editable:true,checks:{},custom:[]},
  4:{id:4,name:'4',hasName:false,editable:false,checks:{},custom:[]}
 };
 const node=s=>{if(!nodes.has(s))nodes.set(s,{textContent:'',value:'',hidden:false,open:false,opens:0,addEventListener:(type,f)=>events[s+':'+type]=f,showModal(){this.open=true;this.opens++},close(){this.open=false}});return nodes.get(s)};
 const local=new Map(),window={TRAVEL_DATA:{trip:{id:'test-trip'}},addEventListener:(e,h)=>events['window:'+e]=h};
 const fetch=async(path,options)=>({ok:true,json:async()=>{if(path==='/api/travelers')return {editable:true,groups:[{name:'行前',items:[{id:'passport',label:'護照'}]}],members:Object.values(profiles).map(p=>({id:p.id,name:p.name}))};const id=Number(path.match(/\/(\d+)/)[1]);if(path.endsWith('/name')){profiles[id].name=JSON.parse(options.body).name;profiles[id].hasName=true}return structuredClone(profiles[id])}});
 const flush=()=>new Promise(r=>setImmediate(r));
 const select=async id=>{events['#tc-choose:click']({target:{closest:()=>({dataset:{member:String(id)}})}});await flush();await flush()};
 runInNewContext(await read(root,'addons/traveler-checklists/travelers.js'),{window,document:{querySelector:node},localStorage:{getItem:key=>local.get(key),setItem:(key,v)=>local.set(key,v)},location:{protocol:'https:'},fetch,confirm:()=>true,console});
 await flush();
 assert.match(node('#tc-choose').innerHTML,/data-member="1"[^>]*><strong>1<\/strong><\/button>/);
 assert.match(node('#tc-choose').innerHTML,/data-member="2"[^>]*><strong>旅伴乙<\/strong><\/button>/);
 assert.doesNotMatch(node('#tc-choose').innerHTML,/<small>|旅伴 2/);
 await select(1);assert.equal(node('#tc-name').textContent,'1');assert.equal(node('#tc-dialog').open,true);assert.equal(node('#tc-name-heading').textContent,'要先取個暱稱嗎？');assert.equal(node('#tc-cancel').textContent,'先略過');
 events['#tc-cancel:click']();assert.equal(node('#tc-dialog').open,false);const opens=node('#tc-dialog').opens;
 events['window:focus']();await flush();await flush();assert.equal(node('#tc-dialog').opens,opens);
 await select(2);assert.equal(node('#tc-dialog').opens,opens);
 assert.equal(node('#tc-name').textContent,'旅伴乙');assert.equal(node('#tc-status').textContent,'已同步・旅伴乙');
 await select(3);assert.equal(node('#tc-dialog').opens,opens); // even a saved numeric nickname counts
 await select(4);assert.equal(node('#tc-dialog').opens,opens); // read-only will not offer a write
 await select(1);assert.equal(node('#tc-dialog').open,true);
 node('#tc-name-input').value='旅伴甲 <測試>';await events['#tc-name-form:submit']({preventDefault(){}});assert.equal(profiles[1].hasName,true);assert.equal(node('#tc-dialog').open,false);
 assert.equal(node('#tc-name').textContent,'旅伴甲 <測試>');
 assert.match(node('#tc-choose').innerHTML,/data-member="1"[^>]*><strong>旅伴甲 &lt;測試&gt;<\/strong><\/button>/);
 const after=node('#tc-dialog').opens;await select(2);await select(1);assert.equal(node('#tc-dialog').opens,after);
 assert.equal(node('#tc-status').textContent,'已同步・旅伴甲 <測試>');
 assert.equal(local.get('travel-pocket-traveler-v1:test-trip'),'1');
 events['window:focus']();await flush();await flush();
 assert.equal(node('#tc-name').textContent,'旅伴甲 <測試>');
 events['#tc-rename:click']();assert.equal(node('#tc-dialog').open,true);assert.equal(node('#tc-name-heading').textContent,'修改暱稱');
});
