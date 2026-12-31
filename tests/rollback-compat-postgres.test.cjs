'use strict';
// SF-FPE-003 assurance: rollback compatibility. The production code at ac0ea2e (ROLLBACK_OLD_ROOT, a
// checkout of that commit) runs against a schema with every candidate migration and a mix of v1 and
// v2 rows; then the candidate reads what the old code wrote (roll forward). Skips when the old
// checkout is not provided (e.g. shallow CI clones).
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL,oldRoot=process.env.ROLLBACK_OLD_ROOT;
const req=(body)=>new Request('https://qa.example/api/household/plans',body===undefined?{}:{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify(body)});
const act=(name,category,durationMinutes)=>({name,category,durationMinutes});
test('v1/v2 records survive rollback to ac0ea2e and roll forward again',{skip:!url||!oldRoot},async()=>{
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema='rollback_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});const user={id:'rb_parent'};
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>user}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 try{
  for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  const candidate=(await import('../netlify/functions/household-plans.mjs')).default;
  const old=(await import(path.join(oldRoot,'netlify/functions/household-plans.mjs'))).default;
  const call=async(h,b)=>{const r=await h(req(b));return {status:r.status,body:await r.json()};};
  // Candidate writes: one v1, one v2 plan with two revisions (lineage + persisted constraints + startAt).
  const v1={id:randomUUID(),timezone:'UTC',anchorCategory:'family',activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30),act('Early bedtime routine','selfcare',45)]};
  const g1={id:randomUUID(),timezone:'UTC',mode:'guided',windowMinutes:60,constraints:{setting:'home',budgetMaxCents:0},startAt:new Date(Date.now()+864e5).toISOString(),activities:[act('Quiet reading','selfcare',30),act('Wipe counters','chore',10)]};
  const g2={...g1,id:randomUUID(),revisionOf:g1.id,activities:[act('Journal or draw','family',20),act('Wipe counters','chore',10)]};
  for(const p of [v1,g1,g2])assert.equal((await call(candidate,{action:'accept',plan:p})).status,200);
  // ---- ROLLBACK: old production code reads and acts on the new schema ----
  let page=await call(old);
  assert.equal(page.status,200);
  assert.deepEqual(page.body.records.map(r=>r.id).sort(),[v1.id,g1.id,g2.id].sort(),'old code lists every row');
  for(const r of page.body.records)assert.ok(Array.isArray(r.plan.activities)&&r.plan.activities.length>0,'old client can render v2 activities');
  const oldNew={id:randomUUID(),timezone:'UTC',anchorCategory:'outdoor',activities:[act('Take a family walk','outdoor',30),act('Play a board game','family',45),act('Early bedtime routine','selfcare',45)]};
  assert.equal((await call(old,{action:'accept',plan:oldNew})).status,200,'old code saves v1 into the new schema');
  assert.equal((await call(old,{action:'accept',plan:g2})).status,422,'old code rejects v2 bodies (no partial writes)');
  assert.equal((await call(old,{action:'complete',id:g2.id})).status,200,'old code can complete the current v2 revision');
  assert.equal((await call(old,{action:'delete',id:v1.id})).status,200);
  // Since RQ-06, database guards also stop legacy code completing a replaced revision (see rq06-rollback-guard-postgres).
  // ---- ROLL FORWARD: candidate reads what the old code wrote ----
  page=await call(candidate);
  const byId=Object.fromEntries(page.body.records.map(r=>[r.id,r]));
  assert.equal(byId[oldNew.id].lineageId,oldNew.id);assert.equal(byId[oldNew.id].revision,1);
  assert.equal(byId[oldNew.id].plan.schemaVersion,1);
  assert.equal(byId[g2.id].status,'completed');assert.equal(byId[g2.id].lineageId,g1.id);assert.equal(byId[g2.id].revision,2);
  assert.deepEqual(byId[g2.id].plan.constraints,{setting:'home',budgetMaxCents:0});
  assert.equal(byId[g1.id].supersededBy,g2.id);
  assert.equal(page.body.progress.acceptedPlans,2,'old v1 plan + one logical v2 plan');
  assert.equal(page.body.progress.completedPlans,1);
  // Candidate can revise a plan the old code created.
  const r2={id:randomUUID(),timezone:'UTC',mode:'quick',windowMinutes:120,revisionOf:oldNew.id,startAt:new Date(Date.now()+36e5).toISOString(),activities:oldNew.activities};
  assert.equal((await call(candidate,{action:'accept',plan:r2})).status,200);
 }finally{mock.restoreAll();await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
});
