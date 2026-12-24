(function(){'use strict';
const C=TravelCore,D=window.TRAVEL_DATA,main=document.querySelector('#main'),dialog=document.querySelector('#editor'),form=document.querySelector('#editor-form');
const LEGACY_KEY='travel-pocket-template-v1',KEY=LEGACY_KEY+':'+encodeURIComponent(D.trip.id),FAILED=KEY+'-unsent';
let trip=C.copy(D.trip),syncText='本機保存 · 此裝置可查看',saving=false,view='',origin=null,geoStatus='',geoRequest=0,locating=false,lidLimit=36;
const filters={lidQ:'',pref:'全部地區',species:'全部寶可夢',lidVisited:'全部',couponQ:'',couponCategory:'全部',couponGroup:'全部',foodQ:'',foodGroup:'',giftGroup:''};
let editorSave=null,lastFocus=null,toastTimer,openDayId=null,openForDate=null;
let timelineMode=D.trip.days.length?'plan':'personal',timelineTouched=false,journal=null,sharedBookmarks=null,sharedHint='',captureDraft=null;
const draftKey=KEY+'-shared-drafts';
let sharedDrafts={};try{sharedDrafts=JSON.parse(localStorage.getItem(draftKey)||'{}')||{};}catch{}
const bookmarkFilters={q:'',area:'',category:'',dayId:'',status:''};
try{
 const saved=localStorage.getItem(KEY);
 if(saved)trip=C.validateTrip(JSON.parse(saved));
 else {
  const legacy=JSON.parse(localStorage.getItem(LEGACY_KEY)||'null');
  if(legacy&&(legacy.id===D.trip.id||(!D.trip.days.length&&D.trip.id==='my-trip'))){
   trip=C.validateTrip(legacy);
   try{
    localStorage.setItem(KEY,JSON.stringify(trip));
    for(const suffix of ['-unsent','-shared-drafts']){
     const previous=localStorage.getItem(LEGACY_KEY+suffix);
     if(previous&&!localStorage.getItem(KEY+suffix))localStorage.setItem(KEY+suffix,previous);
    }
    sharedDrafts=JSON.parse(localStorage.getItem(draftKey)||'{}')||{};
   }catch{}
  }
 }
}catch{syncText='本機備份無法讀取；目前顯示原定範本。';}
const displayedTrip=()=>timelineMode==='personal'?trip:D.trip;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||('id-'+Date.now()+'-'+Math.random().toString(36).slice(2));
const empty=(title,description)=>'<div class="empty"><h3>'+esc(title)+'</h3><p>'+esc(description)+'</p></div>';
const link=(url,label,cls='')=>{url=C.safeURL(url);return url?'<a class="'+esc(cls)+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':'';};
const action=(name,label,attrs='',cls='secondary')=>'<button type="button" class="'+cls+'" data-action="'+name+'" '+attrs+'>'+esc(label)+'</button>';
function toast(message){clearTimeout(toastTimer);const el=document.querySelector('#toast');el.textContent=message;el.style.display='block';toastTimer=setTimeout(()=>el.style.display='none',4500);}
function cache(value){try{localStorage.setItem(KEY,JSON.stringify(value));return true;}catch{toast('此瀏覽器無法保存本機資料，請立即下載備份。');return false;}}
async function save(next){
 C.validateTrip(next);
 if(saving)throw Error('上一筆仍在儲存，請稍候');
 saving=true;try{
  syncText=cache(next)?'本機保存 · 已儲存':'僅目前分頁 · 請下載備份';trip=next;if(view==='trip'){timelineMode='personal';timelineTouched=true;}render();return true;
 }finally{saving=false;}
}
async function cloudApi(kind,method='GET',body){
 const res=await fetch('/api/'+kind,{method,cache:'no-store',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
 const data=await res.json().catch(()=>({}));
 if(!res.ok||data.error)throw Error(data.error||'這個網址還沒有可用的共用後端。');
 return data;
}
async function connect(report=false){
 if(!/^https?:$/.test(location.protocol)){if(report)toast('本機預覽不會同步。');return;}
 const first=journal===null;
 const [actual,bookmarks]=await Promise.allSettled([cloudApi('journal'),cloudApi('bookmarks')]);
 if(actual.status==='fulfilled'&&Array.isArray(actual.value.entries)){
  journal=actual.value;
  if(first&&!report&&!timelineTouched)timelineMode='actual';
  sharedHint=journal.editable?'已讀取共用旅行紀錄':'已讀取共用旅行紀錄 · 唯讀';
 }else{
  sharedHint=journal?'共用旅行紀錄暫時無法更新':'共用後端未連線；個人紀錄仍保存在本機。';
  if(report)toast(sharedHint);
 }
 if(bookmarks.status==='fulfilled'&&Array.isArray(bookmarks.value.entries))sharedBookmarks=bookmarks.value;
 render();
}
// Display-only bounds. Never substitute these for a next-stop clock.
const periods=new Map([
 ['上午',[0,12*60]],['上午至中午',[0,14*60]],['午餐',[11*60,14*60]],
 ['下午',[12*60,18*60]],['晚間',[18*60,24*60]]
]);
function journalWindow(time){
 const text=time.normalize('NFKC').trim();
 const period=periods.get(text);
 if(period)return {start:period[0],end:period[1],broad:true};
 // Whole field only. No date rollover, time zone or incidental clock inference.
 const m=text.match(/^(?:建議\s*)?(?:大?約\s*)?([01]?\d|2[0-3]):([0-5]\d)(?:\s*[-–—〜~至]\s*([01]?\d|2[0-3]):([0-5]\d))?$/);
 if(!m)return null;
 const start=Number(m[1])*60+Number(m[2]);
 const end=m[3]===undefined?start:Number(m[3])*60+Number(m[4]);
 return end<start?null:{start,end};
}
function journalOrder(original,events){
 // Within this day overrides occupy the original slots; custom rows follow.
 const rows=events.map((event,index)=>{
  const slot=journalWindow(event.time),base=original[index];
  const old=base&&journalWindow(base.time);
  const move=slot&&!slot.broad&&(!old||slot.start!==old.start||slot.end!==old.end);
  return {event,index,slot,move};
 });
 // If fixed anchors disagree, leave this row in place. Ties, unknowns and
 // overlapping intervals must stay on their original side of the row.
 const anchors=rows.filter(r=>!r.move);
 for(const r of rows){
  if(!r.move)continue;
  let seenLater=false;
  for(const a of anchors){
   const later=a.slot&&a.slot.start>r.slot.end;
   const earlier=a.slot&&a.slot.end<r.slot.start;
   if(later||(!earlier&&a.index>r.index))seenLater=true;
   else if(seenLater){r.move=false;break;}
  }
 }
 // Stable insertion across strictly disjoint neighbours only. Never compare
 // two unchanged stops with a global sort or mutate the plan/journal.
 for(let i=1;i<rows.length;i++){
  const row=rows[i];
  let j=i;
  while(j>0){
   const prev=rows[j-1];
   if(!(row.move||prev.move)||!row.slot||!prev.slot||row.slot.end>=prev.slot.start)break;
   rows[j]=prev;
   j--;
  }
  rows[j]=row;
 }
 return rows.map(r=>r.event);
}
function daysForView(){
 if(timelineMode==='personal')return trip.days;
 const source=D.trip.days;
 if(timelineMode==='plan'||!journal)return source;
 const entries=journal.entries;
 return source.map(day=>{
  const edits=entries.filter(x=>x.data.dayId===day.id),overrides=new Map(edits.filter(x=>x.data.custom==='false').map(x=>[x.id,x.data]));
  const events=day.events.map(e=>{
   const v=overrides.get(journalId(day.id,e.id));
   return v?{...e,title:v.title,time:v.time,mapQuery:v.mapQuery||e.mapQuery,record:v.note,status:v.status}:e;
  });
  // GET is ordered by record ID; use the same deterministic custom-row order
  // immediately after a save and after reload, without changing saved records.
  const custom=edits.filter(x=>x.data.custom==='true').sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  for(const {id,data:v} of custom)events.push({id,title:v.title,time:v.time,mapQuery:v.mapQuery,note:'',record:v.note,status:v.status});
  return {...day,events:edits.length?journalOrder(day.events,events):events};
 });
}
const journalId=(dayId,eventId)=>JSON.stringify([dayId,eventId]);
function stash(key,data){
 if(data)sharedDrafts[key]=data;else delete sharedDrafts[key];
 try{localStorage.setItem(draftKey,JSON.stringify(sharedDrafts));}catch{}
}
function openCloudJournal(dayId,id){
 if(!journal?.editable)return toast('本站目前不開放共用編輯。');
 const day=D.trip.days.find(d=>d.id===dayId),current=daysForView().find(d=>d.id===dayId)?.events.find(e=>e.id===id);
 if(!day)return;
 const isOriginal=!!day.events.find(e=>e.id===id),key=id?(isOriginal?journalId(dayId,id):id):uid();
 const saved=journal.entries.find(e=>e.id===key),temp='journal:'+dayId+':'+(id||'new');
 const e=sharedDrafts[temp]||saved?.data||{title:current?.title||'',time:current?.time||'',mapQuery:current?.mapQuery||'',status:current?.status||'planned',note:''};
 const revision=saved?.revision||0;
 openEditor('共用旅行紀錄','<p class="hint">儲存到雲端後，能開啟此網站的人都看得到。私人內容請用個人紀錄。</p>'+field('title','景點名稱',e.title,'text',true)+field('time','時間',e.time)+field('mapQuery','Google 地圖搜尋名稱',e.mapQuery)+selectfield('status','狀態',[['planned','預定／待走'],['done','已去過'],['skipped','略過']],e.status)+textfield('note','共用心得／臨時調整',e.note),async v=>{
  stash(temp,v);const result=await cloudApi('journal','PUT',{id:key,revision,data:{...v,dayId,custom:String(!isOriginal)}});
  journal.entries=saved?journal.entries.map(x=>x.id===key?result.entry:x):journal.entries.concat(result.entry);
  stash(temp,null);render();
 });
 captureDraft=()=>stash(temp,Object.fromEntries(new FormData(form)));
 document.querySelector('#editor-save').textContent='儲存到雲端';
}
function openBookmark(id){
 if(!sharedBookmarks?.editable)return toast('本站目前不開放共用收藏。');
 const previous=sharedBookmarks.entries.find(e=>e.id===id),key=id||uid(),temp='bookmark:'+(id||'new');
 const b=sharedDrafts[temp]||previous?.data||{title:'',url:'',category:'',area:'',dayId:'',mapQuery:'',excerpt:'',note:'',status:'saved'};
 openEditor(id?'編輯共用收藏':'新增共用連結','<p class="hint">這些欄位會共用；請勿貼私人網址或資料。</p>'+field('url','原文網址',b.url,'url',true)+field('title','店名／收藏標題',b.title)+field('category','分類',b.category)+field('area','區域',b.area)+selectfield('dayId','適合哪一天',[['','尚未安排'],...D.trip.days.map(d=>[d.id,shortDate(d.date)+' '+d.title])],b.dayId)+selectfield('status','狀態',[['saved','先收藏'],['planned','已排入'],['done','已去過'],['skipped','略過']],b.status)+field('mapQuery','地圖搜尋名稱',b.mapQuery)+textfield('excerpt','貼文摘要',b.excerpt)+textfield('note','共用筆記',b.note),async v=>{
  if(!v.title.trim())v.title=new URL(v.url).hostname;
  stash(temp,v);const result=await cloudApi('bookmarks','PUT',{id:key,revision:previous?.revision||0,data:v});
  sharedBookmarks.entries=sharedBookmarks.entries.filter(x=>x.id!==key).concat(result.entry);stash(temp,null);render();
 });
 captureDraft=()=>stash(temp,Object.fromEntries(new FormData(form)));
 document.querySelector('#editor-save').textContent='儲存到雲端';
}
function renderBookmarks(){
 const rows=sharedBookmarks?.entries||[], f=bookmarkFilters;
 const choices=k=>[['','全部'],...[...new Set(rows.map(x=>x.data[k]).filter(Boolean))].map(v=>[v,v])];
 const matching=rows.filter(({data:b})=>['area','category','dayId','status'].every(k=>!f[k]||b[k]===f[k])&&[b.title,b.url,b.area,b.category,b.note].join(' ').toLowerCase().includes(f.q.toLowerCase()));
 const editable=!!sharedBookmarks?.editable;
 const filters='<div class="filters">'+field('bookmark-query','搜尋收藏',f.q)+selectfield('category','分類',choices('category'),f.category)+selectfield('area','區域',choices('area'),f.area)+selectfield('dayId','日期',[['','全部'],...D.trip.days.map(d=>[d.id,shortDate(d.date)+' '+d.title])],f.dayId)+selectfield('status','狀態',[['','全部'],['saved','先收藏'],['planned','已排入'],['done','已去過'],['skipped','略過']],f.status)+'</div>';
 const cards=matching.map(({id,data:b})=>'<article class="card"><h3>'+esc(b.title)+'</h3><p>'+esc([b.category,b.area,b.excerpt].filter(Boolean).join(' · '))+'</p><p>'+esc(b.note)+'</p><div class="actions">'+link(b.url,'開啟原文','button secondary')+(b.mapQuery?link(C.mapsSearch(b.mapQuery),'Google 地圖','button secondary'):'')+(editable?action('bookmark-edit','編輯','data-id="'+esc(id)+'"')+action('bookmark-delete','刪除','data-id="'+esc(id)+'"','danger'):'')+'</div></article>').join('');
 return hero('LINKS FOR LATER','共用連結收藏','把同行者想去的店家、景點與文章放在同一頁。')+'<div class="actions">'+(editable?action('bookmark-add','＋ 收藏連結','',''):'')+action('reload','重新讀取')+action('export-bookmarks','下載收藏備份')+'</div>'+(sharedBookmarks?filters+'<div class="grid">'+cards+'</div>':'<p>此網址尚未連線共用收藏。個人收藏可在美食・伴手禮使用。</p>');
}
function hero(kicker,title,description,meta=''){return '<header class="hero"><p class="eyebrow">'+esc(kicker)+'</p><h1>'+esc(title)+'</h1><p>'+esc(description)+'</p>'+(meta?'<p class="meta">'+esc(meta)+'</p>':'')+'</header>';}
function storageBar(withJournal=false){
 const labels=[['actual','旅行紀錄'],['plan','原定行程'],['personal','個人紀錄']];
 const buttons=withJournal?labels.map(([key,label])=>action('timeline-mode',label,'data-view-mode="'+key+'" aria-pressed="'+(key===timelineMode)+'"',key===timelineMode?'':'secondary')).join(''):'';
 return '<section class="bar"><div><strong>旅行紀錄</strong><p class="small" role="status">'+esc(timelineMode==='actual'?(sharedHint||'正在讀取…'):timelineMode==='plan'?'網站發布的原定行程':syncText)+'</p></div><div class="actions">'+buttons+action('reload','重新讀取')+action(withJournal&&timelineMode!=='personal'?'export-public':'export','下載紀錄備份')+'</div></section>';
}
function field(name,label,value='',type='text',required=false){return '<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+' '+(type==='number'?'step="any"':'maxlength="10000"')+'></label>';}
function textfield(name,label,value=''){return '<label>'+esc(label)+'<textarea name="'+name+'" maxlength="10000">'+esc(value)+'</textarea></label>';}
function selectfield(name,label,options,value){return '<label>'+esc(label)+'<select name="'+name+'">'+options.map(o=>{const [v,t]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>';}).join('')+'</select></label>';}
function openEditor(title,body,onSave){lastFocus=document.activeElement;editorSave=onSave;captureDraft=null;document.querySelector("#editor-save").textContent="儲存";document.querySelector('#editor-content').innerHTML='<h2>'+esc(title)+'</h2>'+body;document.querySelector('#form-error').textContent='';dialog.showModal();}
document.querySelector('#cancel-edit').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{captureDraft=null;lastFocus?.focus();});
form.addEventListener('input',()=>captureDraft?.());
form.onsubmit=async event=>{event.preventDefault();const btn=form.querySelector('[type=submit]');btn.disabled=true;try{await editorSave(Object.fromEntries(new FormData(form)));dialog.close();toast('已儲存');}catch(error){document.querySelector('#form-error').textContent=error.message;}finally{btn.disabled=false;}};
function editTrip(){openEditor('設定這趟旅行',field('title','網站大標',trip.title,'text',true)+field('subtitle','副標題',trip.subtitle)+field('destination','目的地',trip.destination)+'<div class="form-grid">'+field('startDate','出發日期',trip.startDate,'date',true)+field('endDate','回程日期',trip.endDate,'date',true)+'</div>'+textfield('notes','旅程總筆記',trip.notes),async values=>{const dates=C.dateRange(values.startDate,values.endDate);const excluded=trip.days.filter(d=>!dates.includes(d.date)&&d.events.length);if(excluded.length&&!confirm('日期縮短後將移除 '+excluded.length+' 天行程，建議先下載備份。確定變更？'))throw new Error('尚未變更日期');const next={...C.copy(trip),...values};next.days=dates.map(date=>trip.days.find(d=>d.date===date)||{id:'day-'+date,date,title:'自由安排',mode:'walking',events:[]});await save(next);});}
function editDay(id){const day=trip.days.find(d=>d.id===id);openEditor('編輯當天主題',field('title','當天主題',day.title,'text',true)+selectfield('mode','每日路線交通方式',[['walking','步行'],['driving','開車'],['transit','大眾運輸']],day.mode),async values=>{const next=C.copy(trip);Object.assign(next.days.find(d=>d.id===id),values);await save(next);});}
function bookingFields(e){return field('confirmation','訂位／訂票狀態（不要填代號）',e.confirmation)+field('boardingMap','上車地圖網址',e.boardingMap,'url')+field('arrivalMap','下車地圖網址',e.arrivalMap,'url');}
function checkBookingLinks(e){for(const k of ['boardingMap','arrivalMap','url'])if(e[k]&&!C.safeURL(e[k]))throw new Error('請填 http 或 https 網址');}
function bookingBadge(e){return e.confirmation?.trim()?'<span class="status booking-status">訂位：'+esc(e.confirmation)+'</span>':'';}
function transportLinks(e){return link(e.boardingMap,'上車地圖','map-link')+link(e.arrivalMap,'下車地圖','map-link')+link(e.url,'時刻／訂票資訊','map-link');}
function transportItems(days){
 const meta=displayedTrip();
 return [
  ...meta.flights,
  ...days.flatMap(day=>day.events.filter(e=>e.transport===true||C.safeURL(e.boardingMap)||C.safeURL(e.arrivalMap)).map(e=>({...e,date:day.date}))),
  ...meta.bookmarks.filter(e=>e.transport===true||C.safeURL(e.boardingMap)||C.safeURL(e.arrivalMap))
 ];
}
function renderTransport(days){return '<div class="trip-layout">'+hero('TRANSPORT','交通與訂票','上下車地圖和訂位狀態；有填的資料才顯示。')+'<div class="flight-box">'+transportItems(days).map(e=>'<article class="flight"><div class="pocket-reference"><div class="flight-time">'+esc([e.date,e.time].filter(Boolean).join(' · '))+'</div><h3>'+esc(e.title)+'</h3>'+bookingBadge(e)+(e.note?'<p class="event-note">'+esc(e.note)+'</p>':'')+'<div class="links">'+transportLinks(e)+(e.mapQuery?link(C.mapsSearch(e.mapQuery),'Google 地圖','map-link'):'')+'</div></div></article>').join('')+'</div></div>';}
function editEvent(dayId,eventId){const day=trip.days.find(d=>d.id===dayId),e=day.events.find(e=>e.id===eventId)||{id:uid(),title:'',time:'',mapQuery:'',note:'',record:'',status:'planned'};openEditor(eventId?'編輯／記錄這一站':'新增這一站','<div class="form-grid">'+field('time','時間，例如 10:00–12:00',e.time)+selectfield('status','狀態',[['planned','預定／待走'],['done','已去過'],['skipped','略過']],e.status)+'</div>'+field('title','行程／地點',e.title,'text',true)+field('mapQuery','Google 地圖搜尋名稱或完整地址',e.mapQuery)+textfield('note','安排與提醒',e.note)+selectfield('travelMode','前往這一站的交通方式',[['','沿用當天'],['walking','步行'],['transit','大眾運輸'],['driving','自駕']],e.travelMode||'')+selectfield('optional','是否列為可略過的備選',[['false','否'],['true','是']],String(!!e.optional))+textfield('record','實際心得／臨時調整',e.record)+bookingFields(e)+field('url','時刻／訂票資訊網址',e.url,'url')+selectfield('transport','列入交通與訂票',[['false','有上下車地圖才列入'],['true','列入，即使還沒填地圖']],String(e.transport===true)),async values=>{checkBookingLinks(values);const next=C.copy(trip),d=next.days.find(d=>d.id===dayId),item={...e,...values,optional:values.optional==='true',transport:values.transport==='true'};if(!item.travelMode)delete item.travelMode;if(eventId)d.events[d.events.findIndex(x=>x.id===eventId)]=item;else d.events.push(item);await save(next);});}
function editItem(kind,id){const e=trip[kind].find(x=>x.id===id)||{id:uid(),title:'',area:'',note:'',url:'',mapQuery:'',date:'',time:'',address:''},names={food:'美食',gifts:'伴手禮',bookmarks:'收藏',flights:'航班',stays:'住宿'};let fields=field('title',names[kind]+'名稱',e.title,'text',true);if(['flights','stays'].includes(kind))fields+='<div class="form-grid">'+field('date',kind==='stays'?'入住／退房日期':'日期',e.date)+field('time','時間',e.time)+'</div>';else {fields+=field('area','地區',e.area)+field('category','分類（例如宵夜、糕餅、採買）',e.category);if(kind!=='bookmarks')fields+=field('image','公開照片網址（選填）',e.image,'url');}fields+=field('url','原文／官網網址',e.url)+field('mapQuery','地圖搜尋名稱／地址',e.mapQuery)+textfield('note','重點／筆記',e.note);if(['flights','stays','bookmarks'].includes(kind))fields+=bookingFields(e);if(kind==='food')fields+='<p class="hint">填入店家緯度、經度後，即可顯示「離我多遠」。請使用地圖確認的座標。</p><div class="form-grid">'+field('latitude','緯度',e.latitude??'','number')+field('longitude','經度',e.longitude??'','number')+'</div>';openEditor((id?'編輯':'新增')+names[kind],fields,async values=>{if((values.url&&!C.safeURL(values.url))||(values.image&&!C.safeURL(values.image)))throw new Error('請填 http 或 https 網址');checkBookingLinks(values);const item={...e,...values};if(kind==='food'){if(values.latitude===''&&values.longitude===''){delete item.latitude;delete item.longitude;}else{if(values.latitude===''||values.longitude==='')throw new Error('緯度和經度需一起填寫');item.latitude=Number(values.latitude);item.longitude=Number(values.longitude);if(!C.isPoint(item))throw new Error('緯度或經度超出範圍');}}const next=C.copy(trip);if(id)next[kind][next[kind].findIndex(x=>x.id===id)]=item;else next[kind].push(item);await save(next);});}
function itemCard(item,kind){const distance=kind==='food'&&origin?(C.isPoint(item)?'<p class="distance">'+C.formatDistance(C.distanceKm(origin,item))+'<small>直線距離 · '+esc(origin.label)+'</small></p>':'<p class="small">未填座標，請看地圖確認距離。</p>'):'';return '<article class="card">'+(C.safeURL(item.image)?'<a href="'+esc(C.safeURL(item.image))+'" target="_blank" rel="noopener noreferrer"><img class="guide-image" src="'+esc(C.safeURL(item.image))+'" alt="'+esc(item.title)+'" loading="lazy" referrerpolicy="no-referrer"></a>':'')+'<span class="tag">'+esc(item.category||item.area||({flights:'航班',stays:'住宿'}[kind]||'收藏'))+'</span><h3>'+esc(item.title)+'</h3>'+distance+(item.date||item.time?'<p>'+esc([item.date,item.time].filter(Boolean).join(' · '))+'</p>':'')+'<p style="white-space:pre-wrap">'+esc(item.note)+'</p><div class="links">'+link(item.url,'原文／官網')+(item.mapQuery?link(C.mapsSearch(item.mapQuery),'Google 地圖'):'')+'</div><div class="actions">'+action('edit-item','編輯','data-kind="'+kind+'" data-id="'+esc(item.id)+'"')+action('delete-item','刪除','data-kind="'+kind+'" data-id="'+esc(item.id)+'"','danger')+'</div></article>';}
const shortDate=date=>date.slice(5).replace('-','/');
const dayNumber=i=>String(i+1).padStart(2,'0');
const modeLabel={walking:'步行',driving:'自駕',transit:'大眾運輸'};
const jump=(id,label,cls='pocket-jump')=>action('jump-day',label,'data-day="'+esc(id)+'"',cls);
function meetingReminder(originalDay){
 const meetings=(originalDay?.events??[]).filter(event=>{
  const title=String(event.title??'').trim();
  return event.status!=='skipped'&&String(event.time??'').trim()&&!/(?:不(?:用|必)?|免|無須|無需|無)集合/.test(title)&&/^集合(?:$|[：:\s在於地])|集合[。！!：:\s]*$/.test(title);
 });
 if(!meetings.length)return '';
 return '<div class="next-stop trip-meeting"><p class="section-kicker">集合提醒</p>'+meetings.map(event=>{
  const raw=C.safeURL(event.url);
  const explicitMap=/^https?:\/\/(?:www\.google\.(?:com|com\.tw|co\.jp)\/maps(?:[/?#]|$)|maps\.google\.(?:com|com\.tw|co\.jp)(?:[/?#]|$)|maps\.app\.goo\.gl\/|goo\.gl\/maps\/)/i.test(raw)?raw:'';
  const query=String(event.mapQuery??'').trim();
  const map=explicitMap||(query?C.mapsSearch(query):'');
  return '<h3>'+esc(String(event.time).trim()+' '+String(event.title).trim())+'</h3>'+(map?'<div class="actions">'+link(map,'集合地點地圖','button')+'</div>':'');
 }).join('')+'</div>';
}
function tripQuickView(overview,daysUntil,originalDay){
 if(daysUntil>0)return '<section class="trip-quick" aria-labelledby="trip-quick-title"><div><p class="section-kicker">出發倒數</p><h2 id="trip-quick-title">距離出發還有 '+daysUntil+' 天</h2></div></section>';
 const {today,next}=overview;
 let out='<section class="trip-quick" aria-labelledby="trip-quick-title"><div><p class="section-kicker">'+(today?'今天 · '+esc(shortDate(today.date)):'TRIP AT A GLANCE')+'</p><h2 id="trip-quick-title">'+esc(today?.title||'旅程速覽')+'</h2></div>';
 out+=meetingReminder(originalDay);
 if(next){
  const {day,event}=next;
  const place=event.mapQuery||[event.title,displayedTrip().destination].filter(Boolean).join(' ');
  out+='<div class="next-stop"><p class="section-kicker">下一站'+(today===day?'':' · '+esc(shortDate(day.date)))+'</p><h3>'+esc(event.title)+'</h3><p>'+esc(event.time||'時間未定')+'</p><div class="actions">'+link(C.mapsDirections(place,Object.hasOwn(modeLabel,event.travelMode)?event.travelMode:day.mode),'導航到這站','button')+jump(day.id,'看當天行程','secondary')+'</div></div>';
 }else out+='<p class="small">'+(today?'沒有下一站，看看今天的時間表。':'目前沒有接下來的行程。')+'</p>';
 return out+'</section>';
}
function tripHero(){
 const current=displayedTrip(),dates=current.startDate&&current.startDate+' — '+current.endDate;
 return '<header class="hero" id="overview"><div class="hero-content"><p class="eyebrow">TRAVEL POCKET</p><h1>'+esc(current.title)+'</h1><p class="hero-tagline">'+esc(current.subtitle)+'</p><p class="hero-subtitle">'+esc([current.destination,dates].filter(Boolean).join(' · '))+'</p></div></header>';
}
function sectionHeading(kicker,title,extra=''){
 return '<div class="section-head"><div><div class="section-kicker">'+kicker+'</div><h2>'+title+'</h2></div>'+extra+'</div>';
}
function tripReferences(kind){
 const stay=kind==='stays',section=stay?'stay':'flights',items=displayedTrip()[kind];
 return '<section class="section" id="'+section+'">'+sectionHeading(stay?'STAYS':'FLIGHTS',stay?'住宿安排':'航班',action('add-item','新增','data-kind="'+kind+'"'))+
  (items.length?'<div class="'+(stay?'hotel-grid':'flight-box')+'">'+items.map(e=>{
   const ref=e.mapQuery?link(C.mapsSearch(e.mapQuery),'Google 地圖','map-link'):'';
   return '<article class="'+(stay?'hotel':'flight')+'"><div class="pocket-reference"><div class="'+(stay?'hotel-date':'flight-time')+'">'+esc([e.date,e.time].filter(Boolean).join(' · '))+'</div><h3>'+esc(e.title)+ref+'</h3>'+bookingBadge(e)+'<p>'+esc(e.note)+'</p>'+link(e.url,'原文／官網','map-link')+link(e.boardingMap,'上車地圖','map-link')+link(e.arrivalMap,'下車地圖','map-link')+'<div class="actions">'+action('edit-item','編輯','data-kind="'+kind+'" data-id="'+esc(e.id)+'"')+action('delete-item','刪除','data-kind="'+kind+'" data-id="'+esc(e.id)+'"','danger')+'</div></div></article>';
  }).join('')+'</div>':empty('尚未加入',stay?'飯店還沒定也沒關係，確定後再補。':'加入航班與當地時間。'))+'</section>';
}
function renderTimeline(day,index){
 const showRecords=timelineMode!=='plan', personal=timelineMode==='personal', editable=timelineMode==='actual'&&journal?.editable;
 const weekday=new Date(day.date+'T12:00:00').toLocaleDateString('zh-TW',{weekday:'short'});
 const dayAttrs='data-day="'+esc(day.id)+'"';
 const events=day.events.map(e=>{
  const attrs=dayAttrs+' data-id="'+esc(e.id)+'"';
  const map=link(C.mapsSearch(e.mapQuery||[e.title,displayedTrip().destination].filter(Boolean).join(' ')),'Google 地圖','map-link');
  return '<li class="event '+(showRecords&&e.status==='skipped'?'skipped-event':'')+'"><time>'+esc(e.time||'時間未定')+'</time><div><h4>'+esc(e.title)+map+'</h4><p class="event-note">'+esc(e.note)+'</p>'+bookingBadge(e)+'<div class="links">'+transportLinks(e)+'</div>'+
   (showRecords?'<div class="chips"><span class="status '+e.status+'">'+({planned:'預定／待走',done:'已去過',skipped:'略過'}[e.status])+'</span></div>'+(e.record?'<p class="record">'+esc(e.record)+'</p>':''):'')+
   '<div class="actions event-actions">'+(personal?action('edit-event','編輯個人紀錄',attrs)+action('delete-event','刪除',attrs,'danger'):editable?action('shared-event','編輯／記錄',attrs):'')+'</div></div></li>';
 }).join('');
 const routes=C.dayRouteSegments(day).map((part,i)=>link(part.url,'Google 地圖路線 '+(i+1),'button secondary')).join('');
 return '<details class="day day-card" '+(day.id===openDayId?'open ':'')+'id="'+esc(day.id)+'"><summary class="day-head"><span class="day-number"><span><small>DAY</small>'+dayNumber(index)+'</span></span><span class="day-title"><strong>'+esc(shortDate(day.date)+'（'+weekday.replace(/^(?:週|星期)/,'')+'）｜'+day.title)+'</strong></span><span class="day-tag">'+modeLabel[day.mode]+'</span></summary><div class="day-body"><ol class="timeline">'+events+'</ol>'+
  (!events?empty('今天留白也很好','把想去的地方加進來，或旅途中再記下實際去的地方。'):'')+
  (routes?'<div class="day-foot actions">'+routes+'</div>':'')+
  (personal||editable?'<div class="actions day-editor">'+(personal?action('edit-day','主題／交通',dayAttrs):'')+action(personal?'add-event':'shared-add','＋ 新增這一站',dayAttrs)+'</div>':'')+'</div></details>';
}
function renderTrip(){
 const days=daysForView(),current=displayedTrip();
 const clock=C.localTravelClock(),overview=C.tripOverview(days,clock);
 const daysUntil=C.daysUntilDeparture(current.startDate,clock.date);
 if(openForDate!==clock.date||!days.some(d=>d.id===openDayId)){openDayId=overview.defaultDay?.id??null;openForDate=clock.date;}
 let html='<div class="trip-layout">'+tripHero();
 if(!days.length){
  if(daysUntil>0)html+=tripQuickView(overview,daysUntil);
  const hasReferences=current.flights.length||current.stays.length;
  html+=storageBar(true);
  if(current.flights.length)html+=tripReferences('flights');
  if(current.stays.length)html+=tripReferences('stays');
  return html+(hasReferences
   ?empty('還沒有每日行程','已填的航班和住宿可先看，日期確定後再補上每日行程。')
   :empty('從下一趟旅行開始','先設定日期與目的地，系統會自動建立每日時間表。'))+'<p>'+action('edit-trip',hasReferences?'設定旅程日期':'建立我的旅程','','')+'</p></div>';
 }
 const highlights=[['目的地',current.destination],['出發',shortDate(current.startDate||days[0].date)],['回程',shortDate(current.endDate||days.at(-1).date)],['旅程',days.length+' 天']];
 html+=tripQuickView(overview,daysUntil,D.trip.days.find(day=>day.date===clock.date))+'<section class="quick-grid" aria-label="旅程摘要">'+highlights.map(([label,value])=>'<div class="quick"><span>'+label+'</span><strong>'+esc(value||'未設定')+'</strong></div>').join('')+'</section>'+storageBar(true);
 html+='<section class="section" id="day-overview">'+sectionHeading('AT A GLANCE',days.length+' 天路線一覽',action('edit-trip','修改旅程設定'))+'<div class="route-strip">'+days.map((d,i)=>
  '<button type="button" class="route-stop" data-action="jump-day" data-day="'+esc(d.id)+'"><span class="route-day">DAY '+dayNumber(i)+' · '+esc(shortDate(d.date))+'</span><span class="route-title">'+esc(d.title)+'</span><span class="route-sub">'+(d===overview.today?'今天 · ':'')+modeLabel[d.mode]+'</span></button>').join('')+'</div></section>';
 html+=tripReferences('flights')+tripReferences('stays');
 html+='<section class="section" id="itinerary">'+sectionHeading('DAILY PLAN','每日時間表')+'<div class="day-list">'+days.map(renderTimeline).join('')+'</div></section>';
 html+='<section class="section" id="trip-notes">'+sectionHeading('BEFORE YOU GO','行前提醒',action('edit-trip','編輯提醒'))+'<div class="callout"><p class="event-note">'+esc(current.notes||'有會影響出發、交通或住宿的提醒，可以記在這裡。')+'</p></div></section>';
 return html+'</div>';
}
function renderRoutes(){
 return '<div class="trip-layout">'+hero('ROUTES','每日路線圖','按天開啟 Google 地圖，也可以單獨導航到每一站。')+'<div class="actions">'+action('export-map','下載全程 CSV')+action('export-map','下載全程 TSV','data-tsv="1"')+'</div>'+
  (daysForView().length?daysForView().map((day,i)=>{
   const routes=C.dayRouteSegments(day),alternate=day.events.some(e=>e.optional&&e.status!=='skipped')?C.dayRouteSegments(day,true):[];
   const stops=day.events.filter(e=>e.status!=='skipped');
   return '<section class="section"><article class="callout">'+sectionHeading('DAY '+dayNumber(i),esc(shortDate(day.date)+'｜'+day.title))+'<p>'+modeLabel[day.mode]+'</p>'+
    (stops.length?'<ol class="route-links">'+stops.map(e=>'<li>'+link(C.mapsSearch(e.mapQuery||[e.title,displayedTrip().destination].filter(Boolean).join(' ')),e.title)+'</li>').join('')+'</ol>':'<p>還沒有要走的地點。</p>')+
    '<div class="actions">'+routes.map((part,j)=>link(part.url,'第 '+(j+1)+' 段 · '+modeLabel[part.mode],'button secondary')).join('')+alternate.map((part,j)=>link(part.url,'略過備選 '+(j+1)+' · '+modeLabel[part.mode],'button secondary')).join('')+action('export-map','下載當天標記 CSV','data-day="'+esc(day.id)+'"')+'</div></article></section>';
  }).join(''):empty('還沒有行程','先回總覽建立旅程，再加入想去的地點。'))+'</div>';
}
function geoTools(){return '<section class="location"><strong>離我多遠？</strong><p>取得位置後，依直線距離排序。實際里程與時間請開地圖導航。</p><div class="actions">'+action('locate',locating?'正在定位…':origin?.kind==='gps'?'更新目前位置':'使用目前位置',locating?'disabled':'','')+(origin||locating?action('clear-location','清除起點'):'')+'</div><p class="small" role="status">'+esc(geoStatus)+(origin?' · 目前起點：'+esc(origin.label):'')+'</p><p class="hint">位置只留在本頁記憶體，不寫入旅程、不上傳伺服器。地點的「以此為起點」可作為不開定位時的替代方式。</p></section>';}
function locate(){if(!isSecureContext||!navigator.geolocation){geoStatus='目前無法使用定位，請用 HTTPS 或 localhost 開啟，或選一個水溝蓋作為起點。';render();return;}const req=++geoRequest;locating=true;geoStatus='正在取得位置，請留意瀏覽器定位許可。';render();navigator.geolocation.getCurrentPosition(p=>{if(req!==geoRequest)return;locating=false;const point={latitude:p.coords.latitude,longitude:p.coords.longitude};if(!C.isPoint(point)){geoStatus='定位回傳座標不正確';render();return;}origin={...point,kind:'gps',label:'目前位置'};geoStatus='已更新 · 精度約 ±'+Math.ceil(p.coords.accuracy)+' 公尺';lidLimit=36;render();},error=>{if(req!==geoRequest)return;locating=false;geoStatus=({1:'定位未開放。請在瀏覽器設定允許定位，或選一個地點作為起點。',2:'目前無法取得位置，請確認裝置定位已開啟。',3:'定位逾時，請再試一次或改用手動起點。'}[error.code]||'目前無法定位。');render();},{enableHighAccuracy:true,maximumAge:0,timeout:15000});}
function renderGuide(){
 let html=hero('POCKET LIST','吃什麼，帶什麼回家？','把美食、伴手禮、順手採買和文章收在同一頁。')+geoTools();
 for(const kind of ['food','gifts','bookmarks']){
  const title={food:'美食清單',gifts:'伴手禮與採買小物',bookmarks:'個人文章與靈感收藏'}[kind];
  let items=trip[kind];
  if(kind!=='bookmarks'){
   const group=kind==='food'?'foodGroup':'giftGroup',options=['',...new Set(items.map(x=>x.category).filter(Boolean))];
   html+='<div class="filters"><label>分類<select data-filter="'+group+'">'+options.map(v=>'<option value="'+esc(v)+'"'+(v===filters[group]?' selected':'')+'>'+esc(v||'全部')+'</option>').join('')+'</select></label>'+(kind==='food'?'<label>搜尋美食<input data-filter="foodQ" value="'+esc(filters.foodQ)+'" placeholder="店名、地區、筆記"></label>':'')+'</div>';
   items=items.filter(x=>(!filters[group]||x.category===filters[group])&&(kind!=='food'||[x.title,x.area,x.mapQuery,x.note].join(' ').toLowerCase().includes(filters.foodQ.toLowerCase().trim())));
  }
  if(kind==='food'&&origin)items=C.nearest(items,origin);
  html+='<section><div class="section-head"><h2>'+title+'</h2>'+action('add-item','新增','data-kind="'+kind+'"')+'</div>'+(items.length?'<div class="grid">'+items.map(item=>itemCard(item,kind)).join('')+'</div>':empty('目前沒有符合的收藏','可新增一筆自己的資料。'))+'</section>';
 }
 return html;
}
function selectOptions(values,selected){return values.map(v=>'<option '+(v===selected?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join('');}
function lidsFiltered(){let items=D.pokefuta.items.filter(p=>(filters.pref==='全部地區'||p.prefecture===filters.pref)&&(filters.species==='全部寶可夢'||p.pokemon.includes(filters.species))&&C.lidMatch(p,filters.lidQ)&&(filters.lidVisited==='全部'||(filters.lidVisited==='已去過')===!!trip.visits[p.id]));return origin?C.nearest(items,origin):items;}
function renderLids(){const data=D.pokefuta,items=lidsFiltered(),prefs=['全部地區',...new Set(data.items.map(x=>x.prefecture))],species=['全部寶可夢',...new Set(data.items.flatMap(x=>x.pokemon))].sort((a,b)=>a==='全部寶可夢'?-1:b==='全部寶可夢'?1:a.localeCompare(b,'ja'));let html=hero('POKÉ LIDS · JAPAN','下一個水溝蓋，在哪裡？','可依地區或角色篩選，也能從目前位置找最近的寶可夢水溝蓋。',data.prefectures+' 個都道府縣 · '+data.items.length+' 個官方地點 · 快照 '+data.updatedOn)+geoTools();html+='<div class="filters"><label>搜尋地區或寶可夢<input data-filter="lidQ" value="'+esc(filters.lidQ)+'" placeholder="例如 卡蒂狗、皮卡丘、京都、ガーディ"></label><label>都道府縣<select data-filter="pref">'+selectOptions(prefs,filters.pref)+'</select></label><label>寶可夢（官方日文名）<select data-filter="species">'+selectOptions(species,filters.species)+'</select></label></div><div class="actions"><label>巡禮紀錄<select data-filter="lidVisited">'+selectOptions(['全部','未去過','已去過'],filters.lidVisited)+'</select></label>'+action('reset-lids','清除篩選')+'</div>';if(origin&&items.length)html+='<div class="lid-summary"><span>依目前篩選，最近的是</span><h2>'+esc(items[0].title)+'</h2><strong>'+C.formatDistance(C.distanceKm(origin,items[0]))+'（直線距離）</strong><p>'+esc(items[0].pokemon.join('・'))+'</p>'+link(C.mapsDirections(items[0].latitude+','+items[0].longitude),'開啟步行導航')+'</div>';html+='<p class="result" aria-live="polite">符合 '+items.length+' 個，顯示前 '+Math.min(lidLimit,items.length)+' 個'+(origin?' · 近的排前面':' · 尚未設定起點，不顯示距離')+'</p><div class="grid">'+items.slice(0,lidLimit).map(p=>'<article class="card lid-card"><div class="lid-photo"><img src="'+esc(p.image)+'" alt="'+esc(p.title+' '+p.pokemon.join('・'))+'" loading="lazy" referrerpolicy="no-referrer" data-fallback-image></div><div class="lid-body"><span class="tag">'+esc(p.prefecture)+' · '+esc(p.city)+'</span><h3>'+esc(p.pokemon.join('・'))+'</h3>'+(origin?'<p class="distance">'+C.formatDistance(C.distanceKm(origin,p))+'<small>直線距離 · '+esc(origin.label)+'</small></p>':'')+'<p class="small">'+esc(p.address)+'</p><div class="links">'+link(C.mapsSearch(p.latitude+','+p.longitude),'Google 地圖')+link(C.mapsDirections(p.latitude+','+p.longitude),'步行導航')+link(C.mapsDirections(p.latitude+','+p.longitude,'driving'),'開車導航')+link(p.source,'官方介紹')+'</div><div class="actions">'+action('lid-origin','以此為起點','data-id="'+esc(p.id)+'"')+action('lid-visit',trip.visits[p.id]?'已去過 · 取消標記':'標記去過','data-id="'+esc(p.id)+'"',trip.visits[p.id]?'':'secondary')+'</div></div></article>').join('')+'</div>';if(!items.length)html+=empty('沒有符合的地點','試試清除地區或角色篩選，也可使用官方日文名稱搜尋。');if(items.length>lidLimit)html+=action('more-lids','再顯示 36 個','','load-more secondary');html+='<div class="notice"><strong>跨海也可能看起來很近。</strong><p>距離是直線估算，不代表能直接步行或開車抵達；離島、施工、搬遷及開放情況請先看官方介紹。圖片由官方網站載入，沒有網路時可能不顯示。</p><p>'+link(data.source,'寶可夢官方水溝蓋網站')+' · ©Pokémon. ©Nintendo/Creatures Inc./GAME FREAK inc.</p><p>中文搜尋提供部分常見別名，其餘請用上方官方日文選單。資料是 '+esc(data.updatedOn)+' 快照，並非即時更新。</p></div>';return html;}
const couponRegions=c=>Array.isArray(c.regions)&&c.regions.length?c.regions:[c.group].filter(Boolean);
function couponMatches(){const q=filters.couponQ.toLowerCase().trim();return D.coupons.items.filter(c=>(filters.couponGroup==='全部'||couponRegions(c).includes(filters.couponGroup))&&(filters.couponCategory==='全部'||c.category===filters.couponCategory)&&[c.title,c.area,c.category,c.offer,c.note,c.code,...couponRegions(c)].join(' ').toLowerCase().includes(q));}
function renderCoupons(){const data=D.coupons,today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date()),expired=c=>C.couponExpiry(c.validity,today)==='expired',items=couponMatches().sort((a,b)=>Number(expired(a))-Number(expired(b))),categories=['全部',...new Set(data.items.map(c=>c.category))];let html=hero('JAPAN · SHOPPING COUPONS','全日本優惠券','先選旅遊地區，也可以另外看看「全國連鎖」。',data.items.length+' 筆優惠 · 更新 '+data.snapshotOn)+ '<div class="notice"><strong>結帳前，先開原券看一下。</strong><p>同一品牌不一定每間店都能用。優惠、期限和付款方式以原券為準。</p></div><div class="filters"><label>搜尋店名／地區／優惠碼<input data-filter="couponQ" value="'+esc(filters.couponQ)+'" placeholder="例如 藥妝、東京、機場、Bic"></label><label>適用地區<select data-filter="couponGroup">'+selectOptions(['全部',...(data.regionOrder||new Set(data.items.flatMap(couponRegions)))],filters.couponGroup)+'</select></label><label>分類<select data-filter="couponCategory">'+selectOptions(categories,filters.couponCategory)+'</select></label></div><p class="result" aria-live="polite">顯示 '+items.length+'／'+data.items.length+' 筆</p><div class="grid">';if(Array.isArray(trip.couponShortcuts))html+='<div class="actions">'+trip.couponShortcuts.filter(x=>typeof x==='string'&&x.trim()).slice(0,12).map(x=>action('coupon-shortcut',esc(x),'data-needle="'+esc(x)+'"')).join('')+'</div>';html+=items.map(c=>{const isExpired=expired(c);return '<article class="card coupon-card"><span class="tag">'+esc(c.category)+' · '+esc(couponRegions(c).join('・'))+'</span><h3>'+esc(c.title)+'</h3><p class="small">'+esc(c.area)+'</p><p class="offer">'+esc(c.offer)+'</p>'+(isExpired?'<span class="tag expired">原券期限已過，請查看是否有新版</span>':c.verification==='舊版收藏，行前請查原券'?'<span class="tag">舊版收藏，尚未重查</span>':'')+'<dl><div><dt>門檻</dt><dd>'+esc(c.threshold)+'</dd></div><div><dt>期限</dt><dd>'+esc(c.validity)+'</dd></div></dl><details><summary>使用方式與限制</summary><p class="coupon-note">'+esc(c.note)+'</p></details>'+(c.code?'<p><code class="code">'+esc(c.code)+'</code> '+action('copy-code','複製代碼','data-id="'+esc(c.id)+'"')+'</p>':'')+'<div class="actions">'+link(c.url,'開啟原券／原頁','button')+'</div><div class="links">'+link(c.source,'資料來源')+link(c.maps,'Google 地圖')+'</div><p class="small">查閱日期｜'+esc(c.checkedOn||data.snapshotOn)+'</p></article>';}).join('')+'</div>';if(!items.length)html+=empty('沒有符合的優惠券','請換關鍵字，或把範圍改回全部。');html+='<p class="hint">優惠以店家或活動原頁為準。</p>';return html;}
function downloadMap(days,tsv){
 const extension=tsv?'tsv':'csv',blob=new Blob([C.markerExport(days,tsv?'\t':',')],{type:tsv?'text/tab-separated-values;charset=utf-8':'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='travel-pins.'+extension;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function download(value,filename){const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function renderSetup(){let pending=false;try{pending=!!localStorage.getItem(FAILED);}catch{}return hero('MAKE IT YOURS','規劃旅程，留下回憶。','設定日期、加入行程，旅途中隨時記錄。出發前與旅程結束後，都記得下載一份備份。')+storageBar()+'<section class="card setup-card"><h2>旅程設定</h2><p>'+esc(trip.title)+'</p><p>'+esc(trip.destination||'尚未設定目的地')+' · '+esc(trip.startDate||'日期未定')+'</p><div class="actions">'+action('edit-trip','編輯目的地與日期','','')+'</div></section><section class="card setup-card"><h2>備份與匯入</h2><p>備份包含行程、口袋清單、心得及巡禮紀錄；不包含 GPS 位置。固定的 42 筆優惠券與 496 個水溝蓋資料保留在範本資料夾。</p><div class="actions">'+action('export','下載旅程 JSON','','')+action('import','匯入旅程 JSON')+(pending?action('export-draft','下載未送出草稿'):'')+'</div></section><section class="card setup-card"><h2>同行共用</h2><p>'+(journal?'「旅行紀錄」讀取共用雲端；「原定行程」顯示網站發布的版本。個人紀錄與備份不會上傳。':'目前未接上共用服務。原定行程仍可查看，自己的修改只留在個人紀錄。')+'</p><p class="hint">只有啟用共用編輯後，能開啟網站的人才可編輯共用紀錄。</p><div class="actions">'+action('reload','檢查／重新讀取雲端')+'</div></section><section class="card setup-card"><h2>使用 AI 編輯網站</h2><p>將完整範本提供給 ChatGPT、Codex 或 Claude，先讀「START-HERE.txt」及「docs/AI-HANDOFF.md」。預設由具備 Sites 工具的 AI 發布到 chatgpt.site，無需先建立 GitHub 儲存庫。若環境沒有 Sites 工具，再選擇其他發布方式。</p><p>'+link('https://local.pokemon.jp/manhole/','水溝蓋官方來源')+' · '+link(D.coupons.source.url,'優惠收藏原站')+'</p></section><section class="card setup-card"><h2>進階：直接編輯旅程 JSON</h2><p>適合讓 AI 批次填入航班、住宿與行程。儲存前會檢查資料格式。</p>'+action('edit-json','開啟 JSON 編輯器')+'</section>';}
function render(){
 const days=daysForView(),hasTransport=transportItems(days).length>0;
 document.querySelector('.nav a[href="#transport"]').hidden=!hasTransport;
 view=location.hash.slice(1)||'trip';
 if(!['trip','routes','transport','guide','lids','coupons','setup','bookmarks'].includes(view)||(view==='transport'&&!hasTransport))view='trip';
 document.querySelectorAll('.nav a').forEach(a=>{if(a.getAttribute('href')==='#'+view)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 const dateNav=document.querySelector('#trip-nav');
 dateNav.hidden=view!=='trip'||!days.length;
 const navHtml=days.map(d=>jump(d.id,shortDate(d.date))).join('')+(days.length?action('jump-section','住宿','data-section="stay"','pocket-jump')+action('jump-section','提醒','data-section="trip-notes"','pocket-jump'):'');
 if(dateNav.innerHTML!==navHtml)dateNav.innerHTML=navHtml;
 main.innerHTML=({trip:renderTrip,routes:renderRoutes,transport:()=>renderTransport(days),guide:renderGuide,lids:renderLids,coupons:renderCoupons,setup:renderSetup,bookmarks:renderBookmarks}[view])();
 document.title=(view==='trip'?displayedTrip().title:({routes:'每日路線圖',transport:'交通與訂票',guide:'口袋清單',lids:'附近的寶可夢水溝蓋',coupons:'日本優惠券收藏',setup:'設定與備份',bookmarks:'共用收藏'}[view]))+'｜旅行口袋';
 main.querySelectorAll('[data-fallback-image]').forEach(img=>{img.onerror=()=>{const parent=img.parentElement;parent.textContent='圖片暫時無法載入，請查看官方介紹';parent.classList.add('small');parent.style.padding='20px';};});
}
function jumpToDay(id){const target=document.getElementById(id);if(!target)return;openDayId=id;target.open=true;target.querySelector('summary')?.focus({preventScroll:true});target.scrollIntoView({block:'start'});}
document.querySelector('.topbar').addEventListener('click',event=>{
 const el=event.target.closest('[data-action]');if(!el)return;
 if(el.dataset.action==='jump-day')jumpToDay(el.dataset.day);
 else if(el.dataset.action==='jump-section')document.getElementById(el.dataset.section)?.scrollIntoView({block:'start'});
 else if(el.dataset.action==='print')window.print();
});
let printState=[];
window.addEventListener('beforeprint',()=>{printState=[...main.querySelectorAll('details.day')].map(d=>[d,d.open]);printState.forEach(([d])=>d.open=true);});
window.addEventListener('afterprint',()=>{printState.forEach(([d,wasOpen])=>d.open=wasOpen);printState=[];});

main.addEventListener('toggle',e=>{if(!printState.length&&e.target.matches('details.day')&&e.target.open)openDayId=e.target.id;},true);
main.addEventListener('change',e=>{if(view==='bookmarks'&&Object.hasOwn(bookmarkFilters,e.target.name)){bookmarkFilters[e.target.name]=e.target.value;render();return;}const name=e.target.dataset.filter;if(name){filters[name]=e.target.value;lidLimit=36;render();}});
main.addEventListener('input',e=>{if(view==='bookmarks'&&e.target.name==='bookmark-query'){const pos=e.target.selectionStart;bookmarkFilters.q=e.target.value;render();const el=main.querySelector('[name=bookmark-query]');el?.focus();el?.setSelectionRange(pos,pos);return;}const name=e.target.dataset.filter;if(name&&e.target.tagName==='INPUT'){const pos=e.target.selectionStart;filters[name]=e.target.value;lidLimit=36;render();const input=main.querySelector('[data-filter="'+name+'"]');input?.focus();input?.setSelectionRange(pos,pos);}});
main.addEventListener('click',async event=>{const el=event.target.closest('[data-action]');if(!el)return;const a=el.dataset.action,id=el.dataset.id,kind=el.dataset.kind,day=el.dataset.day;try{if(a==='jump-day')jumpToDay(day);else if(a==='timeline-mode'){timelineTouched=true;timelineMode=el.dataset.viewMode;render();main.querySelector('[data-view-mode="'+timelineMode+'"]')?.focus({preventScroll:true});}
 else if(a==='shared-event')openCloudJournal(day,id);
 else if(a==='shared-add')openCloudJournal(day,null);
 else if(a==='bookmark-add')openBookmark(null);
 else if(a==='bookmark-edit')openBookmark(id);
 else if(a==='bookmark-delete'){
  const b=sharedBookmarks.entries.find(e=>e.id===id);
  if(b&&confirm('確定移除這則共用收藏？')){await cloudApi('bookmarks','DELETE',{id,revision:b.revision});sharedBookmarks.entries=sharedBookmarks.entries.filter(e=>e.id!==id);render();}
 }
 else if(a==='export-bookmarks')download(sharedBookmarks?.entries||[],'shared-bookmarks.json');
 else if(a==='export-public')download({...D.trip,days:daysForView()},'travel-journal.json');else if(a==='edit-trip')editTrip();else if(a==='edit-day')editDay(day);else if(a==='add-event'||a==='edit-event')editEvent(day,a==='edit-event'?id:null);else if(a==='add-item'||a==='edit-item')editItem(kind,a==='edit-item'?id:null);else if(a==='delete-event'){if(!confirm('刪除這一站與它的旅行紀錄？'))return;const next=C.copy(trip),d=next.days.find(d=>d.id===day);d.events=d.events.filter(e=>e.id!==id);await save(next);}else if(a==='delete-item'){if(!confirm('確定刪除這筆收藏？'))return;const next=C.copy(trip);next[kind]=next[kind].filter(e=>e.id!==id);await save(next);}else if(a==='export-map'){downloadMap(day?daysForView().filter(d=>d.id===day):daysForView(),el.dataset.tsv==='1');}else if(a==='export')download(trip,(trip.destination||'my-trip')+'-backup.json');else if(a==='export-draft'){const raw=localStorage.getItem(FAILED);if(raw)download(JSON.parse(raw),'unsent-trip-draft.json');}else if(a==='import')document.querySelector('#import-file').click();else if(a==='reload')await connect(true);else if(a==='locate')locate();else if(a==='clear-location'){geoRequest++;locating=false;origin=null;geoStatus='已清除本頁起點';render();}else if(a==='lid-origin'){const p=D.pokefuta.items.find(p=>p.id===id);geoRequest++;locating=false;origin={latitude:p.latitude,longitude:p.longitude,kind:'manual',label:p.title+'（手動起點）'};geoStatus='這是你選的地點，不是裝置目前位置';lidLimit=36;render();}else if(a==='lid-visit'){const next=C.copy(trip);next.visits[id]=!next.visits[id];await save(next);}else if(a==='reset-lids'){Object.assign(filters,{lidQ:'',pref:'全部地區',species:'全部寶可夢',lidVisited:'全部'});lidLimit=36;render();}else if(a==='more-lids'){lidLimit+=36;render();}else if(a==='coupon-shortcut'){filters.couponQ=el.dataset.needle;filters.couponCategory='全部';filters.couponGroup='全部';render();}else if(a==='copy-code'){const c=D.coupons.items.find(c=>c.id===id);try{await navigator.clipboard.writeText(c.code);toast('已複製優惠碼');}catch{toast('無法自動複製，請長按卡片上的代碼複製。');}}else if(a==='print')window.print();else if(a==='edit-json')openEditor('編輯旅程 JSON',textfield('json','完整旅程資料',JSON.stringify(trip,null,2)),async v=>{await save(C.validateTrip(JSON.parse(v.json)));});}catch(error){toast(error.message);}});
document.querySelector('#import-file').onchange=async event=>{const input=event.target,file=input.files?.[0];try{if(!file)return;if(file.size>1000000)throw new Error('檔案太大，請使用旅程 JSON 備份');const next=C.validateTrip(JSON.parse(await file.text()));if(!confirm('匯入會取代目前整份旅程，建議先下載備份。確定匯入？'))return;await save(next);toast('旅程已匯入');}catch(error){toast(error.message);}finally{input.value='';}};
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
render();connect();
})();
