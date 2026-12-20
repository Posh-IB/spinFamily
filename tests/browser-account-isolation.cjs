'use strict';
// SF-FPE-002 GDR-001 / GDR-004: Parent A → logout → guest → Parent B with delayed network responses.
// Mocked Identity and API only (synthetic subjects qa_a / qa_b). No hosted identities.
const {chromium}=require('playwright'),{build}=require('esbuild'),assert=require('node:assert/strict'),fs=require('node:fs');
fs.mkdirSync('qa-screenshots',{recursive:true});
const A_PLAN={id:'0f8b1a2c-3d4e-4f50-8a6b-7c8d9e0f1a2b',lineageId:'0f8b1a2c-3d4e-4f50-8a6b-7c8d9e0f1a2b',revision:1,status:'completed',acceptedAt:'2026-12-08T23:00:00.000Z',completedAt:'2026-12-09T01:00:00.000Z',supersededBy:null,
 plan:{schemaVersion:2,mode:'quick',windowMinutes:120,anchorCategory:'family',activities:[{name:'Play a board game',category:'family',durationMinutes:45},{name:'Quiet reading',category:'selfcare',durationMinutes:30},{name:'Early bedtime routine',category:'selfcare',durationMinutes:45}]}};
const progress=n=>({acceptedPlans:n,completedPlans:n,completedDays:n,currentDailyStreak:n,longestDailyStreakInSavedHistory:n});
(async()=>{
 const bundle=await build({entryPoints:['src/plus-client.js'],bundle:true,format:'esm',write:false,plugins:[{name:'identity-fixture',setup(b){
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
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const results=[];
 try{for(const width of [320,390,768,1440]){
  const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.__qa={user:{id:'qa_a'},held:[],consentHeld:[],posts:[]};});
  const held=[];
  await page.route('https://isolation-qa.example/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8')});
   if(url.pathname==='/assets/family-fit.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync('src/family-fit.js','utf8')});
   if(url.pathname==='/assets/plus-client.js')return route.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
   const who=await page.evaluate(()=>window.__qa.user?.id||null).catch(()=>null);
   if(url.pathname==='/api/household/plans'){
    if(req.method()==='POST'){
     const body=JSON.parse(req.postData());
     // Parent A's save is held so it can resolve after logout.
     if(who==='qa_a'&&body.action==='accept'){held.push({route,body});return;}
     return route.fulfill({json:{timezone:'UTC',records:[],progress:progress(0)}});
    }
    if(who==='qa_a')return route.fulfill({json:{timezone:'UTC',records:[A_PLAN],progress:progress(1)}});
    return route.fulfill({json:{timezone:'UTC',records:[],progress:progress(0)}});
   }
   if(url.pathname==='/api/product/consent'){
    if(who==='qa_a'){held.push({route,consent:true});return;}
    return route.fulfill({json:{enabled:false,available:true}});
   }
   if(url.pathname==='/api/account/session')return route.fulfill({json:{authenticated:Boolean(who),subject:who}});
   if(url.pathname==='/api/household/activities')return route.fulfill({status:403,json:{error:'plus_required'}});
   if(url.pathname==='/api/billing/status')return route.fulfill({json:{checkoutReady:false,portalReady:false}});
   if(url.pathname.startsWith('/api/product/events'))return route.fulfill({status:403,json:{error:'analytics_opt_in_required'}});
   return route.fulfill({status:404,body:''});
  });
  await page.goto('https://isolation-qa.example/');
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.includes('Free household'));
  await page.waitForFunction(()=>document.querySelectorAll('.history-record').length===1);
  // Parent A: keep a plan (save held), open Plan B preview, open results with a swap panel.
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();
  await page.locator('#acceptBtn').click();
  await page.waitForFunction(()=>!document.querySelector('#tonightPanel').hidden);
  await page.locator('#planBOpen').click();await page.locator('#bLow').check();await page.locator('#planBPreview').click();
  await page.locator('[data-page="activitiesPage"]').click();await page.locator('[data-page="spinPage"]').click();
  await page.locator('button[data-history-action="again"]').click();await page.locator('#results.open').waitFor();
  await page.locator('[data-replace-index="0"]').click();
  assert.ok(held.length>=2,'A save and A consent are in flight');
  // Logout while A's requests are pending.
  await page.keyboard.press('Escape');
  await page.locator('#accountOpenSignIn').click();await page.locator('#plusSignOut').click();
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.startsWith('Guest'));
  const cleared=()=>page.evaluate(()=>({
   tonight:!document.querySelector('#tonightPanel').hidden,
   results:document.querySelector('#results').classList.contains('open'),
   cards:document.querySelectorAll('#planCards .plan-card').length,
   swap:document.querySelectorAll('.replace-box').length,
   planB:document.querySelector('#planBResult').textContent.length,
   status:document.querySelector('#acceptedStatus').classList.contains('show'),
   history:document.querySelectorAll('.history-record').length,
   tryDifferent:!document.querySelector('#tryDifferent').hidden,
   analytics:!document.querySelector('#analyticsPreference').hidden,
   undo:!document.querySelector('#undoReplace').hidden}));
  const empty={tonight:false,results:false,cards:0,swap:0,planB:0,status:false,history:0,tryDifferent:false,analytics:false,undo:false};
  assert.deepEqual(await cleared(),empty,'logout clears every planner surface');
  // A's delayed responses arrive after logout: nothing may repopulate.
  for(const h of held.splice(0)){
   if(h.consent)await h.route.fulfill({json:{enabled:true,available:true}});
   else await h.route.fulfill({json:{timezone:'UTC',records:[{...A_PLAN,id:h.body.plan.id,status:'accepted',completedAt:null}],progress:progress(2)}});
  }
  await page.waitForTimeout(300);
  assert.deepEqual(await cleared(),empty,'stale A responses ignored');
  assert.equal(await page.locator('#analyticsConsent').isChecked(),false);
  // Guest keeps a plan; it belongs to the guest only.
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.locator('#acceptBtn').click();
  assert.match(await page.locator('#acceptedStatus').innerText(),/not saved/);
  // Parent B signs in: guest plan and every A artefact are gone; B sees only B.
  if(!(await page.locator('#plusEmail').isVisible()))await page.locator('#accountOpenSignIn').click();
  await page.fill('#plusEmail','b@qa.example');await page.fill('#plusPassword','synthetic-pass');await page.locator('#plusSignIn').click();
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.includes('Free household'));
  await page.waitForTimeout(200);
  const b=await cleared();
  assert.equal(b.tonight,false,'guest plan not carried into B');assert.equal(b.history,0,'no A history for B');
  assert.equal(b.tryDifferent,false);
  assert.equal(await page.locator('body').innerText().then(t=>t.includes('Play a board game • Quiet reading')),false);
  assert.equal(await page.locator('#analyticsConsent').isChecked(),false,'A consent never applied to B');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'qa-screenshots/isolation-parent-b-'+width+'.png'});
  results.push(width);await page.close();
 }
 console.log('ACCOUNT ISOLATION PASS',results.join(','));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
