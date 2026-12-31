// Fixed public calendars only. Never forward browser headers, identifiers, filters or cookies.
export const sources={
  lpl:'https://lawrenceburg.librarycalendar.com/events/upcoming',
  lane:'https://www.lanepl.org/events/upcoming',
  clparks:'https://www.clermontparks.org/events/'
};
const entities={amp:'&',apos:"'",quot:'"',nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘'};
function plain(html){
  return html.replace(/<[^>]{0,3000}>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi,(_,k)=>{
    if(k[0]!=='#')return entities[k]||' ';
    const code=k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
    return code>31&&code<=0x10ffff?String.fromCodePoint(code):' ';
  }).replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim();
}
const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'});
function stamp(date,h,m,period){
  const hour=Number(h)%12+(/p/i.test(period)?12:0);
  if(h<1||h>12||m>59)return;
  const values=[+date[3],month.indexOf(date[1].slice(0,3))+1,+date[2],hour,+m];
  // Reverse-check the wall clock. Reject nonexistent or ambiguous DST times.
  const options=[4,5].map(offset=>Date.UTC(values[0],values[1]-1,values[2],hour+offset,+m))
    .filter(ms=>{
      const row=Object.fromEntries(eastern.formatToParts(ms).map(p=>[p.type,+p.value]));
      return ['year','month','day','hour','minute'].every((key,i)=>row[key]===values[i]);
    });
  if(options.length===1)return new Date(options[0]).toISOString();
}
const datePattern=/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(20\d\d)\b/g;
const range=/\b(\d{1,2}):(\d\d)\s*(am|pm)\s*[–—-]\s*(\d{1,2}):(\d\d)\s*(am|pm)\b/i;
function topics(title,park){
  const labels=[/lego|duplo|brick/i,/theat|drama/i,/music|singing/i,/dance/i,/science|stem/i,/coding/i,/gam|chess|minecraft/i,/craft|paint|art\b/i,/book|read|story|tales/i,/hike|sport/i,/park|outdoor|nature|bird/i];
  const ids=labels.flatMap((r,i)=>r.test(title)?[i]:[]);
  return ids.length?ids:[park?10:12];
}
export function parseCalendar(provider,html,now){
  const base=new URL(sources[provider]),park=provider==='clparks';
  html=html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  const rows=[],withdrawn=[],links=[];
  for(const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    let url;
    try{url=new URL(m[1],base)}catch{continue}
    if(url.origin!==base.origin||url.username||url.password)continue;
    if(!(park?/^\/events\/event\/[a-z0-9-]+\/20\d\d-\d\d-\d\d\/?$/i:/^\/event\/[a-z0-9-]+-\d+\/?$/i).test(url.pathname))continue;
    const title=plain(m[2]);
    if(!title||/^(find out more|read more|more info|register|view event)/i.test(title))continue;
    links.push({title,url:url.origin+url.pathname,index:m.index,after:m.index+m[0].length});
  }
  for(const [i,item] of links.slice(0,100).entries()){
    const {title,url,index,after}=item;
    const text=plain(html.slice(after,Math.min(links[i+1]?.index??html.length,after+9000)));
    if(/\b(cancelled|canceled|postponed|registration (?:is )?closed|waitlist(?:ed)?|event (?:is )?full|no seats remaining)\b/i.test(title+' '+text)){
      withdrawn.push(url);continue;
    }
    const date=park?[...text.matchAll(datePattern)][0]:[...plain(html.slice(Math.max(0,index-1200),index)).matchAll(datePattern)].at(-1);
    const time=text.match(range);
    if(!date||!time||time.index>100||title.length>110||/\b(?:closing|closed|adults only|21\+|18\+)\b/i.test(title))continue;
    const start=stamp(date,...time.slice(1,4)),end=stamp(date,...time.slice(4));
    if(!start||!end||Date.parse(start)<=now||Date.parse(start)>now+30*86400000||!(end>start)||Date.parse(end)-Date.parse(start)>8*3600000)continue;
    let place,audience,age=null;
    if(park){
      if(!/\b(kids|family|families|teens|children|all ages|jr\.? naturalists|ages? (?:[1-9]|1[0-7])\b)/i.test(title+' '+text))continue;
      const day=[date[3],String(month.indexOf(date[1].slice(0,3))+1).padStart(2,'0'),date[2].padStart(2,'0')].join('-');
      if(!url.includes('/'+day))continue;
      place='See park listing for location';
      audience='Check ages and supervision';
    }else{
      place=text.match(/Library Branch:\s*(.{2,85}?)\s+(?:Room|Age Group|Program Type|Registration|Program Description):/i)?.[1];
      audience=text.match(/Age Group:\s*(.{2,90}?)\s+(?:Program Type:|Registration|Program Description:|Disclaimer|Event Details:)/i)?.[1];
      if(!place||!audience||!/\b(everyone|all ages|family|families|teens?|tweens?|youth|children|schoolage|school age|preschool|babies|toddlers?|kids)\b/i.test(audience))continue;
      if(/^(everyone|all ages)$/i.test(audience))age=[0,17];
    }
    const key=park?url.split('/event/')[1].replaceAll('/','-').replace(/-$/,''):url.match(/-(\d+)\/?$/)[1];
    if(key.length>88)continue;
    rows.push({provider,id:'auto-'+provider+'-'+key.toLowerCase(),url,title,start,end,place,audience,age,topics:topics(title,park),
      info:(/registration required|registration is required/i.test(text)?'Registration required. ':'')+'Confirm details and availability with the organizer.',
      imported:true,reviewedAt:new Date(now).toISOString()});
  }
  return {events:rows,withdrawn,links:links.length};
}
async function request(provider,now,fetcher){
  const res=await fetcher(sources[provider],{signal:AbortSignal.timeout(4500),redirect:'error',credentials:'omit',
    headers:{accept:'text/html','user-agent':'SpinFamily community calendar (+https://app.spinfamilyapp.com)'}});
  if(!res.ok||!res.headers.get('content-type')?.includes('text/html'))throw Error('source unavailable');
  let bytes=0,html='';
  const decoder=new TextDecoder();
  for await(const part of res.body){
    if((bytes+=part.length)>1800000)throw Error('oversized');
    html+=decoder.decode(part,{stream:true});
  }
  return parseCalendar(provider,html+decoder.decode(),now);
}
export async function ingest(now=Date.now(),fetcher=fetch){
  const events=[],withdrawn=[],status={};
  await Promise.all(Object.keys(sources).map(async provider=>{
    try{
      const result=await request(provider,now,fetcher);
      events.push(...result.events);withdrawn.push(...result.withdrawn);
      status[provider]={links:result.links,accepted:result.events.length};
    }catch{status[provider]={unavailable:true}}
  }));
  return {checkedAt:new Date(now).toISOString(),events,withdrawn,status};
}
let pending,until=0;
export function currentFeed(){
  if(!pending||Date.now()>until){until=Date.now()+30*60000;pending=ingest()}
  return pending;
}
