'use strict';
// SF-RQ-02-01 (Gideon RQ-02.08-11 review, founder "fix" Dec 19): in the account panel, Enter must
// follow the mode the panel was opened in. Create account + Enter -> POST /signup (never /token);
// Sign in + Enter -> POST /token (never /signup). Explicit buttons always do what they say.
// Signup mode asks password managers for a new password. Identity is stubbed; synthetic address only.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  for(const width of (process.env.QA_WIDTHS?process.env.QA_WIDTHS.split(',').map(Number):[320,390,768,1440])){
   const run=async({open,act,disableSignup=false})=>{
    const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const hits=[];
    await page.route('**/.netlify/identity/**',r=>{
     const u=new URL(r.request().url()),path=u.pathname.replace('/.netlify/identity','');
     if(path==='/settings')return r.fulfill({json:{autoconfirm:false,disable_signup:disableSignup,external:{email:true}}});
     hits.push(r.request().method()+' '+path);
     if(path==='/signup')return r.fulfill({json:{id:'qa-b',email:'qa-b@example.test',confirmation_sent_at:new Date().toISOString()}});
     if(path==='/token')return r.fulfill({status:400,json:{error:'invalid_grant',error_description:'Email not confirmed'}});
     return r.fulfill({status:401,json:{}});
    });
    await page.goto('http://127.0.0.1:4317/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!/Checking account services/.test(document.querySelector('#plusAccountStatus').textContent));
    await page.click(open);
    await page.fill('#plusEmail','qa-b@example.test');await page.fill('#plusPassword','synthetic-pass-123');
    const autocomplete=await page.getAttribute('#plusPassword','autocomplete');
    await act(page);
    await page.waitForTimeout(400);
    const status=await page.locator('#plusAccountStatus').innerText();
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    assert.ok(overflow<=0,'no horizontal overflow');
    assert.deepEqual(errors,[]);
    await page.close();
    return {hits:hits.filter(h=>h==='POST /signup'||h==='POST /token'),status,autocomplete};
   };
   const enter=p=>p.press('#plusPassword','Enter');
   // Submission with no button must use the panel mode, including after registration closes.
   const implicit=p=>p.locator('#plusAuthForm').evaluate(form=>form.requestSubmit());
   for(const [open,disableSignup,expected] of [
    ['#accountOpenCreate',false,'POST /signup'],
    ['#accountOpenSignIn',false,'POST /token'],
    ['#accountOpenSignIn',true,'POST /token']
   ]){
    const result=await run({open,act:implicit,disableSignup});
    assert.deepEqual(result.hits,[expected],'requestSubmit() must follow the available mode exactly once');
   }
   // 1. Create account + Enter -> signup only.
   let r=await run({open:'#accountOpenCreate',act:enter});
   assert.deepEqual(r.hits,['POST /signup'],'Create account + Enter must create the account');
   assert.match(r.status,/Account request submitted/);
   assert.equal(r.autocomplete,'new-password');
   // 2. Create account + click Create free account -> signup only.
   r=await run({open:'#accountOpenCreate',act:p=>p.click('#plusSignUp')});
   assert.deepEqual(r.hits,['POST /signup']);
   // 3. Create account, but the user explicitly clicks Sign in -> sign-in only.
   r=await run({open:'#accountOpenCreate',act:p=>p.click('#plusSignIn')});
   assert.deepEqual(r.hits,['POST /token'],'explicit Sign in wins');
   // 4. Sign in + Enter -> sign-in only, current-password.
   r=await run({open:'#accountOpenSignIn',act:enter});
   assert.deepEqual(r.hits,['POST /token'],'Sign in + Enter must not create an account');
   assert.equal(r.autocomplete,'current-password');
   // 5. Sign in + click Create free account -> signup only.
   r=await run({open:'#accountOpenSignIn',act:p=>p.click('#plusSignUp')});
   assert.deepEqual(r.hits,['POST /signup']);
   // 6. Registration closed by Identity: Enter can only sign in.
   r=await run({open:'#accountOpenSignIn',act:enter,disableSignup:true});
   assert.deepEqual(r.hits,['POST /token']);
  }
  console.log('SF-RQ-02-01 PASS',(process.env.QA_WIDTHS||'320,390,768,1440'));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
