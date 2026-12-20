'use strict';
// SF-FPE-001 journeys against the built page (dist served on 127.0.0.1:4317).
// Synthetic guest and mocked-household states only; no Identity, database or billing calls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
fs.mkdirSync('qa-screenshots',{recursive:true});
const BASE='http://127.0.0.1:4317/';
async function fresh(browser,width,opts={}){
 const page=await browser.newPage({viewport:{width,height:820},reducedMotion:opts.motion?'no-preference':'reduce',acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.__errors=errors;
 page.__product=[];page.on('request',r=>{if(r.url().includes('/api/product/'))page.__product.push(r.url());});
 await page.goto(BASE,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.SpinFamilyFit&&document.querySelector('#plusAccountStatus').textContent.length>0);
 return page;
}
const planNames=page=>page.$$eval('#planCards .plan-name',n=>n.map(x=>x.textContent));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const report=[];
 try{
  for(const width of [320,390,768,1440]){
   const page=await fresh(browser,width);
   // FPE-001: one deliberate action from a ready Home view; no account prompt first.
   assert.equal(await page.locator('#spinBtn').isVisible(),true);
   assert.equal(await page.locator('#plusAccountPanel').isVisible(),false,'no account barrier before first spin');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow on Home');
   await page.locator('#spinBtn').click();
   await page.locator('#results.open').waitFor();
   assert.match(await page.locator('#resultSubtitle').innerText(),/2-hour plan/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow on plan');
   const before=await planNames(page);
   // FPE-010: change one activity; all others keep their place.
   let swapped=false;
   for(let i=0;i<before.length&&!swapped;i++){
    await page.locator('[data-replace-index="'+i+'"]').click();
    const option=page.locator('[data-replace-with]').first();
    if(await option.count()){
     await option.click();
     if(await page.locator('#planCards .notice').count())await page.locator('[data-replace-with][data-confirmed]').click();
     const after=await planNames(page);
     after.forEach((n,j)=>{if(j!==i)assert.equal(n,before[j]);});
     assert.notEqual(after[i],before[i]);swapped=true;
     assert.match(await page.locator('#replaceStatus').innerText(),/Everything else stayed the same/);
     const mins=await page.$$eval('#planCards .plan-meta',n=>n.map(x=>Number(/(\d+) min/.exec(x.textContent)[1])).reduce((a,b)=>a+b,0));
     assert.equal(mins,120,'quick spin swap keeps two hours');
     await page.locator('#undoReplace').click();
     assert.deepEqual(await planNames(page),before,'undo restores the plan');
    }else await page.locator('[data-replace-index="'+i+'"]').click();
   }
   assert.ok(swapped,'at least one swap available');
   // Keyboard: Escape closes the plan and returns focus to the wheel button.
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#results').evaluate(e=>e.classList.contains('open')),false);
   assert.equal(await page.evaluate(()=>document.activeElement.id),'spinBtn');
   // FPE-007/008: Guided plan, hard constraints honored, no questionnaire required.
   await page.locator('#guidedPanel summary').click();
   await page.selectOption('#gTime','60');await page.selectOption('#gSetting','home');await page.selectOption('#gBudget','free');
   assert.match(await page.locator('#guidedSummary').innerText(),/1 hour · stay home · free only/);
   await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();
   assert.match(await page.locator('#resultSubtitle').innerText(),/60-minute plan/);
   const metas=await page.$$eval('#planCards .plan-card',n=>n.map(x=>x.querySelector('.plan-meta').textContent+' | '+x.querySelector('.plan-where').textContent));
   for(const m of metas){assert.match(m,/free/);assert.match(m,/Where: at home/);assert.match(m,/Category: /);}
   assert.match(await page.locator('#whyText').innerText(),/fits 60 minutes, stays at home, uses only free activities/);
   await page.screenshot({path:'qa-screenshots/fpe-guided-plan-'+width+'.png'});
   // FPE-009/012: keep, then Tonight panel with copy + calendar (guest: nothing saved, nothing sent).
   await page.locator('#acceptBtn').click();
   assert.equal(await page.locator('#tonightPanel').isVisible(),true);
   assert.match(await page.locator('#acceptedStatus').innerText(),/not saved/);
   await page.evaluate(()=>{window.__copied=null;Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t;}},configurable:true});});
   await page.locator('#copyPlan').click();
   const copied=await page.evaluate(()=>window.__copied);
   assert.match(copied,/^SpinFamily plan · /);assert.ok(!/Mom|Dad|Emma|Lucas|@|http/.test(copied),'no household data in share text');
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#icsPlan').click()]);
   const ics=fs.readFileSync(await download.path(),'utf8');
   assert.match(ics,/^BEGIN:VCALENDAR\r\n/);assert.ok(!/Mom|Emma|ATTENDEE|ORGANIZER/.test(ics));
   // FPE-013: Plan B previews, keeps the original until confirmed.
   const tonightBefore=await page.locator('#tonightList').innerText();
   await page.locator('#planBOpen').click();await page.selectOption('#bTime','30');await page.locator('#bLow').check();
   await page.locator('#planBPreview').click();
   assert.match(await page.locator('#planBResult').innerText(),/Kept:|No /);
   assert.equal(await page.locator('#tonightList').innerText(),tonightBefore,'original kept until confirm');
   if(await page.locator('#planBResult button.primary').count()){
    await page.locator('#planBResult button.primary').click();
    assert.notEqual(await page.locator('#tonightList').innerText(),tonightBefore);
    assert.match(await page.locator('#tonightStatus').innerText(),/Plan B is now/);
   }
   // FPE-014: reschedule rejects the past and previews before confirm.
   await page.locator('#rescheduleOpen').click();
   await page.fill('#rescheduleAt','2020-01-01T18:00');await page.locator('#reschedulePreview').click();
   assert.match(await page.locator('#rescheduleResult').innerText(),/not passed/);
   const later=await page.evaluate(()=>{const d=new Date(Date.now()+26*3600e3);d.setHours(18,0,0,0);return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);});
   await page.fill('#rescheduleAt',later);await page.locator('#reschedulePreview').click();
   await page.locator('#rescheduleResult button.primary').click();
   assert.match(await page.locator('#tonightMeta').innerText(),/6:00/);
   await page.screenshot({path:'qa-screenshots/fpe-tonight-'+width+'.png',fullPage:true});
   // No-plan path: explanation plus one parent-initiated relaxation, never silent.
   await page.selectOption('#gTime','30');await page.selectOption('#gSetting','out');await page.selectOption('#gEnergy','low');
   await page.locator('#spinBtn').click();
   await page.locator('#acceptedStatus.show').waitFor();
   assert.match(await page.locator('#acceptedStatus').innerText(),/One option/);
   assert.equal(await page.locator('#gSetting').inputValue(),'out','constraint unchanged until the parent chooses');
   await page.locator('#acceptedStatus button').click();
   await page.locator('#results.open').waitFor();
   await page.keyboard.press('Escape');
   // Reset returns to Quick Spin.
   await page.locator('#gReset').click();
   assert.equal(await page.locator('#guidedSummary').innerText(),'Quick Spin · 2 hours');
   assert.deepEqual(page.__errors,[]);
   assert.deepEqual(page.__product,[],'guests never send measurement events');
   report.push({width,swap:'pass',guided:'pass',share:'pass',planB:'pass',reschedule:'pass',noPlan:'pass'});
   await page.close();
  }
  // Signed-in (mocked) household: revisions carry lineage; stale revision is explained; do-again uses own history.
  for(const width of [320,390,768,1440]){
   const page=await fresh(browser,width);
   await page.evaluate(()=>{
    window.__calls=[];
    const state={timezone:'UTC',records:[{id:'0f8b1a2c-3d4e-4f50-8a6b-7c8d9e0f1a2b',status:'completed',acceptedAt:new Date().toISOString(),completedAt:new Date().toISOString(),supersededBy:null,
     plan:{schemaVersion:1,anchorCategory:'family',activities:[{name:'Play a board game',category:'family',durationMinutes:45},{name:'Quiet reading',category:'selfcare',durationMinutes:30},{name:'Early bedtime routine',category:'selfcare',durationMinutes:45}]}}],
     progress:{acceptedPlans:1,completedPlans:1,completedDays:1,currentDailyStreak:1,longestDailyStreakInSavedHistory:1}};
    const send=()=>window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:structuredClone(state)}));
    window.__stale=false;
    window.spinFamilyHistory={eligible:()=>true,
     async accept(p){window.__calls.push(p);if(window.__stale&&p.revisionOf)throw new Error('stale_revision');
      state.records.forEach(r=>{if(r.id===p.revisionOf)r.supersededBy=p.id;});
      state.records.unshift({id:p.id,status:'accepted',acceptedAt:new Date().toISOString(),completedAt:null,supersededBy:null,plan:{activities:p.activities,windowMinutes:p.windowMinutes}});send();return state;},
     async complete(){},async remove(){}};
    send();
   });
   assert.equal(await page.locator('#tryDifferent').isVisible(),true);
   await page.locator('button[data-history-action="again"]').click();
   await page.locator('#results.open').waitFor();
   assert.equal(await page.locator('#resultTitle').innerText(),'Do it again');
   assert.deepEqual(await planNames(page),['Play a board game','Quiet reading','Early bedtime routine']);
   await page.locator('#acceptBtn').click();
   await page.waitForFunction(()=>window.__calls.length===1);
   const first=await page.evaluate(()=>window.__calls[0]);
   assert.deepEqual(Object.keys(first).sort(),['activities','anchorCategory','id','mode','startAt','timezone','windowMinutes']);
   assert.equal(await page.locator('.history-record').first().locator('button[data-history-action="complete"]').count(),1);
   // Reschedule a saved plan → revision with lineage and startAt.
   await page.locator('#rescheduleOpen').click();
   const later=await page.evaluate(()=>{const d=new Date(Date.now()+26*3600e3);d.setHours(18,30,0,0);return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);});
   await page.fill('#rescheduleAt',later);await page.locator('#reschedulePreview').click();await page.locator('#rescheduleResult button.primary').click();
   await page.waitForFunction(()=>window.__calls.length===2);
   const rev=await page.evaluate(()=>window.__calls[1]);
   assert.equal(rev.revisionOf,first.id);assert.ok(rev.startAt);
   assert.match(await page.locator('.history-record').nth(1).innerText(),/Replaced by a newer plan/);
   assert.equal(await page.locator('.history-record').nth(1).locator('button[data-history-action="complete"]').count(),0,'replaced plans cannot be completed');
   // Stale revision: explained, nothing overwritten.
   await page.evaluate(()=>{window.__stale=true;});
   const before=await page.locator('#tonightList').innerText();
   await page.locator('#planBOpen').click();await page.locator('#bHome').check();await page.locator('#planBPreview').click();
   await page.locator('#planBResult button.primary').click();
   await page.waitForFunction(()=>/already changed/.test(document.querySelector('#tonightStatus').textContent));
   assert.equal(await page.locator('#tonightList').innerText(),before);
   // Try something different excludes recent completed activities.
   await page.locator('[data-page="spinPage"]').click();
   await page.locator('#tryDifferent').click();await page.locator('#results.open').waitFor();
   const diff=await planNames(page);
   assert.ok(!diff.includes('Play a board game')&&!diff.includes('Quiet reading'));
   assert.match(await page.locator('#whyText').innerText(),/leaves out your recently completed activities/);
   assert.deepEqual(page.__errors,[]);
   await page.screenshot({path:'qa-screenshots/fpe-signed-in-'+width+'.png',fullPage:true});
   report.push({width,state:'mock household',doAgain:'pass',revision:'pass',stale:'pass',tryDifferent:'pass'});
   await page.close();
  }
  // The signature spin keeps its 2.4s duration with motion allowed.
  const page=await fresh(browser,390,{motion:true});
  const t0=Date.now();await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();
  const ms=Date.now()-t0;assert.ok(ms>=2300,'spin not shortened: '+ms);
  report.push({spinMs:ms});await page.close();
  console.log('FRICTION-FIRST BROWSER PASS',JSON.stringify(report));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
