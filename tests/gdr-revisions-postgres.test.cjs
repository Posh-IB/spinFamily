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

test('GDR-005 logical plans vs revisions: metrics, deletion, lost-response retries, legacy v1',{skip:!url},async()=>{
 const t=await setup('gdr5_');
 try{
  const h=(await import('../netlify/functions/household-plans.mjs')).default;
  const post=async b=>{const r=await h(req('/api/household/plans',b));return {status:r.status,body:await r.json()};};
  const legacy={id:randomUUID(),timezone:'UTC',anchorCategory:'family',activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30),act('Early bedtime routine','selfcare',45)]};
  assert.equal((await post({action:'accept',plan:legacy})).status,200);
  const r1=plan({revisionOf:legacy.id,startAt:new Date(Date.now()+864e5).toISOString()});
  let res=await post({action:'accept',plan:r1});assert.equal(res.status,200);
  // A committed revision whose response was lost is retried with the same body: idempotent 200.
  res=await post({action:'accept',plan:r1});assert.equal(res.status,200,'lost-response retry');
  const r2=plan({windowMinutes:60,activities:[act('Quiet reading','selfcare',30)],revisionOf:r1.id});
  res=await post({action:'accept',plan:r2});assert.equal(res.status,200);
  // Metrics count logical plans, not revisions.
  assert.equal(res.body.progress.acceptedPlans,1,'one logical plan with three revisions');
  const recs=res.body.records;
  assert.equal(new Set(recs.map(r=>r.lineageId)).size,1);
  assert.equal(recs.find(r=>r.id===r2.id).lineageId,legacy.id);
  assert.equal(recs.find(r=>r.id===r2.id).revision,3);
  // A second independent plan counts separately.
  const other=plan();res=await post({action:'accept',plan:other});assert.equal(res.body.progress.acceptedPlans,2);
  // Completing the current revision counts once.
  res=await post({action:'complete',id:r2.id});assert.equal(res.body.progress.completedPlans,1);
  // Deleting any revision deletes the whole logical plan: no dangling superseded_by references remain.
  res=await post({action:'delete',id:r1.id});assert.equal(res.status,200);
  assert.deepEqual(res.body.records.map(r=>r.id),[other.id]);
  const dangling=(await t.db.query('SELECT count(*)::int n FROM saved_plans s WHERE superseded_by IS NOT NULL AND NOT EXISTS(SELECT 1 FROM saved_plans t WHERE t.client_plan_id=s.superseded_by)')).rows[0].n;
  assert.equal(dangling,0);
  assert.equal(res.body.progress.acceptedPlans,1);assert.equal(res.body.progress.completedPlans,0);
  // Isolation: household B cannot delete or revise A's lineage.
  t.ctx.user={id:'gdr5_b'};
  assert.equal((await post({action:'delete',id:other.id})).status,404);
  assert.equal((await post({action:'accept',plan:plan({revisionOf:other.id})})).status,404);
 }finally{await t.close();}
});
