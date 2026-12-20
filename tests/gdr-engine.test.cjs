'use strict';
// SF-FPE-002 regression reproductions (GDR-002, GDR-003, GDR-006, time-of-day UX).
// Written before the fixes; see docs/evidence/SF-FPE-001/GIDEON_REVIEW_RESPONSE.md.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Fit=require('../src/family-fit.js');
const at=(d,h,m=0)=>new Date(2026,11,d,h,m,0,0);
const raw={mode:'guided',windowMinutes:120,energy:'low',setting:'home',budget:'free',ageBand:null};
const act=(name,category,duration,extra={})=>({name,category,duration,icon:'•',energy:'low',setting:'home',costCents:0,prep:'',ages:null,source:'curated',...extra});

test('GDR-002 normalization is idempotent for every constraint',()=>{
 for(const input of [raw,{mode:'guided',windowMinutes:60,budgetMaxCents:1500,energy:'medium',setting:'out',ageBand:'5-8'},{mode:'quick'},{}]){
  const once=Fit.normalize(input);
  assert.deepEqual(Fit.normalize(once),once,JSON.stringify(input));
  assert.deepEqual(Fit.normalize(Fit.normalize(once)),once);
 }
});
test('GDR-002 replacement candidates keep Free only, energy, setting, age and duration',()=>{
 const tagged=Fit.catalog([]).map(a=>({...a,ages:['5-8']}));
 const constraints={...raw,ageBand:'5-8'};
 for(let i=0;i<10;i++){
  const p=Fit.buildPlan({catalog:tagged,constraints,start:at(9,18),pickIndex:i});
  assert.equal(p.status,'ok');
  p.items.forEach((_,idx)=>{
   for(const o of Fit.replacementOptions(p,idx,{catalog:tagged,limit:40})){
    const a=o.activity;
    assert.equal(a.costCents,0,'free only kept: '+a.name);
    assert.equal(a.energy,'low',a.name);assert.equal(a.setting,'home',a.name);
    assert.ok(a.ages.includes('5-8'));
    assert.ok(Fit.applyReplacement(p,idx,a).total<=120);
   }
  });
 }
});
test('GDR-002 budget maximum survives replacement',()=>{
 const list=Fit.catalog([]).map(a=>a.name==='Visit the park'?{...a,costCents:500}:a);
 const p=Fit.buildPlan({catalog:list,constraints:{mode:'guided',windowMinutes:120,budgetMaxCents:300},start:at(9,17)});
 assert.equal(p.status,'ok');
 p.items.forEach((_,i)=>{for(const o of Fit.replacementOptions(p,i,{catalog:list,limit:40}))assert.ok(o.activity.costCents!==null&&o.activity.costCents<=300,o.activity.name);});
});
test('GDR-002 applyReplacement re-validates and refuses an ineligible activity',()=>{
 const p=Fit.buildPlan({constraints:raw,start:at(9,18)});
 const park=Fit.CURATED.find(a=>a.name==='Visit the park');
 assert.throws(()=>Fit.applyReplacement(p,0,park),/constraint/);
 const tooLong=Fit.CURATED.find(a=>a.name==='Family movie night');
 assert.throws(()=>Fit.applyReplacement(p,0,tooLong),/constraint/);
});
test('GDR-002 undo restores the exact constrained plan and Plan B keeps prior hard constraints',()=>{
 const p=Fit.buildPlan({constraints:raw,start:at(9,18)});
 const snap=JSON.stringify(p);
 const opt=Fit.replacementOptions(p,0)[0];
 if(opt)Fit.applyReplacement(p,0,opt.activity);
 assert.equal(JSON.stringify(p),snap,'replacement never mutates the original (undo source)');
 const b=Fit.planB(p,{windowMinutes:60},{now:at(9,18)});
 assert.equal(b.status,'ok');
 for(const x of b.items){assert.equal(x.costCents,0);assert.equal(x.energy,'low');assert.equal(x.setting,'home');}
 assert.deepEqual(b.constraints.budget,{mode:'max',maxCents:0});
});
test('GDR-003 wheel only offers categories that can assemble a COMPLETE plan',()=>{
 const list=[act('Long hike','outdoor',100,{setting:'out'}),act('Tidy','chore',30),act('Draw','family',30),act('Puzzle','family',60)];
 const c=Fit.normalize({mode:'guided',windowMinutes:120});
 // Outdoor has an eligible activity but nothing short enough to complete a 2-category plan with it.
 assert.deepEqual(Fit.feasibleAnchors(list,c),['chore','family']);
 for(const a of Fit.feasibleAnchors(list,c))assert.equal(Fit.buildPlan({catalog:list,constraints:c,anchor:a,start:at(9,18)}).status,'ok');
});
test('GDR-003 every offered anchor builds, for quick and guided, with exclusions',()=>{
 const exclude=['Play a board game','Read a story together','Arts and crafts','Journal or draw'];
 for(const constraints of [{mode:'quick'},raw,{mode:'guided',windowMinutes:30,setting:'out'}]){
  const anchors=Fit.feasibleAnchors(Fit.catalog([]),Fit.normalize(constraints),exclude,at(9,18));
  for(const a of anchors)assert.equal(Fit.buildPlan({constraints,anchor:a,start:at(9,18),exclude}).status,'ok',a);
 }
});
test('GDR-006 Plan B keeps the scheduled start unless the parent changes it',()=>{
 const p=Fit.buildPlan({anchor:'family',start:at(9,18)});
 const moved=Fit.reschedule(p,at(10,18,30),at(9,12));
 const b=Fit.planB(moved,{energy:'low'},{now:at(9,12)});
 assert.equal(b.status,'ok');
 assert.equal(b.items[0].start.getTime(),at(10,18,30).getTime(),'scheduled date preserved');
 // A plan that already started uses "now" for the remaining time.
 const started=Fit.planB(p,{windowMinutes:60},{now:at(9,18,40)});
 assert.equal(started.items[0].start.getTime(),at(9,18,40).getTime());
});
test('GDR-006 save payload always persists the scheduled start',()=>{
 const p=Fit.reschedule(Fit.buildPlan({anchor:'family',start:at(9,18)}),at(10,19),at(9,12));
 const body=Fit.savePayload(p,{id:'a',timezone:'UTC'});
 assert.equal(body.startAt,at(10,19).toISOString());
 const restored=Fit.fromSaved({plan:{mode:'quick',windowMinutes:120,startAt:body.startAt,activities:body.activities}},Fit.catalog([]),at(9,20),{keepSchedule:true});
 assert.equal(restored.items[0].start.getTime(),at(10,19).getTime(),'reload keeps scheduled time');
});
test('GDR-006 midnight and DST transitions keep real-minute durations through Plan B',()=>{
 const p=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:60,setting:'home'},start:at(9,23,30)});
 const b=Fit.planB(p,{energy:'low'},{now:at(9,20)});
 assert.equal(b.items[0].start.getTime(),at(9,23,30).getTime());
 const dst=new Date('2027-03-14T06:30:00Z');
 const q={items:Fit.withTimes([{name:'Quiet reading',category:'selfcare',duration:30,setting:'home',energy:'low',costCents:0}],dst),constraints:Fit.normalize({mode:'guided',windowMinutes:60})};
 const bd=Fit.planB(q,{energy:'low'},{now:new Date('2027-03-14T00:00:00Z')});
 assert.equal(bd.items[0].start.getTime(),dst.getTime());
 assert.equal((bd.items.at(-1).end-bd.items[0].start)/60000,bd.total);
});
test('UX time-of-day: late evenings avoid park and bike ride when an alternative exists',()=>{
 for(let i=0;i<10;i++){
  const p=Fit.buildPlan({anchor:'outdoor',start:at(9,21),pickIndex:i});
  assert.equal(p.status,'ok');
  for(const x of p.items)assert.ok(!['Visit the park','Family bike ride'].includes(x.name),x.name+' at night');
 }
 for(let i=0;i<10;i++){
  const p=Fit.buildPlan({anchor:'outdoor',start:at(9,10),pickIndex:i});
  assert.ok(!p.items.some(x=>x.name==='Go stargazing'),'no stargazing at 10 AM');
 }
});
