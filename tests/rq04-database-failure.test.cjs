'use strict';
// SF-FPE-RQ-001 RQ-04: a database outage during a save returns a 5xx (which the client classifies
// as UNCERTAIN and retries with the identical job) and never a false success.
const {test,mock}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
test('database unavailable during save → 503 history_unavailable, no success claimed',async()=>{
 mock.module('@netlify/identity',{namedExports:{getUser:async()=>({id:'rq04_parent'})}});
 mock.module('@netlify/database',{namedExports:{getConnectionString:()=>'postgres://nobody@127.0.0.1:1/none?connect_timeout=2'}});
 try{
  const h=(await import('../netlify/functions/household-plans.mjs')).default;
  const plan={id:randomUUID(),timezone:'UTC',mode:'guided',windowMinutes:60,startAt:new Date(Date.now()+36e5).toISOString(),activities:[{name:'Quiet reading',category:'selfcare',durationMinutes:30}]};
  const r=await h(new Request('https://qa.example/api/household/plans',{method:'POST',headers:{origin:'https://qa.example','content-type':'application/json'},body:JSON.stringify({action:'accept',plan})}));
  assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'history_unavailable'});
  assert.ok(r.status>=500,'client api() marks >=500 as uncertain and keeps the job for an identical retry');
 }finally{mock.restoreAll();}
});
