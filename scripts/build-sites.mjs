import './build.mjs';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const assets={};
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',svg:'image/svg+xml'};
async function collect(dir=''){
 for(const e of await readdir(new URL('web/'+dir,root),{withFileTypes:true})){
  const rel=dir+e.name;
  if(e.isDirectory())await collect(rel+'/');
  else if(!types[rel.split('.').at(-1)])throw Error('Unsupported public asset: '+rel);
  else assets['/'+rel]=[types[rel.split('.').at(-1)],await readFile(new URL('dist/'+rel,root),'utf8')];
 }
}
await collect();
const api=(await readFile(new URL('worker/pocket.js',root),'utf8')).replace('export {pocket};','');
const runtime=`
export default {async fetch(request,env){
 const found=await pocket(request,env);if(found)return found;
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
 const path=new URL(request.url).pathname, file=path==='/'?'/index.html':path;
 if(!Object.hasOwn(assets,file))return new Response('Not found',{status:404});
 const [type,body]=assets[file];
 return new Response(request.method==='HEAD'?null:body,{headers:{'content-type':type,'cache-control':file==='/index.html'?'no-cache':'public, max-age=300','x-content-type-options':'nosniff'}});
}};`;
await mkdir(new URL('dist/server/',root),{recursive:true});
await writeFile(new URL('dist/server/index.js',root),'const assets='+JSON.stringify(assets)+';\n'+api+'\n'+runtime);
