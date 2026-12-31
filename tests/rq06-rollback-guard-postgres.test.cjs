'use strict';
// SF-FPE-RQ-001 RQ-06: while rolled back to ac0ea2e, legacy code must not be able to complete a
// superseded revision or delete one revision of a logical plan and leave dangling lineage.
// Guards live in the database, so they protect any code version. Requires ROLLBACK_OLD_ROOT.
const {test,mock}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const url=process.env.DATABASE_TEST_URL,oldRoot=process.env.ROLLBACK_OLD_ROOT;
const req=(body)=>new Request('https://qa.example/api/household/plans',body===undefined?{}:{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify(body)});
const act=(name,category,durationMinutes)=>({name,category,durationMinutes});
test('database guards stop legacy code completing or partially deleting superseded revisions',{skip:!url||!oldRoot},async()=>{
 const {Pool}=require('pg');const admin=new Pool({connectionString:url});
 const schema='rq06_'+randomUUID().replaceAll('-','');await admin.query('CREATE SCHEMA '+schema);
 const scopedUrl=new URL(url);scopedUrl.searchParams.set('options','-c search_path='+schema);
 const db=new Pool({connectionString:scopedUrl.href});const user={id:'rq06_parent'};
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>user}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>scopedUrl.href}});
 try{
  for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  // Guards are re-runnable.
  for(const f of fs.readdirSync('netlify/database/migrations').sort().filter(f=>f>'20261212'))await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
  const candidate=(await import('../netlify/functions/household-plans.mjs')).default;
  const old=(await import(path.join(oldRoot,'netlify/functions/household-plans.mjs'))).default;
  const call=async(h,b)=>{const r=await h(req(b));return {status:r.status,body:await r.json()};};
  const base={timezone:'UTC',mode:'guided',windowMinutes:60,activities:[act('Quiet reading','selfcare',30),act('Wipe counters','chore',10)]};
  const a1={...base,id:randomUUID()},a2={...base,id:randomUUID(),revisionOf:a1.id,activities:[act('Journal or draw','family',20)]};
  const b1={...base,id:randomUUID()},b2={...base,id:randomUUID(),revisionOf:b1.id,activities:[act('Journal or draw','family',20)]},b3={...base,id:randomUUID(),revisionOf:b2.id};
  for(const p of [a1,a2,b1,b2,b3])assert.equal((await call(candidate,{action:'accept',plan:p})).status,200);
  // ---- rolled back ----
  const done=await call(old,{action:'complete',id:a1.id});
  assert.notEqual(done.status,200,'legacy complete of a superseded revision is refused');
  assert.equal((await db.query('SELECT completed_at FROM saved_plans WHERE client_plan_id=$1',[a1.id])).rows[0].completed_at,null);
  assert.equal((await call(old,{action:'complete',id:a2.id})).status,200,'legacy can still complete the current revision');
  // Legacy delete of the middle revision removes the whole logical plan: nothing dangles.
  assert.equal((await call(old,{action:'delete',id:b2.id})).status,200);
  const left=(await db.query('SELECT client_plan_id FROM saved_plans WHERE client_plan_id = ANY($1::uuid[])',[[b1.id,b2.id,b3.id]])).rows;
  assert.deepEqual(left,[],'every revision of the deleted plan is gone');
  const dangling=(await db.query('SELECT count(*)::int n FROM saved_plans s WHERE superseded_by IS NOT NULL AND NOT EXISTS(SELECT 1 FROM saved_plans t WHERE t.client_plan_id=s.superseded_by)')).rows[0].n;
  assert.equal(dangling,0);
  // Other households' and other plans' records untouched; legacy v1 flows unaffected.
  const v1={id:randomUUID(),timezone:'UTC',anchorCategory:'family',activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30),act('Early bedtime routine','selfcare',45)]};
  assert.equal((await call(old,{action:'accept',plan:v1})).status,200);
  assert.equal((await call(old,{action:'complete',id:v1.id})).status,200);
  assert.equal((await call(old,{action:'delete',id:v1.id})).status,200);
  // ---- roll forward ----
  const page=await call(candidate);
  assert.deepEqual(page.body.records.map(r=>r.id).sort(),[a1.id,a2.id].sort());
  assert.equal(page.body.progress.acceptedPlans,1);assert.equal(page.body.progress.completedPlans,1);
  // Candidate behaviour unchanged with guards in place: its own lineage delete still works.
  assert.equal((await call(candidate,{action:'delete',id:a1.id})).status,200);
  assert.equal((await call(candidate)).body.records.length,0);
 }finally{mock.restoreAll();await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();}
});
