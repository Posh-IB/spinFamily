'use strict';
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL;
test('PostgreSQL plan revisions: Plan B lineage, stale writes, completed plans, isolation and deletion',{skip:!url},async()=>{
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema='revisions_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});let user={id:'rev_a'};
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>user}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 const post=body=>new Request('https://qa.example/api/household/plans',{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify(body)});
 const get=()=>new Request('https://qa.example/api/household/plans');
 const act=(name,category,durationMinutes)=>({name,category,durationMinutes});
 const plan=(extra={})=>({id:randomUUID(),timezone:'America/New_York',mode:'guided',windowMinutes:120,activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30)],...extra});
 try{
  for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  // Migrations are re-runnable (additive, IF NOT EXISTS).
  await db.query(fs.readFileSync('netlify/database/migrations/20261209090000_plan_revisions.sql','utf8'));
  const handler=(await import('../netlify/functions/household-plans.mjs')).default;
  // Legacy v1 rows remain readable alongside v2.
  const legacy={id:randomUUID(),timezone:'America/New_York',anchorCategory:'family',activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30),act('Early bedtime routine','selfcare',45)]};
  assert.equal((await handler(post({action:'accept',plan:legacy}))).status,200);
  const original=plan();
  assert.equal((await handler(post({action:'accept',plan:original}))).status,200);
  // Two concurrent Plan B confirmations for the same original: exactly one wins.
  const b1=plan({windowMinutes:60,activities:[act('Quiet reading','selfcare',30),act('Wipe counters','chore',10)],revisionOf:original.id});
  const b2=plan({windowMinutes:60,activities:[act('Journal or draw','family',20)],revisionOf:original.id});
  const results=await Promise.all([handler(post({action:'accept',plan:b1})),handler(post({action:'accept',plan:b2}))]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const loser=await results.find(r=>r.status===409).json();assert.equal(loser.error,'stale_revision');
  const winner=results[0].status===200?b1:b2;
  // Retrying the winning request is idempotent.
  assert.equal((await handler(post({action:'accept',plan:winner}))).status,200);
  const page=await (await handler(get())).json();
  const orig=page.records.find(r=>r.id===original.id);
  assert.equal(orig.supersededBy,winner.id);assert.equal(orig.status,'accepted');
  assert.equal(page.records.find(r=>r.id===winner.id).plan.revisionOf,original.id);
  assert.equal(page.progress.acceptedPlans,2,'GDR-005: legacy plan + one logical plan with a revision');
  // A superseded plan cannot be completed; the current one can.
  const sup=await handler(post({action:'complete',id:original.id}));assert.equal(sup.status,409);assert.equal((await sup.json()).error,'plan_superseded');
  assert.equal((await handler(post({action:'complete',id:winner.id}))).status,200);
  // A completed plan cannot be revised.
  const late=await handler(post({action:'accept',plan:plan({revisionOf:winner.id})}));assert.equal(late.status,409);assert.equal((await late.json()).error,'plan_already_completed');
  // Another household cannot revise or complete household A's plans by guessing IDs.
  user={id:'rev_b'};
  const cross=await handler(post({action:'accept',plan:plan({revisionOf:legacy.id})}));assert.equal(cross.status,404);
  assert.equal((await handler(post({action:'complete',id:legacy.id}))).status,404);
  assert.equal((await (await handler(get())).json()).records.length,0,'B sees none of A\'s plans');
  user={id:'rev_a'};
  assert.equal((await db.query('SELECT superseded_by FROM saved_plans WHERE client_plan_id=$1',[legacy.id])).rows[0].superseded_by,null);
  // Unknown revision target.
  assert.equal((await handler(post({action:'accept',plan:plan({revisionOf:randomUUID()})}))).status,404);
  // Deleting the account cascades every revision.
  await db.query("DELETE FROM account_profiles WHERE identity_subject='rev_a'");
  assert.equal((await db.query("SELECT count(*)::int n FROM saved_plans s JOIN households h ON h.id=s.household_id WHERE h.owner_subject='rev_a'")).rows[0].n,0);
 }finally{mock.restoreAll();await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
});
