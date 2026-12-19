'use strict';
// SF-RQ-EC-02 (Gideon, Dec 18): a displayed plan must become completable at its scheduled start
// without a reload, and on return from a suspended tab. Stale timers must never reveal a completion
// action after a reschedule or an account switch. Revealing never completes anything.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const T0=Date.parse('2026-12-18T20:00:00Z');
const A='11111111-1111-4111-8111-111111111111',A2='33333333-3333-4333-8333-333333333333';
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of (process.env.QA_WIDTHS?process.env.QA_WIDTHS.split(',').map(Number):[320,390,768,1440])){
   const fresh=async()=>{
    const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.clock.install({time:T0});
    await page.goto('http://127.0.0.1:4317/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#plusAccountStatus').textContent.includes('unavailable'));
    await page.clock.pauseAt(T0+5000);
    await page.evaluate(()=>{
     window.__qa={completed:[]};
     window.__rec=(id,startAt,extra={})=>({id,status:'accepted',acceptedAt:new Date().toISOString(),completedAt:null,revision:1,supersededBy:null,
      plan:{schemaVersion:2,mode:'guided',windowMinutes:60,startAt,activities:[{name:'Play a board game',category:'family',durationMinutes:45}]},...extra});
     window.__show=records=>window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:{timezone:'UTC',records,
      progress:{acceptedPlans:records.length,completedPlans:0,completedDays:0,currentDailyStreak:0,longestDailyStreakInSavedHistory:0}}}));
     window.spinFamilyHistory={eligible:()=>true,async complete(id){window.__qa.completed.push(id);},async remove(){},async accept(){}};
    });
    return {page,errors};
   };
   const completeButtons=page=>page.locator('button[data-history-action="complete"]');
   const at=s=>new Date(T0+5000+s*1000).toISOString();

   // 1. Transition while displayed, no reload or new history event. Focus and loaded history preserved.
   {const {page,errors}=await fresh();
    await page.evaluate(([A,s])=>window.__show([window.__rec(A,s)]),[A,at(60)]);
    const row=page.locator('.history-record').first();
    assert.equal(await completeButtons(page).count(),0,'0 before start');
    assert.match(await row.innerText(),/once it starts/);
    await row.locator('button[data-history-action="delete"]').focus();
    await page.clock.runFor(59000);
    assert.equal(await completeButtons(page).count(),0,'still 0 one second before start');
    await page.clock.runFor(2000);
    assert.equal(await completeButtons(page).count(),1,'exactly 1 after start, without reload');
    assert.doesNotMatch(await row.innerText(),/once it starts/);
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset.historyAction),'delete','focus preserved');
    assert.equal(await page.locator('.history-record').count(),1,'loaded history preserved');
    assert.deepEqual(await page.evaluate(()=>window.__qa.completed),[],'no completion write without explicit action');
    await page.clock.runFor(3600e3);
    assert.equal(await completeButtons(page).count(),1,'never duplicated');
    await completeButtons(page).click();
    await page.waitForFunction(()=>window.__qa.completed.length===1);
    assert.deepEqual(await page.evaluate(()=>window.__qa.completed),[A]);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    assert.ok(overflow<=0,'no horizontal overflow');
    assert.deepEqual(errors,[]);await page.close();}

   // 2. Background/resume: time passes while timers are frozen; returning to the tab reveals the action.
   {const {page,errors}=await fresh();
    // Model a frozen tab strictly: timer callbacks that come due while suspended are dropped
    // (independent of how the fake clock treats overdue timers on a time jump), so only the
    // resume handler can reveal the action.
    await page.evaluate(()=>{const st=window.setTimeout;window.__diag=[];
     window.setTimeout=(fn,ms,...a)=>st(()=>{window.__diag.push((window.__suspended?'dropped':'ran')+':timer@'+Date.now());if(!window.__suspended)fn(...a);},ms);
     for(const t of ['focus','pageshow','visibilitychange','spinfamily:history','spinfamily:account'])(t==='visibilitychange'?document:window).addEventListener(t,()=>window.__diag.push('ev:'+t+':'+document.visibilityState+'@'+Date.now()),true);
     new MutationObserver(m=>{if(document.querySelector('button[data-history-action="complete"]'))window.__diag.push('reveal@'+Date.now()+' stack:'+(new Error().stack||'').split('\n').slice(1,4).join('|'));}).observe(document.getElementById('historyList'),{childList:true,subtree:true});});
    await page.evaluate(([A,s])=>window.__show([window.__rec(A,s)]),[A,at(60)]);
    {const n=await completeButtons(page).count();if(n!==0)throw Error('revealed at render; now='+(await page.evaluate(()=>Date.now()))+' start='+at(60)+' diag='+JSON.stringify(await page.evaluate(()=>window.__diag)));}
    await page.evaluate(()=>{window.__suspended=true;});
    // A suspended tab receives no focus/pageshow events and runs no timers; block the events
    // (some headless builds emit window focus) so only the resume path can reveal the action.
    await page.evaluate(()=>{
     window.__block=e=>e.stopImmediatePropagation();
     for(const t of ['focus','pageshow'])window.addEventListener(t,window.__block,true);
     Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));});
    await page.clock.setSystemTime(T0+5000+3*3600e3);// no timers fire (suspended tab)
    {const n=await completeButtons(page).count();if(n!==0)throw Error('revealed while suspended; now='+(await page.evaluate(()=>Date.now()))+' diag='+JSON.stringify(await page.evaluate(()=>window.__diag)));}
    await page.evaluate(()=>{
     window.__suspended=false;
     for(const t of ['focus','pageshow'])window.removeEventListener(t,window.__block,true);
     Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'});document.dispatchEvent(new Event('visibilitychange'));});
    assert.equal(await completeButtons(page).count(),1,'revealed on resume');
    assert.deepEqual(await page.evaluate(()=>window.__qa.completed),[]);
    assert.deepEqual(errors,[]);await page.close();}

   // 3. Reschedule before the old deadline: the replaced row never gains Mark complete.
   {const {page,errors}=await fresh();
    await page.evaluate(([A,s])=>window.__show([window.__rec(A,s)]),[A,at(60)]);
    await page.clock.runFor(30000);
    await page.evaluate(([A,A2,s])=>window.__show([window.__rec(A2,s,{revision:2}),window.__rec(A,new Date(Date.now()+30000).toISOString(),{supersededBy:A2})]),[A,A2,at(7200)]);
    await page.clock.runFor(120000);
    assert.equal(await completeButtons(page).count(),0,'replaced row and the not-yet-started revision show no action');
    assert.equal(await page.locator(`.history-record:has(button[data-plan-id="${A}"]) button[data-history-action="complete"]`).count(),0);
    await page.clock.runFor(7200e3);
    assert.equal(await completeButtons(page).count(),1,'only the current revision becomes completable');
    assert.equal(await completeButtons(page).getAttribute('data-plan-id'),A2);
    assert.deepEqual(errors,[]);await page.close();}

   // 4. Account switch (and logout) before the deadline: A's stale timer reveals nothing in B's session.
   {const {page,errors}=await fresh();
    await page.evaluate(([A,s])=>window.__show([window.__rec(A,s)]),[A,at(60)]);
    await page.evaluate(()=>{
     window.dispatchEvent(new CustomEvent('spinfamily:account',{detail:{reason:'login',subject:'qa-b'}}));
     window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:null}));
    });
    await page.clock.runFor(120000);
    assert.equal(await completeButtons(page).count(),0,'no action after switch');
    assert.equal(await page.locator(`[data-plan-id="${A}"]`).count(),0,'A household state not restored');
    await page.evaluate(()=>window.__show([]));// B's empty history
    await page.clock.runFor(3600e3);
    assert.equal(await completeButtons(page).count(),0);
    assert.equal(await page.locator(`[data-plan-id="${A}"]`).count(),0);
    assert.deepEqual(await page.evaluate(()=>window.__qa.completed),[]);
    assert.deepEqual(errors,[]);await page.close();}

   // 5. Completed and replaced rows never expose completion, even after their start.
   {const {page,errors}=await fresh();
    await page.evaluate(([A,A2,s])=>window.__show([window.__rec(A2,s,{status:'completed',completedAt:new Date().toISOString()}),window.__rec(A,s,{supersededBy:A2})]),[A,A2,at(60)]);
    await page.clock.runFor(120000);
    assert.equal(await completeButtons(page).count(),0);
    assert.deepEqual(errors,[]);await page.close();}
  }
  console.log('SF-RQ-EC-02 PASS',(process.env.QA_WIDTHS||'320,390,768,1440'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
