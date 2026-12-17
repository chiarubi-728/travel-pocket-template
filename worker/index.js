import '../web/assets/core.js';
import {pocket} from './pocket.js';
const C=globalThis.TravelCore;
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export default {async fetch(request,env){
 const handled=await pocket(request,env);if(handled)return handled;
 const url=new URL(request.url);
 if(url.pathname!=='/api/trip')return env.ASSETS.fetch(request);
 if(env.POCKET_LEGACY_WRITES!=='1')return json({error:'舊的整份旅程 API 未啟用。'},404);
 if(!env.DB)return json({error:'共用資料庫尚未設定。請部署獨立 D1 資料庫 並套用 migrations/0001_trip.sql。'},503);
 if(request.method==='GET'){
  try{const row=await env.DB.prepare('SELECT data,revision FROM shared_trip WHERE id=?').bind('trip-v1').first();return json({trip:row?JSON.parse(row.data):null,revision:row?.revision||0});}
  catch{return json({error:'資料庫尚未就緒，請確認已套用 migration。'},503);}
 }
 if(request.method!=='PUT')return json({error:'不支援這個方法。'},405);
 if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'請從目前旅程網站操作。'},403);
 if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return json({error:'請傳送 JSON。'},415);
 if(Number(request.headers.get('content-length')||0)>1000000)return json({error:'內容過大。'},413);
 let input;
 try{const reader=request.body?.getReader();if(!reader)return json({error:'缺少內容。'},400);const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1000000){await reader.cancel();return json({error:'內容過大。'},413);}chunks.push(value);}const bytes=new Uint8Array(size);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength;}input=JSON.parse(new TextDecoder().decode(bytes));C.validateTrip(input.trip);if(!Number.isInteger(input.revision)||input.revision<0)throw new Error('revision 格式錯誤');}
 catch(error){return json({error:error.message||'旅程格式不正確。'},400);}
 try{const now=new Date().toISOString(),data=JSON.stringify(input.trip);const result=input.revision===0
  ?await env.DB.prepare('INSERT INTO shared_trip(id,data,revision,updated_at) VALUES(?,?,1,?) ON CONFLICT(id) DO NOTHING').bind('trip-v1',data,now).run()
  :await env.DB.prepare('UPDATE shared_trip SET data=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(data,now,'trip-v1',input.revision).run();
  if(!result.meta.changes)return json({error:'同行者已更新旅程。請先下載未送出草稿，再重新讀取雲端、合併後儲存。'},409);
  return json({revision:input.revision+1,updatedAt:now});
 }catch{return json({error:'雲端儲存失敗，請先下載草稿，再檢查資料庫設定。'},503);}
}};
