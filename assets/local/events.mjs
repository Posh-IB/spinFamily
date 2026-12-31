import {picks} from './picks.mjs';
import {combine,available,bands,calendar,counties,label,localDay,matches,normalize,times} from './catalog.mjs';

const read=async file=>{
  const res=await fetch(new URL(file,import.meta.url),{credentials:'same-origin',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('Missing local catalog');
  return res.json();
};
const el=(tag,text,cls)=>{
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(cls)node.className=cls;
  return node;
};
function button(text,action){
  const b=el('button',text);
  b.type='button';
  b.onclick=action;
  return b;
}
function source(title,url){
  const a=el('a',title+' ↗');
  a.href=url;
  a.rel='noopener noreferrer';
  a.target='_blank';
  return a;
}
export async function mount(dialog,body){
  const [curated,atlas]=await Promise.all([read('events.json'),read('interests.json')]);
  let catalog=curated, fetched=0, sources=0;
  async function updateFeed(){
    if(Date.now()-fetched<15*60000)return;
    fetched=Date.now();
    let feed;
    try{
      const res=await fetch('/api/local/events',{credentials:'same-origin',signal:AbortSignal.timeout(6000)});
      if(res.ok)feed=await res.json();
    }catch{}
    if(!feed||!Object.values(feed.status??{}).some(x=>x.links)){
      try{feed=await read('imported.json')}catch{}
    }
    catalog=combine(curated,feed,Date.now());
    sources=catalog===curated?0:Object.values(feed.status??{}).filter(x=>x.links).length;
    if(dialog.open)render();
  }
  const domains=Object.keys(atlas);
  const providers=Object.values(catalog.providers);
  const ideaCount=Object.values(atlas).flat().length;
  const owner=()=>window.spinFamilyFavoriteOwner?.()??null;
  const account=picks(owner,()=>{if(dialog.open)render()});
  account.reset();
  const shortlist=account.ids;
  let mode='Events', limit=8;
  body.innerHTML=`
    <nav aria-label="Local discovery"></nav>
    <div class="local-tools">
      <input type="search" maxlength="80" aria-label="Search local events" placeholder="Search LEGO, storytime, theatre…" autocomplete="off">
      <button type="button" aria-expanded="false" aria-controls="localFilters" id="toggleLocal">Filters</button>
      <button type="button" id="clearLocal">Reset</button>
    </div>
    <section id="localFilters" hidden>
      <label data-place>County<select id="area"><option value="">All counties</option></select></label>
      <label data-place>Type<select id="kind"><option value="">All types</option></select></label>
      <label>Interest<select id="subject"><option value="">All interests</option></select></label>
      <label data-session>Day (Eastern)<input type="date" id="eventDate"></label>
      <fieldset data-session><legend>Age groups · match each selected group</legend>
        <div id="ageBands"></div>
        <p>Each group must overlap the posted ages. Grade-only listings stay hidden. Check exact ages, grades and adult requirements.</p>
      </fieldset>
      <label data-session>Price<select id="localFee"><option value="">Any price</option><option value="free">Listed as free</option><option value="paid">Listed price</option><option value="unknown">Check price</option></select></label>
    </section>
    <div class="local-summary"><strong role="status"></strong><span></span></div>
    <p id="localNote"></p>
    <div id="favoriteState"><span role="status"></span> <button type="button" hidden>Retry sync</button></div>
    <div id="localJoin" hidden></div>
    <div id="localGrid"></div>
    <button type="button" id="moreLocal">Show more</button>
    <p class="local-foot">For parents and guardians. Check registration, price, accessibility and cancellations with the organizer. Saving a pick or adding it to a calendar does not reserve a spot.</p>`;
  const $=s=>body.querySelector(s);
  const area=$('#area'), kind=$('#kind'), subject=$('#subject'), day=$('#eventDate'), query=$('input[type=search]');
  const grid=$('#localGrid'), filters=$('#localFilters'), toggle=$('#toggleLocal'), more=$('#moreLocal');
  const ages=bands.map(([lo,hi])=>{
    const label=el('label'),input=el('input');
    input.type='checkbox';
    label.append(input,' '+lo+'–'+hi);
    $('#ageBands').append(label);
    return input;
  });
  for(const [county,state] of Object.entries(counties))area.add(new Option(county+', '+state,county));
  for(const type of [...new Set(providers.map(p=>p.kind))].sort())kind.add(new Option(type,type));
  domains.forEach((name,i)=>subject.add(new Option(name,String(i))));
  const tabs=['Events','Programs','Interests','My picks'].map(name=>{
    const b=button(name,()=>select(name));
    $('nav').append(b);
    return {name,b};
  });
  function expand(open){
    filters.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
  }
  function reset(){
    query.value=area.value=kind.value=subject.value=day.value=$('#localFee').value='';
    for(const input of ages)input.checked=false;
    limit=8;
  }
  function select(name){
    mode=name;
    reset();
    expand(false);
    render();
    body.scrollTop=0;
  }
  function describe(e,p){
    const item=el('article');
    const top=el('div',null,'local-top');
    top.append(el('span',e?label(e.start):p.kind),el('span',p.county+', '+counties[p.county]));
    item.append(top,el('h3',e?e.title:p.name));
    if(e){
      item.append(el('b',times(e)),el('p',e.place+' · '+p.name),el('strong',e.audience+' · '+(e.fee||'Check price')),el('p',(e.imported?'Calendar import · ':'')+e.info));
    }else{
      item.append(el('p',p.topics.map(i=>domains[i]).join(' · ')));
    }
    const actions=el('div',null,'local-actions');
    actions.append(source(e?(e.calendar?'See calendar':'Event details'):'Visit provider',e?.url??p.url));
    if(e){
      const saved=shortlist.has(e.id);
      const save=button(saved?'Remove':'Save',async()=>{
        if(!available(catalog,Date.now()).some(x=>x.id===e.id)){render();return}
        const previous=owner();
        await account.toggle(e.id);
        if(!dialog.open||owner()!==previous)return;
        if(account.problem){$('#favoriteState button').focus();return}
        const next=Array.from(grid.querySelectorAll('[data-pick]')).find(b=>b.dataset.pick===e.id);
        (next??tabs[3].b).focus({preventScroll:true});
      });
      save.dataset.pick=e.id;
      save.disabled=!!(account.busy||account.problem);
      save.setAttribute('aria-label',(saved?'Remove ':'Save ')+e.title+' · '+e.place);
      save.setAttribute('aria-pressed',String(saved));
      const download=button('Calendar',()=>{
        const now=Date.now();
        if(!available(catalog,now).some(x=>x.id===e.id)){render();return}
        const a=el('a');
        a.href=URL.createObjectURL(new Blob([calendar(e,p,now)],{type:'text/calendar;charset=utf-8'}));
        a.download=e.id+'.ics';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      });
      download.setAttribute('aria-label','Calendar file for '+e.title+' · '+e.place);
      actions.append(save,download);
    }
    item.append(actions);
    return item;
  }
  let liveKey;
  const key=(live,now)=>localDay(now)+'/'+live.map(e=>e.id).join('/');
  function render(){
    const now=Date.now(), live=available(catalog,now);
    liveKey=key(live,now);
    const countSaved=live.filter(e=>shortlist.has(e.id)).length;
    $('#favoriteState span').textContent=account.problem||(account.busy?'Syncing picks…':account.subject?'Upcoming picks sync to your account.':'Guest picks clear on reload or sign-in. Sign in before saving to sync across devices.');
    $('#favoriteState button').hidden=!account.problem;
    const ideas=mode==='Interests', directory=mode==='Programs', saved=mode==='My picks';
    day.min=localDay(now);
    const f={county:area.value,topic:subject.value,kind:kind.value,query:query.value,day:day.value,
      fee:$('#localFee').value,ages:ages.flatMap((box,i)=>box.checked?[i]:[])};
    for(const {name,b} of tabs){
      b.setAttribute('aria-pressed',String(name===mode));
      if(name==='My picks')b.textContent=name+' ('+countSaved+')';
    }
    for(const x of filters.querySelectorAll('[data-place]'))x.hidden=ideas;
    for(const x of filters.querySelectorAll('[data-session]'))x.hidden=ideas||directory;
    const join=$('#localJoin');
    join.hidden=!saved;
    join.replaceChildren();
    if(saved){
      if(!account.subject){
        for(const id of ['accountOpenSignIn','accountOpenCreate']){
          const entry=document.getElementById(id);
          if(entry&&!entry.hidden&&!entry.disabled)join.append(button(entry.textContent,()=>{
            dialog.close();
            const panel=document.getElementById('plusAccountPanel');
            if(!panel.hidden)document.getElementById('accountClose').click();
            entry.click();
          }));
        }
      }else{
        const monthly=document.getElementById('plusMonthly'),annual=document.getElementById('plusAnnual');
        if(monthly&&!monthly.hidden&&annual&&!annual.hidden){
          join.append(el('p','Favorites are free. Add custom activities with Plus for $7 monthly or $75 yearly.'),button('View Plus options',()=>{
            dialog.close();
            if(document.getElementById('plusAccountPanel').hidden)document.getElementById('accountOpenSignIn').click();
            monthly.focus();
          }));
        }
      }
    }
    const count=[f.county,f.topic,f.kind,f.day,f.fee,...f.ages.map(String)].filter(Boolean).length;
    toggle.textContent='Filters'+(count?' ('+count+')':'');
    query.placeholder=ideas?'Search '+ideaCount+' ideas…':directory?'Search programs and providers…':'Search LEGO, storytime, theatre…';
    query.setAttribute('aria-label','Search '+mode.toLowerCase());
    let cards=[];
    if(ideas){
      domains.forEach((domain,i)=>{
        if(f.topic && Number(f.topic)!==i)return;
        const group=atlas[domain].filter(x=>normalize(domain+' '+x).includes(normalize(f.query.trim())));
        if(!group.length)return;
        cards.push(()=>{
          const item=el('article');
          item.append(el('h3',domain),el('p',group.join(' · ')));
          for(const name of ['Events','Programs']){
            const b=button('Related '+name.toLowerCase(),()=>{
              select(name);subject.value=String(i);expand(true);render();subject.focus();
            });
            item.append(b);
          }
          return item;
        });
      });
    }else if(directory){
      cards=providers.filter(p=>matches(p,null,f,domains)).map(p=>()=>describe(null,p));
    }else{
      cards=live.filter(e=>(!saved||shortlist.has(e.id))&&matches(catalog.providers[e.provider],e,f,domains))
        .map(e=>()=>describe(e,catalog.providers[e.provider]));
    }
    const unit=ideas?'interest group':directory?'provider':saved?'pick':'upcoming event';
    $('.local-summary strong').textContent=cards.length+' '+unit+(cards.length===1?'':'s');
    $('.local-summary span').textContent=ideas?ideaCount+' ideas · ages 0–17':'Reviewed '+label(catalog.reviewedAt);
    $('#localNote').textContent=ideas?'Ideas to explore together. Related results match the wider interest group.':
      directory?'Official calendars, classes and passes. Check dates and eligibility directly.':
      saved?'Download a calendar file to keep a reminder.':
      'Times are Eastern. Confirm space with the organizer.';
    if(!directory&&!ideas)$('#localNote').textContent+=sources?' Updated from '+sources+' public calendar'+(sources===1?'':'s')+'.':' Showing reviewed listings.';
    grid.replaceChildren(...cards.slice(0,limit).map(make=>make()));
    if(!cards.length){
      const empty=el('article',null,'local-empty');
      empty.append(el('h3',saved&&!countSaved?'Save an event to see it here':'No matches here yet'),
        el('p','Try a different filter or browse a provider calendar.'));
      if(!directory&&!ideas)empty.append(button('Browse programs',()=>{
        const county=area.value;
        select('Programs');area.value=county;expand(!!county);render();tabs[1].b.focus();
      }));
      empty.append(button('All events',()=>{select('Events');tabs[0].b.focus()}));
      grid.append(empty);
    }
    if(!ideas && !directory && !saved && f.query.trim()){
      const related=providers.filter(p=>matches(p,null,f,domains));
      if(related.length){
        const b=button('See matching programs ('+related.length+')',()=>{
          select('Programs');
          query.value=f.query;area.value=f.county;kind.value=f.kind;subject.value=f.topic;
          expand(!!(f.county||f.kind||f.topic));render();tabs[1].b.focus();
        });
        grid.append(b);
      }
    }
    more.hidden=cards.length<=limit;
  }
  toggle.onclick=()=>expand(filters.hidden);
  $('#clearLocal').onclick=()=>{reset();render();query.focus()};
  more.onclick=()=>{
    const first=limit;limit+=8;render();
    grid.children[first]?.querySelector('a,button')?.focus();
  };
  body.addEventListener('input',()=>{limit=8;render()});
  $('#favoriteState button').onclick=()=>account.sync();
  function boundary(){
    account.reset();
    select('Events');
    if(dialog.open)void account.sync();
  }
  window.addEventListener('spinfamily:account',boundary);
  window.addEventListener('spinfamily:entitlement',()=>{
    if(owner()!==account.subject)boundary();else if(dialog.open)render();
  });
  window.addEventListener('pagehide',()=>{if(account.subject)boundaryOnHide()});
  function boundaryOnHide(){
    account.reset();select('Events');
  }
  window.addEventListener('pageshow',e=>{if(e.persisted&&dialog.open)void account.sync()});
  let timer;
  function update(){
    const now=Date.now();
    if(dialog.open&&!document.hidden)void updateFeed();
    if(dialog.open && key(available(catalog,now),now)!==liveKey)render();
  }
  const refresh=()=>{
    if(owner()!==account.subject)boundaryOnHide();
    render();
    void account.sync();
    clearInterval(timer);
    void updateFeed();
    timer=setInterval(update,30000);
  };
  dialog.addEventListener('close',()=>clearInterval(timer));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){update();if(dialog.open)void account.sync()}});
  return refresh;
}
