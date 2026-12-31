import security from '../lib/request-security.cjs';
import curated from '../assets/local/events.json' with {type:'json'};
import {available,combine} from '../assets/local/catalog.mjs';
import {currentFeed} from './local-events.mjs';

const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store','vary':'Cookie, Authorization'}});
export async function favorites(req,{getUser,transaction,feed=currentFeed,clock=Date.now}){
  const write=req.method==='POST';
  if(!write&&req.method!=='GET')return reply({error:'method'},405);
  if(write&&!security.sameOriginMutation(req))return reply({error:'origin'},403);
  let owner;
  try{owner=(await getUser())?.id}catch{return reply({error:'auth_unavailable'},503)}
  if(!owner)return reply({error:'sign_in'},401);
  // The header can only reject a stale tab. SQL ownership always comes from Identity.
  if(req.headers.get('x-spinfamily-account')!==owner)return reply({error:'session_changed'},409);
  let change=null,expiry;
  if(write){
    if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'json'},415);
    if(Number(req.headers.get('content-length'))>256)return reply({error:'size'},413);
    try{
      const raw=await req.text();
      if(raw.length>256)return reply({error:'size'},413);
      change=JSON.parse(raw);
      if(Object.keys(change).sort().join(',')!=='id,save'||typeof change.id!=='string'||!/^[a-z0-9-]{1,112}$/.test(change.id)||typeof change.save!=='boolean')throw Error();
    }catch{return reply({error:'invalid_change'},422)}
    if(change.save){
      const catalog=combine(curated,await feed(),clock());
      const event=available(catalog,clock()).find(e=>e.id===change.id);
      if(!event)return reply({error:'event_unavailable'},410);
      expiry=new Date(Math.min(Date.parse(event.start),Date.parse(event.cutoff||event.start),Date.parse(event.reviewedAt||catalog.reviewedAt)+30*86400000));
    }
  }
  try{
    return await transaction(async db=>{
      if(write){
        await db.query('INSERT INTO account_profiles(identity_subject) VALUES($1) ON CONFLICT DO NOTHING',[owner]);
        await db.query('SELECT identity_subject FROM account_profiles WHERE identity_subject=$1 FOR UPDATE',[owner]);
        await db.query('DELETE FROM local_event_favorites WHERE identity_subject=$1 AND expires_at<=now()',[owner]);
        if(change.save){
          const result=await db.query(`INSERT INTO local_event_favorites(identity_subject,event_id,expires_at)
            SELECT $1::text,$2::text,$3::timestamptz WHERE $3::timestamptz>now() AND
            (SELECT count(*) FROM local_event_favorites WHERE identity_subject=$1 AND event_id<>$2)<100
            ON CONFLICT(identity_subject,event_id) DO UPDATE SET expires_at=EXCLUDED.expires_at`,[owner,change.id,expiry]);
          if(!result.rowCount)return reply({error:'limit_or_expired'},409);
        }else await db.query('DELETE FROM local_event_favorites WHERE identity_subject=$1 AND event_id=$2',[owner,change.id]);
      }
      const result=await db.query('SELECT event_id FROM local_event_favorites WHERE identity_subject=$1 AND expires_at>now() ORDER BY event_id LIMIT 100',[owner]);
      return reply({ids:result.rows.map(row=>row.event_id)});
    });
  }catch{return reply({error:'sync_unavailable'},503)}
}
