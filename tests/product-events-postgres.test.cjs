'use strict';
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL;
test('PostgreSQL product events: off by default, consent, idempotency, isolation, opt-out purge, rate limit, retention, deletion',{skip:!url},async()=>{
 process.env.SPINFAMILY_PRODUCT_ANALYTICS='enabled'; // explicit activation (GDR-004)
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema='events_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});let user={id:'ev_a'};
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>user}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 const req=(path,body,origin='https://qa.example')=>new Request('https://qa.example'+path,body===undefined?{}:{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 try{
  for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  const events=(await import('../netlify/functions/product-events.mjs')).default;
  const consent=(await import('../netlify/functions/product-consent.mjs')).default;
  const retention=(await import('../netlify/functions/product-events-retention.mjs')).default;
  const plans=(await import('../netlify/functions/household-plans.mjs')).default;
  // Guests are never recorded.
  user=null;assert.equal((await events(req('/api/product/events',{sessionId:randomUUID(),events:[{eventId:randomUUID(),name:'wheel_spun',screen:'home'}]}))).status,401);
  user={id:'ev_a'};await plans(req('/api/household/plans'));
  user={id:'ev_b'};await plans(req('/api/household/plans'));
  user={id:'ev_a'};
  const batch=()=>({sessionId:randomUUID(),events:[{eventId:randomUUID(),name:'wheel_spun',screen:'home',flow:'guided'},{eventId:randomUUID(),name:'plan_share_requested',screen:'home',shareKind:'copy'}]});
  assert.deepEqual(await (await consent(req('/api/product/consent'))).json(),{enabled:false,available:true},'off by default');
  const off=await events(req('/api/product/events',batch()));assert.equal(off.status,403);assert.equal((await off.json()).error,'analytics_opt_in_required');
  assert.equal((await events(req('/api/product/events',batch(),'https://evil.example'))).status,403,'cross-origin');
  assert.equal((await consent(req('/api/product/consent',{enabled:true}))).status,200);
  const b=batch();
  assert.deepEqual(await (await events(req('/api/product/events',b))).json(),{accepted:2});
  assert.deepEqual(await (await events(req('/api/product/events',b))).json(),{accepted:0},'idempotent replay');
  assert.equal((await events(req('/api/product/events',{...b,events:[{...b.events[0],email:'a@b.c'}]}))).status,422);
  const row=(await db.query("SELECT e.flow,e.share_kind,e.event_schema_version FROM product_events e JOIN households h ON h.id=e.household_id WHERE h.owner_subject='ev_a' AND e.event_name='plan_share_requested'")).rows[0];
  assert.deepEqual(row,{flow:null,share_kind:'copy',event_schema_version:2});
  // Household B has not consented and cannot write into A's stream.
  user={id:'ev_b'};assert.equal((await events(req('/api/product/events',batch()))).status,403);user={id:'ev_a'};
  // Rate limit per household per day.
  await db.query("INSERT INTO product_events(household_id,session_id,event_id,event_name,screen) SELECT h.id,gen_random_uuid(),gen_random_uuid(),'screen_viewed','home' FROM households h, generate_series(1,748) WHERE h.owner_subject='ev_a'");
  assert.equal((await events(req('/api/product/events',batch()))).status,429);
  // Retention removes raw events older than 30 days only.
  await db.query("UPDATE product_events SET received_at=now()-interval '31 days' WHERE id IN (SELECT id FROM product_events ORDER BY id LIMIT 10)");
  const before=Number((await db.query('SELECT count(*) n FROM product_events')).rows[0].n);
  assert.equal((await retention()).status,204);
  assert.equal(Number((await db.query('SELECT count(*) n FROM product_events')).rows[0].n),before-10);
  // Opt-out deletes everything collected for the household.
  const revoked=await (await consent(req('/api/product/consent',{enabled:false}))).json();
  assert.equal(revoked.revoked,true);assert.ok(revoked.deletedEvents>0);
  assert.equal(Number((await db.query("SELECT count(*) n FROM product_events e JOIN households h ON h.id=e.household_id WHERE h.owner_subject='ev_a'")).rows[0].n),0);
  // Account deletion cascades events.
  await consent(req('/api/product/consent',{enabled:true}));await events(req('/api/product/events',batch()));
  await db.query("DELETE FROM account_profiles WHERE identity_subject='ev_a'");
  assert.equal(Number((await db.query('SELECT count(*) n FROM product_events')).rows[0].n),0);
 }finally{mock.restoreAll();await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
});
