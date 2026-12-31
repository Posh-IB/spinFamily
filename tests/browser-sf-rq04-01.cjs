'use strict';
// SF-RQ04-01 (Gideon, Dec 12): the Retry for an unconfirmed revision must stay visible and bound to the
// ORIGINAL operation through repeated confirmation, cancel, copy and export, for BOTH Plan B and
// Change time; multiple Retry taps send one replay, byte-identical to the lost request.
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

const visibleRetries=page=>page.$$eval('#tonightPanel button',bs=>bs.filter(b=>/^Retry/.test(b.textContent.trim())&&b.offsetParent!==null&&!b.closest('[hidden]')).length);
(async()=>{
 const client=await bundle();
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const done=[];
 try{for(const width of [320,390,768,1440]){
  const api=server(),errors=[];
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',acceptDownloads:true});
  await ctx.addInitScript(()=>{window.__qa=window.__qa||{user:{id:'qa_a'}};});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://rq0401-qa.example/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8')});
   if(url.pathname==='/assets/family-fit.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync('src/family-fit.js','utf8')});
   if(url.pathname==='/assets/plus-client.js')return route.fulfill({contentType:'text/javascript',body:client});
   const who=await page.evaluate(()=>window.__qa.user?.id||null).catch(()=>null);
   return api.handle(route,req,url,who);
  });
  await page.goto('https://rq0401-qa.example/');
  await page.waitForFunction(()=>document.querySelector('#accountMembershipText').textContent.includes('Free household'));
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__copied=t;}},configurable:true});});
  await page.locator('#spinBtn').click();await page.locator('#results.open').waitFor();await page.locator('#acceptBtn').click();
  await page.waitForFunction(()=>/saved to your family progress/.test(document.querySelector('#tonightMeta').textContent));
  const revisionPosts=()=>api.s.posts.filter(p=>p.body.plan?.revisionOf);
  const later=await page.evaluate(()=>{const d=new Date(Date.now()+2*864e5);d.setHours(18,30,0,0);return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);});
  const paths=[
   {name:'Change time',open:'#rescheduleOpen',prepare:async()=>{await page.fill('#rescheduleAt',later);await page.locator('#reschedulePreview').click();},confirm:'#rescheduleResult button.primary',cancel:'#rescheduleResult button:not(.primary)',done:/Plan moved to/},
   {name:'Plan B',open:'#planBOpen',prepare:async()=>{await page.locator('#bLow').check();await page.locator('#planBPreview').click();},confirm:'#planBResult button.primary',cancel:'#planBResult button:not(.primary)',done:/Plan B is now your plan for/}
  ];
  for(const path of paths){
   const before=revisionPosts().length;
   api.s.dropNextRevision=true;
   await page.locator(path.open).click();await path.prepare();
   await page.locator(path.confirm).click();
   await page.waitForFunction(()=>/couldn.t confirm/i.test(document.querySelector('#tonightPanel').innerText));
   assert.equal(await visibleRetries(page),1,path.name+': Retry after uncertain save');
   const lost=revisionPosts().at(-1).raw;
   // Repeated confirmation (Gideon's steps 2–3): Retry must remain, no new request.
   for(let i=0;i<2;i++){
    await page.locator(path.confirm).click();
    await page.waitForTimeout(150);
    assert.equal(await visibleRetries(page),1,path.name+': Retry survives repeat confirm '+(i+1));
   }
   assert.equal(revisionPosts().length,before+1,'repeat confirm sends nothing');
   // Cancel, copy and export must not remove it.
   await page.locator(path.cancel).click();
   assert.equal(await visibleRetries(page),1,path.name+': after cancel');
   assert.doesNotMatch(await page.locator('#tonightStatus').innerText(),/unchanged/,'cancel does not claim nothing changed');
   await page.locator('#copyPlan').click();
   assert.equal(await visibleRetries(page),1,path.name+': after copy');
   const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#icsPlan').click()]);
   assert.match(fs.readFileSync(await dl.path(),'utf8'),/^BEGIN:VCALENDAR/);
   assert.equal(await visibleRetries(page),1,path.name+': after export');
   // Multiple Retry taps → one replay, byte-identical to the lost request.
   const retry=page.locator('#tonightPanel button',{hasText:'Retry'}).first();
   await retry.click();await retry.click({force:true,timeout:1000}).catch(()=>{});await retry.click({force:true,timeout:1000}).catch(()=>{});
   await page.waitForFunction(re=>new RegExp(re).test(document.querySelector('#tonightStatus').textContent),path.done.source);
   const replays=revisionPosts().slice(before);
   assert.equal(replays.length,2,path.name+': original + exactly one replay');
   assert.equal(replays[1].raw,lost,path.name+': replay is byte-identical');
   assert.equal(await visibleRetries(page),0,path.name+': Retry gone once confirmed');
  }
  const mine=api.s.records.filter(r=>r.owner==='qa_a');
  assert.equal(new Set(mine.map(r=>r.lineageId)).size,1,'one logical plan');
  assert.equal(mine.length,3,'original + one revision per path');
  assert.deepEqual(errors,[]);
  done.push(width);await ctx.close();
 }
 console.log('SF-RQ04-01 PASS',done.join(','));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
