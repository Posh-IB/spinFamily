// First-party, account-level product measurement. Default off; no third-party SDK.
// Deliberately excludes form inputs, profile data, activity names and payment details.
const consent=document.getElementById('analyticsConsent');
const panel=document.getElementById('analyticsPreference');
const status=document.getElementById('analyticsConsentStatus');
const retry=document.getElementById('analyticsRetry');
const screens={spinPage:'home',activitiesPage:'activities',familyPage:'family',guidePage:'guide',aboutPage:'more'};
let authenticated=false,enabled=false,generation=0,sessionId=crypto.randomUUID(),queue=[],sending=false,timer=null;
let screen='home',activeSince=null;
const allow=new Set(['session_started','screen_viewed','screen_exited','wheel_spun','plan_viewed','plan_accepted','plan_completed','custom_activity_created','upgrade_clicked','checkout_started','checkout_canceled','activity_replaced','plan_replanned','plan_rescheduled','plan_share_requested']);
const optionKeys=['activeMs','spinsBeforePlan','flow','shareKind'];
function emit(name,options={}){
 if(!enabled||!authenticated||!allow.has(name))return;
 const event={eventId:crypto.randomUUID(),name,screen};
 // Only allowlisted, bounded properties ever leave the page.
 for(const k of optionKeys)if(options[k]!==undefined)event[k]=options[k];
 queue.push(event);
 if(queue.length>=12)flush();else schedule();
}
function schedule(){if(timer!==null)return;timer=setTimeout(()=>{timer=null;flush();},1200);}
async function flush(){
 if(!enabled||!authenticated||sending||queue.length===0)return;
 if(timer!==null){clearTimeout(timer);timer=null;}
 sending=true;
 const events=queue.splice(0,12),body=JSON.stringify({sessionId,events});
 try{
  const epoch=generation;
  const response=await fetch('/api/product/events',{method:'POST',credentials:'same-origin',cache:'no-store',keepalive:true,headers:{'content-type':'application/json'},body});
  // GDR-004: a response for an earlier account/session never changes current state.
  if(epoch===generation&&[401,403,503].includes(response.status)){enabled=false;queue=[];consent.checked=false;status.textContent='Usage measurement is off.';}
 }catch{/* Measurement never blocks app interactions. */}
 finally{sending=false;if(enabled&&queue.length)schedule();}
}
function stopVisible(){
 if(activeSince===null)return;
 const elapsed=Math.min(300000,Math.max(0,Math.round(performance.now()-activeSince)));
 activeSince=null;
 if(elapsed>=1000)emit('screen_exited',{activeMs:elapsed});
}
function startVisible(){
 if(!enabled||!authenticated||document.visibilityState!=='visible')return;
 emit('screen_viewed');
 activeSince=performance.now();
}
function deactivate(){
 generation++;stopVisible();authenticated=false;enabled=false;activeSince=null;
 queue=[];consent.checked=false;panel.hidden=true;retry.hidden=true;delete consent.dataset.state;if(timer!==null){clearTimeout(timer);timer=null;}
}
async function setAccount(signedIn){
 deactivate();
 if(!signedIn)return;
 authenticated=true;
 const epoch=generation;
 panel.hidden=false;consent.disabled=true;status.textContent='Loading your preference…';
 try{
  const response=await fetch('/api/product/consent',{credentials:'same-origin',cache:'no-store'});
  if(!response.ok)throw Error('unavailable');
  const state=await response.json();if(epoch!==generation)return;
  // Not activated for this deployment: nothing is collected. A parent who had opted in still sees
  // their consent and can revoke it (GDR-009); everyone else is not offered the preference.
  if(state.available!==true){
   enabled=false;
   if(state.enabled===true){
    panel.hidden=false;consent.checked=true;consent.dataset.state='paused';
    status.textContent='Measurement is paused for everyone right now, so nothing is being collected. You can still turn it off to delete what was collected.';
   }else{panel.hidden=true;consent.checked=false;}
   return;
  }
  enabled=state.enabled===true;consent.checked=enabled;
  status.textContent=enabled?'Limited interaction metrics are on. Uncheck to delete collected events.':'Off by default. No activity events are being collected.';
  if(enabled){sessionId=crypto.randomUUID();emit('session_started');startVisible();if(new URL(location.href).searchParams.get('billing')==='cancel')emit('checkout_canceled');}
 }catch{if(epoch===generation){enabled=false;consent.checked=false;status.textContent='Usage measurement unavailable; tracking remains off.';}}
 finally{if(epoch===generation)consent.disabled=false;}
}
consent.addEventListener('change',async()=>{
 if(!authenticated)return;
 const next=consent.checked,epoch=generation;
 consent.disabled=true;retry.hidden=true;status.textContent='Updating preference…';
 // Stop locally first; revocation is only reported as done once the server confirms it.
 if(!next){stopVisible();enabled=false;queue=[];}
 try{
  const response=await fetch('/api/product/consent',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:next})});
  const state=await response.json().catch(()=>({}));
  if(epoch!==generation)return;
  if(response.status===409&&state.error==='household_required')throw Object.assign(Error('household'),{household:true});
  if(!response.ok)throw Error('unavailable');
  if(!next){
   if(state.revoked!==true)throw Error('unconfirmed');
   enabled=false;consent.checked=false;consent.dataset.state='revoked';
   status.textContent='Usage measurement is off. '+(state.deletedEvents>0?'Collected events were deleted.':'Nothing had been collected.');
   return;
  }
  enabled=state.enabled===true;consent.checked=enabled;consent.dataset.state=enabled?'on':'off';
  if(enabled){sessionId=crypto.randomUUID();emit('session_started');startVisible();}
  status.textContent=enabled?'Limited interaction metrics are on. Uncheck to delete collected events.':'Usage measurement is off.';
 }catch(error){
  if(epoch!==generation)return;
  enabled=false;
  if(!next){
   // Unconfirmed revocation: nothing is sent from this device, but the server preference may still be on.
   consent.checked=false;consent.dataset.state='revocation_unconfirmed';retry.hidden=false;
   status.textContent='We could not confirm turning this off. Nothing is being sent from this device. Please try again so collected events are deleted.';
  }else{
   consent.checked=false;consent.dataset.state='off';
   status.textContent=error.household?'Your family account is still being set up. Please try again in a moment.':'Preference could not be confirmed. Measurement stays off.';
  }
 }finally{if(epoch===generation)consent.disabled=false;}
});
retry.addEventListener('click',()=>{if(!authenticated)return;consent.checked=false;consent.dispatchEvent(new Event('change'));});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVisible();else startVisible();});
window.addEventListener('pagehide',()=>{stopVisible();flush();});
window.spinFamilyAnalytics={
 setAccount,
 track(name,options){emit(name,options);},
 changeScreen(id){
  const next=screens[id];if(!next||next===screen)return;
  stopVisible();screen=next;startVisible();
 },
};
