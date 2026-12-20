'use strict';
// SF-RQ-GD-01 (Gideon, Dec 20): after a guest moves a kept plan to another day, every status region
// must name the same day as the plan card. Covers a future move, Plan B on that day, and a return to
// today. Guest only: nothing is saved or sent.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const NOW=Date.parse('2026-12-20T20:00:00Z');// Sun Dec 20, 3:00 PM ET
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of (process.env.QA_WIDTHS?process.env.QA_WIDTHS.split(',').map(Number):[320,390,768,1440])){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',timezoneId:'America/New_York',locale:'en-US'});
   const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.clock.install({time:NOW});
   await page.goto('http://127.0.0.1:4317/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.SpinFamilyFit&&document.querySelector('#plusAccountStatus').textContent.length>0);
   const regions=async()=>({title:await page.locator('#tonightTitle').innerText(),
    accepted:await page.locator('#acceptedStatus').innerText(),tonight:await page.locator('#tonightStatus').innerText()});
   const consistent=(r,label)=>{
    if(r.title==='Tonight’s plan'){
     assert.match(r.accepted,/Plan kept for tonight\./,label+': guest notice says tonight');
    }else{
     const day=r.title.replace(/^Your plan for /,'');
     assert.ok(r.accepted.includes('Plan kept for '+day+'.'),label+': guest notice names '+day+' — got: '+r.accepted);
     assert.doesNotMatch(r.accepted,/tonight/i,label+': no "tonight" for a future plan');
    }
    assert.match(r.accepted,/Guest selections are not saved/);
   };
   const move=async local=>{
    await page.locator('#rescheduleOpen').click();
    await page.fill('#rescheduleAt',local);await page.locator('#reschedulePreview').click();
    await page.locator('#rescheduleResult button.primary').click();
   };
   await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();
   await page.locator('#acceptBtn').click();
   let r=await regions();assert.equal(r.title,'Tonight’s plan');consistent(r,'initial keep');
   // Future move: Tue Dec 22, 6 PM ET (Gideon's reproduction).
   await move('2026-12-22T18:00');
   r=await regions();
   assert.equal(r.title,'Your plan for Tuesday, Dec 22');
   consistent(r,'after future move');
   assert.match(r.tonight,/^Plan moved to Tue/);
   // Plan B on the moved plan: card, Plan B message and guest notice agree.
   await page.locator('#planBOpen').click();await page.locator('#bHome').check();await page.locator('#planBPreview').click();
   assert.ok(await page.locator("#planBResult button.primary").count(),"Plan B is offered for the moved plan");{
    await page.locator('#planBResult button.primary').click();
    r=await regions();consistent(r,'after Plan B');
    const label=r.title==='Tonight’s plan'?'tonight’s plan':'your plan for '+r.title.replace(/^Your plan for /,'');
    assert.ok(r.tonight.startsWith('Plan B is now '+label+'.'),'Plan B message matches the card — got: '+r.tonight);
   }
   // Return to today.
   await move('2026-12-20T19:00');
   r=await regions();assert.equal(r.title,'Tonight’s plan');consistent(r,'after return to today');
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
   assert.ok(overflow<=0,'no horizontal overflow');
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log('SF-RQ-GD-01 PASS',(process.env.QA_WIDTHS||'320,390,768,1440'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
