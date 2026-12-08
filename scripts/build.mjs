import {cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
await mkdir(new URL('dist/',root),{recursive:true});
await cp(new URL('web/',root),new URL('dist/',root),{recursive:true});
console.log('Static output: '+fileURLToPath(new URL('dist/',root)));
