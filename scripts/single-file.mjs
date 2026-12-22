import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url),web=new URL('web/',root);
let html=await readFile(new URL('index.html',web),'utf8');
html=html.replace('<link rel="icon" href="assets/icon.svg">','');
const css=await readFile(new URL('assets/style.css',web),'utf8');
html=html.replace('<link rel="stylesheet" href="assets/style.css">','<style>'+css+'</style>');
for(const file of ['data/trip.js','data/coupons.js','data/pokefuta.js','assets/core.js','assets/palette.js','assets/app.js']){
 const code=(await readFile(new URL(file,web),'utf8')).replace(/<\/script/gi,'<\\/script');
 // A replacement function preserves literal $&, $` and $' in authored code.
 html=html.replace('<script src="'+file+'"></script>',()=>'<script>'+code+'</script>');
}
// The same bytes are served as text/plain on the prompt builder. Signal UTF-8 to text viewers.
await writeFile(new URL('旅行口袋-單檔預覽.html',root),'\uFEFF'+html.replace(/^\uFEFF/,''));
console.log('Created standalone HTML. Shared hosting still needs the worker and database.');
