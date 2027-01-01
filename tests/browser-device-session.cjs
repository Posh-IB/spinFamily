// Run after npm run build with --experimental-test-module-mocks, Playwright and a disposable local Postgres.
// The app bundle, SDK, Netlify handler and database are real. All network traffic is intercepted.
// These mobile profiles exercise WebKit and Chromium, not the iOS or Android operating systems.
'use strict';
const pw=require('playwright'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {mock}=require('node:test'),assert=require('node:assert/strict'),{Pool}=require('pg');
const url=new URL(process.env.DATABASE_TEST_URL);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const origin='https://app.spinfamilyapp.com';
const launchURL=new URL(JSON.parse(fs.readFileSync('dist/assets/icons/site.webmanifest')).start_url,origin).href;
assert.equal(launchURL,origin+'/');
const user={id:'qa-family',email:'parent@example.invalid',app_metadata:{provider:'google'},user_metadata:{}};
const access='test.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600,sub:user.id})).toString('base64url')+'.fixture';
const grant={access_token:access,refresh_token:'test-refresh',expires_in:3600,token_type:'bearer'};
const schema='restart_'+process.pid,admin=new Pool({connectionString:url.href});
url.searchParams.set('options','-c search_path='+schema);
const db=new Pool({connectionString:url.href});
mock.module('@netlify/database',{namedExports:{getConnectionString:()=>url.href}});
let exchanges=0;
globalThis.fetch=async target=>{
 if(target===origin+'/.netlify/identity/user')return Response.json(user);
 if(target===origin+'/.netlify/identity/token'){
   exchanges++;return Response.json({...grant,refresh_token:'fixture-'+exchanges,expires_in:exchanges%2?91:3600});
 }
 throw Error('unexpected upstream');
};
async function run(ios,handler,plans){
 const device=ios?'iPhone 15':'Pixel 7',engine=ios?pw.webkit:pw.chromium;
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sf-test-'));
 const errors=[];
 let context,page;
 const log=(...values)=>console.log(device,...values);
 // Use a real HTTPS connection. WebKit can omit cookie headers on intercepted requests.
 const http=require('node:http'),https=require('node:https'),net=require('node:net');
 const key=profile+'/key.pem',cert=profile+'/cert.pem';
 require('node:child_process').execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes',
   '-keyout',key,'-out',cert,'-days','1','-subj','/CN=app.spinfamilyapp.com','-addext','subjectAltName=DNS:app.spinfamilyapp.com'],{stdio:'ignore'});
 const server=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>{
   route(req,res).catch(err=>{errors.push(err.name);res.destroy();});
 });
 const proxy=http.createServer((_,res)=>res.writeHead(403).end());
 proxy.on('connect',(req,socket)=>{
   if(req.url!=='app.spinfamilyapp.com:443')return socket.destroy();
   const upstream=net.connect(server.address().port,'127.0.0.1',()=>{
     socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
     upstream.pipe(socket).pipe(upstream);
   });
   socket.on('error',()=>upstream.destroy());upstream.on('error',()=>socket.destroy());
 });
 for(const service of [server,proxy])await new Promise(resolve=>service.listen(0,'127.0.0.1',resolve));
 async function route(request,res){
   const url=new URL(request.url,origin),p=url.pathname,headers=request.headers;
   if(process.env.QA_TRACE)log(p,headers['x-spinfamily-device']||'');
   const send=({status=200,json,headers={},body,contentType='application/json'})=>{
     res.writeHead(status,{'content-type':contentType,...headers});res.end(json?JSON.stringify(json):body);
   };
   if(p==='/'||p.startsWith('/assets/')){
     const file=p==='/'?'dist/index.html':'dist'+p;
     const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp'};
     if(fs.existsSync(file))return send({body:fs.readFileSync(file),contentType:mime[path.extname(file)]});
   }
   if(p==='/.netlify/identity/settings')return send({json:{external:{google:true,email:true},disable_signup:false}});
   if(p==='/.netlify/identity/authorize')return send({contentType:'text/html',body:'<script>location.replace("/#'+new URLSearchParams(grant)+'")</script>'});
   if(p==='/.netlify/identity/token')return send({json:grant});
   if(p==='/.netlify/identity/user')return send({json:user});
   if(p==='/.netlify/identity/logout')return send({json:{}});

   const hasDevice=headers.cookie?.includes('__Host-sfDevice=');
   if(p==='/api/account/device'||(hasDevice&&p==='/api/household/plans')){
     const req=new Request(url,{headers,method:request.method});
     const result=await (p==='/api/account/device'?handler:plans)(req);
     const responseHeaders={'content-type':'application/json','cache-control':'no-store'};
     const cookies=result.headers.getSetCookie();
     if(process.env.QA_TRACE)log('status',result.status);
     if(cookies.length)responseHeaders['set-cookie']=cookies;
     return send({status:result.status,headers:responseHeaders,body:await result.text()});
   }
   if(p==='/api/household/plans')return send({json:{timezone:'UTC',records:[],progress:{completedPlans:0}}});
   if(p==='/api/household/members')return send({json:{members:[]}});
   if(p==='/api/household/activities')return send({status:403,json:{error:'plus_required'}});
   if(p==='/api/billing/status')return send({json:{checkoutReady:false,portalReady:false}});
   return send({status:404,body:''});
 }
 async function launch(){
   context=await engine.launchPersistentContext(profile,{...pw.devices[device],reducedMotion:'reduce',headless:true,
     proxy:{server:'http://127.0.0.1:'+proxy.address().port},ignoreHTTPSErrors:true,
     executablePath:ios?engine.executablePath():process.env.CHROMIUM_PATH,
     ...(ios?{}:{args:['--no-sandbox','--disable-gpu']})});

   await context.addInitScript(apple=>{
     if(apple)Object.defineProperty(navigator,'standalone',{value:true});
     else{const orig=window.matchMedia.bind(window);window.matchMedia=q=>q==='(display-mode: standalone)'?{matches:true}:orig(q);}
   },ios);
   page=await context.newPage();page.setDefaultTimeout(14000);
   page.on('pageerror',err=>{if(!err.message.includes('Redirecting to OAuth provider'))errors.push(err.name);});
   await page.goto(launchURL);
   await page.waitForSelector('#spinBtn');
   assert.equal(await page.isVisible('#installHelp'),false);
   await page.waitForFunction(()=>/Guest mode:|Free account active/.test(document.querySelector('#plusAccountStatus')?.textContent));
 }
 async function restart(signedIn){
   await context.close();await launch();
   const label=await page.innerText('#accountMembershipText');
   log('full restart',label);
   assert.equal(label.includes('Progress saved'),signedIn);
   if(signedIn){
     await page.waitForSelector('#progressPanel');
     assert.ok(!await page.isVisible('#installLink'));
     assert.ok(await page.isChecked('#keepSignedIn'));
     assert.ok(await page.evaluate(()=>!localStorage.getItem('gotrue.user')&&!document.cookie.includes('sfDevice')));
   }
 }
 async function login(remember,google){
   await page.tap('#accountOpenSignIn');
   assert.equal(await page.isChecked('#keepSignedIn'),false);
   assert.ok(await page.isVisible('#deviceChoice'));
   if(remember)await page.tap('#keepSignedIn');
   if(google)await page.getByRole('button',{name:'Continue with Google'}).tap();
   else{
     await page.fill('#plusEmail',user.email);await page.fill('#plusPassword','dummy-passphrase');
     await page.press('#plusPassword','Enter');
   }
   await page.waitForFunction(()=>document.querySelector('#plusAccountStatus')?.textContent.includes('Free account active'));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   log(google?'Google callback':'password','opt-in',remember,'account active');
 }
 try{
   await launch();await login(false,false);await restart(false);
   await login(true,ios);
   const initial=(await db.query('SELECT expires_at FROM remembered_devices')).rows[0];
   assert.ok(initial);
   await new Promise(resolve=>setTimeout(resolve,1200));
   await restart(true);assert.ok(exchanges>=2);
   await restart(true);
   assert.equal(+(await db.query('SELECT expires_at FROM remembered_devices')).rows[0].expires_at,+initial.expires_at);
   await page.tap('#accountOpenSignIn');
   if(ios){page.once('dialog',d=>d.accept());await page.tap('#keepSignedIn');}
   else await page.tap('#plusSignOut');
   await page.waitForFunction(()=>document.querySelector('#plusAccountStatus')?.textContent.includes('Guest mode:'));
   assert.equal((await db.query('SELECT * FROM remembered_devices')).rowCount,0);
   await restart(false);
   await login(true,!ios);await restart(true);
   await db.query("UPDATE remembered_devices SET issued_at=now()-interval '31 days',expires_at=now()-interval '1 day'");
   await restart(false);
   await login(false,false);
   await page.tap('#accountOpenSignIn');
   await Promise.all([page.waitForEvent('domcontentloaded'),page.tap('#keepSignedIn')]);
   await page.waitForFunction(()=>document.querySelector('#plusAccountStatus')?.textContent.includes('Free account active'));
   assert.ok(await page.isChecked('#keepSignedIn'));
   log('enabled from Account');
   await restart(true);
   assert.deepEqual(errors,[]);log('PASS including forced renewal, revocation and expired session');
 }finally{await context?.close();proxy.close();server.close();fs.rmSync(profile,{recursive:true,force:true});}
}
(async()=>{
 try{
   await admin.query('CREATE SCHEMA '+schema);
   for(const f of fs.readdirSync('netlify/database/migrations').sort())await db.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
   const handler=(await import('../netlify/functions/device-session.mjs')).default;
   const plans=(await import('../netlify/functions/household-plans.mjs')).default;
   for(const ios of [true,false]){
     exchanges=0;await db.query('TRUNCATE remembered_devices');await run(ios,handler,plans);
   }
 }finally{await db.end();await admin.query('DROP SCHEMA '+schema+' CASCADE');await admin.end();mock.restoreAll();}
})().catch(e=>{console.error(e.message.slice(0,240),e.stack.split('\n').filter(l=>l.includes('browser-device')).slice(-3));process.exitCode=1;});
