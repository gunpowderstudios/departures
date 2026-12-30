/* Shared data boundary. The request cache is memory-only. */
(function(root){
'use strict';
var pending=Object.create(null),cache=Object.create(null),cooldown=Object.create(null),order=[],cacheChars=0;
var CACHE_LIMIT=32,CACHE_CHARS=2000000;
function number(v){return typeof v==='number'&&isFinite(v);}
function coordinates(p){return p&&number(p.lat)&&number(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;}
// Photon GeoJSON place results. Do not mistake a missing coordinate for zero.
function places(data){
 var seen=Object.create(null);
 return ((data&&Array.isArray(data.features))?data.features:[]).map(function(f){
  var p=f&&f.properties||{},c=f&&f.geometry&&f.geometry.coordinates;
  if(!Array.isArray(c)||!coordinates({lat:c[1],lon:c[0]})||!p.name)return null;
  var parts=[p.name,p.city,p.state,p.country].filter(function(v,i,a){return typeof v==='string'&&v&&a.indexOf(v)===i;});
  return {name:String(p.name),label:parts.join(', '),country:String(p.countrycode||'').toUpperCase(),lat:c[1],lon:c[0]};
 }).filter(function(p){if(!p||seen[p.label])return false;seen[p.label]=true;return true;}).slice(0,5);
}
function sharedLink(search,networks){
 try{
  var q=new URLSearchParams(search),network=q.get('network')||'gb',station=q.get('station')||'',bus=q.get('bus')||'',name=(q.get('n')||'').slice(0,100);
  if(network==='gb'){
   station=station.toUpperCase();
   if(/^[A-Z]{3}$/.test(station))return {network:network,station:station,name:name,regional:q.get('mode')==='buses'};
   if(/^[a-z0-9]{1,5}$/i.test(bus))return {network:network,bus:bus.toLowerCase(),name:name,ids:(q.get('ids')||'').split(',').filter(function(x,i,a){return /^[a-z0-9]{5,20}$/i.test(x)&&a.indexOf(x)===i;}).slice(0,6)};
  }else if(network!=='localfeed'&&Object.prototype.hasOwnProperty.call(networks,network)&&/^[a-z0-9.:_-]{1,80}$/i.test(station)){
   return {network:network,station:station,name:name};
  }
 }catch(e){}
 return null;
}
// One request per URL/body, shared by the board, search, planner and saved trips.
// Only fresh, successful JSON is cached here. Offline snapshots belong to the UI,
// which must explicitly label them as saved. All times below are milliseconds.
function provider(url){
 var m=/^https?:\/\/([^/]+)/i.exec(url);
 if(!m)return '';
 if(/workers\.dev$/i.test(m[1]))return m[1]+'/'+(url.split('/')[3]||'').split('?')[0];
 return m[1].toLowerCase();
}
function ttlFor(url){
 return /stations\.json|irail\.be\/stations\//i.test(url)?86400:
 /\/Arrivals|\/departures|\/liveboard|\/stationboard|\/stop-eta|\/graphql|\/buses\?/i.test(url)?10:
 /stop-board/i.test(url)?30:/\/journey\/|JourneyResults/i.test(url)?15:
 /overpass|\/StopPoint\?/i.test(url)?900:/\/postcodes\/|\/outcodes\//i.test(url)?3600:60;
}
// The postcode API accepts a full UK postcode with its conventional space.
// Keep autocomplete prefixes and district searches unchanged.
function normalizeURL(url){
 return url.replace(/^(https:\/\/api\.postcodes\.io\/postcodes\/)([^/?]+)(\?.*)?$/i,function(all,base,segment,query){
  try{
   var pc=decodeURIComponent(segment).replace(/\s+/g,'').toUpperCase();
   if(/^(?:[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}|GIR0AA)$/.test(pc))return base+encodeURIComponent(pc.slice(0,-3)+' '+pc.slice(-3))+(query||'');
  }catch(e){}
  return all;
 });
}
function drop(key){var item=cache[key];if(item)cacheChars-=item.raw.length;delete cache[key];var i=order.indexOf(key);if(i>=0)order.splice(i,1);}
function touch(key){var i=order.indexOf(key);if(i>=0)order.splice(i,1);order.push(key);}
function serverReference(header,age){
 var stamp=header('X-TT-Server-Time');
 if(stamp&&/^\d{13}$/.test(stamp))return Number(stamp);
 var t=Date.parse(header('Date'));
 return isFinite(t)?t+Math.max(0,age||0)*1000:null;
}
function isFresh(value,meta,max){
 if(meta&&meta.offline)return false;
 var t=Date.parse(value),now=Date.now();
 if(meta&&number(meta.serverNow)&&number(meta.receivedAt))now=meta.serverNow+Math.max(0,now-meta.receivedAt);
 return isFinite(t)&&Math.abs(now-t)<max;
}
function read(url,cb,opts){
 opts=opts||{};url=normalizeURL(url);
 var body=opts.body==null?null:JSON.stringify(opts.body),headers=opts.headers||{},allow300=!!opts.allow300;
 var key=JSON.stringify([url,body,headers,allow300,!!opts.direct]),item=cache[key],host=provider(url),sub={cb:cb,active:true};
 var handle={abort:function(){sub.active=false;}};
 Object.keys(cooldown).forEach(function(h){if(cooldown[h].until<=Date.now())delete cooldown[h];});
 function deliver(s,err,raw,meta){if(!s.active)return;try{s.cb(err,err?null:JSON.parse(raw),meta);}catch(e){setTimeout(function(){throw e;},0);}}
 if(item&&item.until>Date.now()){touch(key);setTimeout(function(){deliver(sub,null,item.raw,{status:200,raw:item.raw,fetchedAt:item.at,serverNow:item.serverNow,receivedAt:item.receivedAt,cached:true,retry:0});},0);return handle;}
 if(item)drop(key);
 if(host&&cooldown[host]){
  var hold=cooldown[host],seconds=Math.ceil((hold.until-Date.now())/1000);
  setTimeout(function(){deliver(sub,'HTTP '+hold.status,null,{status:hold.status,retry:seconds});},0);return handle;
 }
 if(pending[key]){pending[key].push(sub);return handle;}
 pending[key]=[sub];
 var proxy=body===null&&!opts.direct&&root.__ttVia&&root.__ttVia(url);
 function finish(err,raw,meta){
  var wait=pending[key];delete pending[key];if(!wait)return;
  if(!err&&meta.status===200&&raw.length<800000){
   order.slice().forEach(function(k){if(cache[k].until<=Date.now())drop(k);});
   drop(key);cache[key]={raw:raw,at:meta.fetchedAt,serverNow:meta.serverNow,receivedAt:meta.receivedAt,until:meta.fetchedAt+ttlFor(url)*1000};
   cacheChars+=raw.length;touch(key);
   while(order.length>CACHE_LIMIT||cacheChars>CACHE_CHARS)drop(order[0]);
  }
  wait.forEach(function(s){deliver(s,err,raw,meta);});
 }
 function start(via){
  var x=new XMLHttpRequest(),settled=false;
  function header(k){try{return x.getResponseHeader(k);}catch(e){return null;}}
  function end(reason,status,raw){
   if(settled)return;settled=true;
   var retry=0,ra=header('Retry-After'),age=Number(header('Age')),receivedAt=Date.now(),serverNow=serverReference(header,age);
   if(status===429||(status===503&&ra)){
    retry=retrySeconds(ra,serverNow===null?receivedAt:serverNow);if(host)cooldown[host]={until:Date.now()+retry*1000,status:status};
   }
   // Never bypass a provider's rate limit, or repeat a rejected/invalid request.
   // One direct attempt is allowed for transport errors or upstream server errors.
   // A successful HTTP status can still contain corrupt JSON or stale cached
   // predictions. Try the direct source once, just as for a proxy outage.
   var invalid=reason==='Invalid data response'||reason==='Live data is out of date';
   if(!reason&&age>90&&ttlFor(url)===10){reason='Live data is out of date';invalid=true;}
   if(reason&&via&&!retry&&(status===0||status>=500||invalid)){start(null);return;}
   var fetchedAt=receivedAt;
   if(isFinite(age)&&age>0)fetchedAt-=age*1000;
   finish(reason,raw,{status:status,retry:retry,raw:raw,fetchedAt:fetchedAt,serverNow:serverNow,receivedAt:receivedAt,cached:false});
  }
  x.onload=function(){
   var status=x.status,raw=x.responseText;
   if(status!==200&&!(allow300&&status===300)){end('HTTP '+status,status,raw);return;}
   try{JSON.parse(raw);}catch(e){end('Invalid data response',status,raw);return;}
   end(null,status,raw);
  };
  x.onerror=function(){end('Network error',0,null);};x.ontimeout=function(){end('Request timed out',0,null);};
  try{x.open(body===null?'GET':'POST',via||url,true);x.timeout=/overpass/i.test(url)?(via?22000:8000):via?14000:10000;
   Object.keys(headers).forEach(function(h){x.setRequestHeader(h,headers[h]);});
   if(body!==null)x.setRequestHeader('Content-Type','application/json');
   x.send(body);
  }catch(e){end('Network error',0,null);}
 }
 start(proxy);
 return handle;
}
// Only temporary upstream failures may use an explicitly labelled snapshot.
function canUseSnapshot(meta){return !!meta&&!meta.retry&&(meta.status===0||meta.status>=500||meta.status===200);}
function validSnapshot(url,data){
 if(/api\.traini\.ac\/v1\/(departures|journey)\//.test(url))return !!data&&data.type==='ok'&&Array.isArray(data.data);
 if(/api\.tfl\.gov\.uk\/StopPoint\/[^?]+\/Arrivals/.test(url))return Array.isArray(data);
 if(/api\.tfl\.gov\.uk\/Journey\/JourneyResults\//.test(url))return !!data&&Array.isArray(data.journeys)&&data.journeys.length>0;
 return false;
}
function refreshDelay(seconds){return seconds+Math.random()*Math.min(5,seconds*.1);}
function services(list,now){
 var seen=Object.create(null);
 return list.filter(function(d){
  if(!d||!number(d.scheduled))return false;
  if(!number(d.forecast))d.forecast=null;
  if((d.cancelled||d.forecast===null?d.scheduled:d.forecast)<now-30000)return false;
  d.quality=d.cancelled?'cancelled':d.forecast!=null?'prediction':'scheduled';
  var key=JSON.stringify([d.uid,d.kind,d.line,d.dest,d.scheduled,d.track,d.agency,d.quality,d.forecast]);
  if(seen[key])return false;seen[key]=true;return true;
 }).sort(function(a,b){return (a.cancelled||a.forecast===null?a.scheduled:a.forecast)-(b.cancelled||b.forecast===null?b.scheduled:b.forecast);}).slice(0,60);
}
function vehicles(list,origin,stops,distance,now){
 var latest=Object.create(null);
 list.forEach(function(b){
  if(!coordinates(b))return;
  var t=Date.parse(b.at),key=JSON.stringify([b.op,b.id||[b.lat,b.lon,b.dest],b.line]);
  if(!isFinite(t)||now-t>180000||t-now>60000||latest[key]&&latest[key].t>=t)return;
  latest[key]={t:t,b:b};
 });
 var out=[];
 Object.keys(latest).forEach(function(k){
  var b=latest[k].b,d=distance(b.lat,b.lon,origin.lat,origin.lon);if(!(d<=1200))return;
  var name='–',min=250;
  stops.forEach(function(s){if(!coordinates(s)||!s.name)return;var m=distance(b.lat,b.lon,s.lat,s.lon);if(m<=min){min=m;name=s.name;}});
  out.push({line:b.line,dest:b.dest,d:d,stop:name,quality:'position'});
 });
 return out.sort(function(a,b){return a.d-b.d;});
}
// A selected station owns its entire transport context. No previous area's stop IDs can leak.
// Local mode tabs are pedestrian-scale, independent of the wider map search.
var LOCAL_MODE_RADIUS=800;
function closeModeDistance(d){return number(d)&&d>=0&&d<=LOCAL_MODE_RADIUS;}
function mappedMode(t){
 t=t||{};
 // A subway entrance alone can be a pedestrian underpass or mainline station passage.
 if(t.railway==='subway_entrance'||t.highway==='footway'||t.highway==='steps'||t.highway==='pedestrian')return '';
 if(t.tram==='yes'||t.railway==='tram_stop'||t.railway==='light_rail'||t.station==='light_rail'||t.station==='tram')return 'Tram';
 if(t.bus==='yes'||t.highway==='bus_stop'||t.amenity==='bus_station')return 'Bus';
 if(t.ferry==='yes'||t.amenity==='ferry_terminal')return 'Ferry';
 if((t.subway==='yes'||t.station==='subway')&&(t.railway==='station'||t.railway==='halt'||t.railway==='platform'||/^(station|platform|stop_position)$/.test(t.public_transport||'')))return 'Metro';
 if(t.aerialway==='station')return 'Cable car';
 if(t.train==='yes'||/^(station|halt|platform)$/.test(t.railway||''))return 'Rail';
 return /^(station|platform|stop_position)$/.test(t.public_transport||'')?'Transit':'';
}
function localModeStops(kind,list){
 if(!Array.isArray(list))return [];
 return /^(Trams|Tube|Metro|DLR|River|Ferries|Cable cars)$/.test(kind)?list.filter(function(s){return s&&closeModeDistance(s.d);}):list;
}
function tramParents(stops){
 var seen=Object.create(null),out=[];
 (stops||[]).forEach(function(s){var id=s.stationNaptan||(s.stopType==='NaptanMetroStation'&&(s.naptanId||s.id));if(!id||seen[id])return;seen[id]=true;out.push({sid:id,name:String(s.commonName||s.name||'').replace(/ Tram Stop$/i,'')});});return out;
}
function tramStatus(data){
 var lines=Array.isArray(data)?data:[],status=[];
 lines.forEach(function(l){if(l&&l.id==='tram')status=status.concat(l.lineStatuses||[]);});
 var closed=status.some(function(s){return /^(Suspended|Service Closed|Planned Closure|Closed)$/i.test(s.statusSeverityDescription||'');});
 var notes=status.filter(function(s){return s.statusSeverityDescription&&!/^Good Service$/i.test(s.statusSeverityDescription);}).map(function(s){return s.statusSeverityDescription;});
 return {closed:closed,known:status.length>0,note:notes.join(' · ')};
}
function stationContext(code,name,point,result){
 var c={station:code,destination:'',railFavourites:[{code:code,name:name||code}],regionalPoint:null,tramDistance:null,busRoute:'',busRoutes:[],busStops:{},busStopIds:{},stopLetters:{},stopNames:{},transit:{}};
 if(coordinates(point))c.regionalPoint={lat:point.lat,lon:point.lon,label:name||code};
 if(!result)return c;
 c.transit=result.transit||{};c.tramDistance=result.tram&&closeModeDistance(result.tram.distance)?result.tram.distance:null;
 (result.rail||[]).forEach(function(r){if(r.code!==code&&c.railFavourites.length<5)c.railFavourites.push({code:r.code,name:r.name});});
 (result.bus||[]).forEach(function(b){if(!b.route||c.busRoutes.indexOf(b.route)>=0)return;c.busRoutes.push(b.route);c.busStops[b.route]=b.name;c.busStopIds[b.route]=(b.ids||[]).slice();Object.keys(b.letters||{}).forEach(function(id){c.stopLetters[id]=b.letters[id];});Object.keys(b.names||{}).forEach(function(id){c.stopNames[id]=b.names[id];});});
 c.busRoute=c.busRoutes.filter(function(r){return r!=='tram';})[0]||c.busRoutes[0]||'';
 return c;
}
function retrySeconds(value,now){var v=String(value||'').trim();if(/^\d+$/.test(v))return Math.max(5,Math.min(86400,Number(v)));var t=Date.parse(v);return isFinite(t)?Math.max(5,Math.min(86400,Math.ceil((t-now)/1000))):120;}
root.TTTransport={canUseSnapshot:canUseSnapshot,validSnapshot:validSnapshot,localModeRadius:LOCAL_MODE_RADIUS,closeModeDistance:closeModeDistance,mappedMode:mappedMode,localModeStops:localModeStops,tramParents:tramParents,tramStatus:tramStatus,isFresh:isFresh,refreshDelay:refreshDelay,retrySeconds:retrySeconds,stationContext:stationContext,read:read,services:services,vehicles:vehicles,sharedLink:sharedLink,places:places};
})(window);
