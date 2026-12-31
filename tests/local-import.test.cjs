const {test,before}=require('node:test');
const assert=require('node:assert/strict');
const catalog=require('../assets/local/events.json');
const now=Date.parse('2026-12-31T16:01Z');
const link='<span>Jan 5 2027 Tue</span><a href="/event/game-night-777">Game &amp; Craft</a> 4:00pm–7:30pm Library Branch: Lawrenceburg Public Library Room: A Age Group: Teens Program Type: Game';
let parseCalendar,ingest,combine;
before(async()=>{
  ({parseCalendar,ingest}=await import('../server/local-events.mjs'));
  ({combine}=await import('../assets/local/catalog.mjs'));
});
test('Only first-party, upcoming, family-oriented, timed listings become events',()=>{
  const r=parseCalendar('lpl',link,now).events[0];
  assert.equal(r.title,'Game & Craft');assert.equal(r.start,'2027-01-05T21:00:00.000Z');
  assert.equal(r.end,'2027-01-06T00:30:00.000Z');assert.equal(r.id,'auto-lpl-777');
  assert.equal(r.place,'Lawrenceburg Public Library');assert.equal(r.age,null);
  for(const html of [link.replace('Teens','New Adult'),link.replace('/event/','https://example.org/event/'),link.replace('2027','2026'),link.replace('4:00pm','All day'),link+' Waitlist',link+' Canceled']){
    assert.equal(parseCalendar('lpl',html,now).events.length,0);
  }
  const park='<a href="/events/event/kids-trail/2027-01-08/">Kids trail</a>Jan 8, 2027 10:30 am - 12:00 pm Open to families';
  assert.equal(parseCalendar('clparks',park,now).events[0].start,'2027-01-08T15:30:00.000Z');
});
test('Outages stay isolated, redirected sources are refused, curated rows survive and stale additions expire',async()=>{
  const feed=await ingest(now,async(url,opts)=>{
    assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
    if(!url.includes('lawrenceburg'))throw Error('down');
    return new Response(link,{headers:{'content-type':'text/html'}});
  });
  assert.equal(feed.events.length,1);assert.ok(feed.status.lane.unavailable);
  const n=catalog.events.length;
  feed.events.push(feed.events[0]);
  assert.equal(combine(catalog,feed,now).events.length,n+1);
  assert.equal(combine(catalog,feed,now+86400000),catalog);
  feed.withdrawn=[catalog.events[0].url,feed.events[0].url];
  assert.equal(combine(catalog,feed,now).events.length,n-1);
});
