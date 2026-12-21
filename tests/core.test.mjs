import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const sandbox={URL,URLSearchParams,console};vm.createContext(sandbox);
vm.runInContext(await readFile(new URL('web/assets/core.js',root),'utf8'),sandbox);
const C=sandbox.TravelCore;
const load=async file=>JSON.parse(await readFile(new URL('web/data/'+file,root),'utf8'));
test('distance rejects invalid values and agrees with a quarter of Earth circumference',()=>{
 assert.equal(C.distanceKm({latitude:0,longitude:0},{latitude:0,longitude:0}),0);
 assert.ok(Math.abs(C.distanceKm({latitude:0,longitude:0},{latitude:0,longitude:90})-10007.557)<.01);
 assert.throws(()=>C.distanceKm({latitude:100,longitude:0},{latitude:0,longitude:0}));
 assert.equal(C.isPoint({latitude:'0',longitude:0}),false);
});
test('nearest leaves source order intact; missing coordinates go last',()=>{
 const items=[{id:'far',latitude:0,longitude:2},{id:'missing'},{id:'near',latitude:0,longitude:.1}];
 const sorted=C.nearest(items,{latitude:0,longitude:0});
 assert.deepEqual(Array.from(sorted,x=>x.id),['near','far','missing']);
 assert.deepEqual(items.map(x=>x.id),['far','missing','near']);
});
test('dates support leap days, reject impossible dates, and limit trip length',()=>{
 assert.deepEqual(Array.from(C.dateRange('2028-02-28','2028-03-01')),['2028-02-28','2028-02-29','2028-03-01']);
 assert.throws(()=>C.dateRange('2027-02-29','2027-03-01'));
 assert.throws(()=>C.dateRange('2027-03-02','2027-03-01'));
 assert.throws(()=>C.dateRange('2027-01-01','2027-04-01'));
});
test('route segments retain endpoints, overlap at joins and skip marked events',()=>{
 const events=Array.from({length:12},(_,i)=>({title:'Stop '+i,mapQuery:'Address '+i,status:i===3?'skipped':'planned'}));
 const parts=C.routeSegments(events,'walking');
 assert.equal(parts.length,3);
 const urls=parts.map(p=>new URL(p.url));
 assert.equal(urls[0].searchParams.get('origin'),'Address 0');
 assert.equal(urls.at(-1).searchParams.get('destination'),'Address 11');
 assert.equal(urls[0].searchParams.get('destination'),urls[1].searchParams.get('origin'));
 assert.equal(urls[1].searchParams.get('travelmode'),'walking');
 assert.ok(parts.every(p=>p.labels.length<=5&&!p.labels.includes('Stop 3')));
});
test('safe links never allow script URLs; coupon expiry respects final date',()=>{
 assert.equal(C.safeURL('javascript:alert(1)'), '');
 assert.equal(C.safeURL('data:text/html,x'), '');
 assert.equal(C.safeURL('https://example.com/'), 'https://example.com/');
 assert.equal(C.couponExpiry('2026/12/01–2027/6/30','2026-12-08'),'dated');
 assert.equal(C.couponExpiry('2026/11/30','2026-12-08'),'expired');
 assert.equal(C.couponExpiry('沒有固定截止日','2026-12-08'),'unknown');
});
test('blank trip is reusable, JSON round trips, malformed imports are rejected',async()=>{
 const trip=await load('trip.json');C.validateTrip(trip);
 assert.equal(trip.days.length,0);assert.equal(trip.stays.length,0);assert.equal(trip.flights.length,0);
 assert.equal(trip.bookmarks.length,0);assert.deepEqual(trip.visits,{});
 C.validateTrip(JSON.parse(JSON.stringify(trip)));
 const next={...trip,startDate:'2027-01-01',endDate:'2027-01-01',days:[{id:'d1',date:'2027-01-01',title:'Test',mode:'walking',events:[{id:'e1',title:'<script>example</script>',time:'10:00',note:'',record:'',mapQuery:'Tokyo',status:'planned'}]}]};
 C.validateTrip(next);
 assert.throws(()=>C.validateTrip({...next,visits:[]}));
 assert.throws(()=>C.validateTrip({...next,days:[next.days[0],next.days[0]]}));
 assert.throws(()=>C.validateTrip({...next,food:[{id:'f',title:'x',latitude:0}]}));
 assert.throws(()=>C.validateTrip({...next,days:[{...next.days[0],events:[{...next.days[0].events[0],status:'invalid'}]}]}));
});
test('Japan coupon catalog is regional, with old snapshots archived separately',async()=>{
 const data=await load('coupons.json'),a=await load('coupons-original-primary.json'),b=await load('coupons-original-collection.json');
 assert.equal(data.items.length,37);assert.equal(a.coupons.length,15);assert.equal(b.items.length,27);
 assert.equal(new Set(data.items.map(c=>c.id)).size,data.items.length);
 for(const region of data.regionOrder)assert.ok(data.items.some(c=>c.regions.includes(region)),region);
 for(const c of data.items){assert.ok(C.safeURL(c.url));assert.ok(C.safeURL(c.source));assert.ok(c.regions.length && c.regions.every(r=>data.regionOrder.includes(r)));assert.ok(c.checkedOn);}
 const byId=id=>data.items.find(c=>c.id===id);
 assert.deepEqual(byId('donki').regions,['全國連鎖']);
 assert.deepEqual(byId('satudora').regions,['北海道','沖繩']);
 assert.deepEqual(byId('hiroshima-hop').regions,['中國地方']);
 assert.equal(C.couponExpiry(byId('osaka-umeda').validity,'2027-02-01'),'expired');
 assert.equal(data.items.filter(c=>c.verification==='已查原頁'&&c.checkedOn==='2026/12/21').length,37);
 assert.equal(data.items.some(c=>c.group==='沖繩優先'||c.id==='kojima'||c.code),false);
 assert.equal(data.items.some(c=>c.url.includes('canva.site')),false);
 assert.equal(byId('saved-w').url,'https://matcha-jp.com/en/coupon/127');
 assert.equal(byId('drug-eleven').url,'https://app.likejapan.com/en-us/coupon/drug-eleven-coupon-en');
 assert.notEqual(byId('saved-h').url,byId('wellness').url);
 assert.equal(byId('saved-e'),undefined);
});
test('all lid coordinates and official provenance are valid; aliases work',async()=>{
 const data=await load('pokefuta.json');assert.equal(data.count,data.items.length);
 assert.equal(new Set(data.items.map(p=>p.prefecture)).size,data.prefectures);
 assert.equal(new Set(data.items.map(p=>p.id)).size,data.items.length);
 for(const p of data.items){assert.ok(C.isPoint(p));assert.ok(p.source.startsWith('https://local.pokemon.jp/manhole/desc/'));assert.ok(p.pokemon.length);}
 assert.ok(data.items.some(p=>C.lidMatch(p,'卡蒂狗')));assert.ok(data.items.some(p=>C.lidMatch(p,'皮卡丘')));
 const seed=data.items[0],sorted=C.nearest(data.items,seed);assert.equal(sorted[0].id,seed.id);
 for(let i=1;i<sorted.length;i++)assert.ok(C.distanceKm(seed,sorted[i-1])<=C.distanceKm(seed,sorted[i])+1e-9);
});
test('data.js bootstraps match editable JSON files',async()=>{
 const box={window:{}};vm.createContext(box);
 for(const name of ['trip','coupons','pokefuta']){vm.runInContext(await readFile(new URL('web/data/'+name+'.js',root),'utf8'),box);assert.equal(JSON.stringify(box.window.TRAVEL_DATA[name]),JSON.stringify(await load(name+'.json')));}
});

test('today and next stop follow local date and time, not insertion order',()=>{
 const event=(id,time,status='planned')=>({id,time,status});
 const days=[
  {id:'tomorrow',date:'2027-02-09',events:[event('later','08:00')]},
  {id:'today',date:'2027-02-08',events:[event('late','14:00'),event('old','08:00'),event('time-unknown','中午'),event('skipped','10:30','skipped'),event('done','10:40','done'),event('bus','10:50–11:30')]},
 ];
 const at=(date,minute)=>C.tripOverview(days,{date,minute});
 assert.equal(at('2027-02-08',10*60+15).next.event.id,'bus');
 assert.equal(at('2027-02-08',11*60+10).next.event.id,'bus');
 assert.equal(at('2027-02-08',12*60).next.event.id,'late');
 assert.equal(at('2027-02-08',22*60).next.event.id,'time-unknown');
 assert.equal(at('2027-02-08',22*60).defaultDay.id,'today');
 assert.equal(at('2027-02-07',0).defaultDay.id,'today');
 assert.equal(at('2027-02-10',0).next,null);
 assert.deepEqual({...C.localTravelClock(new Date(2027,1,8,0,12))},{date:'2027-02-08',minute:12});
});

test('mixed transport changes at the destination stop and skips optional segments when requested',()=>{
 const stops=['A','B','C','D'].map(title=>({title,mapQuery:title,status:'planned'}));
 stops[2].travelMode='transit';stops[3].optional=true;
 const route=C.dayRouteSegments({mode:'walking',events:stops},true);
 assert.deepEqual(Array.from(route,x=>x.mode),['walking','transit']);
 assert.deepEqual(Array.from(route[1].labels),['B','C']);
 const csv=C.markerExport([{date:'2030-01-01',events:[{...stops[0],title:'=formula',note:'"中文"'}]}]);
 assert.match(csv,/"'=formula"/);assert.match(csv, /"""中文"""/);
});
