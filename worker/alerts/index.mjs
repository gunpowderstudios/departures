import webpush from 'web-push';
import {MIN,MAX_ACTIVE,MAX_FEEDS,MAX_SENDS,validToken,subscription,cleanLegs,expiresAt,freshBoard,exactTrain,needsFeed,evaluate,nextCheck} from './core.mjs';

const PROXY='https://tt-proxy.tim-c02.workers.dev/trainiac/v1/departures/';
const MAX_BODY=16000;
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','Vary':'Origin'};
function response(origin,status,data){
 return new Response(JSON.stringify(data),{status,headers:{...headers,'Access-Control-Allow-Origin':origin}});
}
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
function bound(value,hard){const n=Number(value);return Number.isInteger(n)&&n>=1?Math.min(n,hard):hard;}
function ready(env){return env.ALERTS_ENABLED==='true'&&!!env.DB&&!!env.ALERT_LIMIT&&!!env.VAPID_PUBLIC&&!!env.VAPID_PRIVATE&&!!env.VAPID_SUBJECT;}
async function body(req){
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('Content-Type')||''))return null;
 if(Number(req.headers.get('Content-Length'))>MAX_BODY||!req.body)return null;
 const reader=req.body.getReader();let total=0,chunks=[];
 try{while(true){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>MAX_BODY){await reader.cancel();return null;}chunks.push(r.value);}
  const bytes=new Uint8Array(total);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
 }catch{return null;}
}
export async function handle(req,env){
 const origin=req.headers.get('Origin')||'',allowed=(env.ALLOWED_ORIGINS||'').split(',').includes(origin);
 if(!allowed||!origin)return new Response('Forbidden',{status:403,headers:{'Cache-Control':'no-store'}});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600'}});
 const path=new URL(req.url).pathname;
 if(!ready(env))return response(origin,503,{error:'Journey alerts are not enabled on this server.'});
 if(!(await env.ALERT_LIMIT.limit({key:req.headers.get('CF-Connecting-IP')||'unknown'})).success)
  return response(origin,429,{error:'Too many requests. Try again later.'});
 if(path==='/config'&&req.method==='GET')return response(origin,200,{publicKey:env.VAPID_PUBLIC,liveRail:true});
 if(req.method!=='POST'||!['/subscribe','/stop','/boarded'].includes(path))return response(origin,404,{error:'Not found'});
 const data=await body(req);
 if(!data||!validToken(data.token))return response(origin,400,{error:'Invalid journey request.'});
 const id=await digest(data.token),now=Date.now();
 if(path==='/stop'){
  await env.DB.prepare('DELETE FROM journeys WHERE id=?').bind(id).run();
  return response(origin,200,{ok:true});
 }
 if(path==='/boarded'){
  if(!Number.isInteger(data.count)||data.count<1||data.count>8)return response(origin,400,{error:'Invalid boarding count.'});
  await env.DB.prepare('UPDATE journeys SET boarded=max(boarded,?) WHERE id=? AND expires>?').bind(data.count,id,now).run();
  return response(origin,200,{ok:true});
 }
 const sub=subscription(data.subscription),legs=cleanLegs(data.legs,now);
 if(!sub||!legs)return response(origin,400,{error:'Unsupported subscription or journey. Start a journey leaving within two hours.'});
 // Reject malformed encryption points before they can occupy a trial slot.
 try{const raw=Uint8Array.from(atob(sub.keys.p256dh.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));await crypto.subtle.importKey('raw',raw,{name:'ECDH',namedCurve:'P-256'},false,[]);}catch{return response(origin,400,{error:'Invalid subscription key.'});}
 const hash=await digest(sub.endpoint),expiry=expiresAt(legs),boarded=data.boarded===undefined?0:data.boarded;
 if(!Number.isInteger(boarded)||boarded<0||boarded>legs.length)return response(origin,400,{error:'Invalid boarding count.'});
 // Insert is atomic and capped. A device may have only one active subscription.
 // A replay with the same capability is idempotent; a different capability cannot overwrite a subscription.
 const existing=await env.DB.prepare('SELECT expires FROM journeys WHERE id=? AND endpoint_hash=? AND expires>?').bind(id,hash,now).first();
 if(existing)return response(origin,200,{expires:existing.expires});
 await env.DB.prepare('DELETE FROM journeys WHERE expires<=?').bind(now).run();
 let inserted;
 try{inserted=await env.DB.prepare(`INSERT INTO journeys(id,endpoint_hash,subscription,legs,boarded,next_check,expires)
  SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM journeys)< ? ON CONFLICT DO NOTHING`)
  .bind(id,hash,JSON.stringify(sub),JSON.stringify(legs),boarded,now,expiry,bound(env.ALERT_MAX_ACTIVE,MAX_ACTIVE)).run();}catch{return response(origin,503,{error:'Alerts temporarily unavailable.'});}
 if(!inserted.meta?.changes)return response(origin,409,{error:'An alert is already active on this device, or the trial is full.'});
 return response(origin,201,{expires:expiry});
}
function retryAfter(value,now){
 if(!value)return now+2*MIN;
 const n=Number(value);return Math.max(now+MIN,Number.isFinite(n)?now+n*1000:Date.parse(value)||now+2*MIN);
}
async function timedFetch(url,options,ms=4500){
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),ms);
 try{return await fetch(url,{...options,signal:control.signal,redirect:'error'});}finally{clearTimeout(timer);}
}
export async function board(crs,now){
 try{
  const r=await timedFetch(PROXY+encodeURIComponent(crs)+'?limit=40',{headers:{Origin:'https://timstimetable.com','User-Agent':'Timetable journey alerts (bounded checks)'}});
  if(r.status===429||r.status===503&&r.headers.get('Retry-After'))return {cooldown:retryAfter(r.headers.get('Retry-After'),now)};
  if(!r.ok||Number(r.headers.get('Age')||0)>90)return {};
  return {rows:freshBoard(await r.json(),r.headers.get('Date'),now)};
 }catch{return {};}
}
export async function send(sub,message,id,env){
 try{
  // Use the standard Web Push library for audited AES128GCM encryption and VAPID.
  const request=webpush.generateRequestDetails(sub,JSON.stringify({...message,tag:id.slice(0,12)+'-'+message.tag}),{
   vapidDetails:{subject:env.VAPID_SUBJECT,publicKey:env.VAPID_PUBLIC,privateKey:env.VAPID_PRIVATE},TTL:120,urgency:'normal',
   topic:id.slice(0,12)+'-'+message.tag
  });
  const headers={...request.headers};delete headers['Content-Length'];delete headers['content-length'];
  const r=await timedFetch(request.endpoint,{method:'POST',headers,body:request.body});
  return {ok:r.ok,gone:r.status===404||r.status===410,retry:r.status===429||r.status===503?retryAfter(r.headers.get('Retry-After'),Date.now()):0};
 }catch{return {ok:false};}
}
async function parallel(items,n,fn){
 for(let i=0;i<items.length;i+=n)await Promise.all(items.slice(i,i+n).map(fn));
}
export async function tick(env,now=Date.now(),readBoard=board,deliver=send){
 if(!ready(env))return {disabled:true};
 const db=env.DB;
 // A lease prevents overlapping cron invocations; expiry recovers from an interrupted run.
 await db.prepare('DELETE FROM journeys WHERE expires<=?').bind(now).run();
 if(!await db.prepare('SELECT 1 FROM journeys WHERE next_check<=? AND expires>? LIMIT 1').bind(now,now).first())return {feeds:0,sends:0,active:0};
 const lease=now+90_000;
 const lock=await db.prepare("INSERT INTO alert_meta(key,value) VALUES('lease',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE value<=?").bind(lease,now).run();
 if(!lock.meta?.changes)return {busy:true};
 let stats={feeds:0,sends:0,active:0};
 const feedCap=bound(env.ALERT_MAX_FEEDS,MAX_FEEDS),sendCap=bound(env.ALERT_MAX_SENDS,MAX_SENDS);
 try{
  const rows=(await db.prepare('SELECT * FROM journeys WHERE next_check<=? AND expires>? ORDER BY next_check,id LIMIT ?').bind(now,now,MAX_ACTIVE).all()).results||[];
  stats.active=rows.length;if(!rows.length)return stats;
  const journeys=rows.map(r=>({...r,legs:JSON.parse(r.legs),state:JSON.parse(r.state)}));
  const cooldown=Number((await db.prepare("SELECT value FROM alert_meta WHERE key='rail_cooldown'").first())?.value||0);
  let blockedUntil=cooldown;
  const feeds=new Map(),stations=[];
  for(const r of journeys)for(const l of r.legs.slice(r.boarded))if(needsFeed(l,now)&&!r.state[r.legs.indexOf(l)]?.cancelled&&!r.state[r.legs.indexOf(l)]?.actual&&!stations.includes(l.from))stations.push(l.from);
  // Rotate the bounded set so busy stations cannot permanently starve other locations.
  if(stations.length>feedCap){const shift=Math.floor(now/MIN)*feedCap%stations.length;stations.push(...stations.splice(0,shift));}
  // Small groups; stop on a rate-limit response rather than bypassing it.
  if(cooldown<=now)for(let i=0;i<Math.min(stations.length,feedCap);i+=3){
   if(blockedUntil>now)break;
   await Promise.all(stations.slice(i,Math.min(i+3,feedCap)).map(async crs=>{
    stats.feeds++;const r=await readBoard(crs,now);if(r.cooldown)blockedUntil=Math.max(blockedUntil,r.cooldown);else feeds.set(crs,r.rows||null);
   }));
  }
  if(blockedUntil>cooldown)await db.prepare("INSERT INTO alert_meta(key,value) VALUES('rail_cooldown',?) ON CONFLICT(key) DO UPDATE SET value=max(value,excluded.value)").bind(blockedUntil).run();
  const pending=[],updates=[];
  for(const r of journeys){
   const state={...r.state};let item=null;
   for(let i=r.boarded;i<r.legs.length;i++){
    const l=r.legs[i];
    if(now>l.depart+30*MIN)continue;
    const d=evaluate(l,i,state[i]||{},needsFeed(l,now)?exactTrain(l,feeds.get(l.from)):null,now);
    if(d.message){item={r,state,index:i,result:d};break;}
    state[i]=d.state;
   }
   if(item)pending.push(item);
   else updates.push({id:r.id,state:JSON.stringify(state),next:nextCheck(r.legs,r.boarded,now,state)});
  }
  // Bound the fan-out. Due alerts left over get another opportunity next minute,
  // but expired departure reminders are never sent late.
  await parallel(pending.slice(0,sendCap),4,async item=>{
   const {r,state,index,result}=item;
   stats.sends++;const sent=await deliver(JSON.parse(r.subscription),result.message,r.id,env);
   if(sent.gone){updates.push({id:r.id,remove:1});return;}
   if(sent.ok)state[index]=result.state;
   updates.push({id:r.id,state:JSON.stringify(state),next:sent.ok?Math.min(now+MIN,nextCheck(r.legs,r.boarded,now,state)):Math.max(now+MIN,sent.retry||0)});
  });
  // A single batched JSON update keeps DB calls and per-tick subrequests small.
  if(updates.length){
   const payload=JSON.stringify(updates);
   await db.prepare(`UPDATE journeys SET state=coalesce(json_extract(j.value,'$.state'),state),
     next_check=coalesce(json_extract(j.value,'$.next'),next_check)
     FROM json_each(?) j WHERE journeys.id=json_extract(j.value,'$.id') AND json_extract(j.value,'$.remove') IS NULL`).bind(payload).run();
   await db.prepare("DELETE FROM journeys WHERE id IN (SELECT json_extract(value,'$.id') FROM json_each(?) WHERE json_extract(value,'$.remove')=1)").bind(payload).run();
  }
  return stats;
 }finally{await db.prepare("UPDATE alert_meta SET value=? WHERE key='lease' AND value=?").bind(Math.floor(now/MIN)*MIN+MIN,lease).run();}
}
export default {
 async fetch(req,env){try{return await handle(req,env);}catch{return new Response('Alerts temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}},
 async scheduled(event,env,ctx){ctx.waitUntil(tick(env));}
};
