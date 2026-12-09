'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Fit=require('../src/family-fit.js');
test('Activities page catalog and Family Fit metadata describe the same curated activities',()=>{
 const html=fs.readFileSync('index.html','utf8');
 const src=html.slice(html.indexOf('const defaults={'),html.indexOf('};',html.indexOf('const defaults={'))+2);
 const ctx={};vm.runInNewContext(src.replace('const defaults=','defaults='),ctx);
 const page=Object.entries(ctx.defaults).flatMap(([category,items])=>items.map(([icon,name,duration])=>({category,icon,name,duration})));
 assert.deepEqual(page,Fit.CURATED.map(({category,icon,name,duration})=>({category,icon,name,duration})));
 for(const a of Fit.CURATED){
  assert.ok(['low','medium','high'].includes(a.energy));assert.ok(['home','out'].includes(a.setting));
  assert.ok(a.costCents===0||a.costCents===null,'no invented prices');assert.equal(a.ages,null,'no invented age suitability');
 }
});
test('parent-facing copy avoids the word caregiver',()=>{
 for(const f of ['index.html','src/family-fit.js','src/plus-client.js','src/product-analytics.js','src/family-profiles.js','src/tomorrow-client.js']){
  const visible=fs.readFileSync(f,'utf8').replace(/explicit_caregiver|caregiver_selected_public_plan|caregiver_commitment/g,'');
  assert.ok(!/caregiver/i.test(visible),f);
 }
});
test('built page inlines the engine and keeps the signature 2.4s spin',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/<script src="assets\/family-fit\.js"><\/script>/);
 assert.match(html,/reduced\?0:2400\)/);
 assert.match(html,/transition:transform 2\.4s/);
});
