const test=require('node:test'); const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
test('Original SpinFamily entry and 20 activities remain',()=>{
 assert.match(html,/id="spinBtn"/); assert.match(html,/id="wheel"/);
 assert.match(html,/id="activityForm"/); assert.match(html,/id="spinPage"/);
 assert.match(script,/Family movie night/); assert.match(script,/Early bedtime routine/);
});
// SF-FPE-001: planning moved from the inline script into the shared Family Fit engine
// (src/family-fit.js, inlined at build). The same behavioral guarantees are asserted there.
const Fit=require('../src/family-fit.js');
test('Spin duration, reduced motion and wheel anchor all drive a genuine plan',()=>{
 assert.match(script,/reduced\?0:2400/);
 assert.match(script,/const index=Fit\.CATEGORIES\.indexOf\(anchor\)/);
 assert.match(script,/showResults\(anchor,constraints,options\)/);
 assert.match(script,/Fit\.buildPlan\(\{catalog:Fit\.catalog\(custom\),constraints,anchor,/);
 assert.match(fs.readFileSync(require('node:path').resolve(__dirname,'../src/family-fit.js'),'utf8'),/hasAnchor\|\|item\.category===anchor/);
});
test('Current-clock two-hour feasibility, bedtime last, and variety across spins',()=>{
 for(const category of ['chore','outdoor','family','selfcare']){
   const keys=new Set();
   for(const count of [1,2,3,4,5]){
     const result=Fit.buildPlan({anchor:category,start:new Date('2026-10-11T18:10:00'),pickIndex:count-1});
     assert.equal(result.status,'ok',category);
     const plan=result.items;keys.add(result.key);
     assert.equal(plan.reduce((a,b)=>a+b.duration,0),120,category);
     assert.ok(plan.some(a=>a.category===category),category);
     const bedtime=plan.findIndex(a=>a.name==='Early bedtime routine');
     assert.ok(bedtime===-1||bedtime===plan.length-1,category);
   }
   assert.ok(keys.size>1,'variety across spins for '+category);
 }
});
test('Public client does not accidentally bundle old protected private core',()=>{
 assert.doesNotMatch(html,/\.\.\/src\/(?:planner|boundaries|state)/);
 assert.doesNotMatch(script,/rankComponents|outputBoundary|prepareApprovedRecord/);
});
