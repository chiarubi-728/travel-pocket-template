import {createHash} from 'node:crypto';
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
await mkdir(new URL('dist/',root),{recursive:true});
await cp(new URL('web/',root),new URL('dist/',root),{recursive:true});
const index=new URL('dist/index.html',root);
let html=await readFile(index,'utf8');
for(const [tag,path] of html.matchAll(/<script src="((?:data|assets)\/[\w.-]+\.js)"><\/script>/g)){
 const hash=createHash('sha256').update(await readFile(new URL('dist/'+path,root))).digest('hex').slice(0,12);
 html=html.replace(tag,'<script src="'+path+'?v='+hash+'"></script>');
}
await writeFile(index,html);
console.log('Static output: '+fileURLToPath(new URL('dist/',root)));
