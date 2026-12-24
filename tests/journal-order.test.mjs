import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const scripts=['core','app'].map(name=>read('web/assets/'+name+'.js'));
const stop=(id,time,props={})=>({id,time,title:id,mapQuery:id,note:'',record:'',status:'planned',...props});
const day=(times,n=1)=>({id:'d'+n,title:'Day '+n,date:'2090-04-0'+n,mode:'walking',
 events:times.map((t,i)=>typeof t==='string'?stop(String.fromCharCode(65+i),t):t)});
function entry(id,time,custom=false,fields={},dayId='d1'){
 return {id:custom?id:JSON.stringify([dayId,id]),revision:1,
  data:{dayId,custom:String(custom),time,title:id,mapQuery:id,status:'planned',note:'',...fields}};
}
const add=(id,time)=>entry(id,time,true);
const ids=events=>events.map(e=>e.id);
function freeze(x){
 if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}
 return x;
}

// Real render and export handlers, synthetic data and in-memory browser stubs only.
async function fixture(days,entries=[],source=scripts){
 const plan=freeze({schemaVersion:1,id:'fixture',title:'Test',subtitle:'',destination:'',notes:'',
  startDate:days[0].date,endDate:days.at(-1).date,days,food:[],gifts:[],bookmarks:[],visits:{},flights:[],stays:[]});
 const personal=structuredClone(plan);
 personal.days[0].events[0].record='local only';
 const nodes=new Map(),writes=[];
 function node(k){
  if(!nodes.has(k))nodes.set(k,{innerHTML:'',style:{},addEventListener(ev,fn){this[ev]=fn;},
   querySelectorAll:()=>[],querySelector:()=>null,showModal(){},close(){}});
  return nodes.get(k);
 }
 const main=node('#main');
 let blob;
 const context=createContext({TRAVEL_DATA:{trip:plan},URLSearchParams,Blob,
  URL:class extends URL{static createObjectURL(value){blob=value;return 'blob:test';}},
  location:{protocol:'https:',hash:'#trip'},addEventListener(){},setTimeout(){},clearTimeout(){},
  localStorage:{getItem:k=>k==='travel-pocket-template-v1:fixture'?JSON.stringify(personal):null,
   setItem:k=>writes.push(k)},
  document:{querySelector:node,querySelectorAll:()=>[],body:{append(){}},createElement:()=>({click(){},remove(){}})},
  fetch:async(path,options)=>{
   if(options.method!=='GET'){writes.push(path);throw Error('unexpected write');}
   const data=path==='/api/journal'?{editable:true,entries:freeze(entries)}:{entries:[]};
   return {ok:true,json:async()=>data};
  }});
 context.window=context;
 for(const script of source)runInContext(script,context);
 await new Promise(resolve=>setImmediate(resolve));
 const click=(action,props={})=>main.click({target:{closest:()=>({dataset:{action,...props}})}});
 const mode=viewMode=>click('timeline-mode',{viewMode});
 const download=async action=>{blob=null;await click(action);return blob.text();};
 const backup=async(action='export-public')=>JSON.parse(await download(action));
 const shared=await backup();
 assert.deepEqual(await backup(),shared);
 assert.deepEqual(writes,[]);
 assert.equal(context.TravelCore.validateTrip(shared),shared);
 return {shared,main,mode,backup,download,click,context,node,writes,plan,personal};
}
async function check(times,entries,expected){
 const {shared,main}=await fixture([day(times)],entries);
 assert.deepEqual(ids(shared.days[0].events),expected);
 assert.deepEqual([...main.innerHTML.matchAll(/<h4>([^<]+)/g)].map(m=>m[1]),expected);
}

test('F1/F2 supplied order, including an already reversed manual day',async()=>{
 for(const times of [['上午','上午至中午','14:00','18:00'],['14:00','18:00','上午','上午至中午']]){
  await check(times,[],['A','B','C','D']);
 }
});
test('F3 notes, status, formatting and unrelated edits never trigger a day sort',async()=>{
 const times=['上午','上午至中午','建議 15:30–16:00','18:35 日本／20:10 台灣'];
 await check(times,[entry('C',times[2],false,{note:'hello',status:'done'})],['A','B','C','D']);
 await check(['16:00','12:00','上午','自由活動'],[entry('A','16:00',false,{status:'skipped'}),
  entry('B','約 12:00'),entry('missing','07:00')],['A','B','C','D']);
});
test('F4 only a changed clock may move, in either direction, unless anchors conflict',async()=>{
 const times=['15:00','16:00','12:00','18:00'];
 await check(times,[entry('A','09:00')],['A','B','C','D']);
 await check(times,[entry('A','17:00')],['B','C','A','D']);
 await check(times,[entry('D','09:00')],['D','A','B','C']);
 await check(times,[add('X','14:00')],['A','B','C','D','X']);
 await check(['10:00','12:00','14:00'],[entry('A','15:00'),entry('B','17:00')],['C','A','B']);
});
test('F5 conservative windows: prefixes, semantic anchors and ambiguous clocks',async()=>{
 const labels=['上午','上午至中午','午餐','下午','晚間'];
 await check(labels,[add('X','建議 15:30–16:00')],['A','B','C','D','X','E']);
 await check(labels,[add('X','約 10:00')],['A','B','X','C','D','E']);
 await check(['9:00','18:35'],[add('X','建議 15:30–16:00')],['A','X','B']);
 await check(['09:00','14:00','18:00'],[entry('A','自由活動'),add('X','約 15:00')],['A','B','X','C']);
 for(const t of ['','待定','自由活動','午餐','今晚有空','9:60','24:00','約 12:00 備註',
  '23:30–00:30','00:20 (+1)','08:00 UTC','01:30 日本／00:30 台灣','台灣 10:00 / 日本 11:00']){
  await check(['16:00','17:00'],[entry('A',t),add('X',t)],['A','B','X']);
 }
 await check(['18:00','自由活動','19:00'],[add('X','08:00')],['A','B','C','X']);
});
test('F6 ties and overlapping windows keep input order, including multiple additions',async()=>{
 await check(['12:00','14:00–16:00','18:00'],[add('X','15:00'),add('Y','15:00')],['A','B','X','Y','C']);
 await check(['10:00','14:00','14:00'],[entry('A','14:00')],['A','B','C']);
 await check(['15:30–16:00','17:00'],[add('X','14:00–15:30')],['A','X','B']);
});
test('F7 same ID on separate days, repeatable exports, plan and personal isolation',async()=>{
 const days=[day(['09:00','11:00']),day(['10:00','12:00'],2)];
 const a=await fixture(days,[entry('A','13:00',false,{note:'day two'},'d2')]);
 assert.deepEqual(a.shared.days[0],days[0]);
 assert.deepEqual(ids(a.shared.days[1].events),['B','A']);
 assert.equal(a.shared.days[1].events[1].record,'day two');
 await a.mode('personal');assert.deepEqual(await a.backup('export'),a.personal);
 await a.mode('plan');assert.deepEqual(await a.backup(),a.plan);
 await a.mode('actual');assert.deepEqual(await a.backup(),a.shared);
 assert.deepEqual(a.writes,[]);
});
test('F8 route, CSV and timeline agree without changing optional, done, skipped or next-stop policy',async()=>{
 const a=await fixture([day([stop('A','08:00',{status:'done'}),stop('B','09:00',{status:'skipped'}),
  stop('C','12:00–13:00',{optional:true}),'17:00'])],[add('X','14:00')]);
 const d=a.shared.days[0],C=a.context.TravelCore;
 assert.deepEqual(ids(d.events),['A','B','C','X','D']);
 assert.deepEqual([...C.dayRouteSegments(d)[0].labels],['A','C','X','D']);
 assert.deepEqual([...C.dayRouteSegments(d,true)[0].labels],['A','X','D']);
 assert.deepEqual((await a.download('export-map')).split('\r\n').slice(1).map(s=>s.split('"')[1]),['A','C','X','D']);
 const next=minute=>C.tripOverview([d],{date:d.date,minute}).next.event.id;
 assert.equal(next(0),'C');assert.equal(next(780),'C');assert.equal(next(781),'X');
 a.context.location.hash='#routes';await a.mode('actual');
 assert.match(a.main.innerHTML,/origin=A.*destination=D.*waypoints=C%7CX/);
 assert.deepEqual(a.writes,[]);
});
test('Editing a custom note keeps the row in place after the simulated save response',async()=>{
 const a=await fixture([day(['08:00'])],[add('X','自由活動'),add('Y','自由活動')]);
 const fields={title:'X',time:'自由活動',mapQuery:'X',note:'new note',status:'done'};
 const mockSaves=[];
 a.context.fetch=async(path,options)=>{
  const body=JSON.parse(options.body);mockSaves.push([path,options.method,body]);
  return {ok:true,json:async()=>({entry:{...body,revision:2}})};
 };
 a.context.FormData=class {constructor(){return Object.entries(fields);}};
 await a.click('shared-event',{day:'d1',id:'X'});
 const form=a.node('#editor-form');form.querySelector=()=>({});
 await form.onsubmit({preventDefault(){}});
 assert.equal(a.node('#form-error').textContent,'');
 assert.deepEqual(mockSaves,[['/api/journal','PUT',{id:'X',revision:1,data:{...fields,dayId:'d1',custom:'true'}}]]);
 const events=(await a.backup()).days[0].events;
 assert.deepEqual(ids(events),['A','X','Y']);
 assert.equal(events[1].record,'new note');
});

test('next stop recognizes an explicit recommended time window consistently with the displayed schedule',async()=>{
 const a=await fixture([day(['09:00','建議 15:30–16:00','18:35'])],[entry('A','09:00',false,{status:'done'})]);
 const d=a.shared.days[0],C=a.context.TravelCore;
 assert.equal(C.tripOverview([d],{date:d.date,minute:840}).next.event.id,'B');
 assert.equal(C.tripOverview([d],{date:d.date,minute:960}).next.event.id,'B');
 assert.equal(C.tripOverview([d],{date:d.date,minute:961}).next.event.id,'C');
});

test('new untimed custom stop has the same order immediately after save and after another client reload',async()=>{
 const a=await fixture([day(['08:00'])],[add('z','自由活動')]);
 const data={title:'a',time:'自由活動',mapQuery:'a',note:'new',status:'planned'};
 a.context.crypto={randomUUID:()=> 'a'};
 a.context.fetch=async(path,options)=>{
  const body=JSON.parse(options.body);
  assert.equal(options.method,'PUT');assert.equal(body.id,'a');
  return {ok:true,json:async()=>({entry:{...body,revision:1}})};
 };
 a.context.FormData=class {constructor(){return Object.entries(data);}};
 await a.click('shared-add',{day:'d1'});
 const form=a.node('#editor-form');form.querySelector=()=>({});
 await form.onsubmit({preventDefault(){}});
 assert.equal(a.node('#form-error').textContent,'');
 const saved=ids((await a.backup()).days[0].events);
 const b=await fixture([day(['08:00'])],[add('a','自由活動'),add('z','自由活動')]);
 assert.deepEqual(saved,['A','a','z']);assert.deepEqual(ids(b.shared.days[0].events),saved);
});
