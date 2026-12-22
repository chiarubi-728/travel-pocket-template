import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const sourcePaths=['data/trip.js','data/coupons.js','data/pokefuta.js','assets/core.js','assets/palette.js','assets/app.js'];
const blank=JSON.parse(read('web/data/trip.json'));
const event={id:'bus',title:'測試巴士',time:'09:00–09:40',mapQuery:'測試車站',note:'請先確認月台',record:'',status:'planned',travelMode:'transit'};
const day={id:'day-test',date:'2090-03-08',title:'市區 → 溫泉',mode:'walking',events:[event]};
const withTrip=(...events)=>({...blank,id:'qa-trip-seoul',title:'假行程',destination:'測試市',startDate:day.date,endDate:day.date,days:[{...day,events}],stays:[{id:'stay',title:'測試旅館',date:day.date,time:'15:00',mapQuery:'測試旅館',confirmation:'住宿已確認'}]});
const fakeTrip=withTrip({...event,confirmation:'已確認',boardingMap:'https://www.google.com/maps/search/?api=1&query=FakeBoard',arrivalMap:'https://www.google.com/maps/search/?api=1&query=FakeArrival',url:'https://example.com/tickets'});
const single=read('旅行口袋-單檔預覽.html');
test('standalone HTML also identifies itself as UTF-8 when served as plain text',()=>{
 assert.match(single,/^\uFEFF<!doctype html>/i);
 assert.match(single,/<title>旅行口袋/);
});
const blocks=[...single.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);

function render(trip,hash='',standalone=false,record=false,initialStorage={},date=''){
 class FixedDate extends Date{constructor(...args){super(...(args.length?args:[date+'T08:00:00']));}}
 const nodes=new Map(),handlers={};
 const selector=k=>{if(!nodes.has(k))nodes.set(k,{hidden:false,innerHTML:'',children:[],addEventListener:(event,f)=>{handlers[k+event]=f;},querySelectorAll:()=>[],querySelector:()=>null});return nodes.get(k);};
 const location={hash,protocol:'file:'},document={querySelector:selector,querySelectorAll:()=>[],title:''};
 const storage=new Map(Object.entries(initialStorage));
 const context=createContext({...(date?{Date:FixedDate}:{}),document,location,URL,URLSearchParams,localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)}});
 context.window=context;context.addEventListener=()=>{};
 for(const [i,path] of sourcePaths.entries()){
  if(path==='assets/app.js'&&trip)context.TRAVEL_DATA.trip=trip;
  runInContext(standalone?blocks[i]:read('web/'+path),context,{filename:path});
 }
 if(record)handlers['#mainclick']({target:{closest:()=>({dataset:{action:'timeline-mode',viewMode:'personal'}})}});
 return {body:selector('#main').innerHTML,tab:selector('.nav a[href="#transport"]').hidden,title:document.title,core:context.TravelCore,storage,setCouponRegion(value){handlers['#mainchange']({target:{dataset:{filter:'couponGroup'},value}});return selector('#main').innerHTML;}};
}
test('transport retains independent booking status and both original station links',()=>{
 const {body,tab}=render(fakeTrip,'',false,false,{},day.date);
 assert.equal(tab,false);
 assert.match(body,/訂位：已確認/);
 assert.match(body,/訂位：住宿已確認/);
 assert.match(body,/FakeBoard[^>]*>上車地圖/);
 assert.match(body,/FakeArrival[^>]*>下車地圖/);
 assert.match(body,/travelmode=transit[^>]*>導航到這站/);
 const records=render(fakeTrip,'',false,true).body;
 assert.match(records,/訂位：已確認/);
 assert.match(records,/預定／待走/);
 const dedicated=render(fakeTrip,'#transport');
 assert.match(dedicated.title,/交通與訂票/);
 assert.match(dedicated.body,/測試巴士/);
 assert.match(dedicated.body,/https:\/\/example.com\/tickets/);
});
test('no transport data hides the tab and does not expose an empty direct route',()=>{
 const trip=withTrip({...event,title:'測試散步',travelMode:'walking',boardingMap:'javascript:bad()'});
 for(const standalone of [false,true]){
  const result=render(trip,'#transport',standalone);
  assert.equal(result.tab,true);
  assert.equal(result.title,'假行程｜旅行口袋');
  assert.doesNotMatch(result.body,/javascript:bad/);
 }
});
test('single-file artifact renders the same trip and validates new import fields',()=>{
 assert.equal(blocks.length,sourcePaths.length);
 for(const hash of ['', '#transport']){
  const standalone=render(fakeTrip,hash,true),website=render(fakeTrip,hash);
  assert.equal(standalone.body,website.body);
  assert.match(standalone.body,/FakeArrival/);
 }
 const {core}=render(blank);
 assert.doesNotThrow(()=>core.validateTrip(fakeTrip));
 assert.throws(()=>core.validateTrip(withTrip({...event,confirmation:123})),/訂位或地圖欄位/);
 assert.throws(()=>core.validateTrip(withTrip({...event,transport:'true'})),/交通標記/);
});

test('original itinerary never mixes another trip or personal lodging metadata',()=>{
 const key='travel-pocket-template-v1';
 const unrelated={...fakeTrip,id:'qa-other',title:'另一趟旅行',stays:[]};
 const clean=render(fakeTrip,'',false,false,{[key]:JSON.stringify(unrelated)});
 assert.match(clean.body,/測試旅館/);
 assert.doesNotMatch(clean.body,/另一趟旅行/);
 const sameTrip={...fakeTrip,title:'個人旅行標題',stays:[{id:'personal',title:'個人旅館'}]};
 const legacy={[key]:JSON.stringify(sameTrip)};
 const original=render(fakeTrip,'',false,false,legacy);
 assert.match(original.body,/測試旅館/);
 assert.doesNotMatch(original.body,/個人旅館/);
 const personal=render(fakeTrip,'',false,true,legacy);
 assert.match(personal.body,/個人旅館/);
 assert.ok(personal.storage.has(key+':qa-trip-seoul'));
});

test('flight or lodging still appears in the overview without any travel days',()=>{
 const flight={id:'flight-only',title:'測試航班 ZZ123',confirmation:'待確認'};
 const stay={id:'stay-only',title:'測試住宿',note:'入住日期未定'};
 for(const standalone of [false,true]){
  const onlyStay=render({...blank,stays:[stay]},'',standalone);
  assert.match(onlyStay.body,/住宿安排/);
  assert.match(onlyStay.body,/測試住宿/);
  assert.match(onlyStay.body,/入住日期未定/);
  assert.doesNotMatch(onlyStay.body,/id="flights"|id="itinerary"/);
  assert.equal(onlyStay.tab,true);
  const onlyFlight=render({...blank,flights:[flight]},'',standalone);
  assert.match(onlyFlight.body,/測試航班 ZZ123/);
  assert.match(onlyFlight.body,/訂位：待確認/);
  assert.doesNotMatch(onlyFlight.body,/id="stay"|id="itinerary"/);
  assert.equal(onlyFlight.tab,false);
  const both=render({...blank,stays:[stay],flights:[flight]},'',standalone);
  assert.match(both.body,/測試住宿/);
  assert.match(both.body,/測試航班 ZZ123/);
  assert.match(both.body,/還沒有每日行程/);
  assert.match(render(blank,'',standalone).body,/從下一趟旅行開始/);
 }
});

test('countdown uses whole calendar days and switches to today/next on departure',()=>{
 for(const standalone of [false,true]){
  const view=(trip,date)=>render(trip,'',standalone,false,{},date).body;
  const before=view(fakeTrip,'2090-03-06');
  assert.match(before,/距離出發還有 2 天/);
  assert.doesNotMatch(before,/class="next-stop"|導航到這站/);
  assert.match(view(fakeTrip,'2090-03-07'),/距離出發還有 1 天/);
  const departure=view(fakeTrip,day.date);
  assert.doesNotMatch(departure,/距離出發還有/);
  assert.match(departure,/class="next-stop"/);
  assert.match(departure,/今天 · /);
  for(const trip of [fakeTrip,{...fakeTrip,startDate:''},{...fakeTrip,startDate:'2090-02-30'}])
   assert.doesNotMatch(view(trip,'2090-03-09'),/距離出發還有/);
  assert.doesNotMatch(view({...fakeTrip,startDate:''},'2090-03-07'),/距離出發還有/);
  const onlyStay={...fakeTrip,days:[]};
  const emptyBefore=view(onlyStay,'2090-03-07');
  assert.match(emptyBefore,/距離出發還有 1 天/);assert.match(emptyBefore,/測試旅館/);
  assert.doesNotMatch(view(onlyStay,day.date),/距離出發還有/);
 }
});


test('today surfaces only explicit original meetings and supplied map details',()=>{
 const meeting={...event,id:'meet',title:'飯店大廳集合',time:'08:30',mapQuery:'',note:'',url:'https://maps.app.goo.gl/DemoMeetingOnly'};
 const invalid={...meeting,id:'no-map',title:'南門集合',time:'10:00',url:'javascript:bad()'};
 const exclusions=[{...invalid,id:'untimed',title:'車站集合',time:''},{...invalid,id:'not-meeting',title:'不用集合'},{...invalid,id:'skipped',title:'東門集合',status:'skipped'},{...invalid,id:'museum',title:'集合住宅展'},{...invalid,id:'late',title:'西門集合'}];
 const trip=withTrip(meeting,invalid,...exclusions.slice(0,-1));
 trip.endDate='2090-03-09';
 trip.days.push({...day,id:'tomorrow',date:trip.endDate,events:[exclusions.at(-1)]});
 const box=body=>body.match(/<div class="next-stop trip-meeting">([\s\S]*?)<\/section>/)?.[1].split('<div class="next-stop">')[0]??'';
 for(const standalone of [false,true]){
  const body=render(trip,'',standalone,false,{},day.date).body;
  const summary=box(body);
  assert.match(summary,/集合提醒[\s\S]*08:30 飯店大廳集合/);
  assert.match(summary,/maps\.app\.goo\.gl\/DemoMeetingOnly[^>]*>集合地點地圖/);
  assert.match(summary,/10:00 南門集合/);
  assert.doesNotMatch(summary,/西門|東門|車站|不用集合|集合住宅展|javascript/);
  assert.equal((summary.match(/集合地點地圖/g)||[]).length,1);
  assert.ok(body.indexOf('集合提醒')<body.indexOf('下一站'));
  assert.doesNotMatch(render(trip,'',standalone,false,{},'2090-03-07').body,/集合提醒/);
  assert.doesNotMatch(render(withTrip(event),'',standalone,false,{},day.date).body,/集合提醒/);
  const personal=withTrip({...meeting,title:'個人私下集合'});
  const key='travel-pocket-template-v1:'+trip.id;
  const personalBody=render(trip,'',standalone,true,{[key]:JSON.stringify(personal)},day.date).body;
  assert.match(box(personalBody),/飯店大廳集合/);
  assert.doesNotMatch(box(personalBody),/個人私下集合/);
 }
});


test('coupon tabs filter by actual region in web and downloaded HTML',()=>{
 for(const single of [false,true]){
  const result=render(blank,'#coupons',single,false,{},'2026-12-21');
  assert.match(result.body,/全日本優惠券/);
  assert.match(result.body,/37／37/);
  assert.doesNotMatch(result.body,/沖繩優先|創作者合作碼|尚未重查/);
  const tohoku=result.setCouponRegion('東北');
  assert.match(tohoku,/三井 OUTLET PARK/);
  assert.doesNotMatch(tohoku,/永旺琉球/);
  const chugoku=result.setCouponRegion('中國地方');
  assert.match(chugoku,/廣島市旅人優惠 HOP/);
  assert.doesNotMatch(chugoku,/阪神梅田本店/);
  const nationwide=result.setCouponRegion('全國連鎖');
  assert.match(nationwide,/唐吉訶德/);
  assert.match(nationwide,/Bic Camera/);
  assert.doesNotMatch(nationwide,/永旺琉球/);
  const okinawa=result.setCouponRegion('沖繩');
  assert.match(okinawa,/永旺琉球/);
  assert.doesNotMatch(okinawa,/廣島市旅人優惠 HOP/);
 }
 assert.match(render(blank,'#coupons',true,false,{},'2027-02-01').body,/大阪梅田商圈購物餐飲券[\s\S]*?原券期限已過/);
});
