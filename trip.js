/* Tim’s Timetable journey planner — fresh requests share the transport engine; offline snapshots are labelled. */
(function(){
'use strict';

// Clear on a deliberate tap or Tab, without erasing a suggestion that refocuses its field.
(function(){
 var tabbing=false;
 document.addEventListener('keydown',function(e){tabbing=e.key==='Tab';},true);
 document.addEventListener('keyup',function(){tabbing=false;},true);
 ['from','to','busFrom','busTo','worldFrom','worldTo'].forEach(function(id){
  var input=document.getElementById(id),previous='',editing=false;
  function begin(){
   if(editing)return;
   editing=true;previous=input.value;input.value='';
   var box=document.getElementById(id+'Suggestions');if(box)box.hidden=true;
  }
  function restore(){
   if(previous&&!input.value)input.value=previous;
   previous='';editing=false;
  }
  input.addEventListener('click',begin);
  input.addEventListener('focus',function(){if(tabbing)begin();});
  input.addEventListener('input',function(){editing=true;previous='';});
  input.addEventListener('blur',restore);
  input.addEventListener('keydown',function(e){if(e.key==='Escape'||e.key==='Enter')restore();});
 });
})();

var lastBus=null,stations=[],sequence=0,from=document.getElementById('from'),to=document.getElementById('to'),status=document.getElementById('status'),results=document.getElementById('results'),find=document.getElementById('find');
function el(tag,cls,value,parent){var n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;if(parent)parent.appendChild(n);return n;}
/* Offline memory: the last planned journeys are kept on this device. If there is no signal, the same search shows them again, marked as saved. */
var PLAN_KEY='tt-plan-offline-v1';
function planCacheable(url){return /^https:\/\/api\.traini\.ac\/v1\/journey\//.test(url)||/^https:\/\/api\.tfl\.gov\.uk\/Journey\/JourneyResults\//.test(url);}
function planRead(){try{var o=JSON.parse(localStorage.getItem(PLAN_KEY)||'{}');return o&&typeof o==='object'?o:{};}catch(e){return {};}}
function planSave(url,text,fetchedAt){if(!planCacheable(url)||!text||text.length>250000)return;try{var o=planRead();o[url]={t:fetchedAt||Date.now(),d:text};Object.keys(o).sort(function(a,b){return o[b].t-o[a].t;}).slice(8).forEach(function(k){delete o[k];});localStorage.setItem(PLAN_KEY,JSON.stringify(o));}catch(e){}}
function planServe(url,cb){
 if(!planCacheable(url))return false;var hit=planRead()[url];if(!hit||Date.now()-hit.t>24*3600000)return false;
 var data;try{data=JSON.parse(hit.d);}catch(e){return false;}
 cb(null,data,{offline:true,savedAt:hit.t});
 return true;
}
function savedNotice(meta){return meta&&meta.offline?'Offline. Showing journeys saved at '+ukTime(new Date(meta.savedAt).toISOString())+'. Times may have changed. ':'';}
function request(url,cb,opts){
 opts=opts||{};
 return window.TTTransport.read(url,function(err,data,meta){
  meta=meta||{};
  if(err){
   if(!opts.privateLocation&&meta.status===0&&planServe(url,cb))return;
   var msg=err;
   if(meta.raw){try{var e=JSON.parse(meta.raw);msg=(e.error&&e.error.message)||e.message||msg;}catch(ignore){}}
   if(meta.retry)msg='Feed busy. Try again in '+Math.ceil(meta.retry/60)+' min.';
   cb(new Error(msg));return;
  }
  if(!opts.privateLocation&&meta.status===200)planSave(url,meta.raw,meta.fetchedAt);
  cb(null,data,meta);
 },{allow300:url.indexOf('https://api.tfl.gov.uk/Journey/')===0});
}
function query(key){var q=location.search.slice(1).split('&');for(var i=0;i<q.length;i++){var p=q[i].split('=');if(p[0]===key){try{return decodeURIComponent((p[1]||'').replace(/\+/g,' '));}catch(e){return '';}}}return '';}
function findStation(v){v=v.trim().toLowerCase();for(var i=0;i<stations.length;i++){var r=stations[i];if(r.crsCode.toLowerCase()===v||r.stationName.toLowerCase()===v)return r;}return null;}
function setStation(input,v){var r=findStation(v);input.value=r?r.stationName:v;input.setAttribute('data-code',r?r.crsCode:'');}
function fixStation(input){var v=input.value.trim();if(!v||!stations.length||!window.ttFuzzy||/^[a-z]{3}$/i.test(v))return '';var m=window.ttFuzzy(v,stations,function(r){return r.stationName;},2);if(m.length===1||(m.length>1&&m[0].stationName.toLowerCase().indexOf(v.toLowerCase().slice(0,3))===0&&m[1].stationName.toLowerCase().indexOf(v.toLowerCase().slice(0,3))!==0)){setStation(input,m[0].crsCode);return m[0].crsCode;}return '';}
function selected(input){return input.getAttribute('data-code')||((findStation(input.value)||{}).crsCode)||(stationLikely(input.value)?'':fixStation(input))||input.value.trim();}
function stationLikely(v){v=String(v||'').trim().toLowerCase();return stations.some(function(r){return r.stationName.toLowerCase().indexOf(v)>=0;});}
function hide(input){document.getElementById(input.id+'Suggestions').hidden=true;}
function suggest(input){var box=document.getElementById(input.id+'Suggestions'),q=input.value.trim().toLowerCase();box.textContent='';if(!q||!stations.length){box.hidden=true;return;}var matches=stations.filter(function(r){return r.stationName.toLowerCase().indexOf(q)>=0||r.crsCode.toLowerCase().indexOf(q)===0;}).sort(function(a,b){function rank(r){var n=r.stationName.toLowerCase(),c=r.crsCode.toLowerCase();return n===q||c===q?0:n.indexOf(q)===0?1:c.indexOf(q)===0?2:3;}return rank(a)-rank(b)||(window.ttMajor?window.ttMajor(a.crsCode)-window.ttMajor(b.crsCode):0)||a.stationName.localeCompare(b.stationName);}).slice(0,8);var fz=false;if(!matches.length&&window.ttFuzzy){matches=window.ttFuzzy(q,stations,function(r){return r.stationName;},6);fz=matches.length>0;if(fz)el('div','sg-hint','Did you mean…',box);}matches.forEach(function(r){var b=el('button','',r.stationName+' ('+r.crsCode+')',box);b.type='button';b.onclick=function(){setStation(input,r.crsCode);hide(input);input.focus();hide(input);};b.onkeydown=function(e){if(e.key==='ArrowDown'&&b.nextSibling){e.preventDefault();b.nextSibling.focus();}else if(e.key==='ArrowUp'){e.preventDefault();(b.previousSibling||input).focus();}else if(e.key==='Escape'){hide(input);input.focus();hide(input);}};});box.hidden=!matches.length;}
[from,to].forEach(function(input){input.addEventListener('input',function(){input.setAttribute('data-code','');suggest(input);});input.addEventListener('focus',function(){if(!input.getAttribute('data-code'))suggest(input);});input.addEventListener('keydown',function(e){var box=document.getElementById(input.id+'Suggestions');if(e.key==='ArrowDown'&&!box.hidden&&box.firstChild){e.preventDefault();box.firstChild.focus();}else if(e.key==='Escape')hide(input);else if(e.key==='Enter'&&!box.hidden&&box.firstChild){var exact=findStation(input.value);if(exact){setStation(input,exact.crsCode);hide(input);}else{e.preventDefault();box.firstChild.click();}}});});
document.addEventListener('click',function(e){[from,to].forEach(function(input){if(!input.parentNode.contains(e.target))hide(input);});});
function initial(){var a=query('from')||'NWD',b=query('to');setStation(from,a==='NWD'?'Norwood Junction':a);setStation(to,b==='CRW'?'Crawley':b);}
initial();
request('stations.json',function(err,data){if(!err&&Array.isArray(data)){stations=data;[bFrom,bTo].forEach(function(i){if(i&&i.value.length===3&&findStation(i.value))i.value=findStation(i.value).stationName;});[from,to].forEach(function(input){var r=findStation(input.value);if(r)setStation(input,r.crsCode);if(document.activeElement===input&&!r)suggest(input);});}});
document.getElementById('swap').onclick=function(){if(homeBusy){stopHomeTrip();homeMessage('Location search cancelled.');}var a=selected(from),b=selected(to);setStation(from,b);setStation(to,a);hide(from);hide(to);};
document.getElementById('example').onclick=function(){setStation(from,'Norwood Junction');setStation(to,'Crawley');search();};

/* Saved home is browser-only. The postcode is sent to Postcodes.io for lookup,
   and the route provider receives coordinates or station codes when you request a journey. */
var homeKey='trainspot-home-v1',home=null,homeCandidates=[],lookupId=0,homeTripId=0,homeBusy=false,placeChoice=null;
function byId(id){return document.getElementById(id);}
var homeForm=byId('homeForm'),homePc=byId('homePostcode'),homeSelect=byId('homeStation'),homeStatus=byId('homeStatus'),takeHome=byId('takeHome');
try{var stored=JSON.parse(localStorage.getItem(homeKey)||'null');if(stored&&typeof stored.postcode==='string'&&typeof stored.code==='string'&&typeof stored.name==='string')home=stored;}catch(e){}
function homeMessage(msg){homeStatus.textContent=msg;homeStatus.hidden=!msg;}
function homeUI(){byId('homeStationLabel').textContent=home?home.name:'Set your home';byId('homePostcodeLabel').textContent=home?(home.label||((home.road?home.road+', ':'')+home.postcode)):'Find your way home from your location.';byId('editHome').textContent=home?'Change home':'Set home';byId('clearHome').hidden=!home;}
function showHome(open){homeForm.hidden=!open;byId('editHome').setAttribute('aria-expanded',String(open));invalidateLookup();if(open){homePc.value=home?(home.label||home.postcode):'';homePc.focus();}}
function invalidateLookup(){lookupId++;homeCandidates=[];byId('homeStations').hidden=true;byId('lookupHome').disabled=false;homeSelect.textContent='';byId('homeRoad').textContent='';placeChoice=null;var hp=byId('homePlaces');hp.hidden=true;hp.textContent='';}
function stopHomeTrip(){homeTripId++;if(homeBusy)find.disabled=false;homeBusy=false;takeHome.disabled=false;}
function distance(lat,lon,a,b){var r=Math.PI/180,x=Math.sin((a-lat)*r/2),y=Math.sin((b-lon)*r/2),h=x*x+Math.cos(lat*r)*Math.cos(a*r)*y*y;return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));}
function nearest(lat,lon,n){return stations.filter(function(s){return typeof s.lat==='number'&&typeof s.long==='number'&&isFinite(s.lat)&&isFinite(s.long);}).map(function(s){return {code:s.crsCode,name:s.stationName,km:distance(lat,lon,s.lat,s.long)};}).sort(function(a,b){return a.km-b.km;}).slice(0,n);}
function normalPostcode(v){var p=v.toUpperCase().replace(/\s/g,'');return /^(GIR0AA|[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2})$/.test(p)?p.slice(0,-3)+' '+p.slice(-3):'';}
function loadRoads(lat,lon,pc){
 var sel=byId('homeRoad'),id=lookupId;sel.textContent='';var skip=el('option','','Skip, just use the postcode',sel);skip.value='';
 var q='[out:json][timeout:10];way(around:120,'+lat.toFixed(5)+','+lon.toFixed(5)+')["highway"]["name"];out tags center;';
 request('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q),function(err,data){
  if(id!==lookupId||err||!data||!Array.isArray(data.elements))return;
  var skipTypes=/^(footway|path|steps|cycleway|pedestrian|bridleway|track|corridor|service)$/,seen={};
  var roads=data.elements.filter(function(e){var t=e.tags||{};return t.name&&!skipTypes.test(t.highway||'')&&e.center;}).map(function(e){return {name:e.tags.name,km:distance(lat,lon,e.center.lat,e.center.lon)};}).sort(function(a,b){return a.km-b.km;}).filter(function(r){if(seen[r.name])return false;seen[r.name]=1;return true;}).slice(0,6);
  roads.forEach(function(r){var o=el('option','',r.name,sel);o.value=r.name;});
  if(roads.length&&home&&home.postcode===pc&&home.road)sel.value=home.road;else if(roads.length)sel.value=roads[0].name;
 });
}
function homeStationsFor(lat,lon){
 homeCandidates=nearest(lat,lon,5);
 if(!homeCandidates.length||homeCandidates[0].km>40){homeMessage('No nearby Great Britain railway station found.');return false;}
 homeSelect.textContent='';homeCandidates.forEach(function(s){var o=el('option','',s.name+' \u00b7 '+s.km.toFixed(1)+' km away',homeSelect);o.value=s.code;});
 byId('homeStations').hidden=false;homeMessage('Choose the station you would normally use. Distances are straight-line.');return true;
}
function homePlaceLookup(q){
 if(q.length<3){homeMessage('Enter a postcode, or a road, village or place name.');return;}
 var id=lookupId;byId('lookupHome').disabled=true;homeMessage('Looking for that place\u2026');
 request('https://photon.komoot.io/api/?q='+encodeURIComponent(q)+'&limit=6&lang=en&bbox=-9,49.8,2.1,61',function(err,data){
  if(id!==lookupId)return;byId('lookupHome').disabled=false;
  var out=[];if(!err&&data&&Array.isArray(data.features))data.features.forEach(function(f){
   var p=f.properties||{},g=(f.geometry||{}).coordinates;if(!p.name||!g||!isFinite(g[0])||!isFinite(g[1]))return;
   var where=[p.city||p.locality||p.district,p.county||p.state].filter(function(x,i,a){return x&&x!==p.name&&a.indexOf(x)===i;}).slice(0,2).join(', ');
   var label=p.name+(where?', '+where:'');if(out.some(function(o){return o.label===label;}))return;
   out.push({label:label,lat:Number(g[1]),lon:Number(g[0])});
  });
  if(!out.length){homeMessage('Could not find that place. Try a postcode, or a nearby town or road.');return;}
  var box=byId('homePlaces');box.textContent='';
  out.slice(0,5).forEach(function(o){var b=el('button','k-place',undefined,box);b.type='button';el('span','sg-name',o.label,b);
   b.onclick=function(){box.hidden=true;box.textContent='';homePc.value=o.label;placeChoice={label:o.label,ll:o.lat.toFixed(5)+','+o.lon.toFixed(5)};byId('homeRoad').hidden=true;var rl=document.querySelector('label[for="homeRoad"]');if(rl)rl.hidden=true;if(!homeStationsFor(o.lat,o.lon))placeChoice=null;};
  });
  box.hidden=false;homeMessage('Pick your place from the list.');
 });
}
byId('editHome').onclick=function(){stopHomeTrip();if(homeForm.hidden)homeMessage('');showHome(homeForm.hidden);};
homePc.addEventListener('input',function(){invalidateLookup();homeMessage('');});
homeForm.onsubmit=function(e){e.preventDefault();invalidateLookup();var pc=normalPostcode(homePc.value);if(!stations.length){homeMessage('Station list is not available yet. Please try again or reload the page.');return;}if(!pc){homePlaceLookup(homePc.value.trim());return;}byId('homeRoad').hidden=false;var rl0=document.querySelector('label[for="homeRoad"]');if(rl0)rl0.hidden=false;homePc.value=pc;var id=lookupId;byId('lookupHome').disabled=true;homeMessage('Finding stations near your home…');request('https://api.postcodes.io/postcodes/'+encodeURIComponent(pc),function(err,data){if(id!==lookupId)return;byId('lookupHome').disabled=false;var r=data&&data.result;if(err||!r||!isFinite(r.latitude)||!isFinite(r.longitude)||r.latitude===null||r.longitude===null){homeMessage('Could not find that postcode. Check it and try again.');return;}homeCandidates=nearest(Number(r.latitude),Number(r.longitude),5);if(!homeCandidates.length||homeCandidates[0].km>40){homeMessage('No nearby Great Britain railway station found.');return;}homeCandidates.forEach(function(s){var o=el('option','',s.name+' · '+s.km.toFixed(1)+' km away',homeSelect);o.value=s.code;});if(home&&home.postcode===pc&&homeCandidates.some(function(s){return s.code===home.code;}))homeSelect.value=home.code;byId('homeStations').hidden=false;loadRoads(Number(r.latitude),Number(r.longitude),pc);homeMessage('Choose the station you would normally use. Distances are straight-line.');});};
byId('saveHome').onclick=function(){var pc=normalPostcode(homePc.value),s=homeCandidates.filter(function(x){return x.code===homeSelect.value;})[0];if(!s||(!pc&&!placeChoice))return;if(pc){home={postcode:pc,code:s.code,name:s.name};var rd=byId('homeRoad').value;if(rd)home.road=rd;}else{home={postcode:'',label:placeChoice.label,ll:placeChoice.ll,code:s.code,name:s.name};}var saved=true;try{localStorage.setItem(homeKey,JSON.stringify(home));}catch(e){saved=false;}showHome(false);homeUI();homeMessage(saved?'Home saved. Tap Get me home when you’re out.':'Home set for this session only; browser storage is unavailable.');};
byId('clearHome').onclick=function(){stopHomeTrip();try{localStorage.removeItem(homeKey);}catch(e){}home=null;homeUI();showHome(false);homeMessage('Home cleared.');};
takeHome.onclick=function(){
 if(homeBusy)return;
 if(!home){showHome(true);homeMessage('');return;}
 homeRoute();
};
[from,to].forEach(function(input){input.addEventListener('input',function(){if(homeBusy){stopHomeTrip();homeMessage('Location search cancelled. Choose your stations and tap Find journeys.');}});});
homeUI();

function ukTime(s){if(!s)return '—';if(/^\d{4}-\d\d-\d\dT\d\d:\d\d.*[+-]\d\d:\d\d$/.test(s))return s.slice(11,16);var d=new Date(s);if(isNaN(d.getTime()))return /^\d\d:\d\d/.test(s)?s.slice(0,5):'—';try{return d.toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hour12:false});}catch(e){return d.toISOString().slice(11,16)+' UTC';}}
function minutes(n){if(typeof n!=='number'||!isFinite(n))return '—';return (n>=60?Math.floor(n/60)+'h ':'')+(n%60)+'m';}
function estimate(t,live){if(!t)return null;var e=t.estimate||{};return live&&(e.type==='forecast'||e.type==='actual')&&e.at?e.at:t.scheduled;}
function cancelled(t){return t&&t.estimate&&t.estimate.type==='cancelled';}
function timeText(t,live){if(!t)return '—';var e=t.estimate||{},scheduled=ukTime(t.scheduled);if(e.type==='cancelled')return scheduled+' · '+(live?'Cancelled':'Cancellation reported (verify)');if(!live)return scheduled+' scheduled';if(e.type==='delayed_no_estimate')return scheduled+' · Delayed (no estimate)';if((e.type==='forecast'||e.type==='actual')&&e.at){var at=ukTime(e.at);return (at!==scheduled?scheduled+' → '+at:at)+(e.type==='actual'?' actual':' expected');}return scheduled+' scheduled';}
function platform(p,live){if(!p||p.type!=='known'||!validPlatform(p.number))return ' · Platform TBC';return ' · Platform '+p.number+(p.source==='timetable'?' (planned)':live?'':' (last known)');}
function name(p){return p&&(p.name||p.commonName||p.crs)||'Station';}
function same(a,b){return a&&b&&((a.crs&&b.crs&&a.crs===b.crs)||name(a)===name(b));}
function msOfTfl(s){return typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s)?(/([+-]\d\d:\d\d|Z)$/.test(s)?Date.parse(s):ukEpoch(s.slice(0,10),s.slice(11,16))):NaN;}
function hhmm(ms){return ukTime(new Date(ms).toISOString());}
function inText(ms){var m=Math.round((ms-Date.now())/60000);if(m<=0&&m>-2)return 'now';if(m<0)return 'left '+(-m)+' min ago';if(m<60)return 'in '+m+' min';return 'in '+Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'');}
function paintNext(c,n){var dep=+c.getAttribute('data-dep'),then=+c.getAttribute('data-then'),kind=c.getAttribute('data-kind')||'departure';n.textContent='Next '+kind+' '+inText(dep)+' · '+hhmm(dep)+(then?' · then '+hhmm(then):'');}
/* Day label for journeys that are not today (Google shows "(Saturday)"); empty for today. */
function dayLabel(iso){
 if(!/^\d{4}-\d\d-\d\d$/.test(iso||''))return '';
 var today=ukNow().date;if(iso===today)return '';
 var d=new Date(iso+'T12:00:00Z'),txt=d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
 return (iso===addDays(today,1)?'Tomorrow · ':'')+txt;
}
/* "Later journeys": plan again starting one minute after the last journey shown, crossing midnight if needed. */
function addLaterControls(){
 var old=results.querySelector('.laterbar');if(old)old.parentNode.removeChild(old);
 var oldNote=results.querySelector('.daynote');if(oldNote)oldNote.parentNode.removeChild(oldNote);
 var cards=[].slice.call(results.querySelectorAll('article.journey[data-dep]'));
 if(!cards.length||plannerMode!=='bus')return;
 var asked=whenState(),askedDate=asked.date||ukNow().date,firstIso=cards[0].getAttribute('data-dayiso')||'';
 var firstDay=cards.map(function(c){return c.getAttribute('data-dayiso')||'';}).sort()[0];
 if(firstDay&&firstDay>askedDate){
  var note=document.createElement('div');note.className='daynote';
  note.textContent='Nothing found on '+(askedDate===ukNow().date?'today':dayLabel(askedDate)||askedDate)+(asked.time?' from '+asked.time:'')+'. The first services found are on '+dayLabel(firstDay)+'. Holiday timetables can be much shorter.';
  results.insertBefore(note,results.firstChild);
 }
 var last=Math.max.apply(null,cards.map(function(c){return +c.getAttribute('data-dep');}).filter(isFinite));
 if(!isFinite(last))return;
 var bar=document.createElement('div');bar.className='laterbar';
 var b=document.createElement('button');b.type='button';b.className='later-btn';b.textContent='Later journeys';
 b.onclick=function(){
  var p=ukParts(last+60000),w=byId('when');
  byId('timeIs').value='dep';byId('time').value=p.hour+':'+p.minute;
  w.max=addDays(ukNow().date,90);w.value=p.year+'-'+p.month+'-'+p.day;
  search();
  try{window.scrollTo({top:0,behavior:'smooth'});}catch(e){window.scrollTo(0,0);}
 };
 bar.appendChild(b);results.appendChild(bar);
}
function addNextLines(){var cards=[].slice.call(results.querySelectorAll('article.journey[data-dep]'));cards.forEach(function(c){var dep=+c.getAttribute('data-dep'),later=cards.map(function(o){return +o.getAttribute('data-dep');}).filter(function(x){return x>dep;}).sort(function(a,b){return a-b;})[0];c.setAttribute('data-then',later?String(later):'');var n=c.querySelector('.nextline');if(!n){var sum=c.querySelector('.summary');n=document.createElement('div');n.className='nextline';sum.parentNode.insertBefore(n,sum.nextSibling);}paintNext(c,n);});addLaterControls();drawAllPlots();}
setInterval(function(){[].slice.call(results.querySelectorAll('.nextline')).forEach(function(n){paintNext(n.parentNode,n);});},20000);
// Platform values have their own aligned column, alongside the stage they belong to.
function setPlatformCell(cell,label,arrival){
 var value=String(label||'Platform TBC').replace(/^ · /,'').trim().replace(/^\((.*)\)$/,'$1').replace(/^Platform\s+/i,'');
 cell.textContent=value;cell.className='platform-value'+(value==='TBC'?' platform-unknown':'');
 cell.setAttribute('aria-label',(arrival?'Arrival':'Departure')+' platform '+value);
}
function platformRows(leg,dep,arr,dp,ap,depClass,arrClass){
 var table=el('table','platform-table',undefined,leg),head=el('thead','',undefined,table),hdr=el('tr','',undefined,head);
 el('th','','Time / station',hdr).scope='col';el('th','platform-head','Platform',hdr).scope='col';
 var body=el('tbody','',undefined,table);
 function row(text,plat,arrival,cls){
  var tr=el('tr','',undefined,body),stage=el('td','platform-stage',undefined,tr);el('p',cls||'',text,stage);
  var cell=el('td','platform-value',undefined,tr);setPlatformCell(cell,plat,arrival);return cell;
 }
 var out=row(dep,dp,false,depClass);row(arr,ap,true,arrClass);return out;
}
function render(j,live){var legs=j.type==='direct'?[j.leg]:(j.legs||[]);legs=legs.filter(function(x){return !!x;});if(!legs.length)return false;var card=el('article','journey',undefined,results);card._shareRail=legs;var summary=el('div','summary',undefined,card);var dm0=Date.parse(estimate(j.departs,live));if(isFinite(dm0)){card.setAttribute('data-dep',dm0);card.setAttribute('data-kind','train');}var bad=legs.some(function(l){return cancelled(l.departs)||cancelled(l.arrives);});el('div','times',ukTime(estimate(j.departs,live))+' → '+ukTime(estimate(j.arrives,live)),summary);var count=legs.length-1;el('div','tripmeta'+(bad?' cancel':''),(bad?(live?'Cancelled · ':'Cancellation reported · '):'')+minutes(j.duration_minutes)+' scheduled · '+(count===0?'Direct':count+' change'+(count===1?'':'s')),summary);if(!bad){var sb=el('button','guide-start','Start journey',card);sb.type='button';sb.onclick=function(){startGuide({railSteps:railSteps(j)},card);};var rj=railMapJourney(j,live);if(rj&&routeMapModel(rj)){var mb=el('button','map-btn','Map',card);mb.type='button';mb.onclick=function(){showRouteMap(rj);};}}
legs.forEach(function(l,i){var leg=el('div','leg',undefined,card);el('h3','',name(l.from)+' → '+name(l.to),leg);platformRows(leg,'Departs '+timeText(l.departs,live),'Arrives '+timeText(l.arrives,live),platform(l.departure_platform,live),platform(l.arrival_platform,live),cancelled(l.departs)?'cancel':'',cancelled(l.arrives)?'cancel':'');var op=l.train&&l.train.operator;if(op)el('p','small',op.name||op.code||'',leg);if(i<legs.length-1){var conn=(j.connections||[])[i]||{},next=legs[i+1],out=conn.outlook,walk=!same(l.to,next.from),msg=(walk?'Transfer from '+name(l.to)+' to '+name(next.from):'Change at '+name(conn.at||l.to));if(typeof conn.minutes==='number')msg+=' · '+minutes(conn.minutes)+' scheduled to change';if(!live)msg+=' · check connection';else if(out==='at_risk')msg+=' · tight connection / at risk';else if(out==='unknown'||!out)msg+=' · check connection';el('div','connection'+((!live||out!=='safe'||walk)?' warn':''),msg,card);}});plotRoute(j,card,live);drawPlot(card);return true;}
/* When: Leave at / Arrive by, with an optional date. UK time throughout. */
function ukParts(ms){var p=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(ms)),o={};p.forEach(function(x){o[x.type]=x.value;});o.hour=o.hour==='24'?'00':o.hour;return o;}
function ukNow(){var o=ukParts(Date.now());return {date:o.year+'-'+o.month+'-'+o.day,time:o.hour+':'+o.minute};}
function londonOffset(ms){ms=ms-ms%60000;var o=ukParts(ms);return Date.UTC(+o.year,+o.month-1,+o.day,+o.hour,+o.minute)-ms;}
function ukEpoch(date,time){var m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(date),t=/^(\d\d):(\d\d)$/.exec(time);if(!m||!t)return NaN;var g=Date.UTC(+m[1],+m[2]-1,+m[3],+t[1],+t[2]),o=londonOffset(g);return g-londonOffset(g-o);}
function addDays(date,n){var m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(date),d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]+n));return d.getUTCFullYear()+'-'+('0'+(d.getUTCMonth()+1)).slice(-2)+'-'+('0'+d.getUTCDate()).slice(-2);}
// An hour alone means :00; compact digits work on mobile numeric keyboards.
function normaliseTime(value){
 var s=String(value||'').trim(),h,m,parts;if(!s)return '';
 if(/^\d{1,2}$/.test(s)){h=Number(s);m=0;}
 else if(/^\d{3,4}$/.test(s)){h=Number(s.slice(0,-2));m=Number(s.slice(-2));}
 else if((parts=/^(\d{1,2}):(\d{2})$/.exec(s))){h=Number(parts[1]);m=Number(parts[2]);}
 else return null;
 if(h>23||m>59)return null;
 return ('0'+h).slice(-2)+':'+('0'+m).slice(-2);
}
var journeyTime=byId('time');
journeyTime.addEventListener('blur',function(){var t=normaliseTime(journeyTime.value);if(t!==null)journeyTime.value=t;});
journeyTime.addEventListener('input',function(){journeyTime.removeAttribute('aria-invalid');});
function whenState(){var d=byId('when').value;return {arr:byId('timeIs').value==='arr',date:/^\d{4}-\d\d-\d\d$/.test(d)?d:'',time:byId('time').value};}
/* Tapping anywhere on the date field opens the pop-up calendar, not just the small icon. */
(function(){var w=document.getElementById('when');if(!w)return;w.addEventListener('click',function(){try{if(w.showPicker)w.showPicker();}catch(e){}});})();
function syncWhenLimits(){var today=ukNow().date,w=byId('when');w.min=today;w.max=addDays(today,plannerMode==='bus'?90:1);if(w.value&&(w.value<w.min||w.value>w.max))w.value='';}
function atMs(x,live){return Date.parse(estimate(x,live));}
function railWhen(list,w,live){
 if(!w.arr&&!w.date)return list;
 var now=ukNow(),date=w.date||now.date,t=w.time||now.time,target=ukEpoch(date,t);
 if(!w.date&&target<Date.now()-60000)target+=86400000;
 list=list.filter(function(j){return isFinite(atMs(j.departs,live))&&isFinite(atMs(j.arrives,live));});
 if(w.arr){var ok=list.filter(function(j){return atMs(j.arrives,live)<=target;});ok.sort(function(a,b){return atMs(b.departs,live)-atMs(a.departs,live);});return ok.slice(0,6).reverse();}
 return list.filter(function(j){return atMs(j.departs,live)>=target-60000;}).slice(0,8);
}
function needArrivalTime(){var t=normaliseTime(journeyTime.value);if(t===null){status.textContent='Enter a valid 24-hour time, such as 12 or 12:30.';journeyTime.setAttribute('aria-invalid','true');journeyTime.focus();return true;}journeyTime.value=t;journeyTime.removeAttribute('aria-invalid');var w=whenState();if(w.arr&&!w.time){status.textContent='Choose the time you need to arrive by.';journeyTime.focus();return true;}return false;}
function search(){if(/^(get|take) me home$/i.test((plannerMode==='bus'?bTo:to).value.trim())){takeHome.onclick();return;}if(needArrivalTime())return;if(plannerMode==='bus'){if(tryHomeSearch())return;var bf=bFrom.value.trim();if((!bf||bf==='Current location')&&bTo.value.trim()&&!busCoords&&!busFromChoice){locateBus(searchBus);return;}searchBus();return;}if(homeBusy){stopHomeTrip();homeMessage('Using the selected From station.');}var a=selected(from),b=selected(to),time=document.getElementById('time').value,changes=document.getElementById('changes').value;if(!a||!b){status.textContent='Enter both stations.';return;}if(a.toLowerCase()===b.toLowerCase()){status.textContent='Choose two different stations.';return;}hide(from);hide(to);var id=++sequence;results.textContent='';status.textContent='Finding journeys…';find.disabled=true;
var url='https://api.traini.ac/v1/journey/'+encodeURIComponent(a)+'/'+encodeURIComponent(b)+'?limit=8&max_changes='+encodeURIComponent(changes)+'&min_interchange_min=5';var wh=whenState();if(wh.arr||wh.date)url=url.replace('limit=8','limit=40');if(time){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){status.textContent='Enter a time in HH:MM format.';find.disabled=false;return;}if(!wh.arr&&!wh.date)url+='&from_time='+encodeURIComponent(time);}
request(url,function(err,data,meta){if(id!==sequence)return;find.disabled=false;if(err){status.textContent=err.message;return;}if(!data||data.type!=='ok'||!Array.isArray(data.data)){status.textContent=data&&typeof data.message==='string'?data.message:'No journey information was returned. Check your station names and try again.';return;}var live=!!(data.live_data&&data.live_data.type==='arriving'&&TTTransport.isFresh(data.generated_at,meta,150000)),n=0;railWhen(data.data,wh,live).forEach(function(j){if(render(j,live))n++;});addNextLines();if(n&&window.__thermosRow)window.__thermosRow();status.textContent=savedNotice(meta)+(n?(n+' journey'+(n===1?'':'s')+' found. '+(live?'Live estimates where available.':'Live estimates unavailable or older; showing scheduled times.')):(wh.arr||wh.date?'No train journeys found for that time. Trains are listed for the next 24 hours only; try allowing changes or a different time.':'No journeys found in the next 24 hours. Try allowing changes or a different time.'));});}
document.getElementById('planner').onsubmit=function(e){e.preventDefault();search();};

var plannerMode='rail',bFrom=byId('busFrom'),bTo=byId('busTo'),bRegion=byId('busRegion'),busCoords='',busFromChoice='',busToChoice='';
syncWhenLimits();
function syncJourneyOptions(){
 var mixed=bRegion.value==='mixed',visible=plannerMode==='bus';
 byId('mixedMode').setAttribute('aria-pressed',String(visible&&bRegion.value!=='london'));
 byId('busMode').setAttribute('aria-pressed',String(visible&&bRegion.value==='london'));
 byId('busHint').textContent=mixed?'TfL checks the whole route, including trains, Tube, trams, buses, DLR and walking. For journeys beyond TfL coverage, use Traveline or Maps.':bRegion.value==='gb'?'Plan a public transport journey with Traveline or Maps.':'London bus routes and walking only.';
 if(visible)find.textContent=bRegion.value==='london'?'Find bus journeys':'Find journeys';
 syncWhenLimits();
}
/* The remembered station in the Trains From box is not copied over unless it was typed or chosen this visit, so All transport starts from your location. */
var railFromTyped=!!(typeof query==='function'&&query('from'));
['input','change'].forEach(function(ev){from.addEventListener(ev,function(){railFromTyped=true;});});
function setJourney(option){
 if(plannerMode==='rail'){
  bFrom.value=railFromTyped?from.value:'';bTo.value=to.value;busCoords=busFromChoice=busToChoice='';
 }
 sequence++;stopHomeTrip();results.textContent='';status.textContent='';find.disabled=false;
 bRegion.value=option;switchMode('bus');
}
bRegion.onchange=function(){setJourney(this.value);};
byId('mixedMode').onclick=function(){setJourney('mixed');};
/* By default a trip starts from your current location (shown as Current location until you type something else). */
function syncLocBtn(){var b=byId('busLocate');if(!b)return;var on=bFrom.value.trim()==='Current location'&&!busFromChoice;b.setAttribute('aria-pressed',on?'true':'false');b.classList.toggle('active',on);}
function ensureLocFrom(){if(plannerMode==='bus'&&!bFrom.value.trim()&&!busCoords&&!busFromChoice)bFrom.value='Current location';syncLocBtn();}
bFrom.addEventListener('input',syncLocBtn);bFrom.addEventListener('change',syncLocBtn);
setInterval(syncLocBtn,700);
bFrom.addEventListener('focus',function(){if(bFrom.value==='Current location'&&!busCoords)try{bFrom.select();}catch(e){}});
var _switchMode=switchMode;switchMode=function(m){_switchMode(m);ensureLocFrom();};
function switchMode(m){byId('worldPlanner').hidden=m!=='world';byId('planner').hidden=m==='world';byId('worldMode').setAttribute('aria-pressed',String(m==='world'));if(plannerMode!==m){stopHomeTrip();sequence++;find.disabled=false;results.textContent='';status.textContent='';homeMessage('');}plannerMode=m;var bus=m==='bus';document.body.classList.toggle('bus-planner',bus);byId('railMode').setAttribute('aria-pressed',String(m==='rail'));byId('busMode').setAttribute('aria-pressed',String(bus));byId('railFields').hidden=bus;byId('busFields').hidden=!bus;byId('railChanges').hidden=bus;byId('railExample').hidden=bus;byId('railSave').hidden=bus;from.required=to.required=!bus;bFrom.required=bTo.required=bus;byId('timeHint').textContent=bus?'Type 12 for 12:00 or 1230 for 12:30. Leave at, arrive by and date apply to London results, up to 90 days ahead. National planners let you choose the time separately.':'Type 12 for 12:00 or 1230 for 12:30. Leave time and date blank for now. Train journeys are listed for the next 24 hours, so the date can be today or tomorrow; fares are not included.';find.textContent=bus?'Find bus journeys':'Find journeys';syncJourneyOptions();}
byId('railMode').onclick=function(){switchMode('rail');};
byId('busMode').onclick=function(){setJourney('london');};
bFrom.addEventListener('input',function(){busCoords='';busFromChoice='';if(homeBusy)stopHomeTrip();});
bTo.addEventListener('input',function(){busToChoice='';if(homeBusy)stopHomeTrip();});
// As-you-type suggestions for the bus and all-transport boxes: TfL stop search, or Postcodes.io once it looks like a postcode.
var busSuggestTimer={},busSuggestSerial={};
function hideBusSuggest(input){var box=byId(input.id+'Suggestions');box.hidden=true;box.textContent='';}
var SG_ICON={station:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="1.5" width="10" height="10" rx="2"/><path d="M3 7h10M5.5 14.5l1.5-3M10.5 14.5l-1.5-3"/><circle cx="5.7" cy="9.3" r=".6" fill="currentColor"/><circle cx="10.3" cy="9.3" r=".6" fill="currentColor"/></svg>',bus:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2" width="11" height="10" rx="2"/><path d="M2.5 7h11M4.5 12v2M11.5 12v2"/><circle cx="5" cy="9.6" r=".6" fill="currentColor"/><circle cx="11" cy="9.6" r=".6" fill="currentColor"/></svg>',place:'<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14.5s4.5-4.2 4.5-7.8a4.5 4.5 0 0 0-9 0c0 3.6 4.5 7.8 4.5 7.8z"/><circle cx="8" cy="6.5" r="1.5"/></svg>'};
/* Name matches are ranked by distance from home, so a bare "Howden Road" means the one near you. */
var biasPt=null,homePt=null,biasFor='';
var geoTried=false,livePt=null;
function biasInit(){
 if(!geoTried&&navigator.permissions&&navigator.geolocation){geoTried=true;try{navigator.permissions.query({name:'geolocation'}).then(function(p){if(p.state==='granted')navigator.geolocation.getCurrentPosition(function(g){if(g.coords&&isFinite(g.coords.latitude)&&isFinite(g.coords.longitude))livePt=[g.coords.latitude,g.coords.longitude];},function(){},{timeout:8000,maximumAge:300000});}).catch(function(){});}catch(e){}}
 var k=home?(home.ll||home.postcode||''):'';
 if(!k){biasFor='';homePt=null;return;}
 if(k===biasFor)return;biasFor=k;homePt=null;
 var m=/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/.exec(String(home.ll||''));if(m){homePt=[+m[1],+m[2]];return;}
 if(!home.postcode)return;
 request('https://api.postcodes.io/postcodes/'+encodeURIComponent(home.postcode.replace(/\s+/g,'')),function(err,d){var r=d&&d.result;if(!err&&r&&isFinite(r.latitude)&&isFinite(r.longitude)&&r.latitude!==null)homePt=[Number(r.latitude),Number(r.longitude)];});
}
function nearHome(list){biasPt=livePt||homePt;if(!biasPt||!Array.isArray(list))return list;function d(x){var la=Number(x.lat),lo=Number(x.lon);if(!isFinite(la)||!isFinite(lo))return 1e9;var dy=la-biasPt[0],dx=(lo-biasPt[1])*Math.cos(biasPt[0]*Math.PI/180);return dx*dx+dy*dy;}return list.map(function(x,i){return {x:x,i:i,d:d(x)};}).sort(function(a,b){return a.d-b.d||a.i-b.i;}).map(function(o){return o.x;});}
function crsFor(name){var n=String(name||'').toLowerCase().replace(/\s+(rail|underground|dlr|overground|tram)?\s*station$/,'').replace(/\s*\(.*\)\s*$/,'').trim(),hit=null;for(var i=0;i<stations.length;i++){var sn=String(stations[i].stationName||'').toLowerCase();if(sn===n||sn==='london '+n||sn===n+' rail station'){hit=stations[i].crsCode;break;}}return hit;}
function showBusSuggest(input,items){
 var box=byId(input.id+'Suggestions');box.textContent='';
 items.forEach(function(item){
  var b=el('button','k-'+(item.kind||'place'),'',box);b.type='button';el('span','sg-name',item.name||item.label,b);if(item.tag){var tg=el('span','sg-tag',undefined,b),ic=el('span','sg-ic',undefined,tg);ic.innerHTML=SG_ICON[item.kind]||SG_ICON.place;ic.setAttribute('aria-hidden','true');el('span','',item.tag,tg);}b.setAttribute('aria-label',(item.tag?item.tag+': ':'')+(item.name||item.label));
  b.onclick=function(){
   input.value=item.value;
   if(input===bFrom){busCoords='';busFromChoice=item.id||'';}else busToChoice=item.id||'';
   hideBusSuggest(input);input.focus();
  };
  b.onkeydown=function(e){
   if(e.key==='ArrowDown'&&b.nextSibling){e.preventDefault();b.nextSibling.focus();}
   else if(e.key==='ArrowUp'){e.preventDefault();(b.previousSibling||input).focus();}
   else if(e.key==='Escape'){hideBusSuggest(input);input.focus();}
  };
 });
 box.hidden=!items.length;
}
function tagParts(rail,name){var nice={'national-rail':'Rail','tube':'Tube','dlr':'DLR','overground':'Overground','elizabeth-line':'Elizabeth line','tram':'Tram'},out=[],crs=rail.indexOf('national-rail')>-1?crsFor(name):'';if(crs)out.push(crs);rail.forEach(function(x){if(x==='national-rail'&&crs)return;var n=nice[x]||x;if(out.indexOf(n)<0)out.push(n);});return out.join(' \u00b7 ');}
function dedupeBus(){var seen={},buses=0;return function(it){if(it.kind==='station')return true;var k=String(it.name).toLowerCase();if(seen[k]||buses>=3)return false;seen[k]=1;buses++;return true;};}
function busSuggest(input){
 var q=input.value.trim(),key=input.id,serial=(busSuggestSerial[key]=(busSuggestSerial[key]||0)+1);
 clearTimeout(busSuggestTimer[key]);
 if(q.length<2||q==='Current location'||/^(get|take) /i.test(q)||bRegion.value==='gb'||plannerMode!=='bus'){hideBusSuggest(input);return;}
 biasInit();busSuggestTimer[key]=setTimeout(function(){
  var postcode=/^[A-Za-z]{1,2}[0-9]/.test(q)&&q.replace(/\s+/g,'').length<=7;
  var url=postcode?'https://api.postcodes.io/postcodes/'+encodeURIComponent(q.replace(/\s+/g,''))+'/autocomplete?limit=6'
   :'https://api.tfl.gov.uk/StopPoint/Search?maxResults=10&modes=bus,tube,dlr,overground,elizabeth-line,national-rail,tram&query='+encodeURIComponent(q);
  var stopItems=null,placeItems=postcode?[]:null;
  function merge(){
   if(serial!==busSuggestSerial[key]||input.value.trim()!==q||stopItems===null||placeItems===null)return;
   var seen={},items=stopItems.concat(placeItems).filter(function(it){var k=it.value.toLowerCase();if(seen[k])return false;seen[k]=1;return true;}),rk={station:0,pc:0,bus:1,place:2};items.sort(function(x,y){return rk[x.kind]-rk[y.kind];});items=items.slice(0,9);
   if(items.length<2&&window.ttFuzzy&&stations.length&&!postcode){var have={};items.forEach(function(it){have[it.value.toLowerCase()]=1;});window.ttFuzzy(q,stations,function(r){return r.stationName;},4).forEach(function(r){if(!have[r.stationName.toLowerCase()])items.push({label:r.stationName,name:r.stationName,value:r.stationName,kind:'station',tag:r.crsCode+' · did you mean'});});}
   showBusSuggest(input,items);
  }
  request(url,function(err,data){
   if(serial!==busSuggestSerial[key]||input.value.trim()!==q){return;}
   stopItems=err||!data?[]:(postcode?(Array.isArray(data.result)?data.result:[]).map(function(pc){return {label:pc,name:pc,value:pc,kind:'pc',tag:'Postcode'};})
    :nearHome(Array.isArray(data.matches)?data.matches:[]).filter(function(m){return m.id&&m.name;}).map(function(m){var ms=m.modes||[],rail=ms.filter(function(x){return x!=='bus';}),nice={'national-rail':'Rail','tube':'Tube','dlr':'DLR','overground':'Overground','elizabeth-line':'Elizabeth line','tram':'Tram'};return {label:m.name,name:m.name,value:m.name,id:String(m.id),kind:rail.length?'station':'bus',tag:rail.length?'Station \u00b7 '+tagParts(rail,m.name):'Bus stop'};}).filter(dedupeBus()).slice(0,6));
   merge();
  });
  // Places (towns, villages, lodges, landmarks) from OpenStreetMap via Photon, limited to Great Britain.
  if(!postcode)request('https://photon.komoot.io/api/?q='+encodeURIComponent(q)+'&limit=6&lang=en&bbox=-9,49.8,2.1,61',function(err,data){
   if(serial!==busSuggestSerial[key]||input.value.trim()!==q){return;}
   placeItems=[];
   if(!err&&data&&Array.isArray(data.features))data.features.forEach(function(f){
    var p=f.properties||{},g=(f.geometry||{}).coordinates;if(!p.name||!g||!isFinite(g[0])||!isFinite(g[1]))return;
    var where=[p.city||p.locality||p.district,p.county||p.state].filter(function(x,i,a){return x&&x!==p.name&&a.indexOf(x)===i;}).slice(0,2).join(', ');
    var nm=p.name+(where?', '+where:''),stn=p.osm_key==='railway'&&/^(station|halt|tram_stop|subway_entrance)$/.test(p.osm_value),bus=p.osm_key==='highway'&&p.osm_value==='bus_stop';placeItems.push({label:nm,name:nm,value:nm,id:Number(g[1]).toFixed(5)+','+Number(g[0]).toFixed(5),kind:stn?'station':(bus?'bus':'place'),tag:stn?('Station'+(crsFor(p.name)?' \u00b7 '+crsFor(p.name):'')):(bus?'Bus stop':'Place')});
   });
   placeItems=placeItems.slice(0,4);merge();
  });
 },300);
}
[bFrom,bTo].forEach(function(input){
 input.addEventListener('input',function(){busSuggest(input);});
 input.addEventListener('keydown',function(e){var box=byId(input.id+'Suggestions');if(e.key==='ArrowDown'&&!box.hidden&&box.firstChild){e.preventDefault();box.firstChild.focus();}else if(e.key==='Escape'){hideBusSuggest(input);}});
});
document.addEventListener('click',function(e){[bFrom,bTo].forEach(function(input){if(e.target!==input&&!byId(input.id+'Suggestions').contains(e.target))hideBusSuggest(input);});});
function locateBus(then){stopHomeTrip();var id=++homeTripId;homeBusy=true;takeHome.disabled=true;byId('busLocate').disabled=true;homeMessage('Finding your location…');function finish(ok){if(id!==homeTripId){byId('busLocate').disabled=false;return;}stopHomeTrip();byId('busLocate').disabled=false;homeMessage(ok?'Starting from your current location.':'Location unavailable. Enter a starting stop, place or postcode.');if(ok&&then)then();}
if(!navigator.geolocation){finish(false);return;}try{navigator.geolocation.getCurrentPosition(function(p){if(id!==homeTripId){byId('busLocate').disabled=false;return;}var c=p.coords;if(!c||!isFinite(c.latitude)||!isFinite(c.longitude)||c.accuracy>1500){finish(false);return;}busCoords=c.latitude.toFixed(5)+','+c.longitude.toFixed(5);busFromChoice='';bFrom.value='Current location';finish(true);},function(){finish(false);},{enableHighAccuracy:false,timeout:12000,maximumAge:60000});}catch(e){finish(false);}}
byId('busLocate').onclick=function(){locateBus(null);};
function getBusHome(){showHome(false);sequence++;find.disabled=false;results.textContent='';status.textContent='';bTo.value=home.label||home.postcode;busToChoice=home.ll||'';byId('time').value='';locateBus(searchBus);}
function routeLink(parent,label,url){var a=el('a','bus-result-link',label,parent);a.href=url;a.target='_blank';a.rel='noopener noreferrer';}
function nationalLinks(a,b,caption){var box=el('div','journey',undefined,results);el('h2','',caption||'Public transport across Great Britain',box);el('p','hint','Traveline covers Great Britain. Maps opens your public transport journey with both places filled in.',box);routeLink(box,'Open Traveline','https://www.traveline.info/');routeLink(box,'Open journey in Maps','https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(a)+'&destination='+encodeURIComponent(b)+'&travelmode=transit');}
function busTime(v){return typeof v==='string'&&/T\d\d:\d\d/.test(v)?v.split('T')[1].slice(0,5):ukTime(v);}
function choosePlaces(data,a,b){var groups=[['from',data.fromLocationDisambiguation,bFrom],['to',data.toLocationDisambiguation,bTo]],count=0;groups.forEach(function(g){var opts=g[1]&&g[1].disambiguationOptions;if(!Array.isArray(opts)||!opts.length)return;var section=el('div','journey bus-choice',undefined,results);el('h2','',g[0]==='from'?'Choose your starting point':'Choose your destination',section);opts.slice(0,12).forEach(function(o){var p=o.place||{},label=p.commonName||p.name||o.parameterValue||o.uri,value=o.parameterValue||p.naptanId||p.id;if(!value||!label)return;count++;var btn=el('button','',label,section);btn.type='button';btn.onclick=function(){g[2].value=label;if(g[0]==='from'){busCoords='';busFromChoice=String(value);}else busToChoice=String(value);searchBus();};});});return count;}
function legTitle(l){
 var id=(l.mode||{}).id||'',label=({walking:'Walk',bus:'Bus','public-bus':'Bus',tube:'Tube',tram:'Tram',dlr:'DLR',overground:'Overground','national-rail':'Train','river-bus':'River bus','elizabeth-line':'Elizabeth line','cable-car':'Cable car',coach:'Coach',ferry:'Ferry'})[id]||(l.mode||{}).name||id||'Travel';
 var lines=(l.routeOptions||[]).map(function(o){return o.name||(o.lineIdentifier||{}).name||'';}).filter(function(x,i,a){return x&&a.indexOf(x)===i&&x.toLowerCase()!==label.toLowerCase();});
 if(id==='tram')lines=lines.filter(function(line){return !/^tram(way)?( tram)?$/i.test(line);});
 return label+(lines.length?' · '+lines.join(' / '):'');
}
var viaRun=false,viaOverride=null;
function nearestStation(a){
 var m=/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(a);if(!m||!stations.length)return null;
 var lat=Number(m[1]),lon=Number(m[2]),best=null,bd=1e9;
 stations.forEach(function(r){var la=Number(r.lat),lo=Number(r.long);if(!isFinite(la)||!isFinite(lo))return;var d=km(lat,lon,la,lo);if(d<bd){bd=d;best=r;}});
 return best?{st:best,km:bd}:null;
}
/* A start or an end that is too remote for the journey planner: use the nearest station instead and say so kindly. */
function remoteFallback(a,b){
 var sa=nearestStation(a),sb=nearestStation(b),start=sa&&sa.km>1.5?{from:a,fromName:bFrom.value.trim(),st:sa.st,km:sa.km}:null,end=sb&&sb.km>1.5?{to:b,toName:bTo.value.trim(),st:sb.st,km:sb.km}:null;
 if(!start&&!end)return null;
 return {a:start?start.st.lat+','+start.st.long:a,b:end?end.st.lat+','+end.st.long:b,start:start,end:end};
}
function remoteNotes(v){
 var first=null;
 [['end',v.end],['start',v.start]].forEach(function(p){
  var which=p[0],x=p[1];if(!x)return;
  var place=which==='start'?(x.fromName||'Your start point'):(x.toName||'Your destination'),pt=which==='start'?x.from:x.to,m=/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(pt)||[],lat=Number(m[1]),lon=Number(m[2]),st=x.st,stPt=st.lat+','+st.long;
  var box=el('div','long-walk');
  el('span','',place+' is about '+(x.km<10?x.km.toFixed(1):Math.round(x.km))+' km from the nearest station, '+st.stationName+', so '+(which==='start'?'these journeys start there. You will need a lift or a taxi for that first part: ':'these journeys end there. You will need a lift or a taxi for the last part: '),box);
  function link(text,href){var a=el('a','',text,box);a.href=href;a.target='_blank';a.rel='noopener';box.appendChild(document.createTextNode(' '));}
  link('Driving directions','https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+encodeURIComponent(which==='start'?pt:stPt)+'&destination='+encodeURIComponent(which==='start'?stPt:pt));
  link('Find a taxi nearby','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('taxi near '+pt));
  if(isFinite(lat)&&isFinite(lon))localCabs(lat,lon,box);
  results.insertBefore(box,results.firstChild);
 });
}
function longWalkNote(l,n){
 var dp=l.departurePoint||{},ap=l.arrivalPoint||{},to=(isFinite(ap.lat)&&isFinite(ap.lon))?ap.lat+','+ap.lon:name(ap),from=(isFinite(dp.lat)&&isFinite(dp.lon))?dp.lat+','+dp.lon:name(dp);
 var box=el('div','long-walk',undefined,n);
 el('span','',(l.duration>=60?'That is a long walk. ':'That is a fair walk. ')+'A lift or a taxi might be kinder on your feet: ',box);
 function link(text,href){var a=el('a','',text,box);a.href=href;a.target='_blank';a.rel='noopener';box.appendChild(document.createTextNode(' '));}
 link('Driving directions','https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+encodeURIComponent(from)+'&destination='+encodeURIComponent(to));
 link('Find a taxi nearby','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('taxi near '+from));
 if(isFinite(dp.lat)&&isFinite(dp.lon))localCabs(Number(dp.lat),Number(dp.lon),box);
}
/* Local cab firms with a phone number, from OpenStreetMap. Looks within 8 km, then 16 km (about 10 miles). Rounded coordinates are shared with Overpass. */
var cabCache={};
function localCabs(lat,lon,box){
 var line=el('div','cab-line','Looking for local cab firms…',box),key=lat.toFixed(2)+','+lon.toFixed(2);
 function show(list){
  line.textContent='';
  if(!list.length){line.textContent='No cab firm with a phone number is mapped near here, so the taxi search above is your best bet.';return;}
  el('div','','Local cab firms (phone numbers come from OpenStreetMap, so check before relying on them):',line);
  list.forEach(function(c){var d=el('div','cab',undefined,line);d.appendChild(document.createTextNode(c.name+' · '+(c.km<10?c.km.toFixed(1):Math.round(c.km))+' km · '));var a=el('a','',c.phone,d);a.href='tel:'+c.phone.replace(/[^0-9+]/g,'');});
 }
 if(cabCache[key]){show(cabCache[key]);return;}
 function go(i){
  var R=[8000,16000][i],area='(around:'+R+','+lat.toFixed(3)+','+lon.toFixed(3)+')',ph='[~"^(contact:)?(phone|mobile)$"~"."]';
  var q='[out:json][timeout:15];('+['[amenity=taxi]','[office=taxi]','[shop=taxi]'].map(function(f){return 'nwr'+f+ph+area+';';}).join('')+');out center 40;';
  request('https://overpass-api.de/api/interpreter?data='+encodeURIComponent(q),function(err,data){
   if(err||!data){line.textContent='Could not look up cab firms just now.';return;}
   var out=(data.elements||[]).map(function(e){var t=e.tags||{},p=e.center||e,phone=t.phone||t['contact:phone']||t.mobile||t['contact:mobile']||'';return {name:t.name||t.operator||'Taxi',phone:String(phone).split(';')[0].trim(),km:km(lat,lon,p.lat,p.lon)};}).filter(function(c){return c.phone&&isFinite(c.km)&&c.km<=R/1000;}).sort(function(a,b){return a.km-b.km;});
   var seen={};out=out.filter(function(c){var k=c.phone.replace(/\s/g,'');if(seen[k])return false;seen[k]=1;return true;}).slice(0,3);
   if(!out.length&&i<1){line.textContent='Nothing close. Looking a bit further…';go(i+1);return;}
   cabCache[key]=out;show(out);
  });
 }
 go(0);
}
function km(a,b,c,d){var r=Math.PI/180,x=Math.sin((c-a)*r/2),y=Math.sin((d-b)*r/2),z=x*x+Math.cos(a*r)*Math.cos(c*r)*y*y;return 12742*Math.asin(Math.sqrt(Math.min(1,z)));}
var MODE_LABELS={walking:'Walk',bus:'Bus','public-bus':'Bus',tube:'Tube',tram:'Tram',dlr:'DLR',overground:'Overground','national-rail':'Train','river-bus':'River bus','elizabeth-line':'Elizabeth line','cable-car':'Cable car',coach:'Coach',ferry:'Ferry'};
function modeLabel(l){var m=l.mode||{};return MODE_LABELS[m.id]||m.name||m.id||'Ride';}
/* Route plotter: a vertical line down the right of each journey card with the main stops. On desktop each stop lines up with its leg. */
function plotRoute(j,card,railLive){
 var rail=typeof railLive==='boolean',legs=rail?(j.type==='direct'?[j.leg]:(j.legs||[])).filter(Boolean):(j.legs||[]);if(!legs.length)return;
 var pts=[];
 if(rail){
  // Rail legs are distinct trains even when their mode/operator is identical.
  // The schematic needs no geographic coordinates or assumed walking route.
  legs.forEach(function(l,i){
   if(i===0||!same(legs[i-1].to,l.from)){
    if(i>0)pts[pts.length-1].out={walk:true,label:'',transfer:true};
    pts.push({n:name(l.from),t:ukTime(estimate(l.departs,railLive)),li:i});
   }
   pts[pts.length-1].out={walk:false,label:'Rail'};
   pts.push({n:name(l.to),t:ukTime(estimate(l.arrives,railLive)),li:i+1});
  });
 }else legs.forEach(function(l,i){var walk=(l.mode||{}).id==='walking',dp=l.departurePoint||{},ap=l.arrivalPoint||{};
  if(i===0)pts.push({n:name(dp),t:busTime(l.departureTime),li:0});
  pts[pts.length-1].out={walk:walk,label:walk?'':((l.routeOptions&&l.routeOptions[0]&&l.routeOptions[0].name)||modeLabel(l))};
  pts.push({n:name(ap),t:busTime(l.arrivalTime),li:i+1});});
 var keep=[];pts.forEach(function(p,i){var last=i===pts.length-1,prev=pts[i-1];if(rail||i===0||last||(prev&&prev.out&&p.out&&(prev.out.walk!==p.out.walk||prev.out.label!==p.out.label)))keep.push(p);});
 var NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg');
 svg.setAttribute('class','plotter');svg.setAttribute('role','img');svg.setAttribute('aria-label','Route: '+keep.map(function(p){return p.n;}).join(', then '));
 card.classList.add('has-plot');card._plot={keep:keep,svg:svg};card.appendChild(svg);svg.addEventListener('click',function(){togglePlot(card);});svg.addEventListener('keydown',function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();togglePlot(card);}});
}
function drawPlot(card){
 var P=card._plot;if(!P)return;var svg=P.svg,keep=P.keep,NS='http://www.w3.org/2000/svg',cols=['#80ff48','#ffe34c'];
 var desk=window.matchMedia&&window.matchMedia('(min-width:701px)').matches,ys=[],H;
 svg.style.height='0px';while(svg.firstChild)svg.removeChild(svg.firstChild);
 var top=svg.getBoundingClientRect().top,legEls=[].slice.call(card.querySelectorAll('.leg'));
 if(legEls.length){
  var bottom=card.getBoundingClientRect().bottom-top-14;
  keep.forEach(function(p,i){var el=legEls[p.li];ys.push(i===keep.length-1||!el?Math.max(20,bottom-22):el.getBoundingClientRect().top-top+16);});
  for(var k=1;k<ys.length;k++){var gap=keep[k-1].out&&keep[k-1].out.transfer?54:34;if(ys[k]<ys[k-1]+gap)ys[k]=ys[k-1]+gap;}
  H=Math.max(bottom,ys[ys.length-1]+30);
 }else{keep.forEach(function(p,i){ys.push(16+i*64);});H=ys[ys.length-1]+36;}
 var collapsed=!desk&&!card.classList.contains('plot-open'),PW=collapsed?30:144;
 svg.setAttribute('viewBox','0 0 '+PW+' '+H);svg.setAttribute('width',PW);svg.style.height=H+'px';
 if(desk){svg.setAttribute('role','img');svg.setAttribute('aria-label','Route: '+keep.map(function(p){return p.n;}).join(', then '));svg.removeAttribute('tabindex');svg.removeAttribute('aria-expanded');svg.style.cursor='';}else{svg.setAttribute('role','button');svg.setAttribute('tabindex','0');svg.setAttribute('aria-expanded',collapsed?'false':'true');svg.setAttribute('aria-label',collapsed?'Show route stops':'Hide route stops');svg.style.cursor='pointer';}
 function mk(tag,at,txt){var e=document.createElementNS(NS,tag);for(var k in at)e.setAttribute(k,at[k]);if(txt!=null)e.textContent=txt;svg.appendChild(e);return e;}
 var ride=0;
 keep.forEach(function(p,i){var y=ys[i],n=keep[i+1];
  if(n&&p.out){var y2=ys[i+1];
   if(p.out.walk){mk('line',{x1:14,y1:y,x2:14,y2:y2,stroke:'#b9d9b6','stroke-width':2,'stroke-dasharray':'2 5'});if(p.out.transfer&&!collapsed)mk('text',{x:30,y:(y+y2)/2+3,'font-size':9,'font-family':'LED,monospace',fill:'#b9d9b6'},'TRANSFER');}
   else{var col=cols[ride%2];ride++;mk('line',{x1:14,y1:y,x2:14,y2:y2,stroke:col,'stroke-width':5});
    if(collapsed)return;var by=(y+y2)/2-7;mk('rect',{x:0,y:by,width:28,height:14,rx:2,fill:col});mk('text',{x:2,y:by+11,'font-size':9,'font-family':'LED,monospace',fill:'#071007'},String(p.out.label).slice(0,4));}}});
 keep.forEach(function(p,i){var y=ys[i],last=i===keep.length-1;
  mk('circle',{cx:14,cy:y,r:last?7:6,fill:last?'#80ff48':'#08160c',stroke:i===0?'#b9d9b6':'#80ff48','stroke-width':2});
  if(collapsed)return;
  var nm=String(p.n).toUpperCase();if(nm.length>15)nm=nm.slice(0,14)+'…';
  mk('text',{x:30,y:y+4,'font-size':10,'font-family':'LED,monospace',fill:last?'#80ff48':'#b9d9b6','letter-spacing':'.6'},nm);
  mk('text',{x:30,y:y+17,'font-size':10,'font-family':'LED,monospace',fill:'#80ff48','fill-opacity':'.8'},p.t);});
 plotChevron(card);
}
function plotChevron(card){var P=card._plot;if(!P)return;var svg=P.svg,desk=window.matchMedia&&window.matchMedia('(min-width:701px)').matches;if(desk)return;var open=card.classList.contains('plot-open'),NS='http://www.w3.org/2000/svg',p=document.createElementNS(NS,'path');p.setAttribute('d',open?'M125,6 L132,13 L125,20':'M19,6 L12,13 L19,20');p.setAttribute('fill','none');p.setAttribute('stroke','#b9d9b6');p.setAttribute('stroke-width','2.5');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.appendChild(p);}
function togglePlot(card){var desk=window.matchMedia&&window.matchMedia('(min-width:701px)').matches;if(desk)return;card.classList.toggle('plot-open');try{drawPlot(card);}catch(e){}}
function drawAllPlots(){[].slice.call(document.querySelectorAll('article.journey.has-plot')).forEach(function(c){try{drawPlot(c);}catch(e){}});}
var plotTimer=0;window.addEventListener('resize',function(){clearTimeout(plotTimer);plotTimer=setTimeout(drawAllPlots,120);});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){setTimeout(drawAllPlots,50);});
/* Route map: a simple dot-matrix style map of the journey, drawn from the leg paths TfL returns, with lines straightened to 45 degree angles. */
function legCoords(l){var pts=[];try{var ls=l.path&&l.path.lineString;if(ls){var a=JSON.parse(ls);if(Array.isArray(a))a.forEach(function(p){if(p&&p[0]!=null&&p[1]!=null&&isFinite(p[0])&&isFinite(p[1])&&Math.abs(+p[0])<=90&&Math.abs(+p[1])<=180)pts.push([+p[0],+p[1]]);});}}catch(e){}
 if(pts.length<2){var d=l.departurePoint||{},r=l.arrivalPoint||{};if([d.lat,d.lon,r.lat,r.lon].every(function(v){return typeof v==='number'&&isFinite(v);})&&Math.abs(d.lat)<=90&&Math.abs(r.lat)<=90&&Math.abs(d.lon)<=180&&Math.abs(r.lon)<=180)pts=[[d.lat,d.lon],[r.lat,r.lon]];}
 return pts;}
function rdp(p,eps){if(p.length<3)return p;var a=p[0],b=p[p.length-1],dmax=0,idx=0;
 for(var i=1;i<p.length-1;i++){var dx=b[0]-a[0],dy=b[1]-a[1],len=Math.sqrt(dx*dx+dy*dy)||1,d=Math.abs(dy*(p[i][0]-a[0])-dx*(p[i][1]-a[1]))/len;if(d>dmax){dmax=d;idx=i;}}
 if(dmax>eps){var l=rdp(p.slice(0,idx+1),eps),r=rdp(p.slice(idx),eps);return l.slice(0,-1).concat(r);}return [a,b];}
function octi(p){var out=[p[0]];for(var i=1;i<p.length;i++){var a=out[out.length-1],b=p[i],dx=b[0]-a[0],dy=b[1]-a[1],ax=Math.abs(dx),ay=Math.abs(dy);
  if(ax<1||ay<1||Math.abs(ax-ay)<1){out.push(b);continue;}
  var sx=dx<0?-1:1,sy=dy<0?-1:1;if(ax>ay)out.push([a[0]+sx*(ax-ay),a[1]]);else out.push([a[0],a[1]+sy*(ay-ax)]);out.push(b);}return out;}
// Journey maps are schematic, not navigation maps. Keep the route and its
// label placement in screen coordinates so names stay readable at every zoom.
function routeMapMode(l){
 var id=(l.mode||{}).id;
 if(id==='walking')return {label:'Walk',col:'#b9d9b6',dash:'2 7'};
 if(id==='bus'||id==='public-bus'||id==='coach')return {label:'Bus / coach',col:'#ffe34c'};
 if(/^(tube|tram|dlr|metro|light-rail)$/.test(id||''))return {label:'Metro / tram',col:'#8edce2'};
 if(/^(river-bus|ferry|cable-car)$/.test(id||''))return {label:'Other transport',col:'#b9d9b6',dash:'9 5'};
 if(/^(national-rail|rail|train|overground|elizabeth-line)$/.test(id||''))return {label:'Train',col:'#80ff48'};
 return {label:'Other transport',col:'#b9d9b6',dash:'9 5'};
}
function routeMapModel(j){
 var legs=j.legs||[],raw=legs.map(legCoords),all=[].concat.apply([],raw);
 if(!raw.some(function(c){return c.length>1;}))return null;
 var lat=all.map(function(p){return p[0];}),lon=all.map(function(p){return p[1];}),
  laMin=Math.min.apply(null,lat),laMax=Math.max.apply(null,lat),loMin=Math.min.apply(null,lon),loMax=Math.max.apply(null,lon),
  cs=Math.max(.05,Math.cos((laMin+laMax)/2*Math.PI/180));
 var model={journey:j,legs:legs,raw:raw,cs:cs,bounds:[loMin*cs,-laMax,loMax*cs,-laMin],geo:[],marks:[],rides:[]};
 function mark(i,point,time,kind,number,coord){if(coord)model.marks.push({leg:i,point:coord,n:name(point),t:busTime(time),kind:kind,number:number});}
 var rides=0;
 legs.forEach(function(l,i){
  var c=raw[i],walk=(l.mode||{}).id==='walking',number=walk?null:rides++;
  model.rides.push(number);
  if(!c.length)return;
  if(i===0)mark(i,l.departurePoint,l.departureTime,'start','S',c[0]);
  if(!walk&&i!==0)mark(i,l.departurePoint,l.departureTime,number?'change':'board',number?String(number):'B',c[0]);
  if(i===legs.length-1)mark(i,l.arrivalPoint,l.arrivalTime,'end','F',c[c.length-1]);
 });
 // Keep the geography subtle and never require a network map service.
 try{var G=window.TT_GEO&&window.TT_GEO.query&&window.TT_GEO.query(loMin,laMin,loMax,laMax);if(G){
  G.coast.concat(G.rivers).forEach(function(a){if(a.pts&&a.pts.length>1)model.geo.push(a.pts.map(function(p){return [p[1],p[0]];}));});
 }}catch(e){}
 return model;
}
function routeMapFit(model,W,H){
 var b=model.bounds,dx=Math.max(0.00005,b[2]-b[0]),dy=Math.max(0.00005,b[3]-b[1]),
  padX=Math.min(125,Math.max(34,W*.16)),padY=Math.min(76,Math.max(34,H*.16));
 return Math.min(Math.max(1,W-2*padX)/dx,Math.max(1,H-2*padY)/dy);
}
function routeMapSvg(j,view,svg,model){
 model=model||routeMapModel(j);if(!model)return null;
 var W=view?view.w:760,H=view?view.h:500,b=model.bounds,zoom=view?view.zoom:1,
  cx=view?view.cx:(b[0]+b[2])/2,cy=view?view.cy:(b[1]+b[3])/2,s=routeMapFit(model,W,H)*zoom;
 function prj(p){return [W/2+(p[1]*model.cs-cx)*s,H/2+(-p[0]-cy)*s];}
 var NS='http://www.w3.org/2000/svg';
 svg=svg||document.createElementNS(NS,'svg');while(svg.firstChild)svg.removeChild(svg.firstChild);
 svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('width','100%');svg.setAttribute('role','img');svg.setAttribute('aria-label','Schematic journey map. Select a journey leg to zoom in.');svg.style.display='block';
 function mk(tag,at,txt,par){var e=document.createElementNS(NS,tag);for(var k in at)e.setAttribute(k,at[k]);if(txt!=null)e.textContent=txt;(par||svg).appendChild(e);return e;}
 mk('desc',{},'SCHEMATIC, NOT TRACK ROUTE. Full station and stop names are in the journey timeline.');
 var defs=mk('defs',{}),pat=mk('pattern',{id:'journey-dots',width:18,height:18,patternUnits:'userSpaceOnUse'},null,defs);mk('circle',{cx:9,cy:9,r:.85,fill:'#80ff48','fill-opacity':.10},null,pat);
 mk('rect',{x:0,y:0,width:W,height:H,fill:'url(#journey-dots)'});
 function path(p){return 'M'+p.map(function(q){return q[0].toFixed(1)+','+q[1].toFixed(1);}).join(' L');}
 model.geo.forEach(function(a){var p=a.map(prj);if(p.length>1)mk('path',{d:path(rdp(p,1.2)),fill:'none',stroke:'#7fa3b0','stroke-opacity':.34,'stroke-width':1.4,'stroke-linecap':'round','stroke-dasharray':'2 5'});});
 // Separate service types by colour and line style. A dark outline keeps
 // overlapping tracks legible; no invented geometry for missing legs.
 var paths=[];
 model.legs.forEach(function(l,i){var c=model.raw[i];if(c.length<2)return;
  var p=c.map(prj),simp=octi(rdp(p,2.5)),mode=routeMapMode(l),d=path(simp),width=mode.dash?3:5;
  paths.push({p:simp,mode:mode,leg:i});
  mk('path',{d:d,fill:'none',stroke:'#08160c','stroke-width':width+4,'stroke-linecap':'round','stroke-linejoin':'round'});
  var a={d:d,fill:'none',stroke:mode.col,'stroke-width':view&&view.selected===i?width+2:width,'stroke-linecap':'round','stroke-linejoin':'round','data-leg':i};
  if(mode.dash)a['stroke-dasharray']=mode.dash;
  mk('path',a);
  // Intermediate stops become useful at closer zooms, but never crowd the overview.
  if(zoom>=3&&!mode.dash){var last=null,stops=(l.path&&l.path.stopPoints)||[];stops.forEach(function(st,n){
   if(!n||n===stops.length-1||!isFinite(+st.lat)||!isFinite(+st.lon)||st.lat==null||st.lon==null)return;
   var q=prj([+st.lat,+st.lon]),best=null,dist=Infinity;
   // Snap intermediate dots to the simplified schematic rather than leaving
   // them floating beside the line.
   for(var k=1;k<simp.length;k++){var a=simp[k-1],b=simp[k],dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy,t=len?Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/len)):0,v=[a[0]+t*dx,a[1]+t*dy],d=Math.hypot(v[0]-q[0],v[1]-q[1]);if(d<dist){dist=d;best=v;}}
   if(best)q=best;if(q[0]<0||q[0]>W||q[1]<0||q[1]>H||last&&Math.hypot(q[0]-last[0],q[1]-last[1])<14)return;
   last=q;mk('circle',{cx:q[0],cy:q[1],r:3,fill:'#08160c',stroke:mode.col,'stroke-width':1.5});});}
 });
 // Cluster nearby markers in the overview; the numbered timeline always
 // retains every step and selection zooms in, including short walking legs.
 var marks=model.marks.map(function(m){var p=prj(m.point);return {m:m,x:p[0],y:p[1],priority:m.kind==='end'||m.kind==='start'?3:m.kind==='change'?2:1};})
  .filter(function(m){return m.x>=10&&m.x<=W-10&&m.y>=10&&m.y<=H-10;})
  .sort(function(a,b){return b.priority-a.priority;});
 var kept=[];
 marks.forEach(function(m){var near=kept.filter(function(k){return Math.hypot(k.x-m.x,k.y-m.y)<28;})[0];if(near){near.cluster=(near.cluster||1)+1;return;}kept.push(m);});
 var taken=kept.map(function(m){return {x:m.x-14,y:m.y-14,w:28,h:28};});
 function hits(a,b){return a.x<b.x+b.w+4&&a.x+a.w+4>b.x&&a.y<b.y+b.h+4&&a.y+a.h+4>b.y;}
 var measure=model.measure||null;try{if(!measure)measure=model.measure=document.createElement('canvas').getContext('2d');}catch(e){}
 function textWidth(str,size){if(measure){measure.font=size+'px system-ui,Arial,sans-serif';return measure.measureText(str).width;}return str.length*size*.64;}
 function wrapWords(str,max){
  var words=String(str||'').split(/\s+/),lines=[],line='';
  words.forEach(function(word){
   while(textWidth(word,14)>max){var cut=1;while(cut<word.length&&textWidth(word.slice(0,cut+1),14)<=max)cut++;if(line){lines.push(line);line='';}lines.push(word.slice(0,cut));word=word.slice(cut);}
   if(!word)return;if(line&&textWidth(line+' '+word,14)>max){lines.push(line);line='';}line+=(line?' ':'')+word;
  });if(line)lines.push(line);return lines;
 }
 kept.forEach(function(m){
  var obj=m.m,col=obj.kind==='change'?'#ffe34c':obj.kind==='start'?'#b9d9b6':'#80ff48';
  var lines=wrapWords(obj.n,W<420?140:220),sub=obj.t+' · '+(obj.kind==='change'?'Change '+obj.number:obj.kind==='start'?'Start':obj.kind==='end'?'Arrive':'Board');
  var w=Math.min(W-12,Math.max(textWidth(sub,12),Math.max.apply(null,lines.map(function(l){return textWidth(l,14);})))+15),h=lines.length*18+24;
  var slots=[[m.x+19,m.y-h/2],[m.x-w-19,m.y-h/2],[m.x-w/2,m.y-h-19],[m.x-w/2,m.y+19],[m.x+19,m.y-h-10],[m.x-w-19,m.y+10],[m.x+19,m.y+10],[m.x-w-19,m.y-h-10]];
  var best=null,score=Infinity;
  slots.forEach(function(slot,n){
   var a={x:Math.max(6,Math.min(W-w-6,slot[0])),y:Math.max(6,Math.min(H-h-6,slot[1])),w:w,h:h};
   if(h>H-12||taken.some(function(t){return hits(a,t);}))return;
   var cost=n*2+Math.abs(slot[0]-a.x)+Math.abs(slot[1]-a.y);
   // Prefer empty space instead of covering the route.
   paths.forEach(function(p){for(var i=1;i<p.p.length;i++){
    var p0=p.p[i-1],p1=p.p[i];if(Math.max(p0[0],p1[0])>=a.x&&Math.min(p0[0],p1[0])<=a.x+w&&Math.max(p0[1],p1[1])>=a.y&&Math.min(p0[1],p1[1])<=a.y+h)cost+=30;
   }});
   if(cost<score){score=cost;best=a;}
  });
  if(best){taken.push(best);
   mk('line',{x1:m.x,y1:m.y,x2:Math.max(best.x,Math.min(m.x,best.x+w)),y2:Math.max(best.y,Math.min(m.y,best.y+h)),stroke:col,'stroke-opacity':.65,'stroke-width':1});
   var g=mk('g',{'class':'journey-map-label','data-name':obj.n});
   mk('rect',{x:best.x,y:best.y,width:w,height:h,rx:5,fill:'#08160c','fill-opacity':.97,stroke:'#314836','stroke-width':.75},null,g);
   lines.forEach(function(line,i){mk('text',{x:best.x+7,y:best.y+17+i*18,'font-size':14,'font-family':'system-ui,Arial,sans-serif',fill:'#e4f1e2'},line,g);});
   mk('text',{x:best.x+7,y:best.y+lines.length*18+16,'font-size':12,'font-family':'system-ui,Arial,sans-serif',fill:col},sub,g);
  }
 });
 kept.forEach(function(m){var obj=m.m,col=obj.kind==='change'?'#ffe34c':obj.kind==='start'?'#b9d9b6':'#80ff48',g=mk('g',{'class':'journey-map-marker'});
  mk('title',{},obj.n+' · '+obj.t+(m.cluster?' · '+m.cluster+' nearby journey points':''),g);
  mk('circle',{cx:m.x,cy:m.y,r:11,fill:'#08160c',stroke:col,'stroke-width':2.5},null,g);
  mk('text',{x:m.x,y:m.y+4,'font-size':12,'font-family':'system-ui,Arial,sans-serif','text-anchor':'middle',fill:col},obj.number,g);
  if(m.cluster){mk('circle',{cx:m.x+10,cy:m.y-10,r:6,fill:'#08160c',stroke:col,'stroke-width':1},null,g);mk('text',{x:m.x+10,y:m.y-7,'font-size':10,'text-anchor':'middle',fill:col,'font-family':'Arial,sans-serif'},'+',g);}
 });
 return svg;
}
function railMapJourney(j,live){
 var legs=(j.type==='direct'?[j.leg]:(j.legs||[])).filter(Boolean),out=[];
 function pt(p){var r=(p&&p.crs&&findStation(p.crs))||findStation(name(p));return r&&typeof r.lat==='number'&&typeof r.long==='number'?{commonName:name(p),lat:r.lat,lon:r.long}:null;}
 for(var i=0;i<legs.length;i++){var l=legs[i],a=pt(l.from),b=pt(l.to);if(!a||!b)return null;a.platformName=platform(l.departure_platform,live).replace(/^ · /,'');b.platformName=platform(l.arrival_platform,live).replace(/^ · /,'');out.push({mode:{id:'national-rail'},departurePoint:a,arrivalPoint:b,departureTime:"2000-01-01T"+ukTime(estimate(l.departs,live)),arrivalTime:"2000-01-01T"+ukTime(estimate(l.arrives,live))});}
 if(!out.length)return null;
 return {legs:out,startDateTime:out[0].departureTime,arrivalDateTime:out[out.length-1].arrivalTime,duration:j.duration_minutes,rail:true};}
function geoLoad(cb){if(window.TT_GEO)return cb();var e=document.createElement('script');e.src='geo.js?v=1.0.0';e.onload=function(){cb();};e.onerror=function(){cb();};document.head.appendChild(e);}
var routeMapOpen=0;
function showRouteMap(j){
 var generation=++routeMapOpen,trigger=document.activeElement;
 geoLoad(function(){if(generation===routeMapOpen)showRouteMap2(j,trigger);});
}
function showRouteMap2(j,trigger){
 var model=routeMapModel(j);if(!model)return;
 var old=document.getElementById('mapOverlay');if(old&&old._close)old._close();
 var ov=el('div','mapov',undefined,document.body);ov.id='mapOverlay';
 var panel=el('section','mappanel',undefined,ov);panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','journey-map-title');
 var head=el('div','maphead',undefined,panel),heading=el('div','mapheading',undefined,head),
 title=el('h2','map-title','Journey map',heading);title.id='journey-map-title';
 var changes=Math.max(0,model.rides.filter(function(n){return n!==null;}).length-1);
 el('div','map-summary',busTime(j.startDateTime)+' → '+busTime(j.arrivalDateTime)+' · '+minutes(j.duration)+(changes?' · '+changes+' change'+(changes===1?'':'s'):''),heading);
 function button(parent,cls,label,aria){var b=el('button',cls,label,parent);b.type='button';if(aria)b.setAttribute('aria-label',aria);return b;}
 var close=button(head,'k-map-control map-close','Close','Close journey map');
 var body=el('div','mapbody',undefined,panel),left=el('div','mapmain',undefined,body),bar=el('div','mapbar',undefined,left);
 var out=button(bar,'k-map-control map-zoom','−','Zoom out'),inBtn=button(bar,'k-map-control map-zoom','+','Zoom in'),reset=button(bar,'k-map-control map-reset','Fit route','Fit entire journey');
 var hint=el('span','map-hint','Drag to move · pinch or scroll to zoom',bar);hint.id='journey-map-help';
 var stage=el('div','mapstage',undefined,left);stage.tabIndex=0;stage.setAttribute('role','group');stage.setAttribute('aria-label','Interactive journey map');stage.setAttribute('aria-describedby',hint.id);
 var svg=routeMapSvg(j,null,null,model);stage.appendChild(svg);
 var foot=el('div','mapfoot',undefined,left),legend=el('div','maplegend',undefined,foot),used={};
 model.legs.forEach(function(l){var m=routeMapMode(l);if(used[m.label])return;used[m.label]=true;var item=el('span','mapkey',undefined,legend),
  line=el('span','mapkey-line',undefined,item);line.style.borderTopColor=m.col;line.style.borderTopStyle=m.dash?'dashed':'solid';el('span','',m.label,item);});
 el('div','mapnote','Schematic · not exact tracks or walking directions',foot);
 var timeline=el('div','maptimeline',undefined,body);
 el('h3','maptimeline-title','Journey steps',timeline);
 el('p','maptimeline-hint','Select a step to zoom in.',timeline);
 var list=el('ol','mapsteps',undefined,timeline),buttons=[],b=model.bounds;
 var view={w:760,h:500,zoom:1,cx:(b[0]+b[2])/2,cy:(b[1]+b[3])/2,selected:-1};
 var raf=0,closed=false,oldOverflow=document.body.style.overflow;
 function draw(){
  raf=0;if(closed)return;var r=stage.getBoundingClientRect();view.w=Math.max(1,Math.round(r.width));view.h=Math.max(1,Math.round(r.height));
  routeMapSvg(j,view,svg,model);out.disabled=view.zoom<=1.001;inBtn.disabled=view.zoom>=127.99;
 }
 function scheduleDraw(){if(raf||closed)return;raf=window.requestAnimationFrame?window.requestAnimationFrame(draw):setTimeout(draw,16);}
 function select(i){view.selected=i;buttons.forEach(function(btn,n){btn.setAttribute('aria-pressed',String(n===i));});}
 function fit(){view.zoom=1;view.cx=(b[0]+b[2])/2;view.cy=(b[1]+b[3])/2;select(-1);scheduleDraw();}
 function focusLeg(i){
  var raw=model.raw[i];if(!raw||raw.length<2)return;var x=raw.map(function(p){return p[1]*model.cs;}),y=raw.map(function(p){return -p[0];}),
   x0=Math.min.apply(null,x),x1=Math.max.apply(null,x),y0=Math.min.apply(null,y),y1=Math.max.apply(null,y),
   scale=Math.min(view.w*.65/Math.max(x1-x0,.00005),view.h*.65/Math.max(y1-y0,.00005));
  view.cx=(x0+x1)/2;view.cy=(y0+y1)/2;view.zoom=Math.max(1,Math.min(128,scale/routeMapFit(model,view.w,view.h)));select(i);scheduleDraw();
 }
 model.legs.forEach(function(l,i){
  var item=el('li','mapstep',undefined,list),btn=button(item,'k-map-step',undefined,'Zoom to step '+(i+1)+': '+legTitle(l)+', '+name(l.departurePoint)+' to '+name(l.arrivalPoint)),
   mode=routeMapMode(l),ride=model.rides[i],top=el('span','mapstep-mode',undefined,btn),dot=el('span','mapstep-dot',undefined,top);
  dot.style.backgroundColor=mode.col;el('span','',legTitle(l),top);
  if(ride>0)el('span','mapstep-change','Change '+ride,top);
  var from=el('span','mapstep-place',undefined,btn);el('span','mapstep-time',busTime(l.departureTime),from);el('span','mapstep-name',name(l.departurePoint)+legPlatform(l,false),from);
  var to=el('span','mapstep-place',undefined,btn);el('span','mapstep-time',busTime(l.arrivalTime),to);el('span','mapstep-name',name(l.arrivalPoint)+legPlatform(l,true),to);
  if(typeof l.duration==='number')el('span','mapstep-duration',minutes(l.duration),btn);
  if(j.rail&&i>0&&name(model.legs[i-1].arrivalPoint)!==name(l.departurePoint))el('span','mapstep-duration','Change stations · transfer not plotted',btn);
  btn.setAttribute('aria-pressed','false');if(model.raw[i].length<2){btn.disabled=true;el('span','mapstep-duration','Location not mapped',btn);}
  btn.onclick=function(){focusLeg(i);};buttons.push(btn);
 });
 function clampCentre(){// Keep some part of the journey reachable; Fit route always resets the view.
  var s=routeMapFit(model,view.w,view.h)*view.zoom,mx=view.w/(3*s),my=view.h/(3*s);
  view.cx=Math.max(b[0]-mx,Math.min(b[2]+mx,view.cx));view.cy=Math.max(b[1]-my,Math.min(b[3]+my,view.cy));
 }
 function pan(dx,dy){var s=routeMapFit(model,view.w,view.h)*view.zoom;view.cx-=dx/s;view.cy-=dy/s;clampCentre();scheduleDraw();}
 function zoomBy(factor,x,y){
  var prev=view.zoom,next=Math.max(1,Math.min(128,prev*factor));if(next===prev)return;
  var r=stage.getBoundingClientRect(),dx=typeof x==='number'?x-r.left-view.w/2:0,dy=typeof y==='number'?y-r.top-view.h/2:0;
  var s=routeMapFit(model,view.w,view.h);view.cx+=dx/s*(1/prev-1/next);view.cy+=dy/s*(1/prev-1/next);view.zoom=next;clampCentre();scheduleDraw();
 }
 out.onclick=function(){zoomBy(1/1.5);};inBtn.onclick=function(){zoomBy(1.5);};reset.onclick=fit;
 stage.addEventListener('wheel',function(e){e.preventDefault();zoomBy(e.deltaY<0?1.2:1/1.2,e.clientX,e.clientY);},{passive:false});
 stage.addEventListener('dblclick',function(e){e.preventDefault();fit();});
 stage.addEventListener('keydown',function(e){
  var k=e.key;
  if(k==='+'||k==='=')zoomBy(1.5);else if(k==='-')zoomBy(1/1.5);else if(k==='Home')fit();
  else if(k==='ArrowLeft')pan(70,0);else if(k==='ArrowRight')pan(-70,0);else if(k==='ArrowUp')pan(0,70);else if(k==='ArrowDown')pan(0,-70);else return;e.preventDefault();
 });
 // Mouse and legacy iPad touch support; listeners are removed when the
 // dialog closes, and no PointerEvent support is required.
 var mouse=null,touch=null,lastTap=0;
 function mouseDown(e){if(e.button!==0)return;e.preventDefault();mouse={x:e.clientX,y:e.clientY};stage.classList.add('dragging');}
 function mouseMove(e){if(!mouse)return;pan(e.clientX-mouse.x,e.clientY-mouse.y);mouse={x:e.clientX,y:e.clientY};}
 function mouseUp(){mouse=null;stage.classList.remove('dragging');}
 function touchInfo(e){var a=e.touches[0],b=e.touches[1];return a?{x:b?(a.clientX+b.clientX)/2:a.clientX,y:b?(a.clientY+b.clientY)/2:a.clientY,span:b?Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY):0,count:e.touches.length}:null;}
 function touchStart(e){touch=touchInfo(e);if(touch){touch.moved=touch.count>1;e.preventDefault();}}
 function touchMove(e){var p=touchInfo(e);if(!touch||!p)return;e.preventDefault();if(p.span&&touch.span)zoomBy(p.span/touch.span,touch.x,touch.y);
  if(p.count===touch.count)pan(p.x-touch.x,p.y-touch.y);p.moved=true;touch=p;lastTap=0;}
 function touchEnd(e){if(e.touches.length){touch=touchInfo(e);touch.moved=true;return;}if(touch&&!touch.moved&&e.type!=='touchcancel'){var now=Date.now();if(now-lastTap<350){fit();lastTap=0;}else lastTap=now;}touch=null;}
 stage.addEventListener('mousedown',mouseDown);window.addEventListener('mousemove',mouseMove);window.addEventListener('mouseup',mouseUp);
 stage.addEventListener('touchstart',touchStart,{passive:false});stage.addEventListener('touchmove',touchMove,{passive:false});stage.addEventListener('touchend',touchEnd);stage.addEventListener('touchcancel',touchEnd);
 function shut(){
  if(closed)return;closed=true;++routeMapOpen;
  if(ov.parentNode)ov.parentNode.removeChild(ov);document.body.style.overflow=oldOverflow;
  document.removeEventListener('keydown',keys);window.removeEventListener('resize',scheduleDraw);window.removeEventListener('mousemove',mouseMove);window.removeEventListener('mouseup',mouseUp);
  if(raf){if(window.cancelAnimationFrame)window.cancelAnimationFrame(raf);else clearTimeout(raf);}
  if(trigger&&trigger.focus)trigger.focus();
 }
 function keys(ev){
  if(ev.key==='Escape'){ev.preventDefault();shut();return;}
  if(ev.key!=='Tab')return;var focus=[].slice.call(panel.querySelectorAll('button:not([disabled]),[tabindex="0"]')),first=focus[0],last=focus[focus.length-1];
  if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus();}else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus();}
 }
 ov._close=shut;close.onclick=shut;ov.addEventListener('click',function(e){if(e.target===ov)shut();});document.addEventListener('keydown',keys);window.addEventListener('resize',scheduleDraw);document.body.style.overflow='hidden';draw();close.focus();
}
/* TfL rarely sends rail platforms. Show TBC until the relevant departure is confirmed. */
var platCache={};
function validPlatform(v){return v!==null&&v!==undefined&&!/^(?:null|undefined|n\/?a|none|unknown|tbc|not known|[-–—]*)$/i.test(String(v).trim());}
function platformMode(l){return /^(national-rail|overground|elizabeth-line|tflrail|tube|dlr|tram|metro|rail|train|light-rail)$/.test((l.mode||{}).id);}
function railPlatform(l,p){
 var m=(l.mode||{}).id;if(!/^(national-rail|overground|elizabeth-line|tflrail)$/.test(m))return;
 var crs=crsFor(name(l.departurePoint));if(!crs)return;
 var at=msOfTfl(l.departureTime),arr=String(name(l.arrivalPoint)).toLowerCase().replace(/\s+(rail\s+)?station$/,''),arrCrs=crsFor(name(l.arrivalPoint));
 if(!isFinite(at))return;
 function apply(list){
  // Compare the date as well as the time; tomorrow's service is not today's train.
  var hit=list.filter(function(d){return Math.floor(Date.parse((d.departs||{}).scheduled)/60000)===Math.floor(at/60000);});
  function isArrival(s){return s&&((arrCrs&&s.crs===arrCrs)||String(name(s)).toLowerCase()===arr);}
  hit=hit.filter(function(d){return !cancelled(d.departs)&&(isArrival(d.destination)||(Array.isArray(d.calling_points)&&d.calling_points.some(function(cp){return isArrival(cp.station);})));});
  if(hit.length===1&&hit[0].platform&&hit[0].platform.type==='known'&&validPlatform(hit[0].platform.number)&&p.parentNode){
   l._ttDeparturePlatform=platform(hit[0].platform,true).replace(/^ · /,'');
   setPlatformCell(p,l._ttDeparturePlatform,false);
  }
 }
 var now=Date.now(),existing=platCache[crs];
 if(existing&&(!existing.list||now-existing.at<60000)){if(existing.list)apply(existing.list);else existing.wait.push(apply);return;}
 var rec=platCache[crs]={wait:[apply],at:now};
 request('https://api.traini.ac/v1/departures/'+encodeURIComponent(crs)+'?limit=40',function(err,data,meta){
  var list=(!err&&data&&data.type==='ok'&&Array.isArray(data.data)&&data.live_data&&data.live_data.type==='arriving'&&TTTransport.isFresh(data.generated_at,meta,150000))?data.data:[];
  rec.list=list;rec.at=Date.now();rec.wait.forEach(function(f){try{f(list);}catch(e){}});rec.wait=[];
 });
}
function tflPlat(pt){var v=String((pt||{}).platformName||'').trim();if(!validPlatform(v))return '';return ' ('+(/^[0-9A-Za-z]{1,3}$/.test(v)?'Platform '+v:v)+')';}
function legPlatform(l,arrival){
 if((l.mode||{}).id==='walking')return '';
 var known=tflPlat(arrival?l.arrivalPoint:l.departurePoint);
 if(known)return known;
 if(!arrival&&l._ttDeparturePlatform)return ' ('+l._ttDeparturePlatform+')';
 return platformMode(l)?' (Platform TBC)':'';
}
function renderBusJourney(j,idx,total){
 var legs=j.legs||[],rides=legs.filter(function(l){return (l.mode||{}).id!=='walking';}),changes=Math.max(0,rides.length-1);
 var c=el('article','journey'+(idx===0&&total>1?' best-route':''),undefined,results);c._shareMixed=j;
 if(idx===0&&total>1)el('div','best-tag','Best route · arrives first',c);
 var head=el('div','summary',undefined,c);var fr=rides[0],dm1=fr?msOfTfl(fr.departureTime):NaN;if(isFinite(dm1)){c.setAttribute('data-dep',dm1);c.setAttribute('data-dayiso',String(j.startDateTime||'').slice(0,10));c.setAttribute('data-kind',modeLabel(fr).toLowerCase());}
 var dl=dayLabel(String(j.startDateTime||'').slice(0,10));if(dl)el('div','daytag',dl,head);
 el('div','times',busTime(j.startDateTime)+' → '+busTime(j.arrivalDateTime),head);
 el('div','tripmeta',minutes(j.duration)+' · '+(!rides.length?'Walk only':changes?changes+' change'+(changes===1?'':'s'):'Direct'),head);
 try{plotRoute(j,c);}catch(e){}
 var sb=el('button','guide-start','Start journey',c);sb.type='button';sb.onclick=function(){startGuide(j,c);};
 try{if(routeMapModel(j)){var mb=el('button','map-btn','Map',c);mb.type='button';mb.onclick=function(){showRouteMap(j);};}}catch(e){}
 el('div','route-line',legs.map(function(l){var m=(l.mode||{}).id,w=m==='walking';var line=(l.routeOptions&&l.routeOptions[0]&&l.routeOptions[0].name)||'';return w?'Walk '+minutes(l.duration):(modeLabel(l)+(line&&line.length<14&&line.toLowerCase()!==modeLabel(l).toLowerCase()?' '+line:''));}).join(' › '),c);
 var boarded=false;
 legs.forEach(function(l){
  var walk=(l.mode||{}).id==='walking',instruction=l.instruction&&(l.instruction.summary||l.instruction.detailed);
  if(!walk&&boarded)el('div','transfer','Change at '+name(l.departurePoint),c);
  if(!walk)boarded=true;
  var n=el('div','leg',undefined,c);el('h3','',legTitle(l),n);
  if(platformMode(l)){
   var lp=platformRows(n,busTime(l.departureTime)+' '+name(l.departurePoint),busTime(l.arrivalTime)+' '+name(l.arrivalPoint),legPlatform(l,false),legPlatform(l,true));
   if(!tflPlat(l.departurePoint))railPlatform(l,lp);
  }else el('p','',busTime(l.departureTime)+' '+name(l.departurePoint)+legPlatform(l,false)+' → '+busTime(l.arrivalTime)+' '+name(l.arrivalPoint)+legPlatform(l,true),n);
  if(instruction)el('p','small',instruction,n);
  if(typeof l.duration==='number')el('p','small dur',minutes(l.duration),n);
  if(walk&&typeof l.duration==='number'&&l.duration>=30)longWalkNote(l,n);
 });
 try{if(c._plot)drawPlot(c);}catch(e){}
}
function searchBusNow(){if(needArrivalTime())return;[bFrom,bTo].forEach(hideBusSuggest);if(/^(get|take) me home$/i.test(bTo.value.trim())){takeHome.onclick();return;}if(homeBusy)stopHomeTrip();var a=busCoords||busFromChoice||bFrom.value.trim(),b=busToChoice||bTo.value.trim();if(!a||!b){status.textContent='Enter both a starting point and destination.';return;}var viaNow=viaRun;viaRun=false;if(!viaNow)viaOverride=null;if(viaNow&&viaOverride){a=viaOverride.a;b=viaOverride.b;}var id=++sequence;find.disabled=false;results.textContent='';var mixed=bRegion.value==='mixed';if(bRegion.value==='gb'){status.textContent='Choose a national journey planner.';nationalLinks(a,b);return;}status.textContent=mixed?'Finding connections across all transport…':'Finding London bus journeys…';find.disabled=true;var url='https://api.tfl.gov.uk/Journey/JourneyResults/'+encodeURIComponent(a)+'/to/'+encodeURIComponent(b)+'?timeIs='+(byId('timeIs').value==='arr'?'Arriving':'Departing')+(mixed?'':'&mode=bus,walking');var pf=byId('busPref')&&byId('busPref').value;if(pf)url+='&journeyPreference='+pf;var t=byId('time').value,dw=whenState().date;if(dw&&!t)t=ukNow().time;if(t&&/^\d\d:\d\d$/.test(t))url+='&time='+t.replace(':','');if(dw)url+='&date='+dw.replace(/-/g,'');lastBus={a:a,b:b,mixed:mixed,fromName:bFrom.value.trim(),toName:bTo.value.trim(),gps:!!busCoords};request(url,function(err,data,meta){if(id!==sequence)return;find.disabled=false;if(err){if(!viaNow&&mixed){var fb=remoteFallback(a,b);if(fb){viaOverride=fb;viaRun=true;status.textContent='Nothing right next to '+(fb.start&&fb.end?'the start or the end':fb.start?'the start point':'the destination')+', so planning to and from the nearest stations…';searchBusNow();return;}}status.textContent='TfL journey unavailable. Try a national planner instead.';nationalLinks(a,b);return;}if(data&&Array.isArray(data.journeys)&&data.journeys.length){var valid=data.journeys.filter(function(j){return Array.isArray(j.legs)&&j.legs.length&&(mixed||j.legs.every(function(l){return l.mode&&(l.mode.id==='bus'||l.mode.id==='public-bus'||l.mode.id==='walking');}));});if(valid.length){status.textContent=savedNotice(meta)+valid.length+(mixed?' journey':' bus journey')+(valid.length===1?'':'s')+' found by TfL. Check times before travelling.';valid.sort(function(a,b){return new Date(a.arrivalDateTime)-new Date(b.arrivalDateTime)||(a.duration||0)-(b.duration||0);});valid.forEach(function(j,i){renderBusJourney(j,i,valid.length);});addNextLines();if(viaNow&&viaOverride)remoteNotes(viaOverride);if(window.__thermosRow)window.__thermosRow('any');return;}}
if(data&&choosePlaces(data,a,b)){status.textContent='Choose the matching place.';return;}status.textContent='No matching TfL journeys found. Try a national planner.';nationalLinks(a,b);});}

/* Typed names (for example copied over from the Trains tab) are turned into a TfL place id before the journey search, so TfL never has to guess and offer a list of unrelated places. */
function resolvePlace(text,cb){
 biasInit();
 var q=String(text||'').trim();
 if(!q||q==='Current location'||/^(get|take) /i.test(q)||/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(q)||(/^[A-Za-z]{1,2}[0-9]/.test(q)&&q.replace(/\s+/g,'').length<=7)){cb('');return;}
 var tries=[q],short=q.replace(/&.*$/,'').replace(/\b(rail\s+)?station\b|\binternational\b/ig,'').replace(/\s+/g,' ').trim();
 if(short&&short!==q)tries.push(short);
 (function next(i){
  if(i>=tries.length){cb('');return;}
  request('https://api.tfl.gov.uk/StopPoint/Search?maxResults=5&modes=national-rail,tube,dlr,overground,elizabeth-line,tram,bus&query='+encodeURIComponent(tries[i]),function(err,data){
   var m=!err&&data&&Array.isArray(data.matches)?nearHome(data.matches).filter(function(x){return x.id&&x.name;}):[];
   var rail=m.filter(function(x){return (x.modes||[]).some(function(k){return k!=='bus';});});
   var pick=(rail[0]||m[0]);
   if(pick)cb(String(pick.id));else next(i+1);
  });
 })(0);
}
function hubCoords(id,cb){
 if(!/^HUB/i.test(id||'')){cb(id);return;}
 request('https://api.tfl.gov.uk/StopPoint/'+encodeURIComponent(id),function(err,data){
  if(!err&&data&&isFinite(data.lat)&&isFinite(data.lon))cb(Number(data.lat).toFixed(5)+','+Number(data.lon).toFixed(5));else cb('');
 });
}
function searchBus(){
 var from=bFrom.value.trim(),to=bTo.value.trim();
 if(bRegion.value!=='mixed'||/^(get|take) me home$/i.test(to)){searchBusNow();return;}
 var needFrom=!busCoords&&!busFromChoice,needTo=!busToChoice,left=(needFrom?1:0)+(needTo?1:0);
 function convert(){
  var n=0;function fin(){if(--n>0)return;find.disabled=false;if(bFrom.value.trim()!==from||bTo.value.trim()!==to)return;if(!tryHomeSearch())searchBusNow();}
  var fh=!busCoords&&/^HUB/i.test(busFromChoice),th=/^HUB/i.test(busToChoice);
  if(!fh&&!th){find.disabled=false;if(!tryHomeSearch())searchBusNow();return;}
  n=(fh?1:0)+(th?1:0);
  if(fh)hubCoords(busFromChoice,function(c){busFromChoice=c;fin();});
  if(th)hubCoords(busToChoice,function(c){busToChoice=c;fin();});
 }
 status.textContent='Finding places…';find.disabled=true;
 if(!left){convert();return;}
 function done(){if(--left>0)return;if(bFrom.value.trim()!==from||bTo.value.trim()!==to){find.disabled=false;return;}convert();}
 if(needFrom)resolvePlace(from,function(id){if(id&&bFrom.value.trim()===from)busFromChoice=id;done();});
 if(needTo)resolvePlace(to,function(id){if(id&&bTo.value.trim()===to)busToChoice=id;done();});
}
/* Get me home always starts from a fresh device location, regardless of the
 * selected tab. A full-provider route takes priority over a partial rail route.
 * Do not label unplanned access/egress as a confirmed connection. */
function homeMaps(a,b,caption,gb){
 var box=el('div','journey',undefined,results);
 el('h2','',caption,box);
 el('p','hint',gb?'Compare local transport and connections all the way to your saved destination.':'International routing depends on local coverage; a complete journey has not been verified here.',box);
 routeLink(box,'Open full journey in Maps','https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(a)+'&destination='+encodeURIComponent(/^[+-]?\d+(?:\.\d+)?,[+-]?\d+(?:\.\d+)?$/.test(b)?b:b+', UK')+'&travelmode=transit');
 if(gb)routeLink(box,'Open Traveline','https://www.traveline.info/');
 return box;
}
function homePoint(value){
 var m=/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/.exec(String(value||'').trim());
 if(!m)return null;var lat=Number(m[1]),lon=Number(m[2]);
 return Math.abs(lat)<=90&&Math.abs(lon)<=180?{latitude:lat,longitude:lon,accuracy:0}:null;
}
function tryHomeSearch(){
 if(!home||bRegion.value!=='mixed')return false;
 var dest=bTo.value.trim(),pc=normalPostcode(dest),savedPc=normalPostcode(home.postcode||'');
 if(!((pc&&pc===savedPc)||(home.label&&dest.toLowerCase()===home.label.toLowerCase())||(home.ll&&busToChoice===home.ll)))return false;
 var origin=bFrom.value.trim();
 if(!origin||origin==='Current location'){homeRoute({manual:true});return true;}
 var st=findStation(origin)||findStation(origin.replace(/\s+(?:railway |rail )?station$/i,''));
 var pt=homePoint(busFromChoice)||homePoint(origin);
 if(!pt&&st&&typeof st.lat==='number'&&typeof st.long==='number')pt=homePoint(st.lat+','+st.long);
 if(!pt)return false;
 homeRoute({manual:true,point:pt,fromName:origin});return true;
}
function homeRoute(opts){
 opts=opts||{};var w=opts.manual?whenState():{arr:false,date:"",time:""},pref=opts.manual?byId("busPref").value:"";
 showHome(false);guideStop();stopHomeTrip();
 // Make the editable journey fields match the actual request, including if
 // location permission is denied or the user chooses Later journeys.
 setJourney('mixed');lastBus=null;busCoords=busFromChoice=busToChoice='';
 var saved=home,b=saved.ll||saved.postcode||saved.label;
 bFrom.value=opts.fromName||'Current location';bTo.value=saved.label||saved.postcode;
 if(saved.ll)busToChoice=saved.ll;
 byId('timeIs').value=w.arr?'arr':'dep';byId('when').value=w.date;byId('time').value=w.time;
 results.textContent='';homeMessage('');
 var id=++sequence,run=++homeTripId;homeBusy=true;takeHome.disabled=true;find.disabled=true;
 function active(){return id===sequence&&run===homeTripId&&home===saved;}
 function done(){if(!active())return false;stopHomeTrip();return true;}
 function fail(){if(!done())return;busCoords='';status.textContent='Location unavailable. Enter your starting stop, town or postcode and select Find journeys, or allow location and try Get me home again.';}
 if(!b||(!opts.point&&!navigator.geolocation)){fail();return;}
 status.textContent=opts.point?'Finding the best way home…':'Finding your location…';
 function external(a,gb,msg){if(!done())return;status.textContent=msg;homeMaps(a,b,'Plan the full journey home',gb);}
 function railFallback(a,point){
  if(!active())return;
  status.textContent='Looking for national rail connections…';
  function useStations(){
   if(!active())return;
   var start=nearest(point.latitude,point.longitude,1)[0],end=findStation(saved.code);
   if(!start||start.km>40||!end||start.code===end.crsCode){
    external(a,true,'No confirmed complete route home found. Try a national journey planner.');return;
   }
   var url='https://api.traini.ac/v1/journey/'+encodeURIComponent(start.code)+'/'+encodeURIComponent(end.crsCode)+'?limit='+(w.date||w.time?'40':'20')+'&max_changes=3&min_interchange_min=5';
   request(url,function(err,data,meta){
    if(!active())return;
    var live=!!(!err&&data&&data.live_data&&data.live_data.type==='arriving'&&TTTransport.isFresh(data.generated_at,meta,150000));
    // Allow a modest station-access margin for nearby starts, but do not
    // invent a bus/taxi time for remote places. These are rail-only options.
    var margin=start.km<=1.5?Math.ceil(start.km*15)+10:15;
    var earliest=Date.now()+margin*60000;
    var js=!err&&data&&data.type==='ok'&&Array.isArray(data.data)?data.data.filter(function(j){
     var legs=j.type==='direct'?[j.leg]:(j.legs||[]),dep=Date.parse(estimate(j.departs,live)),arr=Date.parse(estimate(j.arrives,live));
     return legs.length&&isFinite(dep)&&isFinite(arr)&&arr>=dep&&dep>=earliest&&!legs.some(function(l){return !l||cancelled(l.departs)||cancelled(l.arrives);});
    }):[];
    if(w.arr||w.date||w.time){var q={arr:w.arr,date:w.date||ukNow().date,time:w.time};js=railWhen(js,q,live);}
    js.sort(function(x,y){return Date.parse(estimate(x.arrives,live))-Date.parse(estimate(y.arrives,live));});
    if(!js.length){external(a,true,'No confirmed complete route or suitable rail connection found. Try a national journey planner.');return;}
    if(!done())return;
    status.textContent=savedNotice(meta)+'National Rail options · '+start.name+' to '+end.stationName+'. Station-to-station only; local connections are not included. '+(live?'Live estimates where available.':'Scheduled times only.');
    var box=homeMaps(a,b,'Getting to and from the railway',true),st=findStation(start.code);
    if(st&&isFinite(st.lat)&&isFinite(st.long))routeLink(box,'Directions to '+start.name,'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(a)+'&destination='+encodeURIComponent(st.lat+','+st.long)+'&travelmode=transit');
    if(isFinite(end.lat)&&isFinite(end.long))routeLink(box,'Directions from '+end.stationName+' to home','https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(end.lat+','+end.long)+'&destination='+encodeURIComponent(b)+'&travelmode=transit');
    el('p','hint','Your nearest station is '+start.km.toFixed(1)+' km away in a straight line. Check that you can reach it before boarding and allow time for the final leg.',box);
    js.slice(0,5).forEach(function(j){render(j,live);});if(window.__thermosRow)window.__thermosRow('home');
   });
  }
  if(stations.length)useStations();else request('stations.json',function(err,list){if(!active())return;if(!err&&Array.isArray(list))stations=list;useStations();});
 }
 function located(p){
  if(!active())return;
  var c=p.coords;if(!c||typeof c.latitude!=='number'||typeof c.longitude!=='number'||!isFinite(c.latitude)||!isFinite(c.longitude)||Math.abs(c.latitude)>90||Math.abs(c.longitude)>180||!isFinite(c.accuracy)||c.accuracy>1500){fail();return;}
  var a=c.latitude.toFixed(5)+','+c.longitude.toFixed(5);
  if(opts.point)busFromChoice=a;else busCoords=a;syncLocBtn();
  // Coverage check: outside Britain, do not send a pointless TfL request.
  // Nearest GB station also helps distinguish Ireland/continental Europe.
  var close=nearest(c.latitude,c.longitude,1)[0],gb=c.latitude>=49.8&&c.latitude<=61&&c.longitude>=-8.7&&c.longitude<=2.1&&(!close||close.km<=40);
  if(!gb){byId('worldFrom').value=a;byId('worldTo').value=b;external(a,false,'You are outside the supported Great Britain journey area. Open public transport directions with your current location and home already filled in.');return;}
  status.textContent='Finding the best way home…';
  var url='https://api.tfl.gov.uk/Journey/JourneyResults/'+encodeURIComponent(a)+'/to/'+encodeURIComponent(b)+'?timeIs='+(w.arr?'Arriving':'Departing');
  var t=w.time||(w.date?ukNow().time:'');if(t)url+='&time='+t.replace(':','');if(w.date)url+='&date='+w.date.replace(/-/g,'');if(pref)url+='&journeyPreference='+encodeURIComponent(pref);
  request(url,function(err,data,meta){
   if(!active())return;
   var valid=(!err&&data&&Array.isArray(data.journeys)?data.journeys:[]).filter(function(j){return Array.isArray(j.legs)&&j.legs.length&&isFinite(msOfTfl(j.startDateTime))&&isFinite(msOfTfl(j.arrivalDateTime))&&msOfTfl(j.arrivalDateTime)>=msOfTfl(j.startDateTime);});
   if(!valid.length){railFallback(a,c);return;}
   if(!done())return;
   valid.sort(function(x,y){return msOfTfl(x.arrivalDateTime)-msOfTfl(y.arrivalDateTime)||(x.duration||0)-(y.duration||0);});
   status.textContent='Best way home · '+valid.length+(valid.length===1?' route':' routes')+' found by TfL. Check times before travelling.';
   valid.forEach(function(j,i){renderBusJourney(j,i,valid.length);});addNextLines();if(window.__thermosRow)window.__thermosRow('home');
  },{privateLocation:true});
 }
 if(opts.point){located({coords:opts.point});return;}
 try{navigator.geolocation.getCurrentPosition(located,fail,{enableHighAccuracy:true,timeout:12000,maximumAge:0});}catch(e){fail();}
}
/* Start journey: follows your location and shows one step at a time. Needs the screen on; GPS does not work underground, so every step also has a manual Next button. */
var guide=null;
function geoM(a,b,c,d){var R=6371000,r=Math.PI/180,dl=(c-a)*r,dg=(d-b)*r,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a*r)*Math.cos(c*r)*Math.sin(dg/2)*Math.sin(dg/2);return 2*R*Math.asin(Math.sqrt(x));}
function legSteps(j){
 var out=[];
 (j.legs||[]).forEach(function(l){
  var walk=(l.mode||{}).id==='walking',dp=l.departurePoint||{},ap=l.arrivalPoint||{};
  var line=(l.routeOptions&&l.routeOptions[0]&&l.routeOptions[0].name)||'',stops=l.path&&Array.isArray(l.path.stopPoints)?Math.max(1,l.path.stopPoints.length-1):0;
  if(walk){out.push({kind:'walk',title:'Walk to '+name(ap),sub:minutes(l.duration)+' walk',target:ap,thr:70});return;}
  var vehicle=((l.mode&&l.mode.name)||'Ride')+(line&&line.length<14?' '+line:'');
  out.push({kind:'wait',title:'Board '+vehicle,sub:'At '+name(dp)+legPlatform(l,false)+' · departs '+busTime(l.departureTime),target:dp,thr:120,naptan:dp.naptanId||'',line:line,direction:(l.routeOptions&&l.routeOptions[0]&&l.routeOptions[0].direction)||'',destinationId:ap.naptanId||''});
  out.push({kind:'ride',title:'Stay on '+vehicle,sub:'Get off at '+name(ap)+(stops?' · '+stops+(stops===1?' stop':' stops'):'')+' · arrives '+busTime(l.arrivalTime),target:ap,thr:150,alertAt:500});
 });
 return out;
}
function guideBeep(){try{var C=window.AudioContext||window.webkitAudioContext;if(!C)return;guide.audio=guide.audio||new C();var o=guide.audio.createOscillator(),g=guide.audio.createGain();o.frequency.value=880;g.gain.value=.15;o.connect(g);g.connect(guide.audio.destination);o.start();o.stop(guide.audio.currentTime+.25);}catch(e){}}
function guideAlert(){try{if(navigator.vibrate)navigator.vibrate([250,120,250]);}catch(e){}guideBeep();}
function guideLock(){try{if(navigator.wakeLock&&navigator.wakeLock.request)navigator.wakeLock.request('screen').then(function(l){if(guide)guide.lock=l;else l.release();}).catch(function(){});}catch(e){}}
function guideRender(){
 if(!guide)return;var c=guide.card;c.textContent='';
 var st=guide.steps[guide.i];
 el('div','guide-count',st?'Step '+(guide.i+1)+' of '+guide.steps.length:'Journey complete',c);
 if(!st){el('div','guide-title','You have arrived.',c);var done=el('button','guide-btn','Close',c);done.type='button';done.onclick=guideStop;return;}
 el('div','guide-title',st.title,c);
 el('div','guide-sub',st.sub,c);
 var info=[];
 if(guide.d!=null&&isFinite(guide.d)&&st.target&&st.target.lat)info.push(guide.d<1000?Math.round(guide.d/10)*10+' m away':(guide.d/1000).toFixed(1)+' km away');
 if(guide.due)info.push(guide.due);
 if(guide.gpsLost)info.push('Location unavailable — tap Next when you are there');
 if(info.length)el('div','guide-info',info.join(' · '),c);
 if(guide.alertNow)el('div','guide-alert',st.kind==='ride'?'Get ready to get off':'Nearly there',c);
 var nx=guide.steps[guide.i+1];if(nx)el('div','guide-next','Then: '+nx.title,c);
 var row=el('div','guide-row',undefined,c);
 var n=el('button','guide-btn',st.kind==='wait'?'I’ve boarded':st.kind==='ride'?'I’ve got off':'Next step',row);n.type='button';n.onclick=function(){guideAdvance();};
 var s=el('button','guide-btn guide-stop','Stop',row);s.type='button';s.onclick=guideStop;
}
function guideAdvance(){if(!guide)return;var was=guide.steps[guide.i];guide.i++;if(window.TTJourneyAlerts){if(was&&was.kind==='wait')TTJourneyAlerts.boarded(guide.steps.slice(0,guide.i).filter(function(s){return s.kind==='wait';}).length);if(guide.i>=guide.steps.length)TTJourneyAlerts.end();}guide.near=false;guide.alerted=false;guide.alertNow=false;guide.due='';guide.d=null;guideRender();guideLive();if(guide.pos)guideUpdate(guide.pos);}
function guideLive(){
 if(!guide)return;clearTimeout(guide.liveTimer);var st=guide.steps[guide.i];
 if(!st||st.kind!=='wait'||!st.naptan||!st.line)return;
 var i=guide.i;
 request('https://api.tfl.gov.uk/StopPoint/'+encodeURIComponent(st.naptan)+'/Arrivals',function(err,data){
  if(!guide||guide.i!==i)return;
  if(!err&&Array.isArray(data)){
   var m=data.filter(function(a){
    return String(a.lineName||'').toLowerCase()===st.line.toLowerCase()&&typeof a.timeToStation==='number'&&a.timeToStation>=0&&(!st.direction||!a.direction||String(a.direction).toLowerCase()===String(st.direction).toLowerCase());
   }).sort(function(a,b){return a.timeToStation-b.timeToStation;})[0];
   var verified=m&&((st.direction&&m.direction&&String(st.direction).toLowerCase()===String(m.direction).toLowerCase())||(st.destinationId&&m.destinationNaptanId===st.destinationId));
   guide.due=m?(verified?'':'Check direction · ')+(m.timeToStation<60?'Due now':'Due in '+Math.round(m.timeToStation/60)+' min'):'';
  }else guide.due='Live arrivals unavailable';
  guideRender();
  guide.liveTimer=setTimeout(guideLive,30000);
 });
}
function guideUpdate(p){
 if(!guide)return;var st=guide.steps[guide.i];if(!st)return;
 var c=p.coords;if(!c||!isFinite(c.latitude)||!isFinite(c.longitude)||c.accuracy>250){return;}
 guide.pos=p;guide.gpsLost=false;
 var t=st.target;if(!t||typeof t.lat!=='number'||typeof t.lon!=='number'){guideRender();return;}
 var d=geoM(c.latitude,c.longitude,t.lat,t.lon);guide.d=d;
 if(st.kind==='walk'||st.kind==='ride'){
  if(st.alertAt&&d<st.alertAt&&!guide.alerted){guide.alerted=true;guide.alertNow=true;guideAlert();}
  if(d<st.thr){guideAlert();guideAdvance();return;}
 } // Boarding is a manual confirmation: GPS cannot know which vehicle you boarded.
 guideRender();
}
function guideStop(){
 if(!guide)return;if(window.TTJourneyAlerts)TTJourneyAlerts.end();clearTimeout(guide.liveTimer);try{if(guide.watch!=null)navigator.geolocation.clearWatch(guide.watch);}catch(e){}try{if(guide.lock)guide.lock.release();}catch(e){}try{if(guide.audio)guide.audio.close();}catch(e){}
 if(guide.card&&guide.card.parentNode)guide.card.parentNode.removeChild(guide.card);results.classList.remove('guiding');guide=null;
}
function railSteps(j){
 var legs=(j.type==='direct'?[j.leg]:(j.legs||[])).filter(Boolean),out=[];
 function pt(p){var r=(p&&p.crs&&findStation(p.crs))||findStation(name(p));return r&&typeof r.lat==='number'&&typeof r.long==='number'?{lat:r.lat,lon:r.long,name:name(p)}:{name:name(p)};}
 if(!legs.length)return out;
 out.push({kind:'walk',title:'Go to '+name(legs[0].from)+' station',sub:'Your train departs '+ukTime(estimate(legs[0].departs,true))+platform(legs[0].departure_platform,true),target:pt(legs[0].from),thr:150});
 legs.forEach(function(l,i){
  var op=l.train&&l.train.operator&&(l.train.operator.name||l.train.operator.code)||'';
  out.push({kind:'wait',title:'Board the '+ukTime(estimate(l.departs,true))+' to '+name(l.to),sub:'At '+name(l.from)+platform(l.departure_platform,true)+(op?' · '+op:''),target:pt(l.from),thr:150,naptan:'',line:''});
  out.push({kind:'ride',title:'Stay on the train',sub:'Get off at '+name(l.to)+' · arrives '+ukTime(estimate(l.arrives,true))+(i<legs.length-1?' · change here':''),target:pt(l.to),thr:300,alertAt:2000});
 });
 return out;
}
function alertLegs(card){
 var out=[];
 if(card&&card._shareRail)card._shareRail.forEach(function(l){
  if(!l.from||!l.to||!l.from.crs||!l.to.crs)return;
  var dep=Date.parse((l.departs||{}).scheduled),arr=Date.parse((l.arrives||{}).scheduled),p=l.departure_platform;
  out.push({mode:'rail',from:l.from.crs,to:l.to.crs,fromName:name(l.from),toName:name(l.to),depart:dep,arrive:arr,platform:p&&p.type==='known'?String(p.number||''):''});
 });
 else if(card&&card._shareMixed)(card._shareMixed.legs||[]).forEach(function(l){
  var m=(l.mode||{}).id;if(m==='walking')return;
  var mode=/bus/.test(m)?'bus':m==='tram'?'tram':m==='tube'?'tube':m==='ferry'?'ferry':platformMode(l)?'train':'ride';
  var line=(l.routeOptions&&l.routeOptions[0]&&l.routeOptions[0].name)||'';
  out.push({mode:mode,line:String(line).slice(0,18),depart:msOfTfl(l.departureTime),arrive:msOfTfl(l.arrivalTime)});
 });
 return out.length&&out.every(function(l){return isFinite(l.depart)&&isFinite(l.arrive);})?out:[];
}
function startGuide(j,shareCard){
 guideStop();var steps=j.railSteps||legSteps(j);if(!steps.length)return;
 var card=document.createElement('section');card.className='guide-card';card.setAttribute('aria-live','polite');results.insertBefore(card,results.firstChild);results.classList.add('guiding');
 guide={steps:steps,i:0,card:card,shareCard:shareCard,near:false,alerted:false,alertNow:false,due:'',d:null,pos:null,watch:null,lock:null,audio:null,gpsLost:false};
 if(window.TTJourneyAlerts)TTJourneyAlerts.offer(alertLegs(shareCard));
 guideBeep();guideLock();guideRender();guideLive();
 if(navigator.geolocation){try{guide.watch=navigator.geolocation.watchPosition(guideUpdate,function(){if(guide){guide.gpsLost=true;guideRender();}},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});}catch(e){guide.gpsLost=true;guideRender();}}else guide.gpsLost=true,guideRender();
 try{var alertPanel=byId('journeyAlerts');(alertPanel&&!alertPanel.hidden?alertPanel:card).scrollIntoView({block:'start'});}catch(e){}
}
document.addEventListener('visibilitychange',function(){if(guide&&document.visibilityState==='visible')guideLock();});
byId('worldMode').onclick=function(){switchMode('world');};
byId('worldPlanner').onsubmit=function(e){e.preventDefault();var a=byId('worldFrom').value.trim(),b=byId('worldTo').value.trim();if(b)window.location.href='https://www.google.com/maps/dir/?api=1&travelmode=transit&destination='+encodeURIComponent(b)+(a?'&origin='+encodeURIComponent(a):'');};
if(query('mode')==='world'){switchMode('world');byId('worldFrom').value=query('from');}
if(query('mode')!=='world'&&query('mode')!=='rail'){
 setJourney(query('mode')==='bus'?'london':'mixed');
 bFrom.value=query('origin')||query('busFrom')||(query('from')?from.value:'');ensureLocFrom();if(query('dest'))bTo.value=query('dest');if(/^[0-9A-Za-z]{6,16}$/.test(query('osid')||''))busFromChoice=query('osid');
 if(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(query('dll')||''))busToChoice=query('dll');if(/^[0-9A-Za-z]{6,16}$/.test(query('dsid')||''))busToChoice=query('dsid');
 if(query('here')==='1')locateBus(function(){if(query('go')==='1')find.click();});
}
if(query('home')==='1'){var h1=document.querySelector('h1'),intro=document.querySelector('.intro');if(h1)h1.textContent='Get me home';if(intro)intro.textContent=home?'Your route home from where you are now.':'Set your home once and it is saved on this device. Then Get me home plans your route from wherever you are.';document.title='Get me home \u00b7 Tim\u2019s Timetable';}
if(query('home')==='1'){if(plannerMode==='world'||plannerMode==='bus'||!home){takeHome.onclick();}else{var tries=0;var waitHome=setInterval(function(){if(stations.length||++tries>=30){clearInterval(waitHome);takeHome.onclick();}},200);}}


// Share the itinerary that was actually returned, rather than edited search fields.
function tripShare(kind){
 var card=(guide&&guide.shareCard)||results.querySelector('article.journey'),base=location.origin+location.pathname.replace(/[^\/]*$/,'')+'trip.html',enc=encodeURIComponent;
 if(!card)return null;
 var lines=[],url='',dep='',priv=false;
 function stopId(p){var v=String((p||{}).naptanId||'');return /^[0-9A-Za-z]{6,16}$/.test(v)?v:'';}
 if(card._shareMixed){
  var j=card._shareMixed,legs=j.legs||[],rides=legs.filter(function(l){return (l.mode||{}).id!=='walking';}),s=lastBus;
  priv=!s||s.gps||String(s.fromName||'')==='Current location';
  if(priv&&!rides.length)return null;
  // GPS and home journeys share public stops only, never a precise GPS point or private walking leg.
  var first=priv?rides[0]:legs[0],last=priv?rides[rides.length-1]:legs[legs.length-1];
  if(!first||!last)return null;
  var a=priv?name(first.departurePoint):(s.fromName||name(first.departurePoint)),b=priv?name(last.arrivalPoint):(s.toName||name(last.arrivalPoint));
  if(!a||!b)return null;
  dep=first.departureTime;
  url=base+'?mode='+((s&&!s.mixed)?'bus':'any')+'&origin='+enc(a)+'&dest='+enc(b);
  if(priv){var aid=stopId(first.departurePoint),bid=stopId(last.arrivalPoint);if(aid)url+='&osid='+enc(aid);if(bid)url+='&dsid='+enc(bid);}
  lines.push(a+' → '+b);
  (priv?rides:legs).forEach(function(l){lines.push(busTime(l.departureTime)+' '+name(l.departurePoint)+' → '+busTime(l.arrivalTime)+' '+name(l.arrivalPoint)+' · '+legTitle(l));});
 }else if(card._shareRail&&card._shareRail.length){
  var legs=card._shareRail,first=legs[0],last=legs[legs.length-1];
  dep=(first.departs||{}).scheduled;
  url=base+'?mode=rail&from='+enc(first.from.crs||name(first.from))+'&to='+enc(last.to.crs||name(last.to));
  lines.push(name(first.from)+' → '+name(last.to));
  legs.forEach(function(l){lines.push(ukTime((l.departs||{}).scheduled)+' '+name(l.from)+' → '+ukTime((l.arrives||{}).scheduled)+' '+name(l.to));});
 }else return null;
 var stamp=msOfTfl(dep);
 if(isFinite(stamp)){var p=ukParts(stamp),day=p.year+'-'+p.month+'-'+p.day;url+='&date='+enc(day)+'&time='+enc(p.hour+':'+p.minute);lines.splice(1,0,day);}
 url+='&go=1';
 return {text:'Journey on Tim’s Timetable\n'+lines.join('\n')+'\n\n'+url,privateStart:priv};
}
/* Open a shared link and run the search straight away. */
if(query('go')==='1'&&query('here')!=='1'&&query('home')!=='1'){
 var shareDate=query('date'),shareTime=normaliseTime(query('time')),w=byId('when');
 if(/^\d{4}-\d\d-\d\d$/.test(shareDate)&&shareDate>=w.min&&shareDate<=w.max){w.value=shareDate;if(shareTime)byId('time').value=shareTime;}
 else if(!shareDate&&shareTime)byId('time').value=shareTime;
}
if(query('go')==='1'&&query('here')!=='1'){var goTries=0,goTimer=setInterval(function(){if(stations.length||++goTries>=30){clearInterval(goTimer);find.click();}},200);}
/* Saved trips stay on this device (localStorage). Rail trips only: two station codes. */
(function(){
 var key='trainspot-thermos-v1';
 function read(){try{var l=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(l)?l:[];}catch(e){return [];}}
 var FLASK='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3h11l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v5h8V3"/><path d="M7 21v-7h10v7"/></svg>',TICK='<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
 function label(b,saved){b.classList.add('with-icon');b.innerHTML=saved?TICK+' In Saved trips':FLASK+' Add to Saved trips';}
 function mark(){[].forEach.call(document.querySelectorAll('#saveTrip,.thermos-row button:not(.share-btn)'),function(b){label(b,true);});}
 function saveAny(msg){
  var s=lastBus;if(!s){msg.textContent='Search for a journey first.';return;}
  if(s.gps){msg.textContent='Choose a start place first; your current location cannot be saved.';return;}
  var list=read();
  if(list.some(function(x){return x.kind==='any'&&x.a===s.a&&x.b===s.b&&!!x.mixed===!!s.mixed;})){msg.textContent='Already in Saved trips.';mark();return;}
  if(list.length>=12){msg.textContent='Saved trips is full (12 trips). Remove one on the main board first.';return;}
  list.push({id:String(Date.now()),kind:'any',a:s.a,b:s.b,mixed:!!s.mixed,fromName:s.fromName||'Start',toName:s.toName||'Destination'});
  try{localStorage.setItem(key,JSON.stringify(list));msg.textContent='Added. Find it with the flask icon on the live board.';mark();}catch(e){msg.textContent='Could not save on this device.';}
 }
 function saveTrip(msg,kind){
  if(kind==='any'){saveAny(msg);return;}
  var a=selected(from),b=selected(to);
  if(!a||!b){msg.textContent='Choose both stations first.';return;}
  if(a.toLowerCase()===b.toLowerCase()){msg.textContent='Choose two different stations.';return;}
  var fa=findStation(a),fb=findStation(b);
  if(!fa||!fb){msg.textContent='Pick both stations from the suggestions first.';return;}
  var list=read();
  if(list.some(function(x){return x.from===fa.crsCode&&x.to===fb.crsCode;})){msg.textContent='Already in Saved trips.';mark();return;}
  if(list.length>=12){msg.textContent='Saved trips is full (12 trips). Remove one on the main board first.';return;}
  list.push({id:String(Date.now()),from:fa.crsCode,to:fb.crsCode,fromName:fa.stationName,toName:fb.stationName});
  try{localStorage.setItem(key,JSON.stringify(list));msg.textContent='Added. Find it with the flask icon on the live board.';mark();}catch(e){msg.textContent='Could not save on this device.';}
 }
 byId('saveTrip').onclick=function(){saveTrip(byId('saveMsg'));};
 function railSaved(){try{var fa=findStation(selected(from)),fb=findStation(selected(to));return !!(fa&&fb)&&read().some(function(x){return x.from===fa.crsCode&&x.to===fb.crsCode;});}catch(e){return false;}}
 function refreshSave(){var b=byId('saveTrip');if(b){label(b,railSaved());byId('saveMsg').textContent='';}}
 [from,to].forEach(function(i){i.addEventListener('input',refreshSave);i.addEventListener('change',refreshSave);});
 refreshSave();
 window.__thermosRow=function(kind){
  if(results.querySelector('.thermos-row'))return;
  var row=el('div','thermos-row'),b=el('button','with-icon',''),m=el('span','hint');b.type='button';label(b,false);m.setAttribute('role','status');row.appendChild(b);row.appendChild(document.createTextNode(' '));row.appendChild(m);
  b.onclick=function(){saveTrip(m,kind);};if(kind==='home')b.hidden=true;
  var sh=el('button','share-btn','Copy trip');sh.type='button';sh.insertAdjacentHTML('afterbegin',(window.__shareIcon||'')+' ');sh.title='Copy the suggested trip and link for WhatsApp';row.insertBefore(sh,m);row.insertBefore(document.createTextNode(' '),m);
  sh.onclick=function(){var trip=tripShare(kind);if(!trip){m.textContent='Choose a public starting point and destination to copy this trip.';return;}window.__copyTrip(trip.text,m,trip.privateStart?'Public transport portion copied. Paste into WhatsApp.':'Trip copied. Paste into WhatsApp.');};
  results.insertBefore(row,results.firstChild);
  try{var saved=false;if(kind==='any'){saved=!!lastBus&&read().some(function(x){return x.kind==='any'&&x.a===lastBus.a&&x.b===lastBus.b&&!!x.mixed===!!lastBus.mixed;});}else{saved=railSaved();refreshSave();}label(b,saved);}catch(e){}
 };
})();
})();