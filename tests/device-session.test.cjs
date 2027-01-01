const {test,mock}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=process.env.DATABASE_TEST_URL;
let connection;
mock.module('@netlify/database',{namedExports:{getConnectionString:()=>connection}});
const origin='https://app.spinfamilyapp.com';
const cookies='nf_jwt=browser-access; nf_refresh=browser-refresh';
const req=(action,cookie='',subject='fixture',from=origin)=>new Request(origin+'/api/account/device',{
  method:'POST',headers:{cookie,origin:from,'x-spinfamily-device':action,'x-spinfamily-account':subject}
});
test('device grant requires a same-origin request and authenticated browser',async()=>{
 const {deviceSession}=await import('../server/device-session.mjs');
 assert.equal((await deviceSession(req('remember',cookies,'fixture','https://spinfamilyapp.com'))).status,403);
 assert.equal((await deviceSession(req('remember'))).status,401);
 assert.equal((await deviceSession(new Request(origin+'/api/account/device'))).status,405);
 assert.equal((await deviceSession(req('unknown'))).status,400);
 assert.deepEqual(await (await deviceSession(req('restore'))).json(),{remembered:false});
});

test('remembered device database and provider lifecycle',{skip:!url},async t=>{
 const {Pool}=require('pg'),db=new Pool({connectionString:url});
 const schema='device_qa';
 await db.query('CREATE SCHEMA '+schema);
 const scoped=new URL(url);scoped.searchParams.set('options','-c search_path='+schema);
 const pool=new Pool({connectionString:scoped.href});
 for(const f of fs.readdirSync('netlify/database/migrations').sort())await pool.query(fs.readFileSync('netlify/database/migrations/'+f,'utf8'));
 connection=scoped.href;
 const orig=globalThis.fetch;
 const {deviceSession,accountUser}=await import('../server/device-session.mjs');
 let calls=0,subject='fixture',mode='ok',short=true;
 globalThis.fetch=async(target,init)=>{
   assert.equal(new URL(target).origin,origin);
   if(mode==='outage')return new Response('',{status:503});
   if(target.endsWith('/token')){
     if(mode==='deny')return new Response('',{status:400});
     const current=init.body.get('refresh_token');
     assert.ok(current==='browser-refresh'||current==='rotated-'+calls);
     calls++;
     return Response.json({refresh_token:'rotated-'+calls,access_token:'new-access-'+calls,expires_in:short?91:3600});
   }
   assert.ok(target.endsWith('/user'));
   return Response.json({id:init.headers.authorization==='Bearer browser-access'?'fixture':subject});
 };
 const start=async()=>{
   const result=await deviceSession(req('remember',cookies));
   assert.equal(result.status,200);
   const [grant,...clears]=result.headers.getSetCookie();
   assert.match(grant,/^__Host-sfDevice=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=2592000$/);
   assert.equal(clears.length,2);assert.ok(clears.every(c=>c.includes('Max-Age=0')));
   assert.match(result.headers.get('cache-control'),/no-store/);
   const data=await result.json();
   assert.deepEqual(Object.keys(data).sort(),['expires','id','remaining','remembered']);
   assert.ok(data.remaining>2591995000&&data.remaining<=2592000000);
   assert.ok(Math.abs(data.expires-Date.now()-2592000000)<5000);
   return grant.split(';')[0];
 };
 try{
  assert.equal((await deviceSession(req('remember',cookies,'different'))).status,401);
  subject='different';assert.equal((await deviceSession(req('remember',cookies))).status,401);
  subject='fixture';
  const key=await start();
  const stored=(await pool.query('SELECT * FROM remembered_devices')).rows[0];
  assert.equal(stored.key_hash.length,32);assert.ok(!stored.encrypted_session.includes('rotated-'));
  assert.ok(!stored.encrypted_session.includes('new-access-'));
  const before=calls;
  short=false;
  await new Promise(resolve=>setTimeout(resolve,1150));
  const states=await Promise.all(Array.from({length:5},()=>accountUser(req('restore',key))));
  assert.ok(states.every(x=>x.id==='fixture'&&x.expires===+stored.expires_at));assert.equal(calls,before+1);
  mode='outage';assert.equal((await deviceSession(req('restore',key))).status,503);
  mode='ok';assert.equal((await accountUser(req('restore',key))).id,'fixture');
  await pool.query("UPDATE remembered_devices SET issued_at=now()-interval '31 days',expires_at=now()-interval '1 day'");
  assert.equal(await accountUser(req('restore',key)),null);
  assert.equal((await pool.query('SELECT * FROM remembered_devices')).rowCount,0);
  const next=await start();
  assert.equal((await deviceSession(req('forget',next))).status,200);
  assert.equal(await accountUser(req('restore',next)),null);
  const revoked=await start();subject='another';assert.equal(await accountUser(req('restore',revoked)),null);
  subject='fixture';short=true;
  const rejected=await start();
  await new Promise(resolve=>setTimeout(resolve,1150));
  mode='deny';assert.equal(await accountUser(req('restore',rejected)),null);
  mode='ok';assert.equal(await accountUser(req('restore',rejected)),null);
  const gone=await start();
  await pool.query('DELETE FROM account_profiles');
  assert.equal(await accountUser(req('restore',gone)),null);
 }finally{
  globalThis.fetch=orig;await pool.end();await db.query('DROP SCHEMA '+schema+' CASCADE');await db.end();mock.restoreAll();
 }
});
