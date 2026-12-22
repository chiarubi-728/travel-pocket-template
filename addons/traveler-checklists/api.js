// Traveler profiles are organizational labels, NOT authentication.
// The generated travelerConfig is embedded by enable.mjs.
const tcReply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
const tcBaseIds=new Set(travelerConfig.groups.flatMap(g=>g.items.map(t=>t.id)));
async function tcProfile(db,id,editable){
 const [name,checks,custom]=await Promise.all([
  db.prepare('SELECT name FROM pocket_traveler_names WHERE member_id=?').bind(id).first(),
  db.prepare('SELECT task_id,done FROM pocket_traveler_check WHERE member_id=?').bind(id).all(),
  db.prepare('SELECT id,label FROM pocket_traveler_task WHERE member_id=? ORDER BY created_at,id').bind(id).all()
 ]);
 return {id,name:name?.name??String(id),hasName:Boolean(name),editable,checks:Object.fromEntries(checks.results.map(x=>[x.task_id,x.done===1])),custom:custom.results};
}
async function travelerPocket(request,env){
 const url=new URL(request.url),p=url.pathname;
 if(p!=='/api/travelers'&&!p.startsWith('/api/travelers/'))return null;
 if(!env.DB)return tcReply({error:'這個網站沒有設定跨裝置同步資料庫。'},503);
 const editable=env.POCKET_CHECKLIST_WRITES==='1'; // independent of shared journal writes
 const db=env.DB;
 try{
  if(request.method==='GET'&&p==='/api/travelers'){
   const r=await db.prepare('SELECT member_id,name FROM pocket_traveler_names ORDER BY member_id').all();
   return tcReply({editable,groups:travelerConfig.groups,members:Array.from({length:travelerConfig.members},(_,i)=>({id:i+1,name:r.results.find(x=>x.member_id===i+1)?.name??String(i+1)}))});
  }
  const m=p.match(/^\/api\/travelers\/([1-9]|1[0-6])(?:\/(name|check|custom))?$/);
  if(!m||Number(m[1])>travelerConfig.members)return tcReply({error:'找不到旅伴。'},404);
  const id=Number(m[1]),action=m[2];
  if(request.method==='GET'&&!action)return tcReply(await tcProfile(db,id,editable));
  if(request.method!=='POST'||!action)return tcReply({error:'不支援的操作。'},405);
  if(!editable)return tcReply({error:'本站尚未開放個人待辦寫入。'},403);
  if(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site')return tcReply({error:'請從目前旅行口袋操作。'},403);
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return tcReply({error:'請傳送 JSON。'},415);
  let data;try{data=await readBody(request);if(!data||typeof data!=='object'||Array.isArray(data))throw Error()}catch{return tcReply({error:'資料格式有誤。'},400)}
  if(action==='name'){
   const name=typeof data.name==='string'?data.name.trim():'';
   if(!name||name.length>24)return tcReply({error:'暱稱需要 1 至 24 字。'},400);
   await db.prepare('INSERT INTO pocket_traveler_names(member_id,name) VALUES (?,?) ON CONFLICT(member_id) DO UPDATE SET name=excluded.name').bind(id,name).run();
  }else if(action==='check'){
   const task=data.task;if(typeof task!=='string'||task.length>80||typeof data.done!=='boolean')return tcReply({error:'待辦資料不正確。'},400);
   if(!tcBaseIds.has(task)&&!await db.prepare('SELECT id FROM pocket_traveler_task WHERE member_id=? AND id=?').bind(id,task).first())return tcReply({error:'找不到這個人的待辦。'},404);
   await db.prepare('INSERT INTO pocket_traveler_check(member_id,task_id,done) VALUES (?,?,?) ON CONFLICT(member_id,task_id) DO UPDATE SET done=excluded.done').bind(id,task,+data.done).run();
  }else if(action==='custom'){
   if(data.op==='add'){
    const label=typeof data.label==='string'?data.label.trim():'';
    if(!label||label.length>100)return tcReply({error:'待辦需要 1 至 100 字。'},400);
    const result=await db.prepare('INSERT INTO pocket_traveler_task(member_id,id,label,created_at) SELECT ?,?,?,? WHERE (SELECT count(*) FROM pocket_traveler_task WHERE member_id=?)<100').bind(id,'c-'+crypto.randomUUID(),label,Date.now(),id).run();
    if(!result.meta.changes)return tcReply({error:'自訂待辦已滿 100 項。'},409);
   }else if(data.op==='delete'){
    if(typeof data.id!=='string'||!/^c-[a-f0-9-]{36}$/.test(data.id))return tcReply({error:'無效待辦。'},400);
    await db.batch([db.prepare('DELETE FROM pocket_traveler_check WHERE member_id=? AND task_id=?').bind(id,data.id),db.prepare('DELETE FROM pocket_traveler_task WHERE member_id=? AND id=?').bind(id,data.id)]);
   }else return tcReply({error:'不支援的操作。'},400);
  }
  return tcReply(await tcProfile(db,id,editable));
 }catch{return tcReply({error:'待辦同步失敗，請檢查資料庫與 migration。'},503)}
}
