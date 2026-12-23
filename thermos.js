/* Saved trips: your saved trips, with the next journeys live. Saved on this device only (localStorage). */
(function(){
'use strict';
var key='trainspot-thermos-v1',timer=null,reqId=0,flip={};
function $(id){return document.getElementById(id);}
function read(){try{var l=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(l)?l:[];}catch(e){return [];}}
function write(l){try{localStorage.setItem(key,JSON.stringify(l));}catch(e){}}
function el(tag,cls,text,parent){var n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;if(parent)parent.appendChild(n);return n;}
function ukTime(s){if(!s)return '—';if(/^\d{4}-\d\d-\d\dT\d\d:\d\d.*[+-]\d\d:\d\d$/.test(s))return s.slice(11,16);try{return new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(s));}catch(e){return '—';}}
function est(t,live){if(!t)return null;var e=t.estimate||{};return live&&(e.type==='forecast'||e.type==='actual')&&e.at?e.at:t.scheduled;}
function mins(n){if(typeof n!=='number'||!isFinite(n))return '';return (n>=60?Math.floor(n/60)+'h ':'')+(n%60)+'m';}
function get(url,cb,direct){var via=direct||!window.__ttVia?null:window.__ttVia(url),x=new XMLHttpRequest();x.open('GET',via||url,true);x.timeout=20000;var retry=function(){if(via){get(url,cb,true);return true;}return false;};x.onload=function(){try{if(x.status!==200){if(via&&x.status>=500&&retry())return;cb('HTTP '+x.status);return;}cb(null,JSON.parse(x.responseText));}catch(e){if(retry())return;cb('Invalid data');}};x.onerror=function(){if(retry())return;cb('Network error');};x.ontimeout=function(){if(retry())return;cb('Timed out');};try{x.send();}catch(e){if(retry())return;cb('Network error');}}

var css=document.createElement('style');
css.textContent='#thermosOverlay .settings{max-width:620px}#thermosOverlay h2{font-family:"Trainspot LED","Courier New",monospace;font-weight:400;letter-spacing:.04em;font-size:30px;margin:0 0 4px}'
+'.th-trip{border-top:1px solid var(--line);padding:14px 0 12px}.th-trip:first-of-type{border-top:0}.th-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px}'
+'.th-name{flex:1;min-width:140px;font-weight:700;font-size:17px;overflow-wrap:anywhere}.th-btn{min-height:38px;padding:4px 10px;font-size:14px}'
+'.th-row{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;padding:5px 0}.th-time{font-family:"Trainspot LED Tight","Trainspot LED","Courier New",monospace;font-size:26px;letter-spacing:.04em;color:var(--ink);white-space:nowrap}'
+'.th-meta{font-size:14px;color:var(--muted)}.th-bad{color:#ff6b5a}.th-note{color:var(--muted);font-size:15px;margin:6px 0}.th-actions{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}'
+'.th-status{font-size:15px;font-weight:600;margin:0 0 4px}.th-s0{color:#6fdc8c}.th-s1{color:#ffb454}.th-s2{color:#ff6b5a}#thermosBtn,#displayThermosBtn{position:relative}[data-alert]#thermosBtn::after,[data-alert]#displayThermosBtn::after{content:"";position:absolute;top:3px;right:3px;width:10px;height:10px;border-radius:50%;background:#ffb454}[data-alert="2"]#thermosBtn::after,[data-alert="2"]#displayThermosBtn::after{background:#ff6b5a}'
+'.thermos-btn svg{display:block}.thermos-btn .thermos-label{display:none;margin-left:8px;font-weight:600;font-size:15px}'
+'@media(min-width:851px){#thermosBtn.thermos-btn{width:auto;padding:0 12px}#thermosBtn .thermos-label{display:inline}}';
document.head.appendChild(css);


var res={},lastScan=0;
function urlFor(trip,a,b){
 if(trip.kind==='any')return 'https://api.tfl.gov.uk/Journey/JourneyResults/'+encodeURIComponent(a)+'/to/'+encodeURIComponent(b)+'?timeIs=departing'+(trip.mixed?'':'&mode=bus,walking');
 return 'https://api.traini.ac/v1/journey/'+encodeURIComponent(a)+'/'+encodeURIComponent(b)+'?limit=3&max_changes=2&min_interchange_min=5';
}
function short(t){t=String(t||'').replace(/\s+/g,' ').trim();var m=t.match(/^.{20,110}?[.!]( |$)/);return m?m[0].trim():t.slice(0,110);}
function judge(trip,data){
 if(trip.kind==='any'){
  var js=data&&Array.isArray(data.journeys)?data.journeys.filter(function(j){return Array.isArray(j.legs)&&j.legs.length;}):[];
  if(!js.length)return {lvl:1,txt:'No journeys found right now'};
  js.sort(function(x,y){return new Date(x.arrivalDateTime)-new Date(y.arrivalDateTime);});
  var bad=js[0].legs.filter(function(l){return l.isDisrupted;});
  if(bad.length){var d=(bad[0].disruptions||[])[0];return {lvl:1,txt:short(d&&(d.description||d.summary||d.category))||'Disruption on this route'};}
  return {lvl:0,txt:'No disruption reported'};
 }
 if(!data||data.type!=='ok'||!Array.isArray(data.data))return null;
 if(!data.data.length)return {lvl:1,txt:'No trains found in the next 24 hours'};
 var j=data.data[0],legs=(j.type==='direct'?[j.leg]:(j.legs||[])).filter(Boolean);
 if(legs.some(function(l){var d=l.departs&&l.departs.estimate,a=l.arrives&&l.arrives.estimate;return (d&&d.type==='cancelled')||(a&&a.type==='cancelled');}))return {lvl:2,txt:'Next train cancelled'};
 function late(t){var e=t&&t.estimate;return e&&e.type==='forecast'&&e.at&&t.scheduled?Math.round((Date.parse(e.at)-Date.parse(t.scheduled))/60000):0;}
 var n=Math.max(late(j.departs),late(j.arrives));
 if(n>=10)return {lvl:n>=30?2:1,txt:'Next train running about '+n+' min late'};
 var g=Date.parse(data.generated_at);
 return Math.abs(Date.now()-g)<150000?{lvl:0,txt:'Running on time'}:null;
}
function paint(node,id){
 node.textContent='';var r=res[id];if(!r)return;node.className='th-status th-s'+r.lvl;node.textContent=(r.lvl?'⚠ ':'✓ ')+r.txt;
}
function alertDot(){
 var top=0,ids={};read().forEach(function(t){ids[t.id]=1;});
 Object.keys(res).forEach(function(k){if(ids[k]&&res[k]&&res[k].lvl>top)top=res[k].lvl;});
 ['thermosBtn','displayThermosBtn'].forEach(function(id){var b=$(id);if(!b)return;if(top){b.setAttribute('data-alert',String(top));if(b.dataset.t0===undefined)b.dataset.t0=b.getAttribute('title')||'';b.setAttribute('title',(b.dataset.t0?b.dataset.t0+' · ':'')+'a saved trip has a problem');}else{b.removeAttribute('data-alert');if(b.dataset.t0!==undefined)b.setAttribute('title',b.dataset.t0);}});
}
function scan(){
 if(document.hidden||navigator.onLine===false)return;var list=read().slice(0,6);lastScan=Date.now();
 list.forEach(function(trip){var a=trip.kind==='any'?trip.a:trip.from,b=trip.kind==='any'?trip.b:trip.to;if(!a||!b)return;
  get(urlFor(trip,a,b),function(err,data){if(err)return;var j=judge(trip,data);if(j)res[trip.id]=j;else delete res[trip.id];alertDot();var n=document.querySelector('#thermosBody .th-trip[data-id="'+trip.id+'"] .th-status');if(n&&!flip[trip.id])paint(n,trip.id);});
 });
}
function setStatus(trip,box,j){if(j)res[trip.id]=j;else delete res[trip.id];var n=box.parentNode&&box.parentNode.querySelector('.th-status');if(n)paint(n,trip.id);if(!flip[trip.id])alertDot();}
function line(parent,j,live){
 var legs=(j.type==='direct'?[j.leg]:(j.legs||[])).filter(Boolean);if(!legs.length)return;
 var row=el('div','th-row',undefined,parent),dep=est(j.departs,live),arr=est(j.arrives,live);
 var bad=legs.some(function(l){var d=l.departs&&l.departs.estimate,a=l.arrives&&l.arrives.estimate;return (d&&d.type==='cancelled')||(a&&a.type==='cancelled');});
 el('span','th-time',ukTime(dep)+' → '+ukTime(arr),row);
 var ch=legs.length-1,pl=legs[0].departure_platform,plat=pl&&pl.type==='known'&&pl.number?' · Plat '+pl.number:'';
 var late=j.departs&&j.departs.estimate&&j.departs.estimate.type==='forecast'&&j.departs.estimate.at&&j.departs.scheduled&&j.departs.estimate.at!==j.departs.scheduled?' · was '+ukTime(j.departs.scheduled):'';
 el('span','th-meta'+(bad?' th-bad':''),(bad?'Cancelled · ':'')+mins(j.duration_minutes)+(ch===0?' · Direct':' · '+ch+' change'+(ch===1?'':'s'))+plat+late,row);
}
function btime(v){return typeof v==='string'&&/T\d\d:\d\d/.test(v)?v.split('T')[1].slice(0,5):'—';}
function loadAny(trip,box){
 var a=flip[trip.id]?trip.b:trip.a,b=flip[trip.id]?trip.a:trip.b,id=++reqId;box.dataset.req=String(id);
 box.textContent='';el('p','th-note','Checking live journeys…',box);
 var url=urlFor(trip,a,b);
 get(url,function(err,data){
  if(box.dataset.req!==String(id))return;box.textContent='';setStatus(trip,box,err?null:judge(trip,data));
  var js=!err&&data&&Array.isArray(data.journeys)?data.journeys.filter(function(j){return Array.isArray(j.legs)&&j.legs.length;}):[];
  if(!js.length){el('p','th-note',err?'Could not get journeys just now.':'No journeys found right now.',box);return;}
  js.sort(function(x,y){return new Date(x.arrivalDateTime)-new Date(y.arrivalDateTime);});
  js.slice(0,3).forEach(function(j){
   var row=el('div','th-row',undefined,box);el('span','th-time',btime(j.startDateTime)+' → '+btime(j.arrivalDateTime),row);
   var rides=j.legs.filter(function(l){return (l.mode||{}).id!=='walking';}),ch=Math.max(0,rides.length-1);
   var sum=j.legs.map(function(l){var w=(l.mode||{}).id==='walking',line=(l.routeOptions&&l.routeOptions[0]&&l.routeOptions[0].name)||'';return w?'Walk '+(l.duration||0)+'m':((l.mode&&l.mode.name||'Ride')+(line&&line.length<14?' '+line:''));}).join(' › ');
   el('span','th-meta',mins(j.duration)+(rides.length?(ch?' · '+ch+' change'+(ch===1?'':'s'):' · Direct'):' · Walk only')+' · '+sum,row);
  });
 });
}
function load(trip,box){
 if(trip.kind==='any'){loadAny(trip,box);return;}
 var a=flip[trip.id]?trip.to:trip.from,b=flip[trip.id]?trip.from:trip.to,id=++reqId;box.dataset.req=String(id);
 box.textContent='';el('p','th-note','Checking live journeys…',box);
 get(urlFor(trip,a,b),function(err,data){
  if(box.dataset.req!==String(id))return;box.textContent='';
  if(err||!data||data.type!=='ok'||!Array.isArray(data.data)){el('p','th-note','Could not get journeys just now. '+(err||''),box);return;}
  setStatus(trip,box,judge(trip,data));
  var g=Date.parse(data.generated_at),live=!!(data.live_data&&data.live_data.type==='arriving'&&isFinite(g)&&Math.abs(Date.now()-g)<150000);
  if(!data.data.length){el('p','th-note','No journeys found in the next 24 hours.',box);return;}
  data.data.slice(0,3).forEach(function(j){line(box,j,live);});
  if(!live)el('p','th-note','Showing scheduled times; live estimates unavailable.',box);
 });
}
function render(){
 var body=$('thermosBody');body.textContent='';var list=read();
 if(!list.length){el('p','th-note','No saved trips yet. On Plan a trip, choose your stations and tap “Add to Saved trips”.',body);var a=el('a','trip-link','Plan a trip',body);a.href='trip.html';a.style.marginTop='10px';return;}
 list.forEach(function(trip){
  var card=el('div','th-trip',undefined,body),head=el('div','th-head',undefined,card);
  var flipped=!!flip[trip.id];
  el('div','th-name',(flipped?trip.toName:trip.fromName)+' → '+(flipped?trip.fromName:trip.toName),head);
  var rb=el('button','th-btn with-icon','',head);rb.innerHTML='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg> Return';rb.type='button';rb.setAttribute('aria-label','Show the return trip');
  card.setAttribute('data-id',trip.id);var st=el('div','th-status',undefined,card);paint(st,trip.id);var box=el('div','th-live',undefined,card);
  rb.onclick=function(){flip[trip.id]=!flip[trip.id];render();};
  var acts=el('div','th-actions',undefined,card);
  var plan=el('a','trip-link th-btn','Plan this trip',acts);plan.href=trip.kind==='any'?'trip.html?mode=any&origin='+encodeURIComponent(flipped?trip.toName:trip.fromName)+'&dest='+encodeURIComponent(flipped?trip.fromName:trip.toName):'trip.html?from='+encodeURIComponent(flipped?trip.to:trip.from)+'&to='+encodeURIComponent(flipped?trip.from:trip.to);
  var rm=el('button','th-btn','Remove',acts);rm.type='button';rm.onclick=function(){if(!confirm('Remove this trip from Saved trips?'))return;write(read().filter(function(x){return x.id!==trip.id;}));render();};
  load(trip,box);
 });
}
function open(){render();$('thermosOverlay').className='overlay open';$('thermosOverlay').scrollTop=0;clearInterval(timer);timer=setInterval(function(){if(document.hidden)return;var list=read();[].forEach.call(document.querySelectorAll('#thermosBody .th-trip'),function(card,i){var t=list[i];if(t)load(t,card.querySelector('.th-live'));});},60000);var c=$('thermosClose');if(c)c.focus();}
function close(){$('thermosOverlay').className='overlay';clearInterval(timer);timer=null;}
[$('thermosBtn'),$('displayThermosBtn')].forEach(function(b){if(b)b.onclick=open;});
$('thermosClose').onclick=close;
$('thermosOverlay').addEventListener('click',function(e){if(e.target===$('thermosOverlay'))close();});
document.addEventListener('keydown',function(e){if((e.key==='Escape'||e.keyCode===27)&&$('thermosOverlay').className==='overlay open'){e.stopPropagation();close();}},true);
if(location.hash==='#thermos')open();
setTimeout(scan,2500);setInterval(function(){if(!document.hidden)scan();},300000);
document.addEventListener('visibilitychange',function(){if(!document.hidden&&Date.now()-lastScan>120000)scan();});
})();
