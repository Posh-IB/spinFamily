const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const catalog=require('../assets/local/events.json');
let favorites,picks;
before(async()=>{
  ({favorites}=await import('../server/event-favorites.mjs'));
  ({picks}=await import('../assets/local/picks.mjs'));
});
const id=catalog.events[0].id;
const origin='https://preview.example';
const request=(owner,change,from=origin)=>new Request(origin+'/api/account/event-favorites',{
  method:change?'POST':'GET',headers:{origin:from,'x-spinfamily-account':owner,'content-type':'application/json'},
  body:change?JSON.stringify(change):undefined});
const deps={clock:()=>Date.parse(catalog.reviewedAt),getUser:async()=>({id:'a'}),feed:async()=>null};
test('Authenticated owner only, same-origin writes, no user-defined session IDs or account injection',async()=>{
  let queries=0;
  const run=(req,overrides={})=>favorites(req,{...deps,transaction:async()=>{queries++},...overrides});
  assert.equal((await run(request('a'),{getUser:async()=>null})).status,401);
  assert.equal((await run(request('b',{id,save:true}))).status,409);
  assert.equal((await run(request('a',{id,save:true},'https://other.example'))).status,403);
  assert.equal((await run(request('a',{id,save:true,owner:'b'}))).status,422);
  assert.equal((await run(request('a',{id:'unknown',save:true}))).status,410);
  assert.equal((await run(request('a',{id,save:true}),{clock:()=>Date.parse(catalog.events[0].start)})).status,410);
  assert.equal(queries,0);
  const res=await run(request('a'),{transaction:async()=>{throw Error('db failure')}});
  assert.equal(res.status,503);assert.match(res.headers.get('cache-control'),/no-store/);
});
test('A late save from account A cannot replace the picks of B or a guest',async()=>{
  let subject='a',done;
  const p=picks(()=>subject,()=>{},async(_,opts)=>{
    if(opts.method==='POST')return new Promise(resolve=>{done=resolve});
    return Response.json({ids:['b-pick']});
  });
  p.reset();const pending=p.toggle(id);
  subject='b';p.reset();await p.sync();
  done(Response.json({ids:[id]}));await pending;
  assert.deepEqual([...p.ids],['b-pick']);
  subject=null;p.reset();await p.toggle('guest');
  assert.deepEqual([...p.ids],['guest']);
  subject='a';p.reset();assert.equal(p.ids.size,0);
});
test('Offline save cannot look successful and retry reads back the server state',async()=>{
  let down=true;
  const p=picks(()=> 'a',()=>{},async()=>down?new Response('',{status:503}):Response.json({ids:[id]}));
  p.reset();await p.toggle(id);assert.ok(p.problem);assert.equal(p.ids.size,0);
  down=false;await p.sync();assert.equal(p.problem,'');assert.equal(p.ids.has(id),true);
});
test('Postgres favorites survive reload, isolate two owners, support remove, expiry and account deletion',{skip:!process.env.DATABASE_TEST_URL},async()=>{
  const {Client}=require('pg');
  const db=new Client({connectionString:process.env.DATABASE_TEST_URL});
  await db.connect();
  try{
    await db.query('BEGIN');
    await db.query('CREATE TEMP TABLE account_profiles(identity_subject text primary key)');
    const sql=fs.readFileSync('netlify/database/migrations/20261231024000_local_event_favorites.sql','utf8');
    await db.query(sql.replace('CREATE TABLE','CREATE TEMP TABLE'));
    const now=Date.now();
    const entry={...catalog.events[0],id:'auto-lpl-111',provider:'lpl',imported:true,url:'https://lawrenceburg.librarycalendar.com/event/demo-111',
      start:new Date(now+3600000).toISOString(),end:new Date(now+7200000).toISOString(),reviewedAt:new Date(now).toISOString()};
    const call=async(owner,save)=>{
      const res=await favorites(request(owner,save===undefined?null:{id:entry.id,save}),{getUser:async()=>({id:owner}),
        transaction:async fn=>fn(db),feed:async()=>({checkedAt:entry.reviewedAt,events:[entry],withdrawn:[]})});
      assert.equal(res.status,200);return (await res.json()).ids;
    };
    assert.deepEqual(await call('a',true),[entry.id]);assert.deepEqual(await call('a',true),[entry.id]);
    assert.deepEqual(await call('a'),[entry.id]);assert.deepEqual(await call('b'),[]);
    await call('b',true);assert.deepEqual(await call('a',false),[]);assert.deepEqual(await call('b'),[entry.id]);
    await call('a',true);
    await db.query("UPDATE local_event_favorites SET expires_at=now() WHERE identity_subject='a'");
    assert.deepEqual(await call('a'),[]);
    await db.query("DELETE FROM account_profiles WHERE identity_subject='b'");
    assert.equal((await db.query("SELECT * FROM local_event_favorites WHERE identity_subject='b'")).rowCount,0);
  }finally{await db.query('ROLLBACK');await db.end()}
});
