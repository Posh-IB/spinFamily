'use strict';
// SF-FPE-003 GDR-009: revocation must work even when collection is globally disabled.
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL;
const req=(path,body)=>new Request('https://qa.example'+path,body===undefined?{}:{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify(body)});
test('GDR-009 activation → consent → collection → global disable → revoke → reactivation',{skip:!url},async()=>{
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema='gdr9_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});let user={id:'gdr9_a'};
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>user}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 const prev=process.env.SPINFAMILY_PRODUCT_ANALYTICS;
 const count=async who=>Number((await db.query('SELECT count(*) n FROM product_events e JOIN households h ON h.id=e.household_id WHERE h.owner_subject=$1',[who])).rows[0].n);
 try{
  for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  const consent=(await import('../netlify/functions/product-consent.mjs')).default;
  const events=(await import('../netlify/functions/product-events.mjs')).default;
  const plans=(await import('../netlify/functions/household-plans.mjs')).default;
  const batch=()=>({sessionId:randomUUID(),events:[{eventId:randomUUID(),name:'wheel_spun',screen:'home'}]});
  process.env.SPINFAMILY_PRODUCT_ANALYTICS='enabled';
  for(const who of ['gdr9_a','gdr9_b']){user={id:who};await plans(req('/api/household/plans'));
   assert.equal((await consent(req('/api/product/consent',{enabled:true}))).status,200);
   assert.equal((await events(req('/api/product/events',batch()))).status,200);}
  // Global disablement.
  delete process.env.SPINFAMILY_PRODUCT_ANALYTICS;
  user={id:'gdr9_a'};
  assert.equal((await events(req('/api/product/events',batch()))).status,503,'no collection while disabled');
  assert.equal((await consent(req('/api/product/consent',{enabled:true}))).status,503,'no opt-in while disabled');
  // An existing participant can still see their status and revoke.
  assert.deepEqual(await (await consent(req('/api/product/consent'))).json(),{enabled:true,available:false});
  const r=await consent(req('/api/product/consent',{enabled:false}));
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{enabled:false,available:false,revoked:true,deletedEvents:1});
  assert.equal(await count('gdr9_a'),0);
  assert.deepEqual(await (await consent(req('/api/product/consent'))).json(),{enabled:false,available:false});
  // A household that never opted in can also "revoke" safely while disabled.
  user={id:'gdr9_never'};
  assert.deepEqual(await (await consent(req('/api/product/consent',{enabled:false}))).json(),{enabled:false,available:false,revoked:true,deletedEvents:0});
  // Reactivation: the revoked participant stays off; the one who never revoked resumes under their prior consent.
  process.env.SPINFAMILY_PRODUCT_ANALYTICS='enabled';
  user={id:'gdr9_a'};
  assert.equal((await events(req('/api/product/events',batch()))).status,403,'revocation survives reactivation');
  user={id:'gdr9_b'};
  assert.equal((await events(req('/api/product/events',batch()))).status,200);
  assert.equal(await count('gdr9_b'),2);
 }finally{if(prev===undefined)delete process.env.SPINFAMILY_PRODUCT_ANALYTICS;else process.env.SPINFAMILY_PRODUCT_ANALYTICS=prev;
  mock.restoreAll();await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
});
