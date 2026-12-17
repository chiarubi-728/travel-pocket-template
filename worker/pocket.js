// Cloud journal and link collection are separate from the published plan and local backups.
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const kinds=new Map([['/api/journal','journal'],['/api/bookmarks','bookmarks']]);
const limits={
 journal:{dayId:120,title:200,time:120,mapQuery:400,note:4000,status:12,custom:5},
 bookmarks:{title:200,url:2500,category:80,area:80,dayId:120,status:18,mapQuery:400,excerpt:3000,note:3000}
};
async function readBody(request){
 const reader=request.body?.getReader();if(!reader)throw Error('缺少內容。');
 const decoder=new TextDecoder();let size=0,str='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32000){await reader.cancel();throw Error('內容太長。');}str+=decoder.decode(value,{stream:true});}}
 finally{reader.releaseLock();}
 return JSON.parse(str+decoder.decode());
}
function cleaned(input,kind){
 const fields=limits[kind],values=input?.data;
 if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(k=>!Object.hasOwn(fields,k)))throw Error('請檢查欄位。');
 const record=Object.fromEntries(Object.entries(fields).map(([k,max])=>{
  const v=values[k];if(typeof v!=='string'||v.length>max)throw Error('欄位未填或太長。');return [k,v.trim()];
 }));
 if(!record.title)throw Error('請填名稱。');
 if(kind==='journal'){
  if(!record.dayId||!['planned','done','skipped'].includes(record.status)||!['true','false'].includes(record.custom))throw Error('行程格式不正確。');
 }else{
  const parsed=new URL(record.url);
  if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password)throw Error('請提供一般網頁網址。');
  parsed.hash='';record.url=parsed.href;
  if(!['saved','planned','done','skipped'].includes(record.status))throw Error('收藏狀態不正確。');
 }
 return record;
}
async function pocket(request,env){
 const url=new URL(request.url),kind=kinds.get(url.pathname);
 if(!kind)return null;
 if(!env.DB)return reply({error:'尚未啟用共用資料庫。'},503);
 const canWrite=env.POCKET_SHARED_WRITES==='1';
 if(request.method==='GET'){
  try{
   const result=await env.DB.prepare('SELECT id,data,revision FROM pocket_records WHERE kind=? AND deleted=0 ORDER BY id LIMIT 1001').bind(kind).all();
   return reply({editable:canWrite,entries:result.results.map(r=>({id:r.id,revision:r.revision,data:JSON.parse(r.data)}))});
  }catch{return reply({error:'暫時讀不到共用紀錄。'},503);}
 }
 if(!['PUT','DELETE'].includes(request.method))return reply({error:'不支援的操作。'},405);
 if(!canWrite)return reply({error:'本站目前只開放共用瀏覽。'},403);
 if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return reply({error:'請在旅行口袋操作。'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'請使用網站的編輯表單。'},415);
 let input,data;
 try{
  input=await readBody(request);
  if(typeof input?.id!=='string'||!input.id||input.id.length>400||!Number.isSafeInteger(input.revision)||input.revision<0)throw Error('版本或識別碼不正確。');
  if(request.method==='PUT')data=cleaned(input,kind);
  else if(input.revision===0)throw Error('找不到要刪除的紀錄。');
 }catch(error){return reply({error:error.message||'紀錄格式錯誤。'},400);}
 try{
  const db=env.DB;
  const result=request.method==='DELETE'
   ?await db.prepare('UPDATE pocket_records SET deleted=1,revision=revision+1 WHERE kind=? AND id=? AND revision=? AND deleted=0').bind(kind,input.id,input.revision).run()
   :input.revision
    ?await db.prepare('UPDATE pocket_records SET data=?,revision=revision+1 WHERE kind=? AND id=? AND revision=? AND deleted=0').bind(JSON.stringify(data),kind,input.id,input.revision).run()
    :await db.prepare('INSERT INTO pocket_records(kind,id,data,revision) SELECT ?,?,?,1 WHERE (SELECT count(*) FROM pocket_records WHERE kind=?)<1000 ON CONFLICT(kind,id) DO NOTHING').bind(kind,input.id,JSON.stringify(data),kind).run();
  if(!result.meta.changes)return reply({error:'紀錄已由別人更新，或已達本站上限。請保留草稿並重新讀取。'},409);
  return reply({entry:{id:input.id,revision:input.revision+1,data}});
 }catch(error){
  if(kind==='bookmarks'&&String(error.message).includes('UNIQUE'))return reply({error:'這個網址已收藏，請編輯原本那一筆。'},409);
  return reply({error:'共用紀錄暫時存不了，請保留草稿後重試。'},503);
 }
}
export {pocket};
