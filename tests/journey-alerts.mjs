import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {randomBytes,createECDH} from 'node:crypto';
import {MIN,MAX_ACTIVE,MAX_FEEDS,MAX_SENDS,subscription,cleanLegs,freshBoard,exactTrain,evaluate} from '../worker/alerts/core.mjs';
import {handle,tick,send} from '../worker/alerts/index.mjs';
const require=createRequire(new URL('../worker/alerts/package.json',import.meta.url));
const webpush=require('web-push');
const now=Date.now(),start=now+4*MIN,arrive=now+35*MIN;
const b64=x=>x.toString('base64url'),token=()=>b64(randomBytes(32));
const receiver=createECDH('prime256v1');receiver.generateKeys();
const sub=(id='abc')=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+id,keys:{p256dh:b64(receiver.getPublicKey()),auth:b64(randomBytes(16))}});
const leg=(from='NWD',to='CRW')=>({mode:'rail',from,to,fromName:'Norwood Junction',toName:'Crawley',depart:start,arrive,platform:'2'});
const row=(opts={})=>({destination:{crs:'CRW'},departs:{scheduled:new Date(start).toISOString(),estimate:{type:'forecast',at:new Date(start).toISOString()}},platform:{type:'known',source:'forecast',number:'2'},...opts});
function makeDB(){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../worker/alerts/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(query){let stmt=sql.prepare(query);function wrap(args){return {bind(...a){return wrap(a);},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};},async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};}};}return wrap([]);}};
 return {DB,sql};
}
function envFor(DB){const keys=webpush.generateVAPIDKeys();return {DB,VAPID_PUBLIC:keys.publicKey,VAPID_PRIVATE:keys.privateKey,VAPID_SUBJECT:'https://timstimetable.com',ALERT_LIMIT:{limit:async()=>({success:true})},ALERTS_ENABLED:'true',ALLOWED_ORIGINS:'http://localhost:5500'};}
function request(path,data,origin='http://localhost:5500'){return new Request('https://alerts.example'+path,{method:data?'POST':'GET',headers:{Origin:origin,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});}
async function add(env,t=token(),s=sub(),legs=[leg()]){return [t,await handle(request('/subscribe',{token:t,subscription:s,legs}),env)];}

test('strict subscription hosts, keys, duration, size and private fields',()=>{
 assert.ok(subscription(sub()));
 for(const endpoint of ['http://fcm.googleapis.com/fcm/send/a','https://evil.example/a','https://fcm.googleapis.com.evil.example/fcm/send/a','https://user@fcm.googleapis.com/fcm/send/a','https://fcm.googleapis.com:444/fcm/send/a','https://fcm.googleapis.com/another-path'])assert.equal(subscription({...sub(),endpoint}),null,endpoint);
 assert.equal(subscription({...sub(),keys:{auth:'x',p256dh:'y'}}),null);
 assert.equal(cleanLegs([{...leg(),depart:now+3*60*MIN,arrive:now+4*60*MIN}],now),null);
 const safe=cleanLegs([{...leg(),gps:[51,-0.1],home:'Private house',other:'something'}],now);
 assert.ok(safe);assert.ok(!JSON.stringify(safe).includes('Private'));assert.ok(!('gps' in safe[0]));
});
test('only fresh and uniquely identified rail services can cause live alerts',()=>{
 const data={type:'ok',live_data:{type:'arriving'},generated_at:new Date(now).toISOString(),data:[row()]};
 assert.equal(freshBoard(data,new Date(now).toISOString(),now).length,1);
 assert.equal(freshBoard({...data,generated_at:new Date(now-4*MIN).toISOString()},'',now),null);
 assert.equal(freshBoard({...data,live_data:{type:'unavailable'}},'',now),null);
 assert.equal(exactTrain(leg(),[row(),row()]),null);
 assert.equal(exactTrain(leg(),[row({departs:{scheduled:new Date(start+86400000).toISOString()}})]),null);
 assert.equal(exactTrain(leg(),[row({destination:{crs:'OXF'}})]),null);
 const good=exactTrain(leg(),[row({destination:{crs:'OXF'},calling_points:[{station:{crs:'CRW'}}]})]);assert.ok(good);
 assert.match(evaluate(leg(),0,{},null,now).message.body,/scheduled/);
 assert.ok(!evaluate(leg(),0,{},null,now).message.body.includes('Platform'));
 const change=row({departs:{scheduled:new Date(start).toISOString(),estimate:{type:'forecast',at:new Date(start+12*MIN).toISOString()}},platform:{type:'known',source:'forecast',number:'4'}});
 const x=evaluate(leg(),0,{},change,now);assert.match(x.message.body,/12 min late/);assert.match(x.message.body,/Platform changed to 4/);
 assert.equal(evaluate(leg(),0,x.state,change,now+MIN).message,null);
 const cancel=row({departs:{scheduled:new Date(start).toISOString(),estimate:{type:'cancelled'}}});
 const c=evaluate(leg(),0,{},cancel,now);assert.match(c.message.title,/cancelled/);assert.equal(evaluate(leg(),0,c.state,cancel,now+MIN).message,null);
 assert.equal(evaluate({...leg(),mode:'bus'},1,{},null,start+MIN).message,null);
});
test('opt-in, idempotent registration, origin checks, stop capability, and cleanup',async()=>{
 const {DB,sql}=makeDB(),env=envFor(DB),s=sub(),t=token();
 assert.equal((await handle(request('/config',null,'https://evil.example'),env)).status,403);
 assert.equal((await handle(request('/config'),{...env,ALERTS_ENABLED:'false'})).status,503);
 assert.equal((await handle(request('/config'),{...env,ALERT_LIMIT:{limit:async()=>({success:false})}})).status,429);
 assert.equal((await add(env,t,s))[1].status,201);
 assert.equal((await add(env,t,s))[1].status,200);
 assert.equal((await add(env,token(),s))[1].status,409);
 assert.equal(sql.prepare('SELECT count(*) n FROM journeys').get().n,1);
 await handle(request('/stop',{token:token()}),env);assert.equal(sql.prepare('SELECT count(*) n FROM journeys').get().n,1);
 await handle(request('/boarded',{token:t,count:1}),env);assert.equal(sql.prepare('SELECT boarded FROM journeys').get().boarded,1);
 await handle(request('/stop',{token:t}),env);assert.equal(sql.prepare('SELECT count(*) n FROM journeys').get().n,0);
 assert.equal((await add(env,token(),sub('expire')))[1].status,201);
 const stats=await tick(env,arrive+31*MIN,async()=>{throw Error('no fetch');},async()=>{throw Error('no send');});
 assert.equal(stats.active,0);assert.equal(sql.prepare('SELECT count(*) n FROM journeys').get().n,0);
});
test('shared board check, bounded delivery, dedupe, and provider cooldown',async()=>{
 const {DB,sql}=makeDB(),env=envFor(DB);
 for(let i=0;i<3;i++)assert.equal((await add(env,token(),sub('a'+i)))[1].status,201);
 let calls=0,pushes=0;
 const read=async crs=>{calls++;assert.equal(crs,'NWD');return {rows:[row()]};};
 const push=async(s,m)=>{pushes++;assert.match(m.body,/scheduled/);return {ok:true};};
 let stats=await tick(env,now+1000,read,push);assert.equal(stats.feeds,1);assert.equal(stats.sends,3);
 stats=await tick(env,now+MIN+1000,read,push);assert.equal(stats.sends,0);assert.equal(calls,2);assert.equal(pushes,3);
 await tick(env,now+2*MIN+1000,async()=>({cooldown:now+10*MIN}),push);
 stats=await tick(env,now+3*MIN+1000,()=>{throw Error('rate limit bypass');},push);assert.equal(stats.feeds,0);
 assert.equal(sql.prepare('SELECT count(*) n FROM journeys').get().n,3);
});
test('enforces experimental max users, feed and push budgets',async()=>{
 const {DB,sql}=makeDB(),env=envFor(DB);
 for(let i=0;i<MAX_ACTIVE;i++){
  const a=String.fromCharCode(65+Math.floor(i/26),65+i%26,65);
  assert.equal((await add(env,token(),sub('cap'+i),[leg(a)]))[1].status,201);
 }
 assert.equal((await add(env,token(),sub('over')))[1].status,409);
 let stats=await tick(env,now+2000,async()=>({rows:null}),async()=>({ok:true}));
 assert.equal(stats.feeds,MAX_FEEDS);assert.equal(stats.sends,MAX_SENDS);
 assert.equal(sql.prepare('SELECT count(*) n FROM journeys').get().n,MAX_ACTIVE);
});
test('web push produces encrypted authenticated request, refuses redirect and expires dead subscription',async()=>{
 const {DB}=makeDB(),env=envFor(DB),s=sub();const before=globalThis.fetch;
 try{
  globalThis.fetch=async(url,options)=>{
   assert.equal(url,s.endpoint);assert.equal(options.redirect,'error');assert.equal(options.method,'POST');
   const h=new Headers(options.headers);assert.match(h.get('authorization'),/^vapid /i);assert.equal(h.get('content-encoding'),'aes128gcm');assert.equal(h.get('ttl'),'120');
   assert.ok(!Buffer.from(options.body).includes(Buffer.from('Private alert title')));
   return new Response(null,{status:410});
  };
  const result=await send(s,{title:'Private alert title',body:'Reminder',tag:'leg-0'},'a'.repeat(64),env);
  assert.equal(result.gone,true);
 }finally{globalThis.fetch=before;}
});
