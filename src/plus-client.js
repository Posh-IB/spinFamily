import './tomorrow-client.js';
import {device} from './device-session.js';
import './family-profiles.js';
import { signup, login, logout, getUser, handleAuthCallback, getSettings, oauthLogin } from '@netlify/identity';

const byId = id => document.getElementById(id);
const panel = byId('plusAccountPanel');
const status = byId('plusAccountStatus');
const authForm = byId('plusAuthForm');
const email = byId('plusEmail');
const password = byId('plusPassword');
const signIn = byId('plusSignIn');
const signUp = byId('plusSignUp');
const signOut = byId('plusSignOut');
const monthly = byId('plusMonthly');
const annual = byId('plusAnnual');
const manage = byId('plusManage');
const deleteBox = byId('deleteAccountBox');
const deleteConfirm = byId('deleteConfirm');
const deleteButton = byId('deleteAccount');
let deleteBusy = false;
const openSignIn = byId('accountOpenSignIn');
const openCreate = byId('accountOpenCreate');
const membershipText = byId('accountMembershipText');
let authBusy = false, signupAllowed = true, logoutBusy = false, sessionUncertain = false;
const sessionReady=()=>Boolean(activeUser)&&!logoutBusy&&!sessionUncertain;
let activeUser = null, isPlus = false, checkoutReady=false, portalReady=false, generation=0;

function message(value) { status.textContent = value; }
// SF-RQ-02-01: Enter (and phone "Go" / password-manager autosubmit) must follow the mode the panel
// was opened in. The implicit-submission default button is the form's only type=submit button,
// so the submit role moves to "Create free account" in signup mode.
function authMode(mode){
  const signup=mode==='signup'&&signupAllowed;
  device.setMode(signup);
  signUp.type=signup?'submit':'button';signIn.type=signup?'button':'submit';
  password.setAttribute('autocomplete',signup?'new-password':'current-password');
}
function accountPanel(open,mode='signin'){
  panel.hidden=!open;
  if(open)authMode(mode);
  openSignIn.setAttribute('aria-expanded',String(open));
  openCreate.setAttribute('aria-expanded',String(open));
  if(open){
    if(!activeUser&&!sessionUncertain)message(mode==='signup'?'Create a free account to save family plans and streaks. No purchase required.':'Sign in to save your family progress. No purchase required.');
    panel.scrollIntoView({behavior:'smooth',block:'nearest'});
    (activeUser||sessionUncertain?signOut:email).focus();
  }
}
// Account access stays global, but expanded account details must not persist
// across tabs or require signing out to dismiss.
openSignIn.addEventListener('click',()=>{
  const opening=panel.hidden;
  accountPanel(opening,'signin');
  if(!opening)openSignIn.focus();
});
openCreate.addEventListener('click',()=>{
  const opening=panel.hidden;
  accountPanel(opening,'signup');
  if(!opening)openCreate.focus();
});
byId('accountClose').addEventListener('click',()=>{
  accountPanel(false);
  openSignIn.focus();
});
document.querySelectorAll('.nav button[data-page]').forEach(button=>{
  button.addEventListener('click',()=>{if(!panel.hidden)accountPanel(false);});
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!panel.hidden){
    accountPanel(false);
    openSignIn.focus();
  }
});
function resetActivities() {
  window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:null}));
  // Clearing a household's activities on logout prevents account crossover.
  window.spinFamilyHydrateCustomActivities?.([]);
}
window.spinFamilyFavoriteOwner=()=>sessionReady()?activeUser.id:null;
function updateControls() {
  window.dispatchEvent(new CustomEvent('spinfamily:entitlement',{detail:{plus:isPlus&&sessionReady()}}));
  const authenticated = Boolean(activeUser)||sessionUncertain;
  authForm.hidden = authenticated;
  signOut.hidden = !authenticated;
  monthly.hidden = !authenticated || isPlus || !checkoutReady;
  annual.hidden = !authenticated || isPlus || !checkoutReady;
  manage.hidden = !authenticated || !portalReady;
  deleteBox.hidden = !activeUser || sessionUncertain || logoutBusy;
  deleteButton.disabled = deleteBusy || authBusy || logoutBusy;
  byId('activityForm').hidden = !isPlus;
  device.lock(logoutBusy||authBusy||deleteBusy||sessionUncertain);
  signOut.disabled=logoutBusy||authBusy||device.busy;
  membershipText.textContent=logoutBusy?'Signing out…':sessionUncertain?'Session could not be verified':!authenticated?'Guest · Progress is not saved':isPlus?'Plus household · Progress saved':'Free household · Progress saved';
  openSignIn.hidden=false;
  openSignIn.textContent=authenticated?'Account':'Sign in';
  openSignIn.disabled=logoutBusy;
  openCreate.hidden=authenticated || !signupAllowed;
  signUp.hidden=!signupAllowed;
  signIn.disabled=authBusy;signUp.disabled=authBusy;
}
async function api(path,options={}) {
  const response=await fetch(path,{credentials:'same-origin',cache:'no-store',...options});
  let data={};
  try{data=await response.json();}catch{}
  if(!response.ok)throw new Error(data.error||'Request failed');
  return data;
}
async function refresh(restored=null) {
  const epoch=++generation;
  const user=restored||await getUser();
  if(epoch!==generation)return;
  activeUser=user;sessionUncertain=false;
  window.spinFamilyProfiles?.activate(Boolean(activeUser));
  checkoutReady=false;portalReady=false;
  isPlus=false;
  resetActivities();
  if(!activeUser) {
    message('Guest mode: the wheel is free. Create a free account to save family progress.');
    updateControls();return;
  }
  updateControls();
  message('Signed in. Loading your saved family progress…');
  try{await loadHistory();}catch{if(epoch===generation)window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:{error:'Saved progress is temporarily unavailable.'}}));}
  if(epoch!==generation)return;
  let subscriptionChecked=false;
  try {
    const data=await api('/api/household/activities');
    if(epoch!==generation)return;
    isPlus=true;
    window.spinFamilyHydrateCustomActivities?.(data.activities||[]);
    message('SpinFamily Plus is active. Your custom activities are saved to your household.');
  } catch (error) {
    if(epoch!==generation)return;
    if(error.message==='plus_required'||error.message==='household_not_found'){
      subscriptionChecked=true;
      message('Free account active. Your plans, completions and streaks can be saved. Plus adds custom activities.');
    }else message('Subscription check is unavailable. Premium features are temporarily disabled.');
  }
  try{
    const ready=await api('/api/billing/status');
    if(epoch!==generation)return;
    checkoutReady=ready.checkoutReady===true;portalReady=ready.portalReady===true;
  }catch{}
  if(epoch!==generation)return;
  if(subscriptionChecked&&!checkoutReady)message('Free account active. Progress saving is free; Plus checkout is temporarily unavailable.');
  updateControls();
}
async function authorize(action) {
  if(authBusy||logoutBusy||sessionUncertain)return;
  const address=email.value.trim(),secret=password.value;
  if(!email.reportValidity())return message('Enter a valid email address to '+(action==='signup'?'create your free account.':'sign in.'));
  if(!password.reportValidity())return message('Enter a password of at least 8 characters.');
  if(!address||!secret)return message('Email and password are required.');
  authBusy=true;updateControls();message(action==='signup'?'Creating your free account…':'Signing in…');
  try{
    if(action==='signup'){
      await signup(address,secret);
      password.value='';
      message('Account request submitted. If confirmation is required, check your email before signing in.');
      return;
    }
    const signedIn=await login(address,secret);
    password.value='';
    if(device.selected){
      if(await device.remember(signedIn))return;
      await refresh();return;
    }
    await refresh();
    accountPanel(false);
  }catch(error){
    const msg=String(error?.message||'').slice(0,180);
    message((action==='signup'?'Account creation failed: ':'Sign-in failed: ')+(msg||'Check your details or try again.'));
  }finally{authBusy=false;updateControls();}
}
// A click (including keyboard activation) owns its action. Do not also submit the form.
signIn.addEventListener('click',event=>{event.preventDefault();authorize('login');});
signUp.addEventListener('click',event=>{event.preventDefault();if(signupAllowed)authorize('signup');});
authForm.addEventListener('submit',event=>{
  event.preventDefault();
  // requestSubmit() without a button has a null submitter. Use the active default.
  const create=signupAllowed&&(event.submitter===signUp||
    (event.submitter==null&&signUp.type==='submit'));
  authorize(create?'signup':'login');
});
device.onChange(async()=>{
  if(!activeUser||device.busy||logoutBusy||authBusy||deleteBusy)return;
  if(device.active){
    if(!confirm('Turn off saved sign-in and sign out on this device?')){byId('keepSignedIn').checked=true;return;}
    signOut.click();return;
  }
  if(device.selected){
    authBusy=true;updateControls();
    try{await device.remember(activeUser);}
    finally{authBusy=false;updateControls();}
  }
});
signOut.addEventListener('click',async()=>{
  if(logoutBusy||authBusy)return;
  const epoch=++generation;
  logoutBusy=true;sessionUncertain=true;isPlus=false;checkoutReady=false;portalReady=false;
  window.spinFamilyProfiles?.activate(false);
  resetActivities();updateControls();message('Signing out…');
  try{
    if(device.active){
      try{await device.forget();}
      catch{message('Could not sign out. Check your connection and retry.');}
      return;
    }
    await logout();
    device.reset();
    if(epoch!==generation)return;
    activeUser=null;sessionUncertain=false;
    message('Signed out. Guest mode is available, or sign in to save progress.');
  }catch{
    // A rejected provider request does not establish that either session ended.
    try{
      const [user,server]=await Promise.all([getUser(),api('/api/account/session')]);
      if(epoch!==generation)return;
      if(!user&&!server.authenticated){
        activeUser=null;sessionUncertain=false;
        message('Signed out. Guest mode is available, or sign in to save progress.');
      }else if(user&&server.authenticated&&server.subject===user.id){
        activeUser=user;sessionUncertain=false;
        // Keep requests disabled until fresh household authorization is restored.
        await refresh();
        message('Sign-out did not complete. You are still signed in. Please retry.');
      }else message('Sign-out did not complete. Session status could not be verified. Please retry.');
    }catch{sessionUncertain=true;isPlus=false;resetActivities();message('Sign-out did not complete. Session status could not be verified. Please retry.');}
  }finally{
    logoutBusy=false;updateControls();
  }
});
deleteButton.addEventListener('click',async()=>{
  if(deleteBusy||authBusy||logoutBusy||!activeUser)return;
  if(deleteConfirm.value.trim().toUpperCase()!=='DELETE'){message('Type DELETE in the box to confirm deleting your account.');deleteConfirm.focus();return;}
  deleteBusy=true;updateControls();message('Deleting your account and family data…');
  let result;
  try{
    result=await api('/api/account/delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({confirm:'DELETE'})});
  }catch(error){
    deleteBusy=false;updateControls();
    message(error.message==='cancel_plus_first'?'Your Plus subscription is still active. Cancel it under Manage subscription, then delete your account.':
      'Your account could not be deleted right now. Nothing was removed. Please try again or email privacy@spinfamilyapp.com.');
    return;
  }
  ++generation;
  try{if(device.active)await device.forget(true);else await logout();}catch{}
  activeUser=null;sessionUncertain=false;isPlus=false;checkoutReady=false;portalReady=false;
  window.spinFamilyProfiles?.activate(false);resetActivities();
  deleteConfirm.value='';deleteBox.open=false;deleteBusy=false;updateControls();
  message(result.loginRemoved?'Your account and family data have been deleted.':
    'Your family data has been deleted. Your login could not be removed automatically. Email privacy@spinfamilyapp.com and we will remove it.');
});
for(const [button,period] of [[monthly,'monthly'],[annual,'annual']]){
 button.addEventListener('click',async()=>{
  button.disabled=true;
  try{
    const result=await api('/api/billing/checkout',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({period})
    });
    if(!/^https:\/\/checkout\.stripe\.com\//.test(result.url||''))throw new Error('invalid_checkout');
    window.location.assign(result.url);
  }catch{message('Secure checkout is not yet available. No payment was initiated.');}
  finally{button.disabled=false;}
 });
}
manage.addEventListener('click',async()=>{
  manage.disabled=true;
  try{
    const data=await api('/api/billing/portal',{method:'POST'});
    if(!/^https:\/\/billing\.stripe\.com\//.test(data.url||''))throw new Error('invalid_portal');
    window.location.assign(data.url);
  }catch{message('Subscription management is temporarily unavailable.');}
  finally{manage.disabled=false;}
});
async function loadHistory(){
  if(!activeUser||sessionUncertain)return null;
  const epoch=generation,subject=activeUser.id;
  const data=await api('/api/household/plans');
  if(epoch!==generation||!activeUser||activeUser.id!==subject)throw new Error('session_changed');
  window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:data}));
  return data;
}
window.spinFamilyHistory={
  eligible:sessionReady,
  async older(cursor){
    if(!sessionReady()||typeof cursor!=='string'||cursor.length>160)throw new Error('invalid_history_cursor');
    const epoch=generation,subject=activeUser.id;
    const data=await api('/api/household/plans?cursor='+encodeURIComponent(cursor));
    if(epoch!==generation||!activeUser||activeUser.id!==subject||sessionUncertain)throw new Error('session_changed');
    return data;
  },
  async planningChoices(){
    if(!sessionReady()||!isPlus)throw new Error('plus_required');
    const epoch=generation,data=await api('/api/household/suggestions');
    if(epoch!==generation||!activeUser||!isPlus)throw new Error('session_changed');
    return data;
  },
  async suggest(options){
    if(!sessionReady()||!isPlus)throw new Error('plus_required');
    const epoch=generation,data=await api('/api/household/suggestions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(options)});
    if(epoch!==generation||!activeUser||!isPlus)throw new Error('session_changed');
    return data;
  },
  refresh:loadHistory,
  async accept(plan){
    if(!sessionReady())throw new Error('authentication_required');
    const epoch=generation;
    const result=await api('/api/household/plans',{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({action:'accept',plan})});
    if(epoch!==generation||!activeUser)throw new Error('session_changed');
    window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:result}));
    return result;
  },
  async complete(id){
    if(!sessionReady())throw new Error('authentication_required');
    const epoch=generation;
    const result=await api('/api/household/plans',{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({action:'complete',id})});
    if(epoch!==generation||!activeUser)throw new Error('session_changed');
    window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:result}));
    return result;
  },
  async remove(id){
    if(!sessionReady())throw new Error('authentication_required');
    const epoch=generation;
    const result=await api('/api/household/plans',{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({action:'delete',id})});
    if(epoch!==generation||!activeUser)throw new Error('session_changed');
    window.dispatchEvent(new CustomEvent('spinfamily:history',{detail:result}));
    return result;
  }
};
window.spinFamilyPlus={
  async add(name,category,planning){
    if(!sessionReady()||!isPlus)throw new Error('plus_required');
    const epoch=generation;
    const data=await api('/api/household/activities',{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({name,category,...(planning?{planning}:{})})});
    if(epoch!==generation||!activeUser||!isPlus)throw new Error('session_changed');
    window.dispatchEvent(new CustomEvent('spinfamily:catalog-changed'));
    return data.activity;
  }
};
(async()=>{
  try{
    const settings=await getSettings();
    signupAllowed=!Boolean(settings.disableSignup);if(!signupAllowed)authMode('signin');
    updateControls();
    if(!signupAllowed)message('Free registration is currently closed by the identity provider. Existing accounts can still sign in.');
    for(const [provider,enabled] of Object.entries(settings.providers||{})){
      if(!enabled||provider==='email')continue;
      const button=document.createElement('button');button.type='button';
      button.textContent='Continue with '+(provider==='google'?'Google':provider);
      button.addEventListener('click',()=>{device.oauth();oauthLogin(provider);});authForm.append(button);
    }
    const callback=await handleAuthCallback();
    const restored=await device.start(callback);
    device.enable();
    if(device.active&&!restored)return;
    await refresh(restored);
  }
  catch{activeUser=null;isPlus=false;resetActivities();updateControls();
    message('Account services are temporarily unavailable. Free activities still work.');}
})();
