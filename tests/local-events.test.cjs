const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const catalog=require('../assets/local/events.json');
const atlas=require('../assets/local/interests.json');
const domains=Object.keys(atlas), reviewed=Date.parse(catalog.reviewedAt);
const event=catalog.events[0],provider=catalog.providers[event.provider];
let model;
before(async()=>{model=await import('../assets/local/catalog.mjs')});

test('Interest groups represent distinct ideas without creating sessions',()=>{
  assert.equal(domains.length,18);
  const ideas=Object.values(atlas).flat();
  assert.equal(ideas.length,252);
  assert.equal(new Set(ideas).size,252);
});
test('Every county has a library, every source uses HTTPS and event links stay on the organizer domain',()=>{
  const host=url=>{
    const u=new URL(url);
    assert.equal(u.protocol,'https:');
    assert.equal(u.username+u.password,'');
    return u.hostname.replace(/^www\./,'');
  };
  const libraries=new Set();
  for(const p of Object.values(catalog.providers)){
    assert.ok(Object.hasOwn(model.counties,p.county));
    assert.ok(p.name&&p.kind&&host(p.url));
    if(p.kind==='Library')libraries.add(p.county);
  }
  assert.deepEqual(libraries,new Set(Object.keys(model.counties)));
  for(const e of catalog.events){
    assert.equal(host(e.url),host(catalog.providers[e.provider].url));
    assert.match(e.id,/^[a-z0-9-]+$/);
    assert.ok(e.place&&e.info&&e.audience&&e.title);
    if(e.age)assert.ok(e.age.length===2&&e.age.every(Number.isInteger)&&e.age[0]>=0&&e.age[0]<=e.age[1]);
    for(const stamp of [e.start,e.end,...(e.cutoff?[e.cutoff]:[])])assert.match(stamp,/T\d\d:\d\d:\d\d-0[45]:00$/);
    if(e.cutoff)assert.ok(Date.parse(e.cutoff)<=Date.parse(e.start));
  }
  for(const x of [...Object.values(catalog.providers),...catalog.events]){
    assert.ok(x.topics.length&&x.topics.every(i=>Number.isInteger(i)&&domains[i]));
  }
});
test('Session identity, cutoff and date ordering',()=>{
  const rows=model.available(catalog,reviewed);
  assert.equal(rows.length,catalog.events.length);
  assert.equal(new Set(rows.map(x=>[x.provider,x.place,x.title,x.start].join('|'))).size,rows.length);
  assert.deepEqual(rows.map(x=>Date.parse(x.start)),rows.map(x=>Date.parse(x.start)).sort((a,b)=>a-b));
  for(const e of rows){
    const until=Date.parse(e.cutoff||e.start);
    assert.ok(model.available(catalog,until-1).includes(e));
    assert.ok(!model.available(catalog,until).includes(e));
  }
});
test('Reject duplicate, withdrawn, future-review, stale, malformed and orphan sessions',()=>{
  const check=(patch,now=reviewed)=>model.available({...catalog,events:[{...event,...patch}]},now).length;
  assert.equal(model.available({...catalog,events:[event,event]},reviewed).length,1);
  for(const bad of [{withdrawn:true},{provider:'missing'},{start:'2027-01-04T14:30:00'},{end:event.start},{cutoff:'bad'},{reviewedAt:'bad'}])assert.equal(check(bad),0);
  assert.equal(check({},reviewed-1),0);
  assert.equal(check({reviewedAt:new Date(reviewed-30*86400000).toISOString()}),0);
});
test('Multi-age groups must each overlap. No age or fee inference from the title',()=>{
  const match=(patch,filters)=>model.matches(provider,{...event,...patch},filters,domains);
  assert.equal(match({age:[5,12]},{ages:[0,4]}),false);
  assert.equal(match({age:[5,12]},{ages:[1,2,3]}),true);
  assert.equal(match({age:null},{ages:[1]}),false);
  assert.equal(match({fee:undefined},{fee:'free'}),false);
  assert.equal(match({fee:undefined},{fee:'unknown'}),true);
  assert.equal(match({fee:'$12 per seat'},{fee:'paid'}),true);
  assert.equal(match({fee:'Free'},{fee:'free'}),true);
});
test('Local calendar dates use Eastern time even after midnight UTC. Search understands theater spelling',()=>{
  assert.equal(model.localDay(Date.parse('2027-01-06T03:30Z')),'2027-01-05');
  assert.equal(model.localDay(Date.parse('2027-07-06T04:30Z')),'2027-07-06');
  assert.ok(model.matches(catalog.providers.tct,null,{query:'theater',county:'Hamilton'},domains));
  assert.ok(!model.matches(catalog.providers.tct,null,{kind:'Library'},domains));
  assert.ok(model.matches(provider,{...event,topics:[0]},{topic:'0'},domains));
});
test('Calendar is tentative, folds UTF-8 safely, escapes text and never includes an attendee',()=>{
  const text=model.calendar({...event,title:'Arts, music; 🎨'.repeat(15)+'\nATTENDEE:example'},provider,reviewed);
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(text.split('\r\n').every(x=>Buffer.byteLength(x)<=75));
  const unfolded=text.replace(/\r\n /g,'');
  assert.ok(unfolded.includes('STATUS:TENTATIVE'));
  assert.ok(unfolded.includes('Arts\\, music\\; 🎨'));
  assert.ok(unfolded.includes('URL:'+event.url));
  assert.doesNotMatch(unfolded,/^ATTENDEE:/m);
});
