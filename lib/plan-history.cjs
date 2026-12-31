'use strict';
// Cross-product boundary derived from private WP2 event semantics, NOT its protected planner/ranker.
const moderation=require('./activity-moderation.cjs');
const CATEGORIES=new Set(['chore','outdoor','family','selfcare']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const allowed=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
function validTimezone(zone){
 if(typeof zone!=='string'||zone.length>64||zone.length<1)return false;
 try{new Intl.DateTimeFormat('en-US',{timeZone:zone}).format(new Date());return true;}catch{return false;}
}
// Schema v2 (SF-FPE-001): Guided windows, individual replacement, Plan B and reschedule.
// Requests without `mode` keep the original v1 contract exactly.
const MODES=new Set(['quick','guided']);
const WINDOWS=new Set([30,60,90,120]);
function validateAcceptance(value){
 if(value&&typeof value==='object'&&!Array.isArray(value)&&Object.hasOwn(value,'mode'))return validateV2(value);
 return validateV1(value);
}
function validateV2(value,now=new Date()){
 if(!allowed(value,['id','timezone','activities','anchorCategory','mode','windowMinutes','revisionOf','startAt','constraints'])||!UUID.test(value.id)||!validTimezone(value.timezone)||
  !MODES.has(value.mode)||!WINDOWS.has(value.windowMinutes)||(value.mode==='quick'&&value.windowMinutes!==120))return {ok:false,error:'invalid_plan'};
 if(!Array.isArray(value.activities)||value.activities.length<1||value.activities.length>12)return {ok:false,error:'invalid_plan'};
 if(value.revisionOf!==undefined&&(!UUID.test(value.revisionOf)||value.revisionOf.toLowerCase()===value.id.toLowerCase()))return {ok:false,error:'invalid_plan'};
 let startAt;
 if(value.startAt!==undefined){
  const t=typeof value.startAt==='string'&&value.startAt.length<=40?Date.parse(value.startAt):NaN;
  if(!Number.isFinite(t)||t<now.getTime()-86400000||t>now.getTime()+366*86400000)return {ok:false,error:'invalid_plan'};
  startAt=new Date(t).toISOString();
 }
 // Persisted hard constraints (GDR-002): bounded enumerations only.
 let constraints;
 if(value.constraints!==undefined){
  const c=value.constraints;
  if(value.mode!=='guided'||!allowed(c,['energy','setting','budgetMaxCents'])||Object.keys(c).length===0||
   (c.energy!==undefined&&!['low','medium'].includes(c.energy))||(c.setting!==undefined&&!['home','out'].includes(c.setting))||
   (c.budgetMaxCents!==undefined&&(!Number.isSafeInteger(c.budgetMaxCents)||c.budgetMaxCents<0||c.budgetMaxCents>100000)))return {ok:false,error:'invalid_plan'};
  constraints={...c};
 }
 const activities=[],seen=new Set();let total=0;
 for(const item of value.activities){
  if(!allowed(item,['name','category','durationMinutes'])||!CATEGORIES.has(item.category)||!Number.isSafeInteger(item.durationMinutes)||
   item.durationMinutes<1||item.durationMinutes>120)return {ok:false,error:'invalid_plan'};
  const result=moderation.moderateActivity({name:item.name,category:item.category});
  if(!result.ok)return {ok:false,error:'blocked_activity'};
  const key=result.value.name.toLowerCase();if(seen.has(key))return {ok:false,error:'invalid_plan'};
  seen.add(key);total+=item.durationMinutes;
  activities.push({name:result.value.name,category:item.category,durationMinutes:item.durationMinutes});
 }
 if(total>value.windowMinutes||(value.mode==='quick'&&total!==120))return {ok:false,error:'invalid_plan'};
 if(value.anchorCategory!==undefined&&(!CATEGORIES.has(value.anchorCategory)||!activities.some(x=>x.category===value.anchorCategory)))return {ok:false,error:'invalid_plan'};
 const plan={schemaVersion:2,source:'parent_selected_public_plan',mode:value.mode,windowMinutes:value.windowMinutes,activities};
 if(value.anchorCategory)plan.anchorCategory=value.anchorCategory;
 if(constraints)plan.constraints=constraints;
 if(startAt)plan.startAt=startAt;
 if(value.revisionOf)plan.revisionOf=value.revisionOf.toLowerCase();
 return {ok:true,id:value.id.toLowerCase(),timezone:value.timezone,revisionOf:value.revisionOf?.toLowerCase()||null,plan};
}
function validateV1(value){
 if(!allowed(value,['id','timezone','activities','anchorCategory'])||!UUID.test(value.id)||!validTimezone(value.timezone))
  return {ok:false,error:'invalid_plan'};
 if(!Array.isArray(value.activities)||value.activities.length<2||value.activities.length>12)
  return {ok:false,error:'invalid_plan'};
 const activities=[];
 let total=0;
 for(const item of value.activities){
  if(!allowed(item,['name','category','durationMinutes'])||
   !CATEGORIES.has(item.category)||!Number.isSafeInteger(item.durationMinutes)||
   item.durationMinutes<1||item.durationMinutes>120)return {ok:false,error:'invalid_plan'};
  const result=moderation.moderateActivity({name:item.name,category:item.category});
  if(!result.ok)return {ok:false,error:'blocked_activity'};
  total+=item.durationMinutes;
  activities.push({name:result.value.name,category:item.category,durationMinutes:item.durationMinutes});
 }
 if(total!==120||!CATEGORIES.has(value.anchorCategory)||
   !activities.some(x=>x.category===value.anchorCategory))return {ok:false,error:'invalid_plan'};
 return {ok:true,id:value.id.toLowerCase(),timezone:value.timezone,revisionOf:null,plan:{
  schemaVersion:1,source:'caregiver_selected_public_plan',anchorCategory:value.anchorCategory,activities
 }};
}
function localDay(timestamp,zone){
 if(!validTimezone(zone))throw new TypeError('Invalid household timezone');
 const date=timestamp instanceof Date?timestamp:new Date(timestamp);
 if(!Number.isFinite(date.getTime()))throw new TypeError('Invalid completion timestamp');
 const parts=new Intl.DateTimeFormat('en-US',{
  timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'
 }).formatToParts(date);
 const value=t=>parts.find(x=>x.type===t)?.value;
 return value('year')+'-'+value('month')+'-'+value('day');
}
const dayNum=day=>Date.parse(day+'T00:00:00.000Z')/86400000;
function completionStatistics(records,timezone,now=new Date()){
 if(!validTimezone(timezone))throw new TypeError('Invalid household timezone');
 if(!Array.isArray(records))throw new TypeError('Invalid history');
 const completed=records.filter(x=>x.completed_at||x.completedAt);
 const days=[...new Set(completed.map(x=>localDay(x.completed_at||x.completedAt,timezone)))].sort();
 let longest=0,run=0,previous=null;
 for(const day of days){
  const index=dayNum(day);
  run=previous!==null&&index===previous+1?run+1:1;
  longest=Math.max(longest,run);previous=index;
 }
 const today=dayNum(localDay(now,timezone));
 let current=0;
 if(previous!==null&&(previous===today||previous===today-1)){
  current=1;
  for(let i=days.length-2;i>=0;i--){
   if(dayNum(days[i])!==dayNum(days[i+1])-1)break;
   current++;
  }
 }
 return {
  acceptedPlans:records.length,completedPlans:completed.length,completedDays:days.length,
  completedToday:days.includes(localDay(now,timezone)),
  currentDailyStreak:current,longestDailyStreakInSavedHistory:longest
 };
}
function serializeRecord(row){
 return {id:row.client_plan_id,status:row.completed_at?'completed':'accepted',
  acceptedAt:new Date(row.created_at).toISOString(),
  completedAt:row.completed_at?new Date(row.completed_at).toISOString():null,
  supersededBy:row.superseded_by||null,
  lineageId:row.plan_lineage_id||row.client_plan_id,
  revision:row.revision_number||1,
  plan:row.plan_data};
}
module.exports={validateAcceptance,validateV2,validTimezone,localDay,completionStatistics,serializeRecord,UUID};
