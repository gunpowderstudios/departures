/* Shared data boundary. The request cache is memory-only. */
(function(root){
'use strict';
var pending=Object.create(null),cache=Object.create(null),order=[];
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
function read(url,cb){
 var item=cache[url];
 if(item&&item.until>Date.now()){setTimeout(function(){cb(null,JSON.parse(item.raw));},0);return;}
 if(pending[url]){pending[url].push(cb);return;}
 pending[url]=[cb];
 var proxy=root.__ttVia&&root.__ttVia(url);
 function finish(err,raw){
  var wait=pending[url];delete pending[url];
  var ttl=/stop-board/.test(url)?30:/stations\.json|irail\.be\/stations\//.test(url)?86400:/\/Arrivals|\/departures|\/liveboard/.test(url)?15:/overpass|\/StopPoint\?/.test(url)?900:60;
  if(!err&&raw.length<800000){
   var i=order.indexOf(url);if(i>=0)order.splice(i,1);
   order.push(url);cache[url]={raw:raw,until:Date.now()+ttl*1000};
   if(order.length>24)delete cache[order.shift()];
  }
  wait.forEach(function(fn){try{fn(err,err?null:JSON.parse(raw));}catch(e){setTimeout(function(){throw e;},0);}});
 }
 function start(via){
  var x=new XMLHttpRequest();
  function fail(reason){if(via&&x.status!==429)start(null);else finish(reason);}
  x.onload=function(){
   if(x.status!==200){fail('HTTP '+x.status);return;}
   try{JSON.parse(x.responseText);}catch(e){fail('Invalid data response');return;}
   finish(null,x.responseText);
  };
  x.onerror=function(){fail('Network error');};x.ontimeout=function(){fail('Request timed out');};
  try{x.open('GET',via||url,true);x.timeout=via?9000:18000;x.send();}catch(e){fail('Network error');}
 }
 start(proxy);
}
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
function stationContext(code,name,point,result){
 var c={station:code,destination:'',railFavourites:[{code:code,name:name||code}],regionalPoint:null,busRoute:'',busRoutes:[],busStops:{},busStopIds:{},stopLetters:{},stopNames:{},transit:{}};
 if(coordinates(point))c.regionalPoint={lat:point.lat,lon:point.lon,label:name||code};
 if(!result)return c;
 c.transit=result.transit||{};
 (result.rail||[]).forEach(function(r){if(r.code!==code&&c.railFavourites.length<5)c.railFavourites.push({code:r.code,name:r.name});});
 (result.bus||[]).forEach(function(b){if(!b.route||c.busRoutes.indexOf(b.route)>=0)return;c.busRoutes.push(b.route);c.busStops[b.route]=b.name;c.busStopIds[b.route]=(b.ids||[]).slice();Object.keys(b.letters||{}).forEach(function(id){c.stopLetters[id]=b.letters[id];});Object.keys(b.names||{}).forEach(function(id){c.stopNames[id]=b.names[id];});});
 c.busRoute=c.busRoutes.filter(function(r){return r!=='tram';})[0]||c.busRoutes[0]||'';
 return c;
}
function retrySeconds(value,now){var v=String(value||'').trim();if(/^\d+$/.test(v))return Math.max(60,Math.min(86400,Number(v)));var t=Date.parse(v);return isFinite(t)?Math.max(60,Math.min(86400,Math.ceil((t-now)/1000))):120;}
root.TTTransport={retrySeconds:retrySeconds,stationContext:stationContext,read:read,services:services,vehicles:vehicles,sharedLink:sharedLink,places:places};
})(window);
