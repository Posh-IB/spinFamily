// Session times are ISO timestamps with explicit offsets. All calendar filters use Eastern time.
const day = 86400000;
export const counties = {Hamilton:'OH',Butler:'OH',Warren:'OH',Clermont:'OH',Boone:'KY',Campbell:'KY',Kenton:'KY',Dearborn:'IN'};
export const bands = [[0,2],[3,5],[6,8],[9,12],[13,17]];
const format = options => new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',...options});
const date = format({month:'short',day:'numeric',weekday:'short'});
const clock = format({hour:'numeric',minute:'2-digit'});
export const label = x => date.format(Date.parse(x));
export const times = e => [e.start,e.end].map(x=>clock.format(Date.parse(x))).join(' – ')+' ET';
export const localDay = ms => new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',month:'2-digit',day:'2-digit',year:'numeric'}).format(ms);
export const normalize = value => value.toLowerCase().replace(/theater/g,'theatre').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const timestamp = x=>typeof x==='string' && /(?:Z|[+-]\d\d:\d\d)$/.test(x) ? Date.parse(x) : NaN;
export function available(catalog, now) {
  const seen = new Set();
  return catalog.events.filter(e=>{
    const checked=timestamp(e.reviewedAt??catalog.reviewedAt), start=timestamp(e.start);
    if(!(checked<=now && now<checked+30*day && now<start && start<timestamp(e.end)))return false;
    if(e.cutoff!==undefined && !(now<timestamp(e.cutoff)))return false;
    if(e.withdrawn || !catalog.providers[e.provider] || seen.has(e.id))return false;
    seen.add(e.id);
    return true;
  }).sort((a,b)=>timestamp(a.start)-timestamp(b.start));
}
export function matches(provider,event,filters,domains) {
  if(filters.county && filters.county!==provider.county)return false;
  if(filters.kind && filters.kind!==provider.kind)return false;
  const topics=event?.topics??provider.topics;
  if(filters.topic && !topics.includes(Number(filters.topic)))return false;
  if(event){
    if(filters.day && localDay(timestamp(event.start))!==filters.day)return false;
    const price=event.fee==='Free'?'free':event.fee?'paid':'unknown';
    if(filters.fee && filters.fee!==price)return false;
    if(filters.ages?.length && !filters.ages.every(i=>{
      const [lo,hi]=bands[i];
      return event.age && event.age[0]<=hi && event.age[1]>=lo;
    }))return false;
  }
  const words=normalize([provider.name,provider.kind,provider.county,...topics.map(i=>domains[i]),
    event?.title,event?.audience,event?.place,event?.info].join(' '));
  return normalize(filters.query||'').trim().split(/\s+/).every(term=>words.includes(term));
}
const iso = dt=>new Date(dt).toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
function fold(line){
  let result='',size=0;
  const enc=new TextEncoder();
  for(const ch of line){
    const n=enc.encode(ch).length;
    if(size+n>75){result+='\r\n ';size=1}
    result+=ch;size+=n;
  }
  return result;
}
export function calendar(event,provider,now){
  const clean=x=>x.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,'\\$&');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SpinFamily//Local events//EN','BEGIN:VEVENT',
    'UID:'+event.id+'@spinfamilyapp.com','DTSTAMP:'+iso(now),'DTSTART:'+iso(event.start),
    'DTEND:'+iso(event.end),'STATUS:TENTATIVE','SUMMARY:'+clean(event.title),
    'LOCATION:'+clean(event.place+' · '+provider.name),
    'DESCRIPTION:'+clean('Check registration and changes with the organizer. No reservation made. '+event.info+' '+event.url),
    'URL:'+event.url,'END:VEVENT','END:VCALENDAR',''].map(fold).join('\r\n');
}

// Prefer the reviewed copy for identical sessions. A source cancellation wins.
// A moved time keeps the stable ID but requires a new save before syncing.
export function combine(catalog,feed,now){
  const age=now-Date.parse(feed?.checkedAt);
  if(!(age>=-60000&&age<24*3600000)||!Array.isArray(feed.events)||!Array.isArray(feed.withdrawn))return catalog;
  const canonical=url=>url.replace(/\/$/,'');
  const withdrawn=new Set(feed.withdrawn.map(canonical));
  const items=catalog.events.filter(e=>!withdrawn.has(canonical(e.url)));
  const seen=new Map(items.map((e,i)=>[canonical(e.url),i]));
  for(const e of feed.events){
    const p=catalog.providers[e.provider];
    if(!p||!e.imported||!/^auto-[a-z0-9-]+$/.test(e.id)||withdrawn.has(canonical(e.url)))continue;
    try{if(new URL(e.url).origin!==new URL(p.url).origin)continue}catch{continue}
    const key=canonical(e.url),i=seen.get(key);
    if(i!==undefined){
      const old=items[i];
      if(old.calendar||old.imported||old.withdrawn||old.cutoff&&Date.parse(old.cutoff)<=now)continue;
      if(Date.parse(old.start)!==Date.parse(e.start)||Date.parse(old.end)!==Date.parse(e.end)){
        items[i]={...old,withdrawn:true};
      }
      continue;
    }
    seen.set(key,items.length);items.push(e);
  }
  return {...catalog,events:items};
}
