(function(root){'use strict';
const copy=value=>JSON.parse(JSON.stringify(value));
const isPoint=p=>p&&typeof p.latitude==='number'&&typeof p.longitude==='number'&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)&&Math.abs(p.latitude)<=90&&Math.abs(p.longitude)<=180;
function distanceKm(a,b){if(!isPoint(a)||!isPoint(b))throw new Error('座標格式不正確');const r=x=>x*Math.PI/180;const h=Math.sin(r(b.latitude-a.latitude)/2)**2+Math.cos(r(a.latitude))*Math.cos(r(b.latitude))*Math.sin(r(b.longitude-a.longitude)/2)**2;return 6371.0088*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));}
function formatDistance(km){if(!Number.isFinite(km)||km<0)return '尚無距離';if(km<.05)return '50 公尺內';if(km<1)return '約 '+Math.round(km*1000/50)*50+' 公尺';return '約 '+(km<100?km.toFixed(1):Math.round(km).toLocaleString('zh-TW'))+' 公里';}
function nearest(items,point){return [...items].sort((a,b)=>(isPoint(a)?distanceKm(point,a):Infinity)-(isPoint(b)?distanceKm(point,b):Infinity)||String(a.id).localeCompare(String(b.id)));}
function safeURL(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}}
const mapsSearch=query=>'https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query});
const mapsDirections=(destination,mode='walking')=>'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',destination,travelmode:mode});
function routeSegments(events,mode='driving'){const stops=events.filter(e=>e.status!=='skipped'&&(e.mapQuery||e.title));const out=[];for(let i=0;i<stops.length-1;i+=4){const part=stops.slice(i,i+5),q=new URLSearchParams({api:'1',origin:part[0].mapQuery||part[0].title,destination:part.at(-1).mapQuery||part.at(-1).title,travelmode:mode});if(part.length>2)q.set('waypoints',part.slice(1,-1).map(s=>s.mapQuery||s.title).join('|'));out.push({url:'https://www.google.com/maps/dir/?'+q,labels:part.map(s=>s.title)});}return out;}
// A stop can specify the method of transport used to reach it and omit
// optional stops from the alternative route without altering the plan.
function dayRouteSegments(day,withoutOptional=false){
 const stops=day.events.filter(e=>e.status!=='skipped'&&(!withoutOptional||!e.optional)&&(e.mapQuery||e.title));
 const batches=[];let active=null;
 for(let i=1;i<stops.length;i++){
  const method=['walking','driving','transit'].includes(stops[i].travelMode)?stops[i].travelMode:day.mode;
  if(!active||active.mode!==method){active={mode:method,events:[stops[i-1]]};batches.push(active);}
  active.events.push(stops[i]);
 }
 return batches.flatMap(({mode,events})=>{
  if(mode!=='transit')return routeSegments(events,mode).map(x=>({...x,mode}));
  return events.slice(1).map((e,i)=>({...routeSegments([events[i],e],mode)[0],mode}));
 });
}
function markerExport(days,separator=','){
 const cell=value=>{
  const v=String(value??'').replace(/^[\s]*[=+@-]/,m=>"'"+m);
  return '"'+v.replaceAll('"','""')+'"';
 };
 const rows=[['Name','Address','Date','Time','Note']];
 for(const d of days)for(const e of d.events){
  if(e.status==='skipped'||!(e.mapQuery||e.title))continue;
  rows.push([e.title,e.mapQuery||e.title,d.date,e.time,e.note]);
 }
 return '\uFEFF'+rows.map(row=>row.map(cell).join(separator)).join('\r\n');
}
const isoDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
function daysUntilDeparture(start,today){return isoDate(start)&&isoDate(today)&&start>today?(Date.parse(start+'T12:00:00Z')-Date.parse(today+'T12:00:00Z'))/86400000:0;}
function dateRange(start,end){if(!isoDate(start)||!isoDate(end)||start>end)throw new Error('請填正確的起訖日期');const out=[];for(let t=Date.parse(start+'T12:00:00Z'),last=Date.parse(end+'T12:00:00Z');t<=last;t+=86400000){if(out.length>=60)throw new Error('單一旅程最多 60 天');out.push(new Date(t).toISOString().slice(0,10));}return out;}
function localTravelClock(now=new Date()){
 const pad=n=>String(n).padStart(2,'0');
 return {date:[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-'),minute:now.getHours()*60+now.getMinutes()};
}
function timeWindow(value){
 const parsed=String(value??'').normalize('NFKC').trim().replace(/^(?:建議\s*)?(?:大?約\s*)?/,'').match(/^([01]?\d|2[0-3]):([0-5]\d)(?:\s*[-–—－〜～~至]\s*([01]?\d|2[0-3]):([0-5]\d))?(?!\d)/);
 if(!parsed)return null;
 const start=Number(parsed[1])*60+Number(parsed[2]);
 const end=parsed[3]===undefined?start:Number(parsed[3])*60+Number(parsed[4]);
 return {start,end:Math.max(start,end)};
}
function tripOverview(days,clock=localTravelClock()){
 const sorted=[...days].sort((a,b)=>a.date.localeCompare(b.date));
 const today=sorted.find(d=>d.date===clock.date);
 const defaultDay=today||sorted.find(d=>d.date>clock.date)||sorted[0];
 for(const day of sorted.filter(d=>d.date>=clock.date)){
  const choices=day.events.filter(e=>e.status==='planned').map(event=>({event,window:timeWindow(event.time)}));
  const next=choices.filter(x=>x.window&&(day!==today||x.window.end>=clock.minute)).sort((a,b)=>a.window.start-b.window.start)[0]||choices.find(x=>!x.window);
  if(next)return {today,defaultDay,next:{day,event:next.event}};
 }
 return {today,defaultDay,next:null};
}
function validateBookingFields(e){for(const k of ['confirmation','boardingMap','arrivalMap','url'])if(e[k]!==undefined&&(typeof e[k]!=='string'||e[k].length>10000))throw new Error('訂位或地圖欄位格式錯誤：'+k);if(e.transport!==undefined&&typeof e.transport!=='boolean')throw new Error('交通標記格式錯誤');}
function validateTrip(t){if(!t||t.schemaVersion!==1||typeof t.id!=='string'||!t.id||t.id.length>100||typeof t.title!=='string'||!t.title.trim()||t.title.length>200)throw new Error('不是支援的旅程備份格式');for(const key of ['subtitle','destination','startDate','endDate','notes'])if(typeof t[key]!=='string'||t[key].length>10000)throw new Error('旅程欄位格式不正確：'+key);if(t.startDate||t.endDate)dateRange(t.startDate,t.endDate);for(const key of ['days','flights','stays','food','gifts','bookmarks'])if(!Array.isArray(t[key])||t[key].length>1500)throw new Error('清單格式或筆數不正確：'+key);if(t.days.length>60)throw new Error('最多 60 天');const ids=new Set();for(const d of t.days){if(!d||typeof d.id!=='string'||!d.id||ids.has(d.id)||!isoDate(d.date)||typeof d.title!=='string'||!Array.isArray(d.events)||d.events.length>100||!['driving','walking','transit'].includes(d.mode))throw new Error('每日行程格式不正確');ids.add(d.id);const eventIds=new Set();for(const e of d.events){if(!e||typeof e.id!=='string'||!e.id||eventIds.has(e.id)||!['planned','done','skipped'].includes(e.status))throw new Error('行程狀態或識別碼格式錯誤');eventIds.add(e.id);validateBookingFields(e);for(const key of ['title','time','note','record','mapQuery'])if(typeof e[key]!=='string'||e[key].length>10000)throw new Error('行程欄位格式錯誤：'+key);if(!e.title.trim())throw new Error('行程名稱不能空白');}}for(const key of ['food','gifts','bookmarks','flights','stays'])for(const x of t[key]){if(!x||typeof x.id!=='string'||typeof x.title!=='string'||!x.title.trim())throw new Error('清單內容格式錯誤');validateBookingFields(x);for(const f of ['note','area','url','mapQuery','date','time','address'])if(x[f]!==undefined&&typeof x[f]!=='string')throw new Error('清單欄位格式錯誤');if((x.latitude!==undefined||x.longitude!==undefined)&&!isPoint(x))throw new Error('清單座標格式錯誤');}if(!t.visits||typeof t.visits!=='object'||Array.isArray(t.visits)||Object.values(t.visits).some(v=>typeof v!=='boolean'))throw new Error('巡禮紀錄格式不正確');if(JSON.stringify(t).length>500000)throw new Error('旅程資料過大，請精簡內容');return t;}
function couponExpiry(validity,today){const all=[...String(validity).matchAll(/(20\d{2})[\/.-](\d{1,2})[\/.-](\d{1,2})/g)];if(!all.length)return 'unknown';const m=all.at(-1),date=[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');return isoDate(date)?(date<today?'expired':'dated'):'unknown';}
const aliases={'卡蒂狗':'ガーディ','風速狗':'ウインディ','皮卡丘':'ピカチュウ','伊布':'イーブイ','百變怪':'メタモン','小火龍':'ヒトカゲ','妙蛙種子':'フシギダネ','傑尼龜':'ゼニガメ','拉普拉斯':'ラプラス','吉利蛋':'ラッキー','呆呆獸':'ヤドン','快龍':'カイリュー','可達鴨':'コダック','胖丁':'プリン','波加曼':'ポッチャマ','六尾':'ロコン','木木梟':'モクロー','椰蛋樹':'ナッシー','水躍魚':'ミズゴロウ','路卡利歐':'ルカリオ','謎擬Ｑ':'ミミッキュ','謎擬q':'ミミッキュ','可可多拉':'ココドラ'};
function lidMatch(item,q){q=String(q).trim().toLowerCase();const japanese=aliases[q]||q;return [item.title,item.address,...item.pokemon].join(' ').toLowerCase().includes(japanese.toLowerCase());}
root.TravelCore={copy,isPoint,distanceKm,formatDistance,nearest,safeURL,mapsSearch,mapsDirections,routeSegments,dayRouteSegments,markerExport,dateRange,validateTrip,localTravelClock,daysUntilDeparture,tripOverview,couponExpiry,lidMatch,aliases};
})(globalThis);
