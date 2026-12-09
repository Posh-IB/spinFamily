'use strict';
// SF-FPE-002 server reproductions: GDR-004 (consent lifecycle, activation) and GDR-005 (revision integrity).
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL;
async function setup(prefix){
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema=prefix+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});const ctx={user:{id:prefix+'a'}};
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>ctx.user}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
 return {db,ctx,async close(){mock.restoreAll();await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}};
}
const req=(path,body)=>new Request('https://qa.example'+path,body===undefined?{}:{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify(body)});
const act=(name,category,durationMinutes)=>({name,category,durationMinutes});
const plan=(extra={})=>({id:randomUUID(),timezone:'UTC',mode:'guided',windowMinutes:120,activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30)],...extra});

test('GDR-004 consent: activation gate, missing household, confirmed revocation',{skip:!url},async()=>{
 const t=await setup('gdr4_');
 const prev=process.env.SPINFAMILY_PRODUCT_ANALYTICS;
 try{
  const consent=(await import('../netlify/functions/product-consent.mjs')).default;
  const events=(await import('../netlify/functions/product-events.mjs')).default;
  const h=(await import('../netlify/functions/household-plans.mjs')).default;
  const batch={sessionId:randomUUID(),events:[{eventId:randomUUID(),name:'wheel_spun',screen:'home'}]};
  // Deployment alone does not authorize collection.
  delete process.env.SPINFAMILY_PRODUCT_ANALYTICS;
  await h(req('/api/household/plans'));
  assert.deepEqual(await (await consent(req('/api/product/consent'))).json(),{enabled:false,available:false});
  const off=await consent(req('/api/product/consent',{enabled:true}));
  assert.equal(off.status,503);assert.equal((await off.json()).error,'analytics_not_activated');
  assert.equal((await events(req('/api/product/events',batch))).status,503);
  process.env.SPINFAMILY_PRODUCT_ANALYTICS='enabled';
  assert.deepEqual(await (await consent(req('/api/product/consent'))).json(),{enabled:false,available:true});
  // No household yet: explicit, not a silent "off".
  t.ctx.user={id:'gdr4_nohousehold'};
  const none=await consent(req('/api/product/consent',{enabled:true}));
  assert.equal(none.status,409);assert.equal((await none.json()).error,'household_required');
  const noneOff=await consent(req('/api/product/consent',{enabled:false}));
  assert.equal(noneOff.status,200);assert.deepEqual(await noneOff.json(),{enabled:false,available:true,revoked:true,deletedEvents:0});
  // Opt in, ingest, confirmed opt-out reports deletion.
  t.ctx.user={id:'gdr4_a'};
  assert.equal((await consent(req('/api/product/consent',{enabled:true}))).status,200);
  assert.deepEqual(await (await events(req('/api/product/events',batch))).json(),{accepted:1});
  const revoke=await (await consent(req('/api/product/consent',{enabled:false}))).json();
  assert.deepEqual(revoke,{enabled:false,available:true,revoked:true,deletedEvents:1});
 }finally{if(prev===undefined)delete process.env.SPINFAMILY_PRODUCT_ANALYTICS;else process.env.SPINFAMILY_PRODUCT_ANALYTICS=prev;await t.close();}
});
