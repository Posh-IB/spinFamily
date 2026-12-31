'use strict';
// SF-RQ-EC-01: a plan scheduled for later shows no "Mark complete" until it starts; started plans do.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of (process.env.QA_WIDTHS?process.env.QA_WIDTHS.split(',').map(Number):[320,390,768,1440])){
   const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:4317/',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>document.querySelector('#plusAccountStatus').textContent.includes('unavailable'));
   await page.evaluate(()=>{
    window.__qa={completed:0};
    const act=n=>({name:n,category:'family',durationMinutes:45});
    const rec=(id,startAt)=>({id,status:'accepted',acceptedAt:new Date().toISOString(),completedAt:null,revision:1,supersededBy:null,
     plan:{schemaVersion:2,mode:'guided',windowMinutes:60,startAt,activities:[act('Play a board game')]}});
    const state={timezone:'UTC',records:[
     rec('11111111-1111-4111-8111-111111111111',new Date(Date.now()+26*3600e3).toISOString()),
     rec('22222222-2222-4222-8222-222222222222',new Date(Date.now()-30*60e3).toISOString())],
     progress:{acceptedPlans:2,completedPlans:0,completedDays:0,currentDailyStreak:0,longestDailyStreakInSavedHistory:0}};
    window.spinFamilyHistory={eligible:()=>true,async complete(id){window.__qa.completed++;window.__qa.id=id;return state;},async remove(){return state;},async accept(){return state;}};
    window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:structuredClone(state)}));
   });
   const future=page.locator('.history-record').nth(0),started=page.locator('.history-record').nth(1);
   await future.waitFor();
   assert.equal(await future.locator('button[data-history-action="complete"]').count(),0,'future plan offers no Mark complete');
   assert.match(await future.innerText(),/You can mark this plan complete once it starts\./);
   assert.equal(await started.locator('button[data-history-action="complete"]').count(),1,'started plan can be completed');
   await started.locator('button[data-history-action="complete"]').click();
   await page.waitForFunction(()=>window.__qa.completed===1);
   assert.equal(await page.evaluate(()=>window.__qa.id),'22222222-2222-4222-8222-222222222222');
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
   assert.ok(overflow<=0,'no horizontal overflow');
   assert.deepEqual(errors,[]);
   await page.close();
  }
  console.log('SF-RQ-EC-01 PASS',(process.env.QA_WIDTHS||'320,390,768,1440'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
