'use strict';
// SF-FPE-003 additional assurance: a plan's known costs must never sum past the parent's maximum,
// including through replacement and Plan B, once priced activities exist.
const {test}=require('node:test'),assert=require('node:assert/strict');
const Fit=require('../src/family-fit.js');
const at=(h,m=0)=>new Date(2026,11,9,h,m,0,0);
const priced=Fit.catalog([]).map(a=>a.costCents===null?a:{...a,costCents:400});
const sumCost=items=>items.reduce((s,x)=>s+x.costCents,0);
test('budget maximum caps the SUM of known activity costs, not just each activity',()=>{
 for(const max of [0,400,800,1000])for(let i=0;i<12;i++){
  const p=Fit.buildPlan({catalog:priced,constraints:{mode:'guided',windowMinutes:120,budgetMaxCents:max},start:at(17),pickIndex:i});
  if(p.status!=='ok')continue;
  assert.ok(sumCost(p.items)<=max,'max '+max+' got '+sumCost(p.items));
 }
});
test('replacement and Plan B keep the plan total within the maximum',()=>{
 const p=Fit.buildPlan({catalog:priced,constraints:{mode:'guided',windowMinutes:60,budgetMaxCents:800},start:at(17)});
 assert.equal(p.status,'ok');
 p.items.forEach((x,i)=>{for(const o of Fit.replacementOptions(p,i,{catalog:priced,limit:40})){
  const next=Fit.applyReplacement(p,i,o.activity);assert.ok(sumCost(next.items)<=800);}});
 const over=priced.find(a=>!p.items.some(x=>x.name===a.name)&&a.duration<=p.items[0].duration&&a.costCents===400);
 if(sumCost(p.items)-p.items[0].costCents+400>800)assert.throws(()=>Fit.applyReplacement(p,0,over),/budget/);
 const b=Fit.planB(p,{energy:'medium'},{catalog:priced,now:at(17)});
 if(b.status==='ok')assert.ok(sumCost(b.items)<=800);
});
