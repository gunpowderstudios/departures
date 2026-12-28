// Pure, bounded rules for a short-lived journey subscription. No location tracking.
export const MIN=60000, MAX_ACTIVE=100, MAX_LEGS=8, MAX_FEEDS=12, MAX_SENDS=20;
const CRS=/^[A-Z]{3}$/, TOKEN=/^[A-Za-z0-9_-]{43}$/, KEY=/^[A-Za-z0-9_-]+$/;
export function validToken(v){return typeof v==='string'&&TOKEN.test(v);}
export function subscription(input){
 if(!input||typeof input.endpoint!=='string'||input.endpoint.length>2048)return null;
 let u;try{u=new URL(input.endpoint);}catch{return null;}
 // Only known browser push services. Do not allow arbitrary URLs, ports, credentials or redirects.
 const allowed=u.hostname==='fcm.googleapis.com'&&u.pathname.startsWith('/fcm/send/')||
  u.hostname==='updates.push.services.mozilla.com'&&u.pathname.startsWith('/wpush/')||
  u.hostname==='web.push.apple.com'&&u.pathname.length>1||
  u.hostname.endsWith('.web.push.apple.com')&&u.pathname.length>1||
  u.hostname.endsWith('.notify.windows.com')&&u.pathname.length>1;
 if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||!allowed)return null;
 const k=input.keys||{};
 if(typeof k.p256dh!=='string'||k.p256dh.length!==87||!KEY.test(k.p256dh)||
    typeof k.auth!=='string'||k.auth.length!==22||!KEY.test(k.auth))return null;
 return {endpoint:u.href,keys:{p256dh:k.p256dh,auth:k.auth}};
}
const stationName=(s,code)=>typeof s==='string'&&s.length<=64&&/^[\p{L}\p{N} &.'’()/-]+$/u.test(s)?s:code;
export function cleanLegs(input,now){
 if(!Array.isArray(input)||!input.length||input.length>MAX_LEGS)return null;
 const out=[];
 for(const l of input){
  if(!l||!Number.isSafeInteger(l.depart)||!Number.isSafeInteger(l.arrive)||
   l.depart<now-30*MIN||l.depart>now+12*60*MIN||l.arrive<l.depart||l.arrive>now+12*60*MIN||
   (out.length&&l.depart<out[out.length-1].arrive))return null;
  const rail=l.mode==='rail'&&CRS.test(l.from)&&CRS.test(l.to);
  const mode=rail?'rail':(['bus','tram','tube','train','ferry','ride'].includes(l.mode)?l.mode:'ride');
  const line=typeof l.line==='string'&&/^[A-Za-z0-9 -]{1,18}$/.test(l.line)?l.line:'';
  const p=typeof l.platform==='string'&&/^[0-9]{1,3}[A-Za-z]?$/.test(l.platform)?l.platform:'';
  out.push({depart:l.depart,arrive:l.arrive,mode,line,
   ...(rail?{from:l.from,to:l.to,fromName:stationName(l.fromName,l.from),toName:stationName(l.toName,l.to),platform:p}:{})});
 }
 if(out[0].depart>now+120*MIN||out[out.length-1].arrive<now)return null;
 return out;
}
export const expiresAt=legs=>legs[legs.length-1].arrive+30*MIN;
export function freshBoard(data,serverDate,now){
 const ref=Date.parse(serverDate)||now,at=Date.parse(data?.generated_at);
 return data?.type==='ok'&&data?.live_data?.type==='arriving'&&Array.isArray(data.data)&&Number.isFinite(at)&&
  Math.abs(ref-now)<5*MIN&&ref-at>=-30_000&&ref-at<=150_000?data.data:null;
}
export function exactTrain(leg,rows){
 if(!rows||leg.mode!=='rail')return null;
 const same=p=>p&&p.crs===leg.to;
 const hits=rows.filter(d=>Math.floor(Date.parse(d.departs?.scheduled)/MIN)===Math.floor(leg.depart/MIN)&&
  (same(d.destination)||(Array.isArray(d.calling_points)&&d.calling_points.some(cp=>same(cp.station)))));
 return hits.length===1?hits[0]:null;
}
export function needsFeed(leg,now){
 return leg.mode==='rail'&&now>=leg.depart-15*MIN&&now<=leg.depart+30*MIN;
}
const time=ms=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false}).format(ms);
function summary(leg){
 return leg.mode==='rail'?('Train from '+leg.fromName+' to '+leg.toName):((leg.mode==='ride'?'Service':leg.mode[0].toUpperCase()+leg.mode.slice(1))+(leg.line?' '+leg.line:''));
}
// One notification per leg per tick; simultaneous changes are combined, not spammed.
// State changes are committed only after a delivery is accepted by the push service.
export function evaluate(leg,index,old,train,now){
 const state={...old};let changes=[];
 const desc=summary(leg),scheduled=time(leg.depart);
 if(state.cancelled||state.actual)return {state,message:null};
 let expected=leg.depart;
 if(train){
  const e=train.departs?.estimate;
  if(e?.type==='cancelled'){
   state.cancelled=true;return {state,message:{title:'Service cancelled',body:desc+' · '+scheduled+'. Replan your journey.',tag:'cancel-'+index}};
  }
  if(e?.type==='actual'){state.reminded=true;state.actual=true;return {state,message:null};}
  const at=Date.parse(e?.at);
  if(e?.type==='forecast'&&Number.isFinite(at)&&Math.abs(at-leg.depart)<=3*60*MIN)expected=at;
  const delay=Math.floor((expected-leg.depart)/MIN),bucket=Math.floor(delay/10)*10;
  if(bucket>=10&&bucket>(state.delay||0)){changes.push('Expected '+time(expected)+' ('+delay+' min late)');state.delay=bucket;}
  const p=train.platform;
  if(p?.type==='known'&&p.source!=='timetable'&&typeof p.number==='string'&&/^[0-9]{1,3}[A-Za-z]?$/.test(p.number)){
   const previous=state.platform||leg.platform;
   if(previous&&previous!==p.number)changes.push('Platform changed to '+p.number);
   else if(!previous)changes.push('Platform '+p.number+' announced');
   state.platform=p.number;
  }
 }
 if(!state.reminded&&(!state.delay||train)&&expected-now<=5*MIN&&expected>now){
  changes.push((index?'Connection':'Departure')+(train&&expected!==leg.depart?' expected':' scheduled')+' at '+time(expected));
  state.reminded=true;
 }
 return {state,message:changes.length?{title:desc,body:changes.join(' · ')+'. Check station displays.',tag:'leg-'+index}:null};
}
export function nextCheck(legs,boarded,now,state){
 let next=Infinity;
 for(let i=boarded;i<legs.length;i++){
  const l=legs[i],s=state[i]||{};
  if(s.cancelled||s.actual)continue;
  // No further scheduled reminders after departure; live rail checks remain bounded.
  if(l.mode==='rail'&&now<=l.depart+30*MIN)next=Math.min(next,Math.max(now+MIN,l.depart-15*MIN));
  if(!s.reminded&&l.depart>now)next=Math.min(next,Math.max(now+MIN,l.depart-5*MIN));
 }
 return Number.isFinite(next)?next:expiresAt(legs);
}
