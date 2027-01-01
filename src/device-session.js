// The device credential is HttpOnly. The temporary OAuth preference contains no identity data.
const supported=location.origin==='https://app.spinfamilyapp.com';
const box=document.getElementById('keepSignedIn');
const info=document.getElementById('deviceInfo');
const panel=document.getElementById('deviceChoice');
const oauthKey='sf:remember-on-return';
const channel=supported && typeof BroadcastChannel==='function'?new BroadcastChannel('sf:account'):null;
let remembered=null,timer,checking=false,busy=false;
const baseHelp='Up to 30 days. Use only on a private device.';
if(channel)channel.onmessage=()=>location.reload();

async function request(action,subject){
  const headers={'X-SpinFamily-Device':action};
  if(subject)headers['X-SpinFamily-Account']=subject;
  const response=await fetch('/api/account/device',{method:'POST',headers,credentials:'same-origin',
    cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!response.ok)throw Error('Device session unavailable');
  return response.json();
}
function clearBrowserSession(){
  // Stop the short-lived SDK session from being restored in this or another tab.
  try{localStorage.removeItem('gotrue.user');}catch{}
  for(const name of ['nf_jwt','nf_refresh'])document.cookie=name+'=; Path=/; Secure; SameSite=Lax; Max-Age=0';
}
function reload(){
  channel?.postMessage('changed');
  location.reload();
}
function show(session){
  // The database sets the absolute cutoff, even if the phone's clock is wrong.
  remembered={...session,deadline:Date.now()+session.remaining};
  box.checked=true;
  info.textContent='Until '+new Date(session.expires).toLocaleDateString()+'. Turning this off signs you out.';
  clearTimeout(timer);
  timer=setTimeout(recheck,Math.min(2147483647,Math.max(1000,session.remaining+100)));
}
async function recheck(){
  if(!remembered||checking||busy)return;
  if(Date.now()>=remembered.deadline){location.reload();return;}
  checking=true;
  try{
    const state=await request('restore');
    if(busy||!remembered)return;
    if(!state.remembered||state.id!==remembered.id){location.reload();return;}
    show(state);
  }catch{
    if(remembered&&Date.now()>=remembered.deadline)location.reload();
  }finally{checking=false;}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)recheck();});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
window.addEventListener('online',recheck);

export const device={
  get active(){return Boolean(remembered);},
  get selected(){return supported&&box.checked;},
  get busy(){return busy;},
  enable(){panel.hidden=!supported;},
  lock(value){box.disabled=busy||value;},
  setMode(signup){
    if(supported&&!remembered){panel.hidden=signup;if(signup)box.checked=false;}
  },
  oauth(){
    if(!supported)return;
    try{
      sessionStorage.removeItem(oauthKey);
      if(box.checked)sessionStorage.setItem(oauthKey,String(Date.now()+600000));
    }catch{}
  },
  async start(callback){
    if(!supported)return null;
    let until=0;
    try{until=Number(sessionStorage.getItem(oauthKey));sessionStorage.removeItem(oauthKey);}catch{}
    if(callback?.user){
      // A fresh provider login must never inherit a previous household's device session.
      await request('replace');
      if(callback.type==='oauth'&&Date.now()<until)await this.remember(callback.user);
      return null;
    }
    const state=await request('restore');
    if(state.remembered){
      clearBrowserSession();
      show(state);
      return {id:state.id};
    }
    if(state.expired)clearBrowserSession();
    return null;
  },
  async remember(user){
    busy=true;box.disabled=true;
    try{
      const state=await request('remember',user.id);
      if(!state.remembered||state.id!==user.id)throw Error();
      clearBrowserSession();
      show(state);
      reload(); // Dispose of the SDK's in-memory token and refresh timer.
      return true;
    }catch{
      box.checked=false;
      info.textContent='Could not remember this device. Sign in again to retry.';
      return false;
    }finally{busy=false;box.disabled=false;}
  },
  async forget(deleted=false){
    if(!supported)return;
    busy=true;
    try{
      // The account deletion transaction already revoked every device.
      try{await request('forget');}catch(error){if(!deleted)throw error;}
      clearBrowserSession();
      clearTimeout(timer);remembered=null;
      box.checked=false;info.textContent=baseHelp;
      if(deleted)channel?.postMessage('changed');else reload();
    }finally{busy=false;}
  },
  onChange(handler){box.onchange=handler;},
  reset(){box.checked=false;info.textContent=baseHelp;}
};
