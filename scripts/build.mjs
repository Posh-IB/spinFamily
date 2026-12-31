import {build} from 'esbuild';
import {mkdir,copyFile,cp,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/assets',{recursive:true});
await copyFile('index.html','dist/index.html');
await cp('assets','dist/assets',{recursive:true,force:true});
await build({entryPoints:['src/plus-client.js'],bundle:true,minify:true,format:'esm',platform:'browser',
 target:['es2022'],outfile:'dist/assets/plus-client.js'});

// Public-data snapshot for cold starts and transient calendar outages.
const {ingest}=await import('../server/local-events.mjs');
const snapshot=await ingest();
console.log('Public calendar import',JSON.stringify(snapshot.status));
await (await import('node:fs/promises')).writeFile('dist/assets/local/imported.json',JSON.stringify(snapshot));
