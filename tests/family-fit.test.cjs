'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Fit=require('../src/family-fit.js');
const at=(h,m=0)=>new Date(2026,11,9,h,m,0,0);
const names=plan=>plan.items.map(x=>x.name);
const sum=plan=>plan.items.reduce((s,x)=>s+x.duration,0);

test('Quick Spin needs no input and keeps the exact two-hour plan with the landed category',()=>{
 for(const anchor of Fit.CATEGORIES)for(let i=0;i<6;i++){
  const p=Fit.buildPlan({anchor,start:at(18),pickIndex:i});
  assert.equal(p.status,'ok');assert.equal(sum(p),120);assert.equal(p.freeMinutes,0);
  assert.ok(p.items.some(x=>x.category===anchor));
  assert.ok(new Set(p.items.map(x=>x.category)).size>=2);
  assert.equal(new Set(names(p)).size,p.items.length,'no duplicates');
 }
});
test('times are contiguous, start at the chosen minute and never in the past',()=>{
 const start=new Date(2026,11,9,18,7,42,500);
 const p=Fit.buildPlan({anchor:'family',start});
 assert.equal(p.items[0].start.getTime(),at(18,7).getTime());
 for(let i=1;i<p.items.length;i++)assert.equal(p.items[i].start.getTime(),p.items[i-1].end.getTime());
});
test('bedtime routine is always last when present',()=>{
 let seen=0;
 for(let i=0;i<40;i++)for(const anchor of Fit.CATEGORIES){
  const p=Fit.buildPlan({anchor,start:at(19,30),pickIndex:i});
  const idx=names(p).indexOf(Fit.BEDTIME);
  if(idx>=0){seen++;assert.equal(idx,p.items.length-1);}
 }
 assert.ok(seen>0,'evening plans sometimes include bedtime');
});
test('bedtime is avoided for afternoon starts when alternatives exist',()=>{
 for(let i=0;i<10;i++)assert.ok(!names(Fit.buildPlan({anchor:'selfcare',start:at(13),pickIndex:i})).includes(Fit.BEDTIME));
});
test('overnight boundary keeps duration and continuous times',()=>{
 const p=Fit.buildPlan({anchor:'family',start:at(23,15)});
 assert.equal(p.status,'ok');assert.equal(sum(p),120);
 assert.equal(p.items.at(-1).end.getDate(),10);
});
test('Guided exact durations: 30, 60, 90 and 120 minutes fit the window',()=>{
 for(const w of Fit.WINDOWS){
  const p=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:w},start:at(18)});
  assert.equal(p.status,'ok',String(w));assert.ok(sum(p)<=w&&sum(p)>=w-15,w+':'+sum(p));
 }
});
test('Free only excludes unknown costs rather than treating them as free',()=>{
 for(let i=0;i<10;i++){
  const p=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:120,budget:'free'},start:at(18),pickIndex:i});
  assert.equal(p.status,'ok');
  for(const x of p.items)assert.equal(x.costCents,0,x.name);
 }
 const park=Fit.CURATED.find(a=>a.name==='Visit the park');
 assert.deepEqual(Fit.eligibility(park,Fit.normalize({mode:'guided',budget:'free'})).reasons,['cost unknown']);
 assert.deepEqual(Fit.eligibility(park,Fit.normalize({mode:'guided',budgetMaxCents:2500})).reasons,['cost unknown']);
});
test('low energy and stay home are hard constraints',()=>{
 for(let i=0;i<10;i++){
  const p=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:120,energy:'low',setting:'home'},start:at(18),pickIndex:i});
  assert.equal(p.status,'ok');
  for(const x of p.items){assert.equal(x.energy,'low');assert.equal(x.setting,'home');}
 }
});
test('age constraint never treats unknown suitability as verified',()=>{
 const p=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:60,ageBand:'0-4'},start:at(18)});
 assert.equal(p.status,'no_plan');
 const tagged=Fit.catalog([]).map(a=>a.name==='Read a story together'?{...a,ages:['0-4','5-8']}:a);
 const ok=Fit.buildPlan({catalog:tagged,constraints:{mode:'guided',windowMinutes:30,ageBand:'0-4'},start:at(18)});
 assert.equal(ok.status,'ok');assert.deepEqual(names(ok),['Read a story together']);
});
test('no eligible activity returns an explanation and one reversible relaxation, never a silent change',()=>{
 // Only stargazing (20 min) is low/out/free, which under-fills a 30-minute window.
 const none=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:30,setting:'out',energy:'low',budget:'free'},start:at(18)});
 assert.equal(none.status,'no_plan');assert.match(none.reason,/No/);
 assert.ok(none.relaxation&&none.relaxation.label);
 assert.equal(none.constraints.setting,'out','original constraint preserved');
});
test('empty catalog fails safely',()=>{
 const p=Fit.buildPlan({catalog:[],constraints:{mode:'guided'},start:at(18)});
 assert.equal(p.status,'no_plan');
});
test('custom activities are included with unknown metadata and excluded under strict filters',()=>{
 const list=Fit.catalog([{name:'Puppet show',category:'family'},{name:'clean the kitchen',category:'chore'},{name:'',category:'family'},{name:'x',category:'bogus'}]);
 assert.equal(list.filter(a=>a.source==='custom').length,1,'dedupes, rejects invalid');
 const custom=list.find(a=>a.name==='Puppet show');
 assert.equal(Fit.eligibility(custom,Fit.normalize({})).ok,true);
 assert.equal(Fit.eligibility(custom,Fit.normalize({mode:'guided',setting:'home'})).ok,false);
});
test('invalid constraint inputs fall back to safe defaults',()=>{
 const c=Fit.normalize({mode:'guided',windowMinutes:'9999',energy:'turbo',setting:'moon',budgetMaxCents:-5,ageBand:'adult'});
 assert.deepEqual(c,{mode:'guided',windowMinutes:120,energy:'any',setting:'any',budget:{mode:'flexible',maxCents:null},ageBand:null,exact:false});
});
test('wheel only offers categories that can produce a plan',()=>{
 const cats=Fit.feasibleAnchors(Fit.catalog([]),Fit.normalize({mode:'guided',setting:'out'}));
 assert.deepEqual(cats,['outdoor']);
});
test('replacement keeps unaffected activities, order and totals (Quick Spin)',()=>{
 for(let i=0;i<8;i++){
  const p=Fit.buildPlan({anchor:'family',start:at(18),pickIndex:i});
  for(let idx=0;idx<p.items.length;idx++){
   const opts=Fit.replacementOptions(p,idx);
   for(const o of opts){
    assert.equal(o.timingChanged,false,'quick spin alternatives keep the exact total');
    const next=Fit.applyReplacement(p,idx,o.activity);
    assert.equal(sum(next),120);
    next.items.forEach((x,j)=>{if(j!==idx)assert.equal(x.name,p.items[j].name);});
    assert.deepEqual(next.changedTimes,[]);
    assert.equal(new Set(names(next)).size,next.items.length);
   }
  }
 }
});
test('guided replacement may change timing and reports which activities move',()=>{
 const p=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:120},start:at(18)});
 const opts=Fit.replacementOptions(p,0,{limit:40});
 const moving=opts.find(o=>o.timingChanged);
 assert.ok(moving);
 const next=Fit.applyReplacement(p,0,moving.activity);
 assert.ok(sum(next)<=120);
 if(p.items.length>1)assert.ok(next.changedTimes.length>0);
 assert.equal(p.items[0].name!==next.items[0].name,true,'original plan object untouched');
});
test('no eligible replacement returns an empty list and leaves the plan intact',()=>{
 const p=Fit.buildPlan({catalog:Fit.catalog([]).filter(a=>a.category==='selfcare'||a.name==='Play a board game'),constraints:{mode:'guided',windowMinutes:60,setting:'home'},start:at(18)});
 assert.equal(p.status,'ok');
 const before=JSON.stringify(p);
 const opts=Fit.replacementOptions(p,0,{catalog:[]});
 assert.deepEqual(opts,[]);assert.equal(JSON.stringify(p),before);
});
test('bedtime cannot be swapped into the middle of a plan',()=>{
 const p=Fit.buildPlan({anchor:'chore',start:at(18),pickIndex:1});
 for(let idx=0;idx<p.items.length-1;idx++)
  assert.ok(!Fit.replacementOptions(p,idx,{limit:40}).some(o=>o.activity.name===Fit.BEDTIME));
});
test('Plan B keeps fitting activities and respects new hard constraints',()=>{
 const p=Fit.buildPlan({anchor:'family',start:at(18),pickIndex:2});
 const b=Fit.planB(p,{windowMinutes:60,setting:'home'},{start:at(18,30)});
 assert.equal(b.status,'ok');assert.ok(sum(b)<=60);
 for(const x of b.items)assert.equal(x.setting,'home');
 assert.deepEqual([...b.kept,...b.removed].sort(),names(p).sort());
 assert.equal(sum(p),120,'original preserved until confirmed');
 const low=Fit.planB(p,{energy:'low'},{start:at(18,30)});
 for(const x of low.items)assert.equal(x.energy,'low');
});
test('reschedule recalculates times, rejects the past and explains late bedtime',()=>{
 const p=Fit.buildPlan({anchor:'selfcare',start:at(18),pickIndex:0});
 const now=at(17);
 assert.equal(Fit.reschedule(p,at(16),now).status,'invalid');
 assert.equal(Fit.reschedule(p,'nonsense',now).status,'invalid');
 const r=Fit.reschedule(p,at(19),now);
 assert.equal(r.status,'ok');assert.equal(r.items[0].start.getTime(),at(19).getTime());
 assert.equal(r.items.map(x=>x.name).join(),names(p).join());
 const late=Fit.reschedule({items:[{name:'Quiet reading',category:'selfcare',duration:30},{name:Fit.BEDTIME,category:'selfcare',duration:45}]},at(23,30),now);
 assert.ok(late.warnings.some(w=>/midnight/.test(w)));assert.ok(late.warnings.some(w=>/Bedtime/.test(w)));
});
test('reschedule across a DST change keeps durations in real minutes',()=>{
 const p={items:[{name:'Quiet reading',category:'selfcare',duration:30},{name:'Play a board game',category:'family',duration:45}]};
 const r=Fit.reschedule(p,new Date('2027-03-14T06:30:00Z'),new Date('2027-03-01T00:00:00Z'));
 assert.equal((r.items[1].end-r.items[0].start)/60000,75);
});
test('share text and calendar export contain no household data and escape user text',()=>{
 const plan={items:Fit.withTimes([{name:'Board game; with, commas\\ and \nnewline',category:'family',duration:30},{name:'Quiet reading',category:'selfcare',duration:30}],new Date('2026-12-09T23:00:00Z'))};
 const text=Fit.shareText(plan,'en-US');
 assert.ok(!/\n.*\n.*newline\n/.test(text));assert.match(text,/Times are estimates/);
 const ics=Fit.calendarFile(plan,{uidPrefix:'abcd1234-ef',now:new Date('2026-12-09T20:00:00Z')});
 assert.match(ics,/SUMMARY:Board game\\; with\\, commas\\\\ and  newline\r\n/);
 assert.match(ics,/DTSTART:20261209T230000Z/);assert.match(ics,/DTEND:20261209T233000Z/);
 assert.ok(ics.split('\r\n').every(l=>new TextEncoder().encode(l).length<=75));
 assert.throws(()=>Fit.calendarFile(plan,{uidPrefix:'bad prefix'}));
 const long={items:Fit.withTimes([{name:'é'.repeat(80),category:'family',duration:30}],new Date())};
 assert.ok(Fit.calendarFile(long,{uidPrefix:'abcd1234'}).split('\r\n').every(l=>new TextEncoder().encode(l).length<=75));
});
test('do-again and try-something-different use only the household\'s own completed records',()=>{
 const records=[{status:'accepted',plan:{activities:[{name:'Family bike ride'}]}},
  {status:'completed',plan:{windowMinutes:120,anchorCategory:'family',activities:[{name:'Play a board game',category:'family',durationMinutes:45},{name:'My custom',category:'chore',durationMinutes:20}]}}];
 assert.deepEqual(Fit.recentNames(records),['Play a board game','My custom']);
 assert.deepEqual(Fit.recentNames([]),[],'cold start');
 const again=Fit.fromSaved(records[1],Fit.catalog([]),at(18));
 assert.deepEqual(names(again),['My custom','Play a board game']);
 assert.equal(again.items[1].source,'curated');assert.equal(again.items[0].costCents,null);
 const diff=Fit.buildPlan({anchor:'family',start:at(18),exclude:Fit.recentNames(records)});
 assert.ok(!names(diff).includes('Play a board game'));
 assert.equal(Fit.fromSaved({plan:{activities:[]}}),null);
});
test('save payload carries no names of people and marks mode, window and lineage',()=>{
 const p=Fit.buildPlan({anchor:'family',start:at(18)});
 const body=Fit.savePayload(p,{id:'x',timezone:'UTC',revisionOf:'y'});
 assert.deepEqual(Object.keys(body).sort(),['activities','anchorCategory','id','mode','revisionOf','startAt','timezone','windowMinutes']);
 assert.equal(body.mode,'quick');
 for(const a of body.activities)assert.deepEqual(Object.keys(a).sort(),['category','durationMinutes','name']);
});
test('late Out & About activities carry a plain-language caution',()=>{
 const late=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:30,setting:'out'},start:at(23)});
 assert.equal(late.status,'ok');assert.ok(late.assumptions.some(a=>/early or late/.test(a)));
 const ok=Fit.buildPlan({constraints:{mode:'guided',windowMinutes:30,setting:'out'},start:at(17)});
 assert.ok(!ok.assumptions.some(a=>/early or late/.test(a)));
});
