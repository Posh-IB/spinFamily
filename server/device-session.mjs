import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {getUser} from '@netlify/identity';
import {transaction} from './database.mjs';
import security from '../lib/request-security.cjs';

const cookieName='__Host-sfDevice';
const lifetime=30*86400;
const identity='https://app.spinfamilyapp.com/.netlify/identity';
const options='; Path=/; Secure; HttpOnly; SameSite=Lax';
const hash=key=>createHash('sha256').update(key).digest();
function cookie(req,name){
  const values=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));
  if(values.length!==1)return '';
  try{return decodeURIComponent(values[0].slice(name.length+1));}catch{return '';}
}
function deviceKey(req){
  const value=cookie(req,cookieName);
  return /^[\w-]{43}$/.test(value)?Buffer.from(value,'base64url'):null;
}
// Authenticated encryption binds each device's provider credentials to its owner.
// Only a digest of the random 256-bit key is retained for lookup.
function seal(key,owner,session){
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(owner));
  const data=Buffer.concat([cipher.update(JSON.stringify(session)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]);
}
function open(key,owner,data){
  const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12));
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(data.subarray(12,28));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString());
}
async function provider(path,init){
  const res=await fetch(identity+path,{...init,redirect:'error',signal:AbortSignal.timeout(7000)});
  if([400,401,403].includes(res.status))return null;
  if(!res.ok)throw Error('Identity unavailable');
  return res.json();
}
const verify=access=>provider('/user',{headers:{authorization:'Bearer '+access}});
async function renew(refresh,subject){
  const result=await provider('/token',{method:'POST',body:new URLSearchParams({
    grant_type:'refresh_token',refresh_token:refresh
  })});
  if(!result?.access_token || !(Number(result.expires_in)>0))return null;
  if((await verify(result.access_token))?.id!==subject)return null;
  return {access:result.access_token,refresh:result.refresh_token||refresh,
    renewAt:Date.now()+Math.max(1,Number(result.expires_in)-90)*1000};
}
async function remove(db,key){
  await db.query('DELETE FROM remembered_devices WHERE key_hash=$1',[hash(key)]);
  return null;
}
async function resolveDevice(key){
  // Serialize redemption of single-use refresh tokens across tabs and concurrent functions.
  return transaction(async db=>{
    const row=(await db.query('SELECT * FROM remembered_devices WHERE key_hash=$1 FOR UPDATE',[hash(key)])).rows[0];
    if(!row)return null;
    const subject=row.identity_subject,expires=+row.expires_at;
    if(expires<=Date.now())return remove(db,key);
    let session=open(key,subject,row.encrypted_session);
    if(session.renewAt<=Date.now()){
      session=await renew(session.refresh,subject);
      if(!session)return remove(db,key);
      await db.query('UPDATE remembered_devices SET encrypted_session=$2 WHERE key_hash=$1',
        [hash(key),seal(key,subject,session)]);
    }else if((await verify(session.access))?.id!==subject){
      return remove(db,key);
    }
    if(expires<=Date.now())return remove(db,key);
    return {id:subject,expires};
  });
}

export async function accountUser(req){
  const key=deviceKey(req);
  if(!key)return getUser();
  if(new URL(req.url).origin!==new URL(identity).origin)return null;
  return resolveDevice(key);
}

function reply(data,status=200,key=undefined,clearNormal=false){
  if(data.remembered)data.remaining=Math.max(0,data.expires-Date.now());
  const headers=new Headers({'cache-control':'private, no-store','vary':'Cookie'});
  if(key!==undefined)headers.append('set-cookie',cookieName+'='+(key?.toString('base64url')||'')+options+'; Max-Age='+(key?lifetime:0));
  if(clearNormal)for(const name of ['nf_jwt','nf_refresh']){
    headers.append('set-cookie',name+'=; Path=/; Secure; SameSite=Lax; Max-Age=0');
  }
  return Response.json(data,{status,headers});
}
export async function deviceSession(req){
  if(req.method!=='POST')return reply({error:'method'},405);
  if(!security.sameOriginMutation(req)||new URL(req.url).origin!==new URL(identity).origin||
     req.headers.get('origin')!==new URL(identity).origin)return reply({error:'origin'},403);
  const key=deviceKey(req), action=req.headers.get('x-spinfamily-device');
  try{
    if(action==='restore'){
      if(!key)return reply({remembered:false});
      const user=await resolveDevice(key);
      return user?reply({remembered:true,...user}):reply({remembered:false,expired:true},200,null,true);
    }
    if(action==='forget'||action==='replace'){
      if(key)await transaction(db=>remove(db,key));
      return reply({remembered:false},200,null,action==='forget');
    }
    if(action!=='remember')return reply({error:'action'},400);
    const access=cookie(req,'nf_jwt'), refresh=cookie(req,'nf_refresh');
    if(!access||!refresh)return reply({error:'sign_in_required'},401);
    const subject=(await verify(access))?.id;
    if(!subject||subject!==req.headers.get('x-spinfamily-account'))return reply({error:'sign_in_required'},401);
    // Exchange the browser's refresh credential before moving renewal to the server.
    const session=await renew(refresh,subject);
    if(!session)return reply({error:'sign_in_required'},401);
    const newKey=randomBytes(32);
    const expires=await transaction(async db=>{
      if(key)await remove(db,key);
      await db.query('DELETE FROM remembered_devices WHERE expires_at<=now()');
      await db.query('INSERT INTO account_profiles(identity_subject) VALUES($1) ON CONFLICT DO NOTHING',[subject]);
      const row=await db.query('INSERT INTO remembered_devices(key_hash,identity_subject,encrypted_session) VALUES($1,$2,$3) RETURNING expires_at',
        [hash(newKey),subject,seal(newKey,subject,session)]);
      return +row.rows[0].expires_at;
    });
    return reply({remembered:true,id:subject,expires},200,newKey,true);
  }catch{return reply({error:'session_unavailable'},503);}
}
