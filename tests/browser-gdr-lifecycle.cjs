'use strict';
// SF-FPE-002 GDR-004 (consent lifecycle) and GDR-006 (reschedule → Plan B → save → reload).
// Mocked Identity and an in-memory API; synthetic subject only.
const {chromium}=require('playwright'),{build}=require('esbuild'),assert=require('node:assert/strict'),fs=require('node:fs');
fs.mkdirSync('qa-screenshots',{recursive:true});
async function bundle(){
 const out=await build({entryPoints:['src/plus-client.js'],bundle:true,format:'esm',write:false,plugins:[{name:'identity-fixture',setup(b){
  b.onResolve({filter:/^@netlify\/identity$/},()=>({path:'identity',namespace:'qa'}));
  b.onLoad({filter:/.*/,namespace:'qa'},()=>({loader:'js',contents:`
   export const getSettings=async()=>({disableSignup:false,providers:{}});
   export const handleAuthCallback=async()=>null;
   export const getUser=async()=>({id:'qa_parent'});
   export const logout=async()=>{};export const login=async()=>{};export const signup=async()=>{};export const oauthLogin=async()=>{};
  `}));
 }}]});
 return out.outputFiles[0].text;
}
// Minimal in-memory household API with v2 revision semantics (mirrors the server contract).
function api(){
 const state={records:[],consent:false,activated:true,events:0,failRevoke:false,posts:[]};
 const progress=()=>({acceptedPlans:new Set(state.records.map(r=>r.lineageId)).size,completedPlans:0,completedDays:0,currentDailyStreak:0,longestDailyStreakInSavedHistory:0});
 const page=()=>({timezone:'UTC',records:[...state.records].reverse(),progress:progress()});
 return {state,async handle(route,req,url){
  if(url.pathname==='/api/household/plans'){
   if(req.method()==='GET')return route.fulfill({json:page()});
   const body=JSON.parse(req.postData());state.posts.push(body);
   if(body.action==='accept'){
    const p=body.plan;let lineageId=p.id,revision=1;
    if(p.revisionOf){const prior=state.records.find(r=>r.id===p.revisionOf);
     if(!prior||prior.supersededBy)return route.fulfill({status:409,json:{error:'stale_revision'}});
     prior.supersededBy=p.id;lineageId=prior.lineageId;revision=prior.revision+1;}
    state.records.push({id:p.id,lineageId,revision,status:'accepted',acceptedAt:new Date().toISOString(),completedAt:null,supersededBy:null,
     plan:{schemaVersion:2,mode:p.mode,windowMinutes:p.windowMinutes,startAt:p.startAt,constraints:p.constraints,anchorCategory:p.anchorCategory,activities:p.activities,revisionOf:p.revisionOf}});
   }
   return route.fulfill({json:page()});
  }
  if(url.pathname==='/api/product/consent'){
   if(!state.activated)return route.fulfill(req.method()==='GET'?{json:{enabled:false,available:false}}:{status:503,json:{error:'analytics_not_activated'}});
   if(req.method()==='GET')return route.fulfill({json:{enabled:state.consent,available:true}});
   const {enabled}=JSON.parse(req.postData());
   if(!enabled&&state.failRevoke)return route.fulfill({status:503,json:{error:'analytics_unavailable'}});
   state.consent=enabled;
   if(!enabled){const n=state.events;state.events=0;return route.fulfill({json:{enabled:false,available:true,revoked:true,deletedEvents:n}});}
   return route.fulfill({json:{enabled:true,available:true}});
  }
  if(url.pathname==='/api/product/events'){
   if(!state.consent)return route.fulfill({status:403,json:{error:'analytics_opt_in_required'}});
   const b=JSON.parse(req.postData());state.events+=b.events.length;return route.fulfill({json:{accepted:b.events.length}});
  }
  if(url.pathname==='/api/account/session')return route.fulfill({json:{authenticated:true,subject:'qa_parent'}});
  if(url.pathname==='/api/household/activities')return route.fulfill({status:403,json:{error:'plus_required'}});
  if(url.pathname==='/api/billing/status')return route.fulfill({json:{checkoutReady:false,portalReady:false}});
  return route.fulfill({status:404,body:''});
 }};
}
(async()=>{
 const client=await bundle();
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const report=[];
 try{for(const width of [320,390,768,1440]){
  const server=api(),errors=[];
  const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://lifecycle-qa.example/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8')});
   if(url.pathname==='/assets/family-fit.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync('src/family-fit.js','utf8')});
   if(url.pathname==='/assets/plus-client.js')return route.fulfill({contentType:'text/javascript',body:client});
   return server.handle(route,req,url);
  });
  const ready=async()=>{await page.goto('https://lifecycle-qa.example/');await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.includes('Free household'));};
  await ready();
  // ---- GDR-004 consent lifecycle ----
  await page.locator('#accountOpenSignIn').click();
  await page.waitForFunction(()=>!document.querySelector('#analyticsPreference').hidden&&!document.querySelector('#analyticsConsent').disabled);
  assert.equal(await page.locator('#analyticsConsent').isChecked(),false,'default off');
  await page.locator('#analyticsConsent').check();
  await page.waitForFunction(()=>document.querySelector('#analyticsConsent').dataset.state==='on');
  await page.keyboard.press('Escape');
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.keyboard.press('Escape');
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await page.waitForFunction(()=>true);await page.waitForTimeout(400);
  assert.ok(server.state.events>0,'events ingested after opt-in');
  // Unconfirmed revocation is not reported as success; retry confirms deletion.
  server.state.failRevoke=true;
  await page.locator('#accountOpenSignIn').click();
  await page.locator('#analyticsConsent').uncheck();
  await page.waitForFunction(()=>document.querySelector('#analyticsConsent').dataset.state==='revocation_unconfirmed');
  assert.match(await page.locator('#analyticsConsentStatus').innerText(),/could not confirm/);
  assert.equal(await page.locator('#analyticsRetry').isVisible(),true);
  const before=server.state.events;
  await page.keyboard.press('Escape');
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  assert.equal(server.state.events,before,'nothing sent while revocation is unconfirmed');
  server.state.failRevoke=false;
  await page.locator('#accountOpenSignIn').click();await page.locator('#analyticsRetry').click();
  await page.waitForFunction(()=>document.querySelector('#analyticsConsent').dataset.state==='revoked');
  assert.match(await page.locator('#analyticsConsentStatus').innerText(),/deleted/);
  assert.equal(server.state.events,0);assert.equal(server.state.consent,false);
  await page.keyboard.press('Escape');
  // Not activated for this deployment: the preference is not offered.
  server.state.activated=false;await ready();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#analyticsPreference').isHidden(),true,'hidden when not activated');
  server.state.activated=true;
  // ---- GDR-006 reschedule → Plan B → save → reload ----
  await page.locator('#guidedPanel summary').click();await page.selectOption('#gSetting','home');await page.selectOption('#gBudget','free');
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.locator('#acceptBtn').click();
  await page.waitForFunction(()=>/saved to your family progress/.test(document.querySelector('#tonightMeta').textContent));
  const target=await page.evaluate(()=>{const d=new Date(Date.now()+3*864e5);d.setHours(18,30,0,0);return {local:new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16),iso:d.toISOString()};});
  await page.locator('#rescheduleOpen').click();await page.fill('#rescheduleAt',target.local);
  await page.locator('#reschedulePreview').click();await page.locator('#rescheduleResult button.primary').click();
  await page.waitForFunction(()=>/moved/.test(document.querySelector('#tonightStatus').textContent));
  await page.locator('#planBOpen').click();await page.selectOption('#bTime','60');await page.locator('#bLow').check();await page.locator('#planBPreview').click();
  await page.locator('#planBResult button.primary').click();
  await page.waitForFunction(()=>/Plan B is now/.test(document.querySelector('#tonightStatus').textContent));
  const saves=server.state.posts.filter(p=>p.action==='accept').map(p=>p.plan);
  assert.equal(saves.length,3);
  assert.equal(saves[1].startAt,target.iso,'reschedule persisted');
  assert.equal(saves[2].startAt,target.iso,'Plan B kept the scheduled start');
  assert.equal(saves[2].revisionOf,saves[1].id);assert.equal(saves[1].revisionOf,saves[0].id);
  assert.deepEqual(saves[2].constraints,{energy:'low',setting:'home',budgetMaxCents:0},'hard constraints persisted and carried forward');
  const tonightBefore=await page.locator('#tonightList').innerText();
  // Reload: the latest revision returns with its scheduled time and constraints.
  await ready();
  await page.waitForFunction(()=>!document.querySelector('#tonightPanel').hidden);
  assert.equal(await page.locator('#tonightList').innerText(),tonightBefore,'same plan after reload');
  assert.match(await page.locator('#tonightTitle').innerText(),/Your plan for/);
  assert.match(await page.locator('.history-record').first().innerText(),/Version 3/);
  assert.equal(await page.evaluate(()=>document.querySelector('#progressPanel').innerText.includes('1')),true);
  // Plan B after reload still honours the persisted Free only + stay home constraints.
  await page.locator('#planBOpen').click();await page.selectOption('#bTime','30');await page.locator('#planBPreview').click();
  const preview=await page.locator('#planBResult').innerText();
  assert.match(preview,/stays at home, keeps energy low, uses only free activities/);
  // Adjust plan is reachable from the first screen while SPIN stays visible.
  await ready();
  const geo=await page.evaluate(()=>{const s=document.querySelector('#spinBtn').getBoundingClientRect(),a=document.querySelector('#adjustChip').getBoundingClientRect();return {spin:s.bottom<=innerHeight,chip:a.bottom<=innerHeight&&a.height>=44};});
  assert.deepEqual(geo,{spin:true,chip:true});
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'qa-screenshots/gdr-reload-'+width+'.png',fullPage:true});
  report.push(width);await ctx.close();
 }
 console.log('GDR LIFECYCLE PASS',report.join(','));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
