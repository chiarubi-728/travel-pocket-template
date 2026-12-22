import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const addon=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(addon,'../..');
const args=process.argv.slice(2);
if(args.some((x,i)=>i%2===0?!['--people','--config'].includes(x):!x)||args.length%2)throw Error('用法：node addons/traveler-checklists/enable.mjs [--people 4] [--config custom.json]');
const options=Object.fromEntries(args.filter((_,i)=>i%2===0).map((x,i)=>[x,args[2*i+1]]));
const config=JSON.parse(await fs.readFile(options['--config']?path.resolve(options['--config']):path.join(addon,'config.json'),'utf8'));
if(options['--people'])config.members=Number(options['--people']);
if(!Number.isInteger(config.members)||config.members<1||config.members>16||!Array.isArray(config.groups)||config.groups.length<1||config.groups.length>20)throw Error('旅伴數須介於 1～16，分組須介於 1～20。');
const ids=new Set();
for(const g of config.groups){
 if(typeof g.name!=='string'||!g.name.trim()||g.name.length>40||!Array.isArray(g.items)||g.items.length<1||g.items.length>60)throw Error('分組格式錯誤。');
 for(const t of g.items){if(typeof t.id!=='string'||!/^[-a-zA-Z0-9_]{1,60}$/.test(t.id)||t.id.startsWith('c-')||ids.has(t.id)||typeof t.label!=='string'||!t.label.trim()||t.label.length>100)throw Error('待辦 ID 須唯一且名字符合格式。');ids.add(t.id)}
}
const read=p=>fs.readFile(path.join(root,p),'utf8'),from=p=>fs.readFile(path.join(addon,p),'utf8'),write=(p,s)=>fs.writeFile(path.join(root,p),s);
const [index,pocket,journalRaw,api,schema,html,js,css]=await Promise.all([read('web/index.html'),read('worker/pocket.js'),read('drizzle/meta/_journal.json'),from('api.js'),from('schema.sql'),from('travelers.html'),from('travelers.js'),from('travelers.css')]);
if(index.includes('href="travelers.html"')||pocket.includes('TRAVELER-CHECKLISTS:ENABLED'))throw Error('已啟用：請保留既有設定及資料，不要重跑。');
const anchor='<a href="#setup">設定／備份</a>',route='async function pocket(request,env){';
if(!index.includes(anchor)||!pocket.includes(route)||!pocket.includes('export {pocket};'))throw Error('範本版本不符，未變更原始碼。請依 README 手動整合。');
const journal=JSON.parse(journalRaw);
if(journal.entries.some(e=>e.tag==='0001_traveler_checklists')||journal.entries.length!==1)throw Error('migration 順序已不同，需手動安排新 migration，未變更任何檔案。');
const conflicts=['web/travelers.html','web/assets/travelers.js','web/assets/travelers.css','drizzle/0001_traveler_checklists.sql','migrations/0003_traveler_checklists.sql'];
for(const p of conflicts){try{await fs.access(path.join(root,p));throw Error('已有檔案 '+p+'，停止以避免覆蓋。')}catch(e){if(e.code!=='ENOENT')throw e}}
const nextIndex=index.replace(anchor,'<a href="travelers.html">我的待辦</a>'+anchor);
const nextPocket=pocket.replace(route,route+'\n const traveler=await travelerPocket(request,env);if(traveler)return traveler;').replace('export {pocket};','// TRAVELER-CHECKLISTS:ENABLED\nconst travelerConfig='+JSON.stringify(config)+';\n'+api+'\nexport {pocket};');
journal.entries.push({idx:1,version:'6',when:Math.max(1797894000000,journal.entries[0].when+1),tag:'0001_traveler_checklists',breakpoints:true});
for(const [p,s] of [['web/travelers.html',html],['web/assets/travelers.js',js],['web/assets/travelers.css',css],['drizzle/0001_traveler_checklists.sql',schema],['migrations/0003_traveler_checklists.sql',schema],['drizzle/meta/_journal.json',JSON.stringify(journal)+'\n'],['web/index.html',nextIndex],['worker/pocket.js',nextPocket]])await write(p,s);
console.log('選配已安裝：'+config.members+' 位旅伴。需部署獨立 D1，套用 migration，並在使用者同意免登入寫入後啟用 POCKET_CHECKLIST_WRITES=1。');
