'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateAcceptance,validateV2,serializeRecord}=require('../lib/plan-history.cjs');
const id='3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f',prev='9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
const act=(name,category,durationMinutes)=>({name,category,durationMinutes});
const guided={id,timezone:'America/New_York',mode:'guided',windowMinutes:60,activities:[act('Quiet reading','selfcare',30),act('Wipe counters','chore',10)]};
test('legacy v1 requests keep the exact original contract',()=>{
 const v1={id,timezone:'UTC',anchorCategory:'family',activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30),act('Early bedtime routine','selfcare',45)]};
 const r=validateAcceptance(v1);assert.equal(r.ok,true);assert.equal(r.plan.schemaVersion,1);assert.equal(r.revisionOf,null);
 assert.equal(validateAcceptance({...v1,activities:v1.activities.slice(0,2)}).ok,false,'v1 still requires 120 minutes');
 assert.equal(validateAcceptance({...v1,windowMinutes:60}).ok,false,'v2 fields need mode');
});
test('v2 guided plans may be shorter than the window but never longer',()=>{
 const r=validateAcceptance(guided);
 assert.equal(r.ok,true);assert.deepEqual(r.plan,{schemaVersion:2,source:'parent_selected_public_plan',mode:'guided',windowMinutes:60,activities:guided.activities});
 assert.equal(validateAcceptance({...guided,activities:[...guided.activities,act('Family walk','outdoor',30)]}).ok,false);
 assert.equal(validateAcceptance({...guided,windowMinutes:45}).ok,false,'only offered windows');
});
test('v2 quick plans must still total exactly 120 minutes',()=>{
 assert.equal(validateAcceptance({...guided,mode:'quick',windowMinutes:120}).ok,false);
 assert.equal(validateAcceptance({...guided,mode:'quick',windowMinutes:60}).ok,false);
 assert.equal(validateAcceptance({...guided,mode:'quick',windowMinutes:120,activities:[act('Play a board game','family',45),act('Quiet reading','selfcare',30),act('Early bedtime routine','selfcare',45)]}).ok,true);
});
test('v2 rejects duplicates, unknown fields, bad anchors, self-revision and blocked names',()=>{
 for(const bad of [
  {...guided,activities:[act('Quiet reading','selfcare',20),act('quiet reading','selfcare',20)]},
  {...guided,householdId:'x'},
  {...guided,activities:[{...guided.activities[0],memberName:'Emma'}]},
  {...guided,anchorCategory:'outdoor'},
  {...guided,revisionOf:id},
  {...guided,revisionOf:'not-a-uuid'},
  {...guided,mode:'auto'},
  {...guided,activities:[]},
  {...guided,timezone:'Mars/Base'}
 ])assert.equal(validateAcceptance(bad).ok,false,JSON.stringify(bad).slice(0,80));
 assert.equal(validateAcceptance({...guided,activities:[act('porn night','family',20)]}).error,'blocked_activity');
});
test('v2 startAt must be a near-future instant and lineage is recorded',()=>{
 const now=new Date('2026-12-09T12:00:00Z');
 assert.equal(validateV2({...guided,startAt:'2026-12-10T23:00:00Z'},now).plan.startAt,'2026-12-10T23:00:00.000Z');
 assert.equal(validateV2({...guided,startAt:'2026-12-01T00:00:00Z'},now).ok,false);
 assert.equal(validateV2({...guided,startAt:'2028-12-01T00:00:00Z'},now).ok,false);
 assert.equal(validateV2({...guided,startAt:'tomorrow'},now).ok,false);
 const r=validateV2({...guided,revisionOf:prev.toUpperCase()},now);
 assert.equal(r.revisionOf,prev);assert.equal(r.plan.revisionOf,prev);
});
test('serialized records expose supersededBy without internal row ids',()=>{
 const s=serializeRecord({id:77,client_plan_id:id,created_at:'2026-12-09T00:00:00Z',completed_at:null,superseded_by:prev,plan_data:{schemaVersion:2}});
 assert.equal(s.supersededBy,prev);assert.equal(s.id,id);assert.ok(!Object.values(s).includes(77));
});
test('GDR-002 v2 persists guided hard constraints as bounded enumerations only',()=>{
 const ok=validateAcceptance({...guided,constraints:{energy:'low',setting:'home',budgetMaxCents:0}});
 assert.equal(ok.ok,true);assert.deepEqual(ok.plan.constraints,{energy:'low',setting:'home',budgetMaxCents:0});
 for(const c of [{},{energy:'turbo'},{setting:'moon'},{budgetMaxCents:-1},{budgetMaxCents:1.5},{ageBand:'0-4'},{energy:'low',note:'x'}])
  assert.equal(validateAcceptance({...guided,constraints:c}).ok,false,JSON.stringify(c));
 assert.equal(validateAcceptance({...guided,mode:'quick',windowMinutes:120,activities:[{name:'Play a board game',category:'family',durationMinutes:45},{name:'Quiet reading',category:'selfcare',durationMinutes:30},{name:'Early bedtime routine',category:'selfcare',durationMinutes:45}],constraints:{energy:'low'}}).ok,false,'quick plans carry no constraints');
});
