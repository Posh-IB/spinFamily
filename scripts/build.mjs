import {build} from 'esbuild';
import {mkdir,copyFile,cp,rm,readFile,writeFile} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/assets',{recursive:true});
// The Family Fit engine is inlined so planning never depends on a second request.
const engine=await readFile('src/family-fit.js','utf8');
const tag='<script src="assets/family-fit.js"></script>';
const page=await readFile('index.html','utf8');
if(!page.includes(tag)||engine.includes('</script'))throw new Error('family-fit inline step failed');
await writeFile('dist/index.html',page.replace(tag,()=>'<script>\n'+engine+'\n</script>'));
await cp('assets','dist/assets',{recursive:true,force:true});
// Family Fit engine is a dependency-free classic script shared with Node tests.
await copyFile('src/family-fit.js','dist/assets/family-fit.js');
await build({entryPoints:['src/plus-client.js'],bundle:true,minify:true,format:'esm',platform:'browser',
 target:['es2022'],outfile:'dist/assets/plus-client.js'});

// Public-data snapshot for cold starts and transient calendar outages.
const {ingest}=await import('../server/local-events.mjs');
const snapshot=await ingest();
console.log('Public calendar import',JSON.stringify(snapshot.status));
await (await import('node:fs/promises')).writeFile('dist/assets/local/imported.json',JSON.stringify(snapshot));
