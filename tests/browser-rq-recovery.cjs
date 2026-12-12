'use strict';
// SF-FPE-RQ-001 RQ-04: pending saves must never be discarded or overwritten by starting another
// plan or by a change made while the first save is still in flight.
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
 const s={records:[],posts:[],dropNextRevision:false,holdKeep:false,held:[],activated:true,consent:{qa_a:false,qa_b:false},events:{qa_a:0,qa_b:0}};
 const page=who=>({timezone:'UTC',records:[...s.records].filter(r=>r.owner===who).reverse().map(({owner,...r})=>r),
  progress:{acceptedPlans:new Set(s.records.filter(r=>r.owner===who).map(r=>r.lineageId)).size,completedPlans:0,completedDays:0,currentDailyStreak:0,longestDailyStreakInSavedHistory:0}});
 return {s,async handle(route,req,url,who){
  if(url.pathname==='/api/household/plans'){
   if(req.method()==='GET')return route.fulfill({json:page(who)});
   const body=JSON.parse(req.postData());s.posts.push({who,raw:req.postData(),body});
   if(body.action==='accept'&&s.holdKeep&&!body.plan.revisionOf){s.holdKeep=false;s.held.push(()=>this.handle(route,req,url,who));return;}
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

(async()=>{
 const client=await bundle();
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const done=[];
 try{for(const width of [320,390,768,1440]){
  const api=server(),errors=[];
  const ctx=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{window.__qa=window.__qa||{user:{id:'qa_a'}};});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://rq-qa.example/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8')});
   if(url.pathname==='/assets/family-fit.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync('src/family-fit.js','utf8')});
   if(url.pathname==='/assets/plus-client.js')return route.fulfill({contentType:'text/javascript',body:client});
   const who=await page.evaluate(()=>window.__qa.user?.id||null).catch(()=>null);
   return api.handle(route,req,url,who);
  });
  await page.goto('https://rq-qa.example/');
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.includes('Free household'));
  const keepNew=async()=>{await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.locator('#acceptBtn').click();};
  // --- Scenario 1: an unresolved (uncertain) revision is not discarded by keeping another plan ---
  await keepNew();
  await page.waitForFunction(()=>/saved to your family progress/.test(document.querySelector('#tonightMeta').textContent));
  api.s.dropNextRevision=true;
  await page.locator('#planBOpen').click();await page.locator('#bLow').check();await page.locator('#planBPreview').click();
  await page.locator('#planBResult button.primary').click();
  await page.waitForFunction(()=>/couldn.t confirm/i.test(document.querySelector('#tonightStatus').textContent));
  const keptBefore=await page.locator('#tonightList').innerText();
  await keepNew();
  await page.waitForFunction(()=>/still unconfirmed|retry/i.test(document.querySelector('#acceptedStatus').textContent));
  assert.equal(await page.locator('#tonightList').innerText(),keptBefore,'new plan did not replace the unresolved one');
  assert.equal(api.s.posts.filter(p=>p.body.action==='accept').length,2,'no new save while one is unresolved');
  await page.locator('#tonightStatus button',{hasText:'Retry'}).click();
  await page.waitForFunction(()=>/Plan B is now/.test(document.querySelector('#tonightStatus').textContent));
  const revs=api.s.posts.filter(p=>p.body.plan?.revisionOf);
  assert.equal(revs.length,2);assert.equal(revs[0].raw,revs[1].raw,'retry state preserved');
  assert.equal(api.s.records.length,2,'one plan, one revision');
  // After resolution, keeping a new plan works again.
  await keepNew();
  await page.waitForFunction(()=>/Plan saved/.test(document.querySelector('#acceptedStatus').textContent));
  assert.equal(new Set(api.s.records.map(r=>r.lineageId)).size,2);
  // --- Scenario 2: a change made while the first Keep is still in flight is not silently lost ---
  api.s.holdKeep=true;
  await keepNew();
  await page.waitForFunction(()=>!document.querySelector('#tonightPanel').hidden);
  await page.locator('#planBOpen').click();await page.locator('#bHome').check();await page.locator('#planBPreview').click();
  if(await page.locator('#planBResult button.primary').count())await page.locator('#planBResult button.primary').click();
  await page.waitForFunction(()=>/still being saved|unconfirmed/i.test(document.querySelector('#tonightStatus').textContent));
  const pending=await page.locator('#tonightList').innerText();
  for(const release of api.s.held.splice(0))await release();
  await page.waitForFunction(()=>/Plan saved/.test(document.querySelector('#acceptedStatus').textContent));
  assert.equal(await page.locator('#tonightList').innerText(),pending,'kept plan is the one that was saved');
  const last=api.s.records.at(-1);
  assert.deepEqual(last.plan.activities.map(a=>a.name),await page.$$eval('#tonightList li',l=>l.map(x=>x.textContent.replace(/^.*? · (.*) \(\d+ min\)$/,'$1'))),'server and screen agree');
  assert.deepEqual(errors,[]);
  done.push(width);await ctx.close();
 }
 console.log('RQ-04 RECOVERY PASS',done.join(','));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
