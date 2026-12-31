'use strict';
// SF-RQ-EC-01 (Gideon review Dec 12; founder decision Dec 18 "fix"): a scheduled plan cannot be
// marked complete before its start time. Plans without startAt (kept "from now") and plans whose
// start has passed still complete. Enforced on the server, so no client can bypass it.
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL;
test('PostgreSQL: future plans cannot be completed early (SF-RQ-EC-01)',{skip:!url},async()=>{
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema='ec01_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>({id:'ec01_a'})}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 const post=body=>new Request('https://qa.example/api/household/plans',{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify(body)});
 const act=(name,category,durationMinutes)=>({name,category,durationMinutes});
 const plan=(extra={})=>({id:randomUUID(),timezone:'America/New_York',mode:'guided',windowMinutes:120,activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30)],...extra});
 try{
  for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  const handler=(await import('../netlify/functions/household-plans.mjs')).default;
  const tomorrow=plan({startAt:new Date(Date.now()+26*3600e3).toISOString()});
  assert.equal((await handler(post({action:'accept',plan:tomorrow}))).status,200);
  const early=await handler(post({action:'complete',id:tomorrow.id}));
  assert.equal(early.status,409,'tomorrow\'s plan must not complete today');
  assert.equal((await early.json()).error,'plan_not_started');
  const row=(await db.query('SELECT completed_at FROM saved_plans WHERE client_plan_id=$1',[tomorrow.id])).rows[0];
  assert.equal(row.completed_at,null,'no completion recorded');
  // Repeated attempts stay refused and record nothing.
  assert.equal((await handler(post({action:'complete',id:tomorrow.id}))).status,409);
  // A plan whose start time has passed completes normally.
  const started=plan({startAt:new Date(Date.now()-10*60e3).toISOString()});
  assert.equal((await handler(post({action:'accept',plan:started}))).status,200);
  const ok=await handler(post({action:'complete',id:started.id}));
  assert.equal(ok.status,200);
  assert.equal((await ok.json()).progress.completedPlans,1);
  // A plan without startAt (kept "from now", and every legacy v1 plan) still completes.
  const now=plan();
  assert.equal((await handler(post({action:'accept',plan:now}))).status,200);
  assert.equal((await handler(post({action:'complete',id:now.id}))).status,200);
  // Once the start time arrives, the future plan becomes completable (simulated by moving its start).
  await db.query("UPDATE saved_plans SET plan_data=jsonb_set(plan_data,'{startAt}',to_jsonb($2::text)) WHERE client_plan_id=$1",[tomorrow.id,new Date(Date.now()-60e3).toISOString()]);
  assert.equal((await handler(post({action:'complete',id:tomorrow.id}))).status,200);
 }finally{await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
});
