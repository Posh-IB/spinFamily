'use strict';
// SF-FPE-003: GDR-007 (spin timers across account boundaries), GDR-008 (end-to-end revision
// idempotency with a dropped response), GDR-009 (revocation while collection is globally disabled).
// Mocked Identity + in-memory API; synthetic subjects only.
const {chromium}=require('playwright'),{build}=require('esbuild'),assert=require('node:assert/strict'),fs=require('node:fs');
fs.mkdirSync('qa-screenshots',{recursive:true});
async function bundle(){
 const out=await build({entryPoints:['src/plus-client.js'],bundle:true,format:'esm',write:false,plugins:[{name:'identity-fixture',setup(b){
  b.onResolve({filter:/^@netlify\/identity$/},()=>({path:'identity',namespace:'qa'}));
  b.onLoad({filter:/.*/,namespace:'qa'},()=>({loader:'js',contents:`
   export const getSettings=async()=>({disableSignup:false,providers:{}});
   export const handleAuthCallback=async()=>null;
   export const getUser=async()=>window.__qa.user;
   export const logout=async()=>{window.__qa.user=null;};
   export const login=async(email)=>{window.__qa.user={id:email.startsWith('b')?'qa_b':'qa_a'};};
   export const signup=async()=>{};export const oauthLogin=async()=>{};
  `}));
 }}]});
 return out.outputFiles[0].text;
}
function server(){
 const s={records:[],posts:[],dropNextRevision:false,activated:true,consent:{qa_a:false,qa_b:false},events:{qa_a:0,qa_b:0}};
 const page=who=>({timezone:'UTC',records:[...s.records].filter(r=>r.owner===who).reverse().map(({owner,...r})=>r),
  progress:{acceptedPlans:new Set(s.records.filter(r=>r.owner===who).map(r=>r.lineageId)).size,completedPlans:0,completedDays:0,currentDailyStreak:0,longestDailyStreakInSavedHistory:0}});
 return {s,async handle(route,req,url,who){
  if(url.pathname==='/api/household/plans'){
   if(req.method()==='GET')return route.fulfill({json:page(who)});
   const body=JSON.parse(req.postData());s.posts.push({who,raw:req.postData(),body});
   if(body.action==='accept'){
    const p=body.plan,existing=s.records.find(r=>r.id===p.id);
    if(existing){ if(JSON.stringify(existing.plan)!==JSON.stringify(p))return route.fulfill({status:409,json:{error:'plan_id_conflict'}}); }
    else{
     let lineageId=p.id,revision=1;
     if(p.revisionOf){const prior=s.records.find(r=>r.id===p.revisionOf&&r.owner===who);
      if(!prior)return route.fulfill({status:404,json:{error:'revision_not_found'}});
      if(prior.supersededBy)return route.fulfill({status:409,json:{error:'stale_revision'}});
      prior.supersededBy=p.id;lineageId=prior.lineageId;revision=prior.revision+1;}
     s.records.push({owner:who,id:p.id,lineageId,revision,status:'accepted',acceptedAt:new Date().toISOString(),completedAt:null,supersededBy:null,plan:p});
     // Commit succeeded, but the response is lost on the way back (GDR-008).
     if(p.revisionOf&&s.dropNextRevision){s.dropNextRevision=false;return route.abort('connectionreset');}
    }
   }
   return route.fulfill({json:page(who)});
  }
  if(url.pathname==='/api/product/consent'){
   if(!who)return route.fulfill({status:401,json:{error:'authentication_required'}});
   if(req.method()==='GET')return route.fulfill({json:{enabled:s.consent[who],available:s.activated}});
   const {enabled}=JSON.parse(req.postData());
   if(enabled&&!s.activated)return route.fulfill({status:503,json:{error:'analytics_not_activated'}});
   s.consent[who]=enabled;
   if(!enabled){const n=s.events[who];s.events[who]=0;return route.fulfill({json:{enabled:false,available:s.activated,revoked:true,deletedEvents:n}});}
   return route.fulfill({json:{enabled:true,available:true}});
  }
  if(url.pathname==='/api/product/events'){
   if(!s.activated)return route.fulfill({status:503,json:{error:'analytics_not_activated'}});
   if(!who||!s.consent[who])return route.fulfill({status:403,json:{error:'analytics_opt_in_required'}});
   s.events[who]+=JSON.parse(req.postData()).events.length;return route.fulfill({json:{accepted:1}});
  }
  if(url.pathname==='/api/account/session')return route.fulfill({json:{authenticated:Boolean(who),subject:who}});
  if(url.pathname==='/api/household/activities')return route.fulfill({status:403,json:{error:'plus_required'}});
  if(url.pathname==='/api/billing/status')return route.fulfill({json:{checkoutReady:false,portalReady:false}});
  return route.fulfill({status:404,body:''});
 }};
}
const only=process.env.FPE3_ONLY;const run=id=>!only||only===id;
(async()=>{
 const client=await bundle();
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const done=[];
 try{for(const width of [320,390,768,1440]){
  const api=server(),errors=[];
  // Motion ON so the real 2.4 s spin timer is in play (GDR-007).
  const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:'no-preference'});
  await ctx.addInitScript(()=>{window.__qa=window.__qa||{user:{id:'qa_a'}};});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://fpe3-qa.example/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8')});
   if(url.pathname==='/assets/family-fit.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync('src/family-fit.js','utf8')});
   if(url.pathname==='/assets/plus-client.js')return route.fulfill({contentType:'text/javascript',body:client});
   const who=await page.evaluate(()=>window.__qa.user?.id||null).catch(()=>null);
   return api.handle(route,req,url,who);
  });
  await page.goto('https://fpe3-qa.example/');
  const signedIn=()=>page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.includes('Free household'));
  await signedIn();
  const openPanel=async()=>{if(!(await page.locator('#plusAccountPanel').isVisible()))await page.locator('#accountOpenSignIn').click();};
  // Count analytics calls the page makes (acceptance events must not duplicate).
  await page.evaluate(()=>{window.__tracked=[];const a=window.spinFamilyAnalytics;const orig=a.track.bind(a);a.track=(n,o)=>{window.__tracked.push(n);return orig(n,o);};});

  if(run('008')){
  // ---------- GDR-008: committed revision, response dropped, browser retry ----------
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.locator('#acceptBtn').click();
  await page.waitForFunction(()=>/saved to your family progress/.test(document.querySelector('#tonightMeta').textContent));
  const before=await page.locator('#tonightList').innerText();
  api.s.dropNextRevision=true;
  await page.locator('#planBOpen').click();await page.locator('#bLow').check();await page.locator('#planBPreview').click();
  await page.locator('#planBResult button.primary').click();
  await page.waitForFunction(()=>/couldn.t confirm/i.test(document.querySelector('#tonightStatus').textContent));
  assert.match(await page.locator('#tonightStatus').innerText(),/may already be saved/i,'uncertain outcome, not a failure');
  assert.equal(await page.locator('#tonightList').innerText(),before,'kept plan unchanged until confirmed');
  await page.locator('#tonightStatus button',{hasText:'Retry'}).click();
  await page.waitForFunction(()=>/Plan B is now/.test(document.querySelector('#tonightStatus').textContent));
  const revs=api.s.posts.filter(p=>p.body.action==='accept'&&p.body.plan.revisionOf);
  assert.equal(revs.length,2,'one attempt + one retry');
  assert.equal(revs[0].raw,revs[1].raw,'retry reuses the same revision UUID and identical payload');
  const mine=api.s.records.filter(r=>r.owner==='qa_a');
  assert.equal(new Set(mine.map(r=>r.lineageId)).size,1,'one logical plan');
  assert.equal(mine.length,2,'exactly one new revision');
  const tracked=await page.evaluate(()=>window.__tracked);
  assert.equal(tracked.filter(n=>n==='plan_accepted').length,1,'no duplicate acceptance event');
  assert.equal(tracked.filter(n=>n==='plan_replanned').length,1,'no duplicate revision event');

  }
  if(run('009')){
  // ---------- GDR-009: existing participant revokes while collection is disabled ----------
  await openPanel();
  await page.waitForFunction(()=>!document.querySelector('#analyticsPreference').hidden&&!document.querySelector('#analyticsConsent').disabled);
  await page.locator('#analyticsConsent').check();
  await page.waitForFunction(()=>document.querySelector('#analyticsConsent').dataset.state==='on');
  api.s.events.qa_a=3;api.s.activated=false;
  await page.reload();await signedIn();await openPanel();
  await page.waitForFunction(()=>!document.querySelector('#analyticsPreference').hidden);
  assert.equal(await page.locator('#analyticsConsent').isChecked(),true,'participant still sees their consent');
  assert.match(await page.locator('#analyticsConsentStatus').innerText(),/paused/i);
  await page.locator('#analyticsConsent').uncheck();
  await page.waitForFunction(()=>document.querySelector('#analyticsConsent').dataset.state==='revoked');
  assert.equal(api.s.consent.qa_a,false);assert.equal(api.s.events.qa_a,0);
  await page.locator('#analyticsConsent').check();
  await page.waitForFunction(()=>!document.querySelector('#analyticsConsent').disabled&&document.querySelector('#analyticsConsent').dataset.state==='off');
  assert.equal(api.s.consent.qa_a,false,'opt-in refused while disabled');
  await page.reload();await signedIn();await page.waitForTimeout(300);
  assert.equal(await page.locator('#analyticsPreference').isHidden(),true,'non-participants see nothing while disabled');
  api.s.activated=true;await page.reload();await signedIn();await openPanel();
  await page.waitForFunction(()=>!document.querySelector('#analyticsPreference').hidden);
  assert.equal(await page.locator('#analyticsConsent').isChecked(),false,'revocation survives reactivation');
  await page.keyboard.press('Escape');

  }
  if(run('007')){
  // ---------- GDR-007: Parent A spins, logs out mid-animation, Parent B signs in ----------
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#spinBtn').click();
  assert.equal(await page.locator('#spinBtn').isDisabled(),true,'spin in progress');
  await page.waitForTimeout(500);
  await openPanel();await page.locator('#plusSignOut').click();
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.startsWith('Guest'));
  assert.equal(await page.locator('#spinBtn').isDisabled(),false,'spin control reset at the boundary');
  await page.waitForTimeout(2600);
  const afterTimer=await page.evaluate(()=>({open:document.querySelector('#results').classList.contains('open'),cards:document.querySelectorAll('#planCards .plan-card').length,status:document.querySelector('#spinStatus').textContent}));
  assert.deepEqual(afterTimer,{open:false,cards:0,status:afterTimer.status},'A\'s pending spin cannot open results');
  assert.ok(!/chose/.test(afterTimer.status),'no stale "wheel chose" status');
  // Same for the "Spin again" respin timer.
  await openPanel();await page.fill('#plusEmail','a@qa.example');await page.fill('#plusPassword','synthetic-pass');await page.locator('#plusSignIn').click();
  await signedIn();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#againBtn').click();await page.waitForTimeout(200);
  await openPanel();await page.locator('#plusSignOut').click();
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.startsWith('Guest'));
  await openPanel();await page.fill('#plusEmail','b@qa.example');await page.fill('#plusPassword','synthetic-pass');await page.locator('#plusSignIn').click();
  await signedIn();
  await page.waitForTimeout(2800);
  const b=await page.evaluate(()=>({open:document.querySelector('#results').classList.contains('open'),cards:document.querySelectorAll('#planCards .plan-card').length,tonight:!document.querySelector('#tonightPanel').hidden,spinDisabled:document.querySelector('#spinBtn').disabled}));
  assert.deepEqual(b,{open:false,cards:0,tonight:false,spinDisabled:false},'Parent B sees no result from A\'s timers');
  }
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'qa-screenshots/sf-fpe-003-parent-b-'+width+'.png'});
  done.push(width);await ctx.close();
 }
 console.log('SF-FPE-003 BROWSER PASS',done.join(','));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
