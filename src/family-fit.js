/* SpinFamily Family Fit engine (SF-FPE-001 F1–F4).
 * Pure, deterministic, dependency-free. Runs in the browser as a classic script
 * (window.SpinFamilyFit) and in Node tests via require().
 *
 * Rules this module must keep:
 *  - Hard constraints exclude; they are never silently relaxed.
 *  - Unknown metadata is unknown: it never passes a strict budget, setting, energy or age filter.
 *  - No weather, venue hours, live prices or travel times are invented.
 *  - Bedtime routine is always last when present.
 *  - Quick Spin keeps the established exact two-hour plan.
 */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.SpinFamilyFit=factory();
})(typeof self!=='undefined'?self:this,function(){
 'use strict';
 const CATEGORIES=['chore','outdoor','family','selfcare'];
 const LABELS={chore:'At Home',outdoor:'Out & About',family:'Creative',selfcare:'Relax & Unwind'};
 const BEDTIME='Early bedtime routine';
 const ENERGY_RANK={low:1,medium:2,high:3};
 const WINDOWS=[30,60,90,120];
 const QUICK_WINDOW=120;

 // Conservative metadata for the existing curated catalog. Cost is 0 only where the
 // activity needs nothing beyond ordinary household items; otherwise it is unknown (null).
 // setting: 'home' | 'out'. Age suitability is not established for any item (null).
 const CURATED=[
  ['chore','🧹','Clean the kitchen',20,'medium','home',0,''],
  ['chore','🧺','Fold a laundry load',15,'low','home',0,''],
  ['chore','🧸','Organize toys',20,'medium','home',0,''],
  ['chore','✨','Wipe counters',10,'low','home',0,''],
  ['chore','🧽','Quick room reset',15,'medium','home',0,''],
  ['chore','🍳','Cook together',40,'medium','home',null,'Ingredients you have or buy'],
  ['outdoor','🚶','Take a family walk',30,'medium','out',0,'Comfortable shoes'],
  ['outdoor','🌳','Visit the park',45,'high','out',null,'Check park hours and travel time yourself'],
  ['outdoor','🌱','Tend the garden',30,'medium','home',0,'A garden or house plants'],
  ['outdoor','🚲','Family bike ride',40,'high','out',0,'Bikes and helmets'],
  ['outdoor','🌙','Go stargazing',20,'low','out',0,'A clear sky — check the weather yourself'],
  ['family','🎲','Play a board game',45,'medium','home',0,'A game you own'],
  ['family','📚','Read a story together',25,'low','home',0,'A book'],
  ['family','🎨','Arts and crafts',35,'medium','home',null,'Craft supplies'],
  ['family','✍️','Journal or draw',20,'low','home',0,'Paper and pencils'],
  ['selfcare','📖','Quiet reading',30,'low','home',0,'Books'],
  ['selfcare','🧘','Family breathing break',15,'low','home',0,''],
  ['selfcare','🛁','Wind-down bath',30,'low','home',0,''],
  ['selfcare','😴',BEDTIME,45,'low','home',0,''],
  ['selfcare','🎬','Family movie night',90,'low','home',null,'A movie you can access']
 ].map(([category,icon,name,duration,energy,setting,costCents,prep])=>({
  category,icon,name,duration,energy,setting,costCents,prep,ages:null,source:'curated'
 }));

 function customActivity(x){
  // Custom activities only carry a name and category in the browser; everything else is unknown.
  return {category:x.category,icon:'⭐',name:String(x.name),duration:20,energy:null,setting:null,
   costCents:null,prep:'',ages:null,source:'custom'};
 }
 function catalog(custom){
  const list=CURATED.map(a=>({...a}));
  const names=new Set(list.map(a=>a.name.toLowerCase()));
  for(const x of Array.isArray(custom)?custom.slice(0,20):[]){
   if(!x||typeof x.name!=='string'||!CATEGORIES.includes(x.category))continue;
   const key=x.name.trim().toLowerCase();if(!key||names.has(key))continue;
   names.add(key);list.push(customActivity(x));
  }
  return list;
 }

 function normalize(input){
  const i=input&&typeof input==='object'?input:{};
  const mode=i.mode==='guided'?'guided':'quick';
  if(mode==='quick')return {mode,windowMinutes:QUICK_WINDOW,energy:'any',setting:'any',budget:{mode:'flexible',maxCents:null},ageBand:null,exact:true};
  const windowMinutes=WINDOWS.includes(Number(i.windowMinutes))?Number(i.windowMinutes):QUICK_WINDOW;
  const energy=['low','medium','high'].includes(i.energy)?i.energy:'any';
  const setting=['home','out'].includes(i.setting)?i.setting:'any';
  let budget={mode:'flexible',maxCents:null};
  if(i.budget==='free')budget={mode:'max',maxCents:0};
  else if(Number.isSafeInteger(i.budgetMaxCents)&&i.budgetMaxCents>=0&&i.budgetMaxCents<=100000)budget={mode:'max',maxCents:i.budgetMaxCents};
  const ageBand=['0-4','5-8','9-12','13+'].includes(i.ageBand)?i.ageBand:null;
  return {mode,windowMinutes,energy,setting,budget,ageBand,exact:false};
 }

 // Returns {ok, reasons:[...]} for a single activity under hard constraints.
 function eligibility(a,c){
  const reasons=[];
  if(a.duration>c.windowMinutes)reasons.push('longer than '+c.windowMinutes+' minutes');
  if(c.energy!=='any'){
   if(!a.energy)reasons.push('energy level unknown');
   else if(ENERGY_RANK[a.energy]>ENERGY_RANK[c.energy])reasons.push(a.energy+' energy');
  }
  if(c.setting!=='any'){
   if(!a.setting)reasons.push('setting unknown');
   else if(a.setting!==c.setting)reasons.push(a.setting==='home'?'at home':'away from home');
  }
  if(c.budget.mode==='max'){
   if(a.costCents===null||a.costCents===undefined)reasons.push('cost unknown');
   else if(a.costCents>c.budget.maxCents)reasons.push('over budget');
  }
  if(c.ageBand){
   if(!Array.isArray(a.ages))reasons.push('age fit not verified');
   else if(!a.ages.includes(c.ageBand))reasons.push('not listed for ages '+c.ageBand);
  }
  return {ok:reasons.length===0,reasons};
 }

 function sequence(items){
  const order={chore:0,outdoor:1,family:2,selfcare:3};
  return [...items].sort((a,b)=>(a.name===BEDTIME?99:order[a.category])-(b.name===BEDTIME?99:order[b.category]));
 }
 function withTimes(items,start){
  let cursor=new Date(start);cursor.setSeconds(0,0);
  return items.map(item=>{const s=new Date(cursor);cursor=new Date(cursor.getTime()+item.duration*60000);return {...item,start:s,end:new Date(cursor)};});
 }
 function hourOf(date){return date.getHours()+date.getMinutes()/60;}

 // Exhaustive bounded search (catalog ≤ 40 items, ≤ 5 activities). Deterministic for a given pickIndex.
 function search(pool,c,{anchor=null,start,prefer=[],pickIndex=0,avoidKey=''}={}){
  const end=new Date(new Date(start).getTime()+c.windowMinutes*60000),endHour=hourOf(end);
  const minTotal=c.exact?c.windowMinutes:Math.max(10,c.windowMinutes-Math.min(15,Math.round(c.windowMinutes*.25)));
  const minItems=c.windowMinutes>=90?2:1;
  const preferred=new Set(prefer.map(n=>n.toLowerCase()));
  const solutions=[],selected=[];
  function visit(index,total,hasAnchor){
   if(total>=minTotal&&total<=c.windowMinutes&&selected.length>=minItems&&(hasAnchor||!anchor)){
    const cats=new Set(selected.map(x=>x.category)).size;
    if(!(c.windowMinutes>=90&&cats<2)){
     const bedtime=selected.some(x=>x.name===BEDTIME);
     const kept=selected.filter(x=>preferred.has(x.name.toLowerCase())).length;
     const score=cats*8-Math.abs(selected.length-(c.windowMinutes>=90?4:2))*4-(c.windowMinutes-total)*.5
      -(bedtime&&(endHour<18||endHour>23)?24:0)-(selected.filter(x=>x.category==='chore').length>2?8:0)+kept*12;
     solutions.push({items:[...selected],total,score,key:selected.map(x=>x.name).sort().join('|')});
    }
   }
   if(selected.length===5||total>=c.windowMinutes)return;
   for(let i=index;i<pool.length;i++){
    const item=pool[i];if(total+item.duration>c.windowMinutes)continue;
    selected.push(item);visit(i+1,total+item.duration,hasAnchor||item.category===anchor);selected.pop();
   }
  }
  visit(0,0,false);
  if(!solutions.length)return null;
  solutions.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
  const strong=solutions.filter(s=>s.score>=solutions[0].score-4);
  let pick=strong[((pickIndex%strong.length)+strong.length)%strong.length];
  if(pick.key===avoidKey&&strong.length>1)pick=strong[(pickIndex+1)%strong.length];
  return pick;
 }

 function describeConstraints(c){
  const parts=[c.exact?'fills exactly '+c.windowMinutes+' minutes':'fits '+c.windowMinutes+' minutes'];
  if(c.setting==='home')parts.push('stays at home');else if(c.setting==='out')parts.push('gets you out of the house');
  if(c.energy!=='any')parts.push('keeps energy '+(c.energy==='high'?'at any level':c.energy==='medium'?'low to medium':'low'));
  if(c.budget.mode==='max')parts.push(c.budget.maxCents===0?'uses only free activities':'stays within $'+(c.budget.maxCents/100));
  return parts.join(', ');
 }
 function assumptions(items){
  const notes=[];
  if(items.some(x=>x.setting==='out'&&x.start&&(hourOf(new Date(x.start))<7||hourOf(new Date(x.end))>21||new Date(x.end).getDate()!==new Date(x.start).getDate())))
   notes.push('An Out & About activity falls early or late — check that it still works, or tap Change this activity.');
  if(items.some(x=>x.costCents===null))notes.push('Some costs are unknown — check before you go.');
  if(items.some(x=>x.setting==='out'))notes.push('Travel time, opening hours and weather are not checked.');
  if(items.some(x=>x.source==='custom'))notes.push('Custom activities use a 20-minute estimate.');
  notes.push('Times are estimates. You decide what is suitable for your family.');
  return notes;
 }
 function eligiblePool(list,c,exclude){
  const ex=new Set((exclude||[]).map(n=>String(n).toLowerCase()));
  const pool=[],excluded=[];
  for(const a of list){
   if(ex.has(a.name.toLowerCase()))continue;
   const e=eligibility(a,c);(e.ok?pool:excluded).push(e.ok?a:{activity:a,reasons:e.reasons});
  }
  return {pool,excluded};
 }

 // Single reversible relaxation, suggested only — never applied automatically.
 function suggestRelaxation(list,c,opts){
  const tries=[];
  if(c.setting!=='any')tries.push({field:'setting',value:'any',label:'Allow activities at home or out'});
  if(c.energy==='low')tries.push({field:'energy',value:'medium',label:'Allow medium-energy activities'});
  else if(c.energy==='medium')tries.push({field:'energy',value:'any',label:'Allow any energy level'});
  if(c.budget.mode==='max')tries.push({field:'budget',value:'flexible',label:'Include activities with unknown or small costs'});
  const bigger=WINDOWS.find(w=>w>c.windowMinutes);
  if(bigger)tries.push({field:'windowMinutes',value:bigger,label:'Use '+bigger+' minutes instead'});
  for(const t of tries){
   const next={...c,[t.field]:t.field==='budget'?{mode:'flexible',maxCents:null}:t.value};
   const {pool}=eligiblePool(list,next,opts.exclude);
   if(search(pool,next,{start:opts.start}))return t;
  }
  return null;
 }

 function feasibleAnchors(list,c,exclude){
  const {pool}=eligiblePool(list,c,exclude);
  return CATEGORIES.filter(cat=>pool.some(a=>a.category===cat));
 }

 // Main entry. opts: {catalog, constraints, anchor, start, pickIndex, avoidKey, exclude, prefer}
 function buildPlan(opts){
  const c=normalize(opts.constraints);
  const list=opts.catalog||catalog([]);
  const start=new Date(opts.start||Date.now());start.setSeconds(0,0);
  const {pool,excluded}=eligiblePool(list,c,opts.exclude);
  const base={constraints:c,excludedCount:excluded.length};
  if(!pool.length){
   return {...base,status:'no_plan',reason:'No activities match all of your choices.',relaxation:suggestRelaxation(list,c,{start,exclude:opts.exclude})};
  }
  let anchor=CATEGORIES.includes(opts.anchor)?opts.anchor:null;
  let found=search(pool,c,{anchor,start,prefer:opts.prefer,pickIndex:opts.pickIndex||0,avoidKey:opts.avoidKey});
  if(!found&&anchor&&!c.exact){
   // Guided plans may drop the landed category, but say so plainly.
   found=search(pool,c,{start,prefer:opts.prefer,pickIndex:opts.pickIndex||0,avoidKey:opts.avoidKey});
   if(found)base.anchorDropped=true;
  }
  if(!found){
   return {...base,status:'no_plan',reason:anchor?'No '+c.windowMinutes+'-minute plan with '+LABELS[anchor]+' fits your choices.':'No plan fits your choices.',relaxation:suggestRelaxation(list,c,{start,exclude:opts.exclude})};
  }
  const items=withTimes(sequence(found.items),start);
  return {...base,status:'ok',anchor,key:found.key,items,total:found.total,freeMinutes:c.windowMinutes-found.total,
   why:describeConstraints(c),assumptions:assumptions(items)};
 }

 function totalOf(items){return items.reduce((s,x)=>s+x.duration,0);}

 // FPE-010: alternatives for one activity; unaffected activities never change.
 function replacementOptions(plan,index,opts={}){
  const c=normalize(opts.constraints||plan.constraints);
  const items=plan.items||[];const old=items[index];if(!old)return [];
  const list=opts.catalog||catalog([]);
  const others=items.filter((_,i)=>i!==index);
  const used=new Set(items.map(x=>x.name.toLowerCase()));
  const rest=totalOf(others);
  const out=[];
  for(const a of list){
   if(used.has(a.name.toLowerCase()))continue;
   if(!eligibility(a,c).ok)continue;
   const total=rest+a.duration;
   if(c.exact?total!==c.windowMinutes:total>c.windowMinutes)continue;
   // Bedtime may only replace the final activity.
   if(a.name===BEDTIME&&index!==items.length-1)continue;
   out.push({activity:a,timingChanged:a.duration!==old.duration,sameCategory:a.category===old.category});
  }
  out.sort((x,y)=>(x.timingChanged-y.timingChanged)||(y.sameCategory-x.sameCategory)||x.activity.name.localeCompare(y.activity.name));
  return out.slice(0,opts.limit||6);
 }
 function applyReplacement(plan,index,activity){
  const items=plan.items.map(x=>({...x}));
  const before=items.map(x=>({name:x.name,start:x.start}));
  items[index]={...activity};
  const start=plan.items[0].start;
  const next=withTimes(items,start);
  const changed=next.filter((x,i)=>i!==index&&new Date(x.start).getTime()!==new Date(before[i].start).getTime()).map(x=>x.name);
  return {...plan,items:next,total:totalOf(next),freeMinutes:plan.constraints.windowMinutes-totalOf(next),changedTimes:changed,
   assumptions:assumptions(next),replaced:{from:plan.items[index].name,to:activity.name}};
 }

 // FPE-013: Plan B keeps what still fits, never auto-applies.
 function planB(plan,changes,opts={}){
  const prev=plan.constraints||normalize({});
  const merged={mode:'guided',windowMinutes:prev.windowMinutes,energy:prev.energy,setting:prev.setting,
   budget:prev.budget.mode==='max'&&prev.budget.maxCents===0?'free':undefined,
   budgetMaxCents:prev.budget.mode==='max'&&prev.budget.maxCents>0?prev.budget.maxCents:undefined,...changes};
  const result=buildPlan({catalog:opts.catalog,constraints:merged,start:opts.start,prefer:plan.items.map(x=>x.name),pickIndex:0});
  if(result.status!=='ok')return result;
  const names=new Set(result.items.map(x=>x.name));
  return {...result,kept:plan.items.filter(x=>names.has(x.name)).map(x=>x.name),
   removed:plan.items.filter(x=>!names.has(x.name)).map(x=>x.name)};
 }

 // FPE-014: same activities, new start. Explains what may no longer fit; never deletes history.
 function reschedule(plan,newStart,now=new Date()){
  const start=new Date(newStart);
  if(!Number.isFinite(start.getTime()))return {status:'invalid',reason:'Choose a valid date and time.'};
  if(start.getTime()<now.getTime()-60000)return {status:'invalid',reason:'Choose a time that has not passed.'};
  if(start.getTime()>now.getTime()+366*86400000)return {status:'invalid',reason:'Choose a date within the next year.'};
  const items=withTimes(plan.items,start);
  const warnings=[];
  const bed=items.find(x=>x.name===BEDTIME);
  if(bed){const h=hourOf(bed.start);if(h<17||h>22.5)warnings.push('Bedtime routine would start at an unusual hour — consider changing it.');}
  const last=items[items.length-1];
  if(last&&last.end.getDate()!==items[0].start.getDate())warnings.push('This plan runs past midnight.');
  if(items.some(x=>x.setting==='out'&&(hourOf(x.start)<7||hourOf(x.end)>21)))warnings.push('An Out & About activity falls early or late — check that it still works.');
  return {...plan,status:'ok',items,warnings};
 }

 // FPE-015: honest, inspectable "do again" / "try something different" helpers over the household's own history.
 function recentNames(records,limit=3){
  const out=[];
  for(const r of Array.isArray(records)?records:[]){
   if(r?.status!=='completed')continue;
   for(const a of r.plan?.activities||[])if(typeof a?.name==='string'&&!out.includes(a.name))out.push(a.name);
   if(out.length>=limit*4)break;
  }
  return out;
 }
 function fromSaved(record,list,start){
  const known=new Map((list||catalog([])).map(a=>[a.name.toLowerCase(),a]));
  const items=(record?.plan?.activities||[]).map(x=>{
   const k=known.get(String(x.name).toLowerCase());
   return k?{...k,duration:x.durationMinutes||k.duration}:{...customActivity({name:x.name,category:x.category}),duration:x.durationMinutes||20};
  });
  if(!items.length)return null;
  const windowMinutes=record.plan?.windowMinutes||QUICK_WINDOW;
  return {status:'ok',items:withTimes(sequence(items),start||new Date()),total:totalOf(items),freeMinutes:Math.max(0,windowMinutes-totalOf(items)),
   constraints:{...normalize({mode:'guided',windowMinutes}),windowMinutes:Math.max(windowMinutes,totalOf(items))},
   anchor:record.plan?.anchorCategory||null,why:'a plan your family completed before',assumptions:assumptions(items)};
 }

 // FPE-012: share text and calendar export contain activity summaries and times only.
 function fmt(d,locale){return new Date(d).toLocaleTimeString(locale||[],{hour:'numeric',minute:'2-digit'});}
 function shareText(plan,locale){
  const items=plan.items||[];if(!items.length)return '';
  const day=new Date(items[0].start).toLocaleDateString(locale||[],{weekday:'short',month:'short',day:'numeric'});
  const lines=['SpinFamily plan · '+day];
  for(const x of items)lines.push(fmt(x.start,locale)+'–'+fmt(x.end,locale)+'  '+sanitizeLine(x.name)+' ('+x.duration+' min)');
  lines.push('Times are estimates.');
  return lines.join('\n');
 }
 function sanitizeLine(v){return String(v).replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,80);}
 function icsEscape(v){return sanitizeLine(v).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,');}
 function icsDate(d){return new Date(d).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');}
 function fold(line){
  const out=[];let rest=line;
  while(new TextEncoder().encode(rest).length>75){
   let n=75;while(new TextEncoder().encode(rest.slice(0,n)).length>75)n--;
   out.push(rest.slice(0,n));rest=' '+rest.slice(n);
  }
  out.push(rest);return out.join('\r\n');
 }
 function calendarFile(plan,{uidPrefix,now=new Date()}={}){
  if(!/^[a-z0-9-]{8,64}$/i.test(uidPrefix||''))throw new TypeError('uidPrefix required');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Rootlayer//SpinFamily//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  (plan.items||[]).forEach((x,i)=>{
   lines.push('BEGIN:VEVENT','UID:'+uidPrefix+'-'+i+'@spinfamilyapp.com','DTSTAMP:'+icsDate(now),
    'DTSTART:'+icsDate(x.start),'DTEND:'+icsDate(x.end),'SUMMARY:'+icsEscape(x.name),
    'DESCRIPTION:'+icsEscape('SpinFamily plan · estimated '+x.duration+' minutes'),'END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n')+'\r\n';
 }

 // Payload for /api/household/plans (schema v2). Contains no names of people.
 function savePayload(plan,{id,timezone,revisionOf,rescheduled}={}){
  const body={id,timezone,mode:plan.constraints?.exact?'quick':'guided',windowMinutes:plan.constraints?.windowMinutes||QUICK_WINDOW,
   activities:plan.items.map(x=>({name:x.name,category:x.category,durationMinutes:x.duration}))};
  if(plan.anchor&&plan.items.some(x=>x.category===plan.anchor))body.anchorCategory=plan.anchor;
  if(revisionOf)body.revisionOf=revisionOf;
  if(rescheduled)body.startAt=new Date(plan.items[0].start).toISOString();
  return body;
 }

 return {CATEGORIES,LABELS,BEDTIME,WINDOWS,CURATED,catalog,normalize,eligibility,sequence,withTimes,buildPlan,feasibleAnchors,
  replacementOptions,applyReplacement,planB,reschedule,recentNames,fromSaved,shareText,calendarFile,savePayload,suggestRelaxation};
});
